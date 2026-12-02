import { describe, it, expect, vi } from 'vitest'
import type { CloudflareEnv } from '../types/cloudflare'
import { withSecurity, type AuthenticatedRequest } from './security'

function limiter(success = true) {
  return { limit: vi.fn<RateLimit['limit']>(async () => ({ success })) }
}

function request(path: string) {
  return new Request(`https://money.example.com${path}`, {
    headers: { 'CF-Connecting-IP': '203.0.113.7', 'User-Agent': 'Mozilla/5.0' },
  }) as unknown as AuthenticatedRequest
}

describe('withSecurity rate limiting', () => {
  it('lets a request within the limit through, counted against the caller', async () => {
    const api = limiter()

    const response = await withSecurity(request('/api/v1/sync'), { API_RATE_LIMITER: api } as unknown as CloudflareEnv)

    expect(response).toBeUndefined()
    expect(api.limit).toHaveBeenCalledWith({ key: '203.0.113.7' })
  })

  it('counts sign-in, sign-up and refresh on their own limiters', async () => {
    const env = {
      SIGNIN_RATE_LIMITER: limiter(),
      SIGNUP_RATE_LIMITER: limiter(),
      REFRESH_RATE_LIMITER: limiter(),
      API_RATE_LIMITER: limiter(),
    }

    await withSecurity(request('/api/v1/signin'), env as unknown as CloudflareEnv)
    await withSecurity(request('/api/v1/signup'), env as unknown as CloudflareEnv)
    await withSecurity(request('/api/v1/refresh'), env as unknown as CloudflareEnv)

    expect(env.SIGNIN_RATE_LIMITER.limit).toHaveBeenCalledOnce()
    expect(env.SIGNUP_RATE_LIMITER.limit).toHaveBeenCalledOnce()
    expect(env.REFRESH_RATE_LIMITER.limit).toHaveBeenCalledOnce()
    expect(env.API_RATE_LIMITER.limit).not.toHaveBeenCalled()
  })

  it('answers 429 with a whole period to wait once the limit is reached', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})

    const response = await withSecurity(request('/api/v1/signin'), {
      SIGNIN_RATE_LIMITER: limiter(false),
    } as unknown as CloudflareEnv)

    expect(response?.status).toBe(429)
    expect(response?.headers.get('Retry-After')).toBe('60')
  })

  it('lets the request through when the limiter fails or is not bound', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = { limit: vi.fn(async () => Promise.reject(new Error('unavailable'))) }

    expect(await withSecurity(request('/api/v1/sync'), { API_RATE_LIMITER: broken } as unknown as CloudflareEnv)).toBeUndefined()
    expect(await withSecurity(request('/api/v1/sync'), {} as CloudflareEnv)).toBeUndefined()
  })
})
