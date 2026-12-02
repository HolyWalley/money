import type { CloudflareEnv, UserInfo } from '../types/cloudflare'
import { SecurityUtils, type RateLimitConfig } from '../utils/security'
import { ResponseUtils } from '../utils/response'
import type { IRequest } from 'itty-router'

export interface AuthenticatedRequest extends IRequest {
  user?: UserInfo
}

// Which limiter counts each endpoint; the limits themselves are in wrangler.jsonc.
export const RATE_LIMITS: Record<string, RateLimitConfig> = {
  '/api/v1/signin': { binding: 'SIGNIN_RATE_LIMITER', periodSeconds: 60 },
  '/api/v1/signup': { binding: 'SIGNUP_RATE_LIMITER', periodSeconds: 60 },
  '/api/v1/refresh': { binding: 'REFRESH_RATE_LIMITER', periodSeconds: 60 },
  default: { binding: 'API_RATE_LIMITER', periodSeconds: 60 },
}

// Security middleware - runs on all routes
export const withSecurity = async (request: AuthenticatedRequest, env: CloudflareEnv) => {
  const url = new URL(request.url)
  const pathname = url.pathname

  // Security checks first
  const suspiciousActivity = SecurityUtils.detectSuspiciousActivity(request as unknown as Request)
  if (suspiciousActivity.length > 0) {
    SecurityUtils.logSecurityEvent('suspicious_activity', {
      issues: suspiciousActivity,
      pathname
    }, request as unknown as Request)

    // Block requests with multiple security issues.
    // Not a credential failure. /api/v1/refresh is in PUBLIC_ROUTES so it skips
    // withAuth but not withSecurity, and a 401 from here is indistinguishable from a
    // rejected refresh token - it would end a valid session for a stripped
    // User-Agent from an in-app webview or a privacy browser.
    if (suspiciousActivity.length >= 2) {
      return SecurityUtils.addSecurityHeaders(
        ResponseUtils.forbidden('Request blocked for security reasons')
      )
    }
  }

  // Apply rate limiting
  const rateLimitConfig = RATE_LIMITS[pathname] ?? RATE_LIMITS.default
  const rateLimitResult = await SecurityUtils.checkRateLimit(request as unknown as Request, env, rateLimitConfig)

  if (!rateLimitResult.allowed) {
    SecurityUtils.logSecurityEvent('rate_limit_exceeded', { pathname }, request as unknown as Request)

    // The limiter does not say when its window ends, so a whole period is the safe wait.
    const response = ResponseUtils.error('Too many requests', 429, undefined, {
      'Retry-After': String(rateLimitConfig.periodSeconds),
    })

    return SecurityUtils.addSecurityHeaders(response)
  }
}
