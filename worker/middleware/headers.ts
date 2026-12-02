import { SecurityUtils } from '../utils/security'

// Response middleware - adds headers to all responses
export const withHeaders = (response: Response) => {
  return SecurityUtils.addSecurityHeaders(response)
}
