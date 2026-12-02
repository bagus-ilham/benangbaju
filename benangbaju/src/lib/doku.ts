import crypto from 'crypto'

export interface DokuSignatureParams {
  clientId: string
  requestId: string
  requestTimestamp: string
  requestTarget: string
  secretKey: string
  rawBody?: string
}

export interface DokuWebhookVerificationParams {
  clientId: string
  expectedClientId: string
  requestId: string
  requestTimestamp: string
  incomingSignature: string
  secretKey: string
  rawBody: string
  allowedTargets: string[]
  maxSkewMs?: number
  nowMs?: number
}

export interface DokuWebhookVerificationResult {
  valid: boolean
  reason?:
    | 'missing_headers'
    | 'invalid_client_id'
    | 'invalid_timestamp'
    | 'expired_timestamp'
    | 'invalid_signature'
}

const DEFAULT_WEBHOOK_MAX_SKEW_MS = 5 * 60 * 1000 // 5 minutes

/**
 * Constant-time UTF-8 string comparison to prevent timing side-channel attacks.
 */
export function constantTimeCompare(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8')
  const bBuf = Buffer.from(b, 'utf8')
  if (aBuf.length !== bBuf.length) return false
  return crypto.timingSafeEqual(aBuf, bBuf)
}

/**
 * Resolves the DOKU Jokul API base URL from environment variables.
 */
export function getDokuApiUrl(): string {
  const isProd =
    process.env.DOKU_ENVIRONMENT?.toLowerCase() === 'production' ||
    process.env.ENVIRONMENT?.toLowerCase() === 'production'
  const defaultApiUrl = isProd ? 'https://api.doku.com' : 'https://api-sandbox.doku.com'
  return (process.env.DOKU_API_URL || defaultApiUrl).trim().replace(/\/$/, '')
}

/**
 * Generates a DOKU Jokul HMAC-SHA256 signature header value (`HMACSHA256=...`).
 * Includes the SHA-256 body `Digest:` line when `rawBody` is provided (POST/webhook).
 */
export function generateDokuSignature({
  clientId,
  requestId,
  requestTimestamp,
  requestTarget,
  secretKey,
  rawBody,
}: DokuSignatureParams): string {
  let component =
    `Client-Id:${clientId}\n` +
    `Request-Id:${requestId}\n` +
    `Request-Timestamp:${requestTimestamp}\n` +
    `Request-Target:${requestTarget}`

  if (rawBody !== undefined) {
    const digest = crypto.createHash('sha256').update(rawBody).digest('base64')
    component += `\nDigest:${digest}`
  }

  return `HMACSHA256=${crypto.createHmac('sha256', secretKey).update(component).digest('base64')}`
}

/**
 * Verifies DOKU webhook headers strictly:
 * 1. All required headers present
 * 2. Client-Id matches expected merchant DOKU_CLIENT_ID (constant-time)
 * 3. Request-Timestamp is valid ISO-8601 within ±maxSkewMs (replay protection)
 * 4. HMAC-SHA256 matches one of the server-controlled canonical request targets
 */
export function verifyDokuWebhookHeaders({
  clientId,
  expectedClientId,
  requestId,
  requestTimestamp,
  incomingSignature,
  secretKey,
  rawBody,
  allowedTargets,
  maxSkewMs = DEFAULT_WEBHOOK_MAX_SKEW_MS,
  nowMs = Date.now(),
}: DokuWebhookVerificationParams): DokuWebhookVerificationResult {
  if (!incomingSignature || !clientId || !requestId || !requestTimestamp) {
    return { valid: false, reason: 'missing_headers' }
  }

  if (!expectedClientId || !constantTimeCompare(clientId.trim(), expectedClientId.trim())) {
    return { valid: false, reason: 'invalid_client_id' }
  }

  const parsedTs = Date.parse(requestTimestamp)
  if (!Number.isFinite(parsedTs)) {
    return { valid: false, reason: 'invalid_timestamp' }
  }

  if (Math.abs(nowMs - parsedTs) > maxSkewMs) {
    return { valid: false, reason: 'expired_timestamp' }
  }

  const normalizedTargets = Array.from(
    new Set(allowedTargets.map((t) => t.trim()).filter(Boolean))
  )

  const isSignatureValid = normalizedTargets.some((requestTarget) => {
    const calculatedSignature = generateDokuSignature({
      clientId,
      requestId,
      requestTimestamp,
      requestTarget,
      secretKey,
      rawBody,
    })
    return constantTimeCompare(calculatedSignature, incomingSignature)
  })

  if (!isSignatureValid) {
    return { valid: false, reason: 'invalid_signature' }
  }

  return { valid: true }
}
