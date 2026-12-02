const REDACT_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]'],
  [/SK-[A-Za-z0-9._-]+/g, 'SK-[REDACTED]'],
  [
    /((?:api[_-]?key|secret|token|password|signature|authorization)\s*[:=]\s*["']?)[^\s"',;}{]+/gi,
    '$1[REDACTED]',
  ],
]

function sanitizeLogString(input: string, maxLen = 2000): string {
  let out = input
  for (const [pattern, replacement] of REDACT_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  return out.length > maxLen ? `${out.slice(0, maxLen)}…` : out
}

function serializeExtraArgs(args: unknown[]): unknown[] | undefined {
  if (args.length === 0) return undefined
  return args.slice(0, 5).map((arg) => {
    if (typeof arg === 'string') return sanitizeLogString(arg, 500)
    if (typeof arg === 'number' || typeof arg === 'boolean' || arg === null) return arg
    try {
      return sanitizeLogString(JSON.stringify(arg), 500)
    } catch {
      return '[Unserializable]'
    }
  })
}

/**
 * A safe logger utility to prevent sensitive data leakage to the client console or production logs,
 * while still providing structured observability (stack trace, error code, digest, extra context).
 */
export function safeLogError(context: string, error: unknown, ...args: unknown[]) {
  if (process.env.NODE_ENV === 'development') {
    console.error(context, error, ...args)
    return
  }

  let errObj: Record<string, unknown>
  if (error instanceof Error) {
    const ext = error as Error & { code?: string; digest?: string }
    errObj = {
      name: ext.name,
      message: sanitizeLogString(ext.message, 1000),
      ...(ext.code ? { code: String(ext.code) } : {}),
      ...(ext.digest ? { digest: String(ext.digest) } : {}),
      ...(ext.stack ? { stack: sanitizeLogString(ext.stack, 2000) } : {}),
    }
  } else if (typeof error === 'object' && error !== null && 'message' in error) {
    const rec = error as Record<string, unknown>
    errObj = {
      name: rec.code ? String(rec.code) : 'DatabaseError',
      message: sanitizeLogString(String(rec.message), 1000),
      ...(rec.details ? { details: sanitizeLogString(String(rec.details), 500) } : {}),
      ...(rec.hint ? { hint: sanitizeLogString(String(rec.hint), 300) } : {}),
    }
  } else {
    errObj = { message: sanitizeLogString(String(error || 'Unknown error type'), 1000) }
  }

  const extra = serializeExtraArgs(args)

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      context: sanitizeLogString(context, 300),
      error: errObj,
      ...(extra ? { extra } : {}),
    })
  )
}
