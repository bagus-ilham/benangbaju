export type TrackerCadence = 'daily' | 'weekly' | 'monthly' | 'yearly'

export type TrackerCategory =
  | 'ads'
  | 'konten'
  | 'live'
  | 'affiliate'
  | 'website_crm'
  | 'operasional'
  | 'keuangan_produksi'

export type TrackerPriority = 'critical' | 'high' | 'normal'

export interface WorkTrackerTemplate {
  id: string
  code: string | null
  cadence: TrackerCadence
  category: TrackerCategory
  title: string
  guide: string | null
  pic_role: string
  target_value: number
  unit: string
  priority: TrackerPriority
  sort_order: number
  is_active: boolean
}

export interface WorkTrackerLog {
  id: string
  template_id: string
  period_key: string
  actual_value: number
  is_done: boolean
  notes: string | null
  completed_at: string | null
}

export interface WorkTrackerItem extends WorkTrackerTemplate {
  log_id: string | null
  period_key: string
  actual_value: number
  is_done: boolean
  notes: string | null
  completed_at: string | null
}

export const CADENCE_META: Record<TrackerCadence, { label: string; short: string; desc: string }> = {
  daily: { label: 'Harian', short: 'Hari Ini', desc: 'Checklist eksekusi wajib setiap hari' },
  weekly: { label: 'Mingguan', short: 'Minggu Ini', desc: 'Target mingguan & audit rutin tiap Jumat' },
  monthly: { label: 'Bulanan', short: 'Bulan Ini', desc: 'Target bulanan, tutup buku P&L & Laporan Ayah' },
  yearly: { label: 'Tahunan', short: 'Tahun Ini', desc: 'Milestone besar Benangbaju 2027' },
}

export const CATEGORY_META: Record<
  TrackerCategory,
  { label: string; badgeClass: string }
> = {
  ads: { label: 'Ads & Funnel', badgeClass: 'bg-amber-50 text-amber-800 border-amber-200' },
  konten: { label: 'Konten (TT/IG/SH)', badgeClass: 'bg-pink-50 text-pink-800 border-pink-200' },
  live: { label: 'Live Streaming', badgeClass: 'bg-rose-50 text-rose-800 border-rose-200' },
  affiliate: { label: 'Affiliate', badgeClass: 'bg-purple-50 text-purple-800 border-purple-200' },
  website_crm: { label: 'Website & CRM', badgeClass: 'bg-sky-50 text-sky-800 border-sky-200' },
  operasional: { label: 'CS, Retur & Ops', badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  keuangan_produksi: { label: 'Keuangan & Produksi', badgeClass: 'bg-brand-cream text-brand-plum border-brand-plum/20' },
}

const MONTH_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]
const DAY_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']

/**
 * Extracts year, month (1-12), and day (1-31) strictly in Asia/Jakarta (WIB, UTC+7)
 * so SSR on UTC servers between 00:00–07:00 WIB never rolls back to yesterday!
 */
function getWibDateParts(date: Date): { year: number; month: number; day: number } {
  const formatted = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
  const [y, m, d] = formatted.split('-').map(Number)
  return { year: y || 2027, month: m || 1, day: d || 1 }
}

/**
 * Computes ISO week year & week number (Monday-based) in WIB.
 */
export function getIsoWeek(date: Date): { year: number; week: number } {
  const { year, month, day } = getWibDateParts(date)
  const d = new Date(Date.UTC(year, month - 1, day))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return { year: d.getUTCFullYear(), week }
}

/**
 * Returns the canonical period_key for a given cadence & Date (in WIB).
 */
export function getPeriodKey(cadence: TrackerCadence, date: Date = new Date()): string {
  const { year, month, day } = getWibDateParts(date)
  const m = String(month).padStart(2, '0')
  const d = String(day).padStart(2, '0')

  if (cadence === 'daily') return `${year}-${m}-${d}`
  if (cadence === 'monthly') return `${year}-${m}`
  if (cadence === 'yearly') return String(year)
  const iso = getIsoWeek(date)
  return `${iso.year}-W${String(iso.week).padStart(2, '0')}`
}

/**
 * Converts a period_key back to a representative local Date (start of period).
 */
export function periodKeyToDate(cadence: TrackerCadence, periodKey: string): Date {
  if (cadence === 'daily') {
    const [y, m, d] = periodKey.split('-').map(Number)
    return new Date(y, (m || 1) - 1, d || 1)
  }
  if (cadence === 'monthly') {
    const [y, m] = periodKey.split('-').map(Number)
    return new Date(y, (m || 1) - 1, 1)
  }
  if (cadence === 'yearly') {
    return new Date(Number(periodKey) || new Date().getFullYear(), 0, 1)
  }
  // ISO weekly YYYY-Www -> Monday of that ISO week
  const match = periodKey.match(/^(\d{4})-W(\d{2})$/)
  if (!match) return new Date()
  const year = Number(match[1])
  const week = Number(match[2])
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const jan4Day = jan4.getUTCDay() || 7
  const week1Mon = new Date(jan4.getTime() - (jan4Day - 1) * 86400000)
  const targetMon = new Date(week1Mon.getTime() + (week - 1) * 7 * 86400000)
  return new Date(targetMon.getUTCFullYear(), targetMon.getUTCMonth(), targetMon.getUTCDate())
}

/**
 * Shifts a period_key forward or backward by `delta` periods.
 */
export function shiftPeriodKey(
  cadence: TrackerCadence,
  periodKey: string,
  delta: number
): string {
  const base = periodKeyToDate(cadence, periodKey)
  if (cadence === 'daily') {
    base.setDate(base.getDate() + delta)
  } else if (cadence === 'weekly') {
    base.setDate(base.getDate() + delta * 7)
  } else if (cadence === 'monthly') {
    base.setMonth(base.getMonth() + delta)
  } else {
    base.setFullYear(base.getFullYear() + delta)
  }
  return getPeriodKey(cadence, base)
}

/**
 * Formats a human-readable Indonesian label for a period_key.
 */
export function formatPeriodLabel(cadence: TrackerCadence, periodKey: string): string {
  const d = periodKeyToDate(cadence, periodKey)
  if (cadence === 'daily') {
    return `${DAY_ID[d.getDay()]}, ${d.getDate()} ${MONTH_ID[d.getMonth()]} ${d.getFullYear()}`
  }
  if (cadence === 'monthly') {
    return `${MONTH_ID[d.getMonth()]} ${d.getFullYear()}`
  }
  if (cadence === 'yearly') {
    return `Tahun ${d.getFullYear()}`
  }
  const end = new Date(d.getTime())
  end.setDate(end.getDate() + 6)
  const wNum = periodKey.split('-W')[1] || ''
  return `Minggu ${wNum} (${d.getDate()} ${MONTH_ID[d.getMonth()].slice(0, 3)} – ${end.getDate()} ${MONTH_ID[end.getMonth()].slice(0, 3)} ${end.getFullYear()})`
}

/**
 * Calculates overall and per-category completion progress.
 */
export function computeTrackerProgress(items: Pick<WorkTrackerItem, 'is_done' | 'actual_value' | 'target_value' | 'category'>[]) {
  const total = items.length
  const doneCount = items.filter((i) => i.is_done).length
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0

  const byCategory: Record<string, { total: number; done: number; pct: number }> = {}
  for (const it of items) {
    if (!byCategory[it.category]) {
      byCategory[it.category] = { total: 0, done: 0, pct: 0 }
    }
    byCategory[it.category].total += 1
    if (it.is_done) byCategory[it.category].done += 1
  }
  for (const key of Object.keys(byCategory)) {
    const c = byCategory[key]
    c.pct = c.total > 0 ? Math.round((c.done / c.total) * 100) : 0
  }

  return { total, doneCount, pct, byCategory }
}

// ============================================================================
// GOOGLE-CALENDAR-STYLE SCHEDULE UTILITIES
// ============================================================================

export type CalendarCategory =
  | 'photoshoot'
  | 'product_launch'
  | 'campaign_lebaran'
  | 'produksi'
  | 'event_bazar'
  | 'konten_live'
  | 'keuangan'
  | 'lainnya'

export interface CalendarEventItem {
  id: string
  code: string | null
  event_date: string // YYYY-MM-DD
  end_date: string | null
  title: string
  category: CalendarCategory
  pic_role: string
  notes: string | null
  is_done: boolean
  completed_at: string | null
}

export const CALENDAR_CATEGORY_META: Record<
  CalendarCategory,
  { label: string; chipClass: string; dotClass: string }
> = {
  photoshoot: {
    label: 'Photoshoot / Studio',
    chipClass: 'bg-purple-50 text-purple-800 border-purple-200',
    dotClass: 'bg-purple-500',
  },
  product_launch: {
    label: 'Upload Produk Baru',
    chipClass: 'bg-brand-blue-soft text-brand-plum border-brand-blue-stroke',
    dotClass: 'bg-brand-blue-text',
  },
  campaign_lebaran: {
    label: 'Lebaran / Campaign',
    chipClass: 'bg-brand-gold text-brand-plum border-brand-gold-stroke',
    dotClass: 'bg-amber-500',
  },
  produksi: {
    label: 'Produksi & Makloon',
    chipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  event_bazar: {
    label: 'Event / Bazar Pop-Up',
    chipClass: 'bg-pink-50 text-pink-800 border-pink-200',
    dotClass: 'bg-pink-500',
  },
  konten_live: {
    label: 'Konten & Live Marathon',
    chipClass: 'bg-rose-50 text-rose-800 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  keuangan: {
    label: 'Keuangan, SO & Ayah',
    chipClass: 'bg-amber-50 text-amber-900 border-amber-200',
    dotClass: 'bg-amber-600',
  },
  lainnya: {
    label: 'Lainnya',
    chipClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
    dotClass: 'bg-neutral-400',
  },
}

export interface CalendarGridCell {
  dateStr: string // YYYY-MM-DD
  dayNum: number
  inCurrentMonth: boolean
}

/**
 * Builds a Monday-first 6-week (or 5-week) calendar grid for a given year and 1-based month.
 */
export function buildMonthCalendarGrid(year: number, month1Based: number): CalendarGridCell[] {
  const firstOfMonth = new Date(year, month1Based - 1, 1)
  const lastOfMonth = new Date(year, month1Based, 0)
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7
  const totalDays = lastOfMonth.getDate()
  const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7

  const cells: CalendarGridCell[] = []
  for (let i = 0; i < totalCells; i++) {
    const d = new Date(year, month1Based - 1, 1 - startOffset + i)
    const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`
    cells.push({
      dateStr,
      dayNum: d.getDate(),
      inCurrentMonth: d.getMonth() === month1Based - 1 && d.getFullYear() === year,
    })
  }
  return cells
}
