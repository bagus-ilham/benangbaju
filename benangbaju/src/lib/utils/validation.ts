import { CDN_BASE_URL } from '@/lib/constants'

/**
 * Shared validation helpers.
 */

export function validateEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  return re.test(email)
}

export function validatePhone(phone: string): boolean {
  // Indonesian phone number format: 08... or +628... or 628...
  const re = /^(?:\+62|62|0)8[1-9][0-9]{6,10}$/
  return re.test(phone)
}

/**
 * Validates phone numbers for supported countries (ID, MY).
 */
export function isValidPhoneByCountry(phone: string, countryCode: 'ID' | 'MY' = 'ID'): boolean {
  const cleanPhone = phone.replace(/[\s\-()]/g, '')
  if (countryCode === 'MY') {
    // Malaysia: mobile (01x-xxx xxxx / +601x) or landline (03-xxxx xxxx, 04, 05, etc.)
    return /^(?:\+?60|0)(?:1[0-9]{8,9}|[3-9][0-9]{7,8})$/.test(cleanPhone)
  }
  // Default ID: 08... or +628... or 628...
  return /^(?:\+?62|0)8[1-9][0-9]{6,10}$/.test(cleanPhone)
}

/**
 * Normalizes phone numbers to standard E.164 format (+62... or +60...).
 */
export function normalizePhoneE164(phone: string, countryCode: 'ID' | 'MY' = 'ID'): string {
  const cleanPhone = phone.replace(/[\s\-()]/g, '')
  if (!cleanPhone) return ''

  if (countryCode === 'MY') {
    if (cleanPhone.startsWith('+60')) return cleanPhone
    if (cleanPhone.startsWith('60')) return `+${cleanPhone}`
    if (cleanPhone.startsWith('0')) return `+60${cleanPhone.slice(1)}`
    if (cleanPhone.startsWith('1')) return `+60${cleanPhone}`
    return cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`
  }

  // ID normalization
  if (cleanPhone.startsWith('+62')) return cleanPhone
  if (cleanPhone.startsWith('62')) return `+${cleanPhone}`
  if (cleanPhone.startsWith('0')) return `+62${cleanPhone.slice(1)}`
  if (cleanPhone.startsWith('8')) return `+62${cleanPhone}`
  return cleanPhone.startsWith('+') ? cleanPhone : `+${cleanPhone}`
}

export function validatePostalCode(postalCode: string): boolean {
  // 5 digits
  return /^[0-9]{5}$/.test(postalCode)
}

/**
 * Validates Malaysia postal codes (01000 - 98999), covering both West Malaysia (01000 - 86999)
 * and East Malaysia (87000 - 98999: Sabah, Sarawak, Labuan).
 */
export function validateMalaysiaPostalCode(postalCode: string): {
  valid: boolean
  isEastMalaysia?: boolean
  reason?: 'format'
} {
  const clean = postalCode.trim()
  if (!/^[0-9]{5}$/.test(clean)) {
    return { valid: false, reason: 'format' }
  }
  const codeInt = parseInt(clean, 10)
  if (codeInt >= 1000 && codeInt <= 98999) {
    return {
      valid: true,
      isEastMalaysia: codeInt >= 87000 && codeInt <= 98999,
    }
  }
  return { valid: false, reason: 'format' }
}

/**
 * Validates West Malaysia postal codes (01000 - 86999).
 * Blocks East Malaysia postal codes (87000 - 98999: Sabah, Sarawak, Labuan).
 */
export function validateMalaysiaWestPostalCode(postalCode: string): {
  valid: boolean
  reason?: 'format' | 'east_malaysia'
} {
  const clean = postalCode.trim()
  if (!/^[0-9]{5}$/.test(clean)) {
    return { valid: false, reason: 'format' }
  }
  const codeInt = parseInt(clean, 10)
  if (codeInt >= 87000 && codeInt <= 98999) {
    return { valid: false, reason: 'east_malaysia' }
  }
  if (codeInt >= 1000 && codeInt <= 86999) {
    return { valid: true }
  }
  return { valid: false, reason: 'format' }
}

/**
 * Validates match between Malaysian State (Negeri) and Postal Code (Poskod)
 * to prevent cross-region selection (e.g. West Malaysia state selected with East Malaysia postal code).
 */
export function validateMalaysiaStatePostalCodeMatch(
  state: string,
  postalCode: string
): {
  valid: boolean
  region: 'WEST' | 'EAST' | 'UNKNOWN'
  errorMessage?: string
} {
  const cleanPostal = (postalCode || '').trim()
  if (!/^[0-9]{5}$/.test(cleanPostal)) {
    return {
      valid: false,
      region: 'UNKNOWN',
      errorMessage: 'Poskod Malaysia harus berupa 5 digit angka yang valid (01000–98999).',
    }
  }
  const codeInt = parseInt(cleanPostal, 10)
  if (codeInt < 1000 || codeInt > 98999) {
    return {
      valid: false,
      region: 'UNKNOWN',
      errorMessage: 'Poskod Malaysia di luar rentang yang valid (01000–98999).',
    }
  }

  const s = (state || '').trim().toLowerCase()
  const isLabuan = s.includes('labuan')
  const isSabah = s.includes('sabah')
  const isSarawak = s.includes('sarawak')
  const isEastState = isLabuan || isSabah || isSarawak

  const isEastPostal = codeInt >= 87000 && codeInt <= 98999

  if (isEastState) {
    if (!isEastPostal) {
      return {
        valid: false,
        region: 'EAST',
        errorMessage: 'Negeri Malaysia Timur (Sabah, Sarawak, Labuan) memerlukan poskod 87000–98999.',
      }
    }
    // Sub-region specific check
    if (isLabuan && !(codeInt >= 87000 && codeInt <= 87999)) {
      return {
        valid: false,
        region: 'EAST',
        errorMessage: 'Poskod Wilayah Persekutuan Labuan harus berada pada rentang 87000–87999.',
      }
    }
    if (isSabah && !(codeInt >= 88000 && codeInt <= 91999)) {
      return {
        valid: false,
        region: 'EAST',
        errorMessage: 'Poskod Negeri Sabah harus berada pada rentang 88000–91999.',
      }
    }
    if (isSarawak && !(codeInt >= 93000 && codeInt <= 98999)) {
      return {
        valid: false,
        region: 'EAST',
        errorMessage: 'Poskod Negeri Sarawak harus berada pada rentang 93000–98999.',
      }
    }
    return { valid: true, region: 'EAST' }
  }

  // West Malaysia State
  if (isEastPostal) {
    return {
      valid: false,
      region: 'WEST',
      errorMessage:
        'Poskod 87000–98999 merupakan wilayah Malaysia Timur. Sila pilih negeri Sabah, Sarawak, atau Labuan.',
    }
  }

  return { valid: true, region: 'WEST' }
}

/**
 * Checks if an address contains PO Box or Peti Surat keywords, which are unsupported by export couriers.
 */
export function hasPoBoxAddress(address: string): boolean {
  if (!address) return false
  const poBoxRegex = /\b(p\.?\s*o\.?\s*box|peti\s+surat|locked\s+bag|karung\s+berkunci)\b/i
  return poBoxRegex.test(address)
}

export function validateRequired(value: string): boolean {
  return value.trim().length > 0
}

export function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

export interface ValidationOutcome {
  valid: boolean
  error?: string
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PROTECTED_REDIRECT_PREFIXES = ['/admin', '/api', '/masuk', '/daftar', '/lupa-password', '/reset-password', '/checkout', '/auth']

/**
 * Safely parses and clamps an integer parameter to [min, max], returning fallback on NaN/invalid input.
 */
export function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(parsed)))
}

/**
 * Validates and normalizes an internal redirect target, blocking protocol-relative (`//`),
 * backslash bypass (`/\evil.com`), control characters, and external origins.
 */
export function sanitizeSafeRedirect(raw: string | null | undefined, origin: string): string {
  if (!raw || typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /[\u0000-\u001F\u007F\\]/.test(trimmed)) {
    return '/'
  }
  try {
    const resolved = new URL(trimmed, origin)
    if (resolved.origin !== origin) return '/'
    return `${resolved.pathname}${resolved.search}${resolved.hash}`
  } catch {
    return '/'
  }
}

export function validateServerAddressInput(input: Record<string, unknown>): ValidationOutcome {
  const country = input.country_code === 'MY' ? 'MY' : input.country_code === 'ID' || input.country_code === undefined ? 'ID' : null
  if (!country) return { valid: false, error: 'Negara tujuan tidak valid' }

  const label = typeof input.label === 'string' ? input.label.trim() : ''
  const recipient = typeof input.recipient_name === 'string' ? input.recipient_name.trim() : ''
  const phone = typeof input.phone === 'string' ? input.phone.trim() : ''
  const province = typeof input.province_name === 'string' ? input.province_name.trim() : ''
  const city = typeof input.city_name === 'string' ? input.city_name.trim() : ''
  const postal = typeof input.postal_code === 'string' ? input.postal_code.trim() : ''
  const fullAddress = typeof input.full_address === 'string' ? input.full_address.trim() : ''

  if (label.length < 1 || label.length > 50) {
    return { valid: false, error: 'Label alamat wajib diisi (maks 50 karakter)' }
  }
  if (recipient.length < 2 || recipient.length > 100) {
    return { valid: false, error: 'Nama penerima wajib 2–100 karakter' }
  }
  if (!isValidPhoneByCountry(phone, country)) {
    return { valid: false, error: 'Format nomor telepon tidak valid' }
  }
  if (province.length < 2 || province.length > 100) {
    return { valid: false, error: 'Provinsi/Negeri wajib diisi' }
  }
  if (city.length < 2 || city.length > 100) {
    return { valid: false, error: 'Kota/Bandar wajib diisi' }
  }
  if (fullAddress.length < 10 || fullAddress.length > 500) {
    return { valid: false, error: 'Alamat lengkap wajib 10–500 karakter' }
  }

  if (country === 'MY') {
    if (hasPoBoxAddress(fullAddress)) {
      return { valid: false, error: 'Alamat P.O. Box tidak didukung untuk pengiriman internasional' }
    }
    const myCheck = validateMalaysiaStatePostalCodeMatch(province, postal)
    if (!myCheck.valid) {
      return { valid: false, error: myCheck.errorMessage || 'Poskod Malaysia tidak sesuai negeri' }
    }
  } else if (!validatePostalCode(postal)) {
    return { valid: false, error: 'Kode pos Indonesia wajib 5 digit angka' }
  }

  return { valid: true }
}

export function validateAdminVoucherInput(data: Record<string, unknown>): ValidationOutcome {
  const code = typeof data.code === 'string' ? data.code.trim() : ''
  if (!/^[A-Z0-9_-]{3,32}$/i.test(code)) {
    return { valid: false, error: 'Kode voucher wajib 3–32 karakter alfanumerik' }
  }

  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (name.length < 2 || name.length > 120) {
    return { valid: false, error: 'Nama voucher wajib 2–120 karakter' }
  }

  const discountType = data.discount_type
  if (discountType !== 'percentage' && discountType !== 'fixed') {
    return { valid: false, error: 'Tipe diskon voucher tidak valid' }
  }

  const value = Number(data.value)
  const minPurchase = Number(data.min_purchase ?? 0)
  const usagePerUser = Number(data.usage_per_user ?? 1)
  if (!Number.isFinite(value) || value <= 0) {
    return { valid: false, error: 'Nilai diskon harus lebih dari 0' }
  }
  if (discountType === 'percentage' && value > 100) {
    return { valid: false, error: 'Diskon persentase maksimal 100%' }
  }
  if (!Number.isFinite(minPurchase) || minPurchase < 0) {
    return { valid: false, error: 'Minimum pembelian tidak valid' }
  }
  if (!Number.isInteger(usagePerUser) || usagePerUser < 1) {
    return { valid: false, error: 'Batas pemakaian per pengguna minimal 1' }
  }
  if (data.max_discount !== null && data.max_discount !== undefined) {
    const maxDisc = Number(data.max_discount)
    if (!Number.isFinite(maxDisc) || maxDisc <= 0) {
      return { valid: false, error: 'Maksimal diskon harus lebih dari 0' }
    }
  }
  if (data.usage_limit !== null && data.usage_limit !== undefined) {
    const limit = Number(data.usage_limit)
    if (!Number.isInteger(limit) || limit < 1) {
      return { valid: false, error: 'Batas kuota voucher minimal 1' }
    }
  }

  const startMs = Date.parse(String(data.starts_at ?? ''))
  const endMs = Date.parse(String(data.expires_at ?? ''))
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs >= endMs) {
    return { valid: false, error: 'Tanggal mulai harus valid dan sebelum tanggal berakhir' }
  }

  return { valid: true }
}

export function validateRedirectRuleInput(input: {
  from_path?: unknown
  to_path?: unknown
  status_code?: unknown
}): ValidationOutcome {
  const fromPath = typeof input.from_path === 'string' ? input.from_path.trim() : ''
  const toPath = typeof input.to_path === 'string' ? input.to_path.trim() : ''

  if (!fromPath.startsWith('/') || fromPath.startsWith('//') || /[\u0000-\u001F\\]/.test(fromPath)) {
    return { valid: false, error: 'from_path harus berupa path internal valid diawali /' }
  }
  if (!toPath.startsWith('/') || toPath.startsWith('//') || /[\u0000-\u001F\\]/.test(toPath)) {
    return { valid: false, error: 'to_path hanya mengizinkan path internal relatif diawali /' }
  }
  if (fromPath.toLowerCase() === toPath.toLowerCase()) {
    return { valid: false, error: 'from_path dan to_path tidak boleh sama (redirect loop)' }
  }
  const lowerFrom = fromPath.toLowerCase()
  if (
    PROTECTED_REDIRECT_PREFIXES.some(
      (prefix) => lowerFrom === prefix || lowerFrom.startsWith(`${prefix}/`)
    )
  ) {
    return { valid: false, error: 'Path sistem/autentikasi tidak diizinkan untuk di-redirect' }
  }
  if (input.status_code !== undefined) {
    const code = Number(input.status_code)
    if (![301, 302, 307, 308].includes(code)) {
      return { valid: false, error: 'Status code redirect hanya mendukung 301, 302, 307, atau 308' }
    }
  }
  return { valid: true }
}

export function validateInventorySyncPayload(updates: unknown): ValidationOutcome {
  if (!Array.isArray(updates) || updates.length === 0) {
    return { valid: false, error: 'Invalid payload: updates array is required' }
  }
  if (updates.length > 500) {
    return { valid: false, error: 'Invalid payload: maximum 500 SKU updates per batch' }
  }
  for (const update of updates) {
    if (!isObject(update)) {
      return { valid: false, error: 'Invalid payload: each update must be an object' }
    }
    const sku = update.sku
    const stock = update.stock
    if (
      typeof sku !== 'string' ||
      sku.trim().length === 0 ||
      sku.trim().length > 100 ||
      typeof stock !== 'number' ||
      !Number.isInteger(stock) ||
      stock < 0 ||
      stock > 1_000_000
    ) {
      return {
        valid: false,
        error:
          'Invalid payload: each update must have sku (non-empty string <= 100 chars) and stock (integer 0..1000000)',
      }
    }
  }
  return { valid: true }
}

export function validateSubmitReviewInput(input: {
  orderItemId?: unknown
  productId?: unknown
  rating?: unknown
  title?: unknown
  body?: unknown
  mediaUrls?: unknown
}): ValidationOutcome {
  const orderItemId = typeof input.orderItemId === 'string' ? input.orderItemId.trim() : ''
  const productId = typeof input.productId === 'string' ? input.productId.trim() : ''
  if (!UUID_REGEX.test(orderItemId)) {
    return { valid: false, error: 'orderItemId tidak valid' }
  }
  if (!UUID_REGEX.test(productId)) {
    return { valid: false, error: 'productId tidak valid' }
  }
  const rating = Number(input.rating)
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { valid: false, error: 'Rating wajib berupa angka bulat 1 sampai 5' }
  }
  const title = typeof input.title === 'string' ? input.title.trim() : ''
  if (title.length > 150) {
    return { valid: false, error: 'Judul ulasan maksimal 150 karakter' }
  }
  const body = typeof input.body === 'string' ? input.body.trim() : ''
  if (body.length < 3 || body.length > 2000) {
    return { valid: false, error: 'Isi ulasan wajib 3–2000 karakter' }
  }
  if (input.mediaUrls !== undefined) {
    if (!Array.isArray(input.mediaUrls) || input.mediaUrls.length > 5) {
      return { valid: false, error: 'Maksimal 5 file media per ulasan' }
    }
    const allowedPrefix = `${CDN_BASE_URL.replace(/\/$/, '')}/`
    for (const url of input.mediaUrls) {
      if (typeof url !== 'string' || !url.startsWith(allowedPrefix)) {
        return { valid: false, error: 'URL media ulasan wajib berasal dari CDN resmi' }
      }
    }
  }
  return { valid: true }
}
