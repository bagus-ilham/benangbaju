import { normalizePhoneE164 } from './validation'
import { DEFAULT_MYR_EXCHANGE_RATE } from '@/lib/constants'
export { formatMYR } from './pricing'

/**
 * Formats a number as Indonesian Rupiah (IDR).
 */
export function formatIDR(amount: number | string): string {
  const numericAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  if (isNaN(numericAmount)) return 'Rp 0'
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })
    .format(numericAmount)
    .replace(/^Rp\s*/i, 'Rp ') // Ensure exactly one space after Rp
}

/**
 * Formats an IDR amount to approximate Malaysian Ringgit (MYR).
 * Example: formatApproxMYR(360000, 3600) -> "≈ RM 100.00"
 */
export function formatApproxMYR(
  amountIdr: number,
  rateIdrPerMyr: number = DEFAULT_MYR_EXCHANGE_RATE
): string {
  if (!amountIdr || amountIdr <= 0 || !rateIdrPerMyr || rateIdrPerMyr <= 0) {
    return '≈ RM 0.00'
  }
  const myr = amountIdr / rateIdrPerMyr
  const formatted = myr.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `≈ RM ${formatted}`
}

/**
 * Builds a direct WhatsApp chat URL with proper country code.
 */
export function buildWhatsAppUrl(
  phone: string,
  message?: string,
  defaultCountryCode: 'ID' | 'MY' = 'ID'
): string {
  const clean = phone.replace(/[\s\-()]/g, '')
  if (!clean) return ''

  let targetCountry: 'ID' | 'MY' = defaultCountryCode
  if (clean.startsWith('+60') || clean.startsWith('60')) {
    targetCountry = 'MY'
  } else if (clean.startsWith('+62') || clean.startsWith('62')) {
    targetCountry = 'ID'
  }

  const normalized = normalizePhoneE164(clean, targetCountry)
  const digits = normalized.replace(/^\+/, '')

  const baseUrl = `https://wa.me/${digits}`
  if (message && message.trim()) {
    return `${baseUrl}?text=${encodeURIComponent(message.trim())}`
  }
  return baseUrl
}

/**
 * Formats a date into a readable Indonesian date string.
 */
export function formatDate(
  date: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '-'
  let d: Date
  if (typeof date === 'string') {
    const normalized = date.includes('T') ? date : date.replace(' ', 'T')
    d = new Date(normalized)
  } else {
    d = date
  }
  if (isNaN(d.getTime())) return '-'
  const defaultOptions: Intl.DateTimeFormatOptions = {
    dateStyle: 'medium',
    timeZone: 'Asia/Jakarta',
    ...options,
  }
  return new Intl.DateTimeFormat('id-ID', defaultOptions).format(d)
}

/**
 * Formats a date with explicit timezone notation:
 * - For 'MY': uses 'Asia/Kuala_Lumpur' and appends 'MYT (GMT+8)'.
 * - For 'ID' or default: uses 'Asia/Jakarta' and appends 'WIB'.
 */
export function formatDateWithTimezone(
  date: string | Date | null | undefined,
  countryCode?: 'ID' | 'MY' | string | null,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!date) return '-'
  let d: Date
  if (typeof date === 'string') {
    const normalized = date.includes('T') ? date : date.replace(' ', 'T')
    d = new Date(normalized)
  } else {
    d = date
  }
  if (isNaN(d.getTime())) return '-'

  const isMalaysia = countryCode?.toUpperCase() === 'MY'
  const timeZone = isMalaysia ? 'Asia/Kuala_Lumpur' : 'Asia/Jakarta'
  const tzSuffix = isMalaysia ? 'MYT (GMT+8)' : 'WIB'
  const locale = isMalaysia ? 'en-GB' : 'id-ID'

  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone,
    ...options,
  }

  const formatted = new Intl.DateTimeFormat(locale, defaultOptions).format(d)
  return `${formatted} ${tzSuffix}`
}

/**
 * Formats a date string into a local ISO string (YYYY-MM-DDTHH:MM) for datetime-local input.
 */
export function formatLocalISO(date: string | Date | null | undefined): string {
  if (!date) return ''
  const d = typeof date === 'string' ? new Date(date) : date
  if (isNaN(d.getTime())) return ''

  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hours = String(d.getHours()).padStart(2, '0')
  const minutes = String(d.getMinutes()).padStart(2, '0')

  return `${year}-${month}-${day}T${hours}:${minutes}`
}

/**
 * Formats product description to clean up HTML breaks, and automatically
 * inserts newlines before bullet points (•) and listing dashes (—) if they
 * are not already formatted.
 */
export function formatProductDescription(text: string | null | undefined): string {
  if (!text) return 'Tidak ada deskripsi tambahan.'

  // 1. Replace HTML line breaks with newlines
  let formatted = text.replace(/<br\s*\/?>/gi, '\n')

  // 2. Ensure bullet points (•) start on a new line
  formatted = formatted.replace(/(?:\s*•\s*)/g, '\n• ')

  // 3. Ensure listing dashes (—) start on a new line when followed by list keywords (e.g. "4 warna", "Panduan")
  formatted = formatted.replace(
    /(?:\s*—\s*)(?=\d+\s*(?:warna|pcs|item|buah|col|pilihan)|Panduan|Ukuran|Size|Care|Detail|Catatan|Note)/gi,
    '\n— '
  )

  // 4. Trim leading/trailing whitespace
  formatted = formatted.trim()

  // 5. Add a double newline between bullet point section and dash section for visual grouping
  formatted = formatted.replace(/(\n•[^\n]+)\n(—)/g, '$1\n\n$2')

  return formatted
}

/**
 * Converts a text string into a URL-friendly slug.
 */
export function generateSlug(text: string): string {
  if (!text) return ''
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9 -]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

/**
 * Safely extracts an error message string from any thrown error or unknown value.
 */
export function getErrorMessage(error: unknown, fallbackMessage = 'Terjadi kesalahan'): string {
  if (error instanceof Error && error.message) {
    return error.message
  }
  if (typeof error === 'string' && error.trim()) {
    return error
  }
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message
  }
  return fallbackMessage
}

/**
 * Builds a clear human-readable variant label from product_variant_attrs
 * (e.g. "Broken White • S-M" or "Milk") instead of generic "Warna".
 */
export function formatVariantDisplayName(
  rawName: string | null | undefined,
  sku: string | null | undefined,
  attrs?: Array<{ attr_name?: string | null; attr_value?: string | null }> | null
): string {
  const validAttrs = (Array.isArray(attrs) ? attrs : [])
    .map((a) => (a?.attr_value || '').trim())
    .filter(Boolean)
  if (validAttrs.length > 0) {
    return validAttrs.join(' • ')
  }
  const cleanName = (rawName || '').trim()
  if (cleanName && cleanName.toLowerCase() !== 'warna') {
    return cleanName
  }
  return (sku || '').trim() || cleanName || 'Default'
}
