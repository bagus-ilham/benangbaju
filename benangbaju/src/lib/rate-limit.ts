import { createAdminClient } from '@/lib/supabase/admin'
import { safeLogError } from '@/lib/logger'

export interface ServerRateLimitOptions {
  key: string
  route: string
  maxRequests: number
  windowSec: number
  /** When true, rejects requests if rate-limit backend is unavailable in production */
  failClosed?: boolean
}

/**
 * Extracts client IP preferring platform-verified proxy headers over client-spoofable headers.
 */
export function extractTrustedClientIp(headers: Headers): string {
  const vercelForwarded = headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
  if (vercelForwarded) return vercelForwarded

  const cfIp = headers.get('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp

  const realIp = headers.get('x-real-ip')?.trim()
  if (realIp) return realIp

  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded

  return 'unknown'
}

/**
 * Atomic PostgreSQL-backed rate limiter usable from both proxy.ts and Server Actions.
 */
export async function enforceServerRateLimit({
  key,
  route,
  maxRequests,
  windowSec,
  failClosed = false,
}: ServerRateLimitOptions): Promise<boolean> {
  if (process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test') {
    return true
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    safeLogError(
      'RATE_LIMIT_CONFIG',
      new Error(`Missing SUPABASE_SERVICE_ROLE_KEY for rate limit route=${route}`)
    )
    return !failClosed
  }

  try {
    const supabase = createAdminClient()
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_ip: key,
      p_route: route,
      p_window_sec: windowSec,
      p_max_requests: maxRequests,
    })

    if (error) {
      safeLogError(`RATE_LIMIT_RPC_ERROR:${route}`, error)
      return !failClosed
    }

    return data === true
  } catch (err) {
    safeLogError(`RATE_LIMIT_EXCEPTION:${route}`, err)
    return !failClosed
  }
}
