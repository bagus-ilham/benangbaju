'use server'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  getPeriodKey,
  type CalendarEventItem,
  type TrackerCadence,
  type WorkTrackerItem,
  type WorkTrackerTemplate,
} from './tracker-utils'
import type { DmMonthlyTarget } from './types'
import type { DailyAdsLog } from './ads-utils'

function getErpDb(): SupabaseClient {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Konfigurasi Supabase belum lengkap')
  }
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { autoRefreshToken: false, persistSession: false } }
  )
}

function wrapDbError(error: { message?: string; code?: string } | null, fallback: string): never {
  if (error?.code === '42P01' || error?.message?.includes('does not exist')) {
    throw new Error(
      'Tabel Tracker / Kalender belum ada di database. Jalankan migrasi Supabase terbaru terlebih dahulu.'
    )
  }
  throw new Error(error?.message || fallback)
}

export interface TrackerBoardData {
  cadence: TrackerCadence
  periodKey: string
  calendarMonthYm: string // YYYY-MM shown in Calendar view
  items: WorkTrackerItem[]
  cadenceSummary: Record<TrackerCadence, { total: number; done: number; periodKey: string }>
  monthEvents: CalendarEventItem[]
  todayEvents: CalendarEventItem[]
  monthlyTarget: DmMonthlyTarget | null
  allTargets2027: DmMonthlyTarget[]
  dailyDoneByDate: Record<string, { done: number; total: number }>
  monthAdsLogs: DailyAdsLog[]
}

export async function getWorkTrackerBoardAction(
  cadence: TrackerCadence,
  periodKey: string,
  calendarMonthYm?: string
): Promise<TrackerBoardData> {
  await requireAdmin()
  const db = getErpDb()

  const now = new Date()
  const activeMonthYm =
    calendarMonthYm ||
    (cadence === 'daily'
      ? periodKey.slice(0, 7)
      : cadence === 'monthly'
        ? periodKey
        : '2027-01')

  const [yStr, mStr] = activeMonthYm.split('-')
  const calYear = Number(yStr) || 2027
  const calMonth = Number(mStr) || 1
  const monthStart = `${calYear}-${String(calMonth).padStart(2, '0')}-01`
  const lastDay = new Date(calYear, calMonth, 0).getDate()
  const monthEnd = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const currentKeys: Record<TrackerCadence, string> = {
    daily: cadence === 'daily' ? periodKey : getPeriodKey('daily', now),
    weekly: cadence === 'weekly' ? periodKey : getPeriodKey('weekly', now),
    monthly: cadence === 'monthly' ? periodKey : getPeriodKey('monthly', now),
    yearly: cadence === 'yearly' ? periodKey : getPeriodKey('yearly', now),
  }

  const uniqueKeys = Array.from(new Set(Object.values(currentKeys)))
  const activeDailyDate = cadence === 'daily' ? periodKey : getPeriodKey('daily', now)

  const [tplRes, logRes, monthDailyLogsRes, calMonthRes, calDayRes, dmRes, adsLogsRes] =
    await Promise.all([
      db
        .from('work_tracker_templates')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      db.from('work_tracker_logs').select('*').in('period_key', uniqueKeys),
      db
        .from('work_tracker_logs')
        .select('period_key, is_done')
        .gte('period_key', monthStart)
        .lte('period_key', monthEnd),
      db
        .from('calendar_events')
        .select('*')
        .gte('event_date', monthStart)
        .lte('event_date', monthEnd)
        .order('event_date', { ascending: true })
        .order('created_at', { ascending: true }),
      db
        .from('calendar_events')
        .select('*')
        .eq('event_date', activeDailyDate)
        .order('created_at', { ascending: true }),
      db.from('dm_monthly_targets').select('*').order('period_ym', { ascending: true }),
      db
        .from('daily_ads_logs')
        .select('*')
        .eq('period_ym', activeMonthYm)
        .order('log_date', { ascending: false }),
    ])

  if (tplRes.error) wrapDbError(tplRes.error, 'Gagal memuat daftar tugas tracker')
  if (logRes.error) wrapDbError(logRes.error, 'Gagal memuat log progres tracker')

  const templates: WorkTrackerTemplate[] = (tplRes.data || []).map((t) => ({
    ...t,
    target_value: Number(t.target_value || 1),
    sort_order: Number(t.sort_order || 0),
  }))

  const logByTplAndPeriod = new Map<
    string,
    {
      id: string
      actual_value: number
      is_done: boolean
      notes: string | null
      completed_at: string | null
    }
  >()
  for (const l of logRes.data || []) {
    logByTplAndPeriod.set(`${l.template_id}::${l.period_key}`, {
      id: l.id,
      actual_value: Number(l.actual_value || 0),
      is_done: Boolean(l.is_done),
      notes: l.notes || null,
      completed_at: l.completed_at || null,
    })
  }

  const cadenceSummary: Record<TrackerCadence, { total: number; done: number; periodKey: string }> = {
    daily: { total: 0, done: 0, periodKey: currentKeys.daily },
    weekly: { total: 0, done: 0, periodKey: currentKeys.weekly },
    monthly: { total: 0, done: 0, periodKey: currentKeys.monthly },
    yearly: { total: 0, done: 0, periodKey: currentKeys.yearly },
  }

  for (const tpl of templates) {
    const pk = currentKeys[tpl.cadence]
    const log = logByTplAndPeriod.get(`${tpl.id}::${pk}`)
    cadenceSummary[tpl.cadence].total += 1
    if (log?.is_done) cadenceSummary[tpl.cadence].done += 1
  }

  const items: WorkTrackerItem[] = templates
    .filter((t) => t.cadence === cadence)
    .map((t) => {
      const log = logByTplAndPeriod.get(`${t.id}::${periodKey}`)
      return {
        ...t,
        log_id: log?.id || null,
        period_key: periodKey,
        actual_value: log?.actual_value ?? 0,
        is_done: log?.is_done ?? false,
        notes: log?.notes ?? null,
        completed_at: log?.completed_at ?? null,
      }
    })

  // Aggregate daily completion count per date in active calendar month
  const dailyTotalTpl = cadenceSummary.daily.total
  const dailyDoneByDate: Record<string, { done: number; total: number }> = {}
  for (const l of monthDailyLogsRes.data || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.period_key)) continue
    if (!dailyDoneByDate[l.period_key]) {
      dailyDoneByDate[l.period_key] = { done: 0, total: dailyTotalTpl }
    }
    if (l.is_done) dailyDoneByDate[l.period_key].done += 1
  }

  const monthEvents: CalendarEventItem[] = (calMonthRes.data || []).map((ev) => ({
    ...ev,
    is_done: Boolean(ev.is_done),
  }))

  const todayEvents: CalendarEventItem[] = (calDayRes.data || []).map((ev) => ({
    ...ev,
    is_done: Boolean(ev.is_done),
  }))

  const allTargets2027: DmMonthlyTarget[] = (dmRes.data || []).map((t) => ({
    ...t,
    target_omzet_total: Number(t.target_omzet_total || 0),
    target_omzet_ads_only: Number(t.target_omzet_ads_only || 0),
    budget_ads_total: Number(t.budget_ads_total || 0),
    budget_shopee_ads: Number(t.budget_shopee_ads || 0),
    budget_tiktok_ads: Number(t.budget_tiktok_ads || 0),
    budget_meta_ads: Number(t.budget_meta_ads || 0),
    budget_sample_affiliate: Number(t.budget_sample_affiliate || 0),
    target_video_count: Number(t.target_video_count || 0),
    actual_video_count: Number(t.actual_video_count || 0),
    target_live_hours: Number(t.target_live_hours || 0),
    actual_live_hours: Number(t.actual_live_hours || 0),
    target_ig_posts: Number(t.target_ig_posts || 0),
    actual_ig_posts: Number(t.actual_ig_posts || 0),
    target_affiliates_active: Number(t.target_affiliates_active || 0),
    actual_affiliates_active: Number(t.actual_affiliates_active || 0),
  }))

  const monthlyTarget =
    allTargets2027.find((t) => t.period_ym === activeMonthYm) ||
    allTargets2027.find((t) => t.period_ym === '2027-01') ||
    null

  const monthAdsLogs: DailyAdsLog[] = (adsLogsRes.data || []).map((a) => ({
    ...a,
    spend_amount: Number(a.spend_amount || 0),
    ad_revenue: Number(a.ad_revenue || 0),
    total_channel_revenue: Number(a.total_channel_revenue || 0),
    ctr_pct: a.ctr_pct != null ? Number(a.ctr_pct) : null,
  }))

  return {
    cadence,
    periodKey,
    calendarMonthYm: activeMonthYm,
    items,
    cadenceSummary,
    monthEvents,
    todayEvents,
    monthlyTarget,
    allTargets2027,
    dailyDoneByDate,
    monthAdsLogs,
  }
}

const upsertLogSchema = z.object({
  template_id: z.string().uuid(),
  period_key: z.string().min(4),
  actual_value: z.number().nonnegative(),
  is_done: z.boolean(),
  notes: z.string().nullable().optional(),
})

export async function upsertWorkTrackerLogAction(
  input: z.infer<typeof upsertLogSchema>
): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = upsertLogSchema.parse(input)
  const db = getErpDb()

  const { error } = await db.from('work_tracker_logs').upsert(
    {
      template_id: parsed.template_id,
      period_key: parsed.period_key,
      actual_value: parsed.actual_value,
      is_done: parsed.is_done,
      notes: parsed.notes !== undefined ? parsed.notes?.trim() || null : undefined,
      completed_at: parsed.is_done ? new Date().toISOString() : null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'template_id,period_key' }
  )
  if (error) wrapDbError(error, 'Gagal menyimpan progres tugas')
}

const createTemplateSchema = z.object({
  cadence: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  category: z.enum([
    'ads',
    'konten',
    'live',
    'affiliate',
    'website_crm',
    'operasional',
    'keuangan_produksi',
  ]),
  title: z.string().min(2),
  guide: z.string().nullable().optional(),
  pic_role: z.string().min(1).default('Tim DM'),
  target_value: z.number().positive().default(1),
  unit: z.string().min(1).default('tugas'),
  priority: z.enum(['critical', 'high', 'normal']).default('normal'),
})

export async function createWorkTrackerTemplateAction(
  input: z.infer<typeof createTemplateSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = createTemplateSchema.parse(input)
  const db = getErpDb()

  const { data, error } = await db
    .from('work_tracker_templates')
    .insert({
      cadence: parsed.cadence,
      category: parsed.category,
      title: parsed.title.trim(),
      guide: parsed.guide?.trim() || null,
      pic_role: parsed.pic_role.trim(),
      target_value: parsed.target_value,
      unit: parsed.unit.trim(),
      priority: parsed.priority,
      sort_order: 200,
      is_active: true,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) wrapDbError(error, 'Gagal menambahkan tugas baru')
  return data
}

export async function archiveWorkTrackerTemplateAction(templateId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('work_tracker_templates')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', templateId)
  if (error) wrapDbError(error, 'Gagal mengarsipkan tugas')
}

const updateTemplateSchema = createTemplateSchema.extend({
  id: z.string().uuid(),
})

export async function updateWorkTrackerTemplateAction(
  input: z.infer<typeof updateTemplateSchema>
): Promise<void> {
  await requireAdmin()
  const parsed = updateTemplateSchema.parse(input)
  const db = getErpDb()
  const { error } = await db
    .from('work_tracker_templates')
    .update({
      cadence: parsed.cadence,
      category: parsed.category,
      title: parsed.title.trim(),
      guide: parsed.guide?.trim() || null,
      pic_role: parsed.pic_role.trim(),
      target_value: parsed.target_value,
      unit: parsed.unit.trim(),
      priority: parsed.priority,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (error) wrapDbError(error, 'Gagal memperbarui tugas rutin')
}

// ============================================================================
// CALENDAR EVENT CRUD (Photoshoot, Upload Produk, Lebaran, Bazar, dll)
// ============================================================================

const createCalendarEventSchema = z.object({
  event_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  title: z.string().min(2),
  category: z.enum([
    'photoshoot',
    'product_launch',
    'campaign_lebaran',
    'produksi',
    'event_bazar',
    'konten_live',
    'keuangan',
    'lainnya',
  ]),
  pic_role: z.string().min(1).default('Owner + Tim DM'),
  notes: z.string().nullable().optional(),
})

export async function createCalendarEventAction(
  input: z.infer<typeof createCalendarEventSchema>
): Promise<{ id: string }> {
  const { user } = await requireAdmin()
  const parsed = createCalendarEventSchema.parse(input)
  const db = getErpDb()

  const { data, error } = await db
    .from('calendar_events')
    .insert({
      event_date: parsed.event_date,
      end_date: parsed.end_date || null,
      title: parsed.title.trim(),
      category: parsed.category,
      pic_role: parsed.pic_role.trim(),
      notes: parsed.notes?.trim() || null,
      is_done: false,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) wrapDbError(error, 'Gagal menambahkan jadwal ke kalender')
  return data
}

export async function toggleCalendarEventDoneAction(
  eventId: string,
  isDone: boolean
): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('calendar_events')
    .update({
      is_done: isDone,
      completed_at: isDone ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', eventId)
  if (error) wrapDbError(error, 'Gagal memperbarui status jadwal')
}

export async function deleteCalendarEventAction(eventId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db.from('calendar_events').delete().eq('id', eventId)
  if (error) wrapDbError(error, 'Gagal menghapus jadwal')
}

const updateCalendarEventSchema = createCalendarEventSchema.extend({
  id: z.string().uuid(),
})

export async function updateCalendarEventAction(
  input: z.infer<typeof updateCalendarEventSchema>
): Promise<void> {
  await requireAdmin()
  const parsed = updateCalendarEventSchema.parse(input)
  const db = getErpDb()
  const { error } = await db
    .from('calendar_events')
    .update({
      event_date: parsed.event_date,
      end_date: parsed.end_date || null,
      title: parsed.title.trim(),
      category: parsed.category,
      pic_role: parsed.pic_role.trim(),
      notes: parsed.notes?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', parsed.id)
  if (error) wrapDbError(error, 'Gagal memperbarui jadwal kalender')
}

// ============================================================================
// DAILY / WEEKLY / MONTHLY ADS TARGET & PERFORMANCE LOG ACTIONS
// ============================================================================

const upsertDailyAdsLogSchema = z.object({
  log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  channel: z.enum(['shopee_ads', 'tiktok_gmv', 'meta_cpas', 'meta_web']),
  spend_amount: z.number().nonnegative(),
  ad_revenue: z.number().nonnegative(),
  total_channel_revenue: z.number().nonnegative().default(0),
  ctr_pct: z.number().min(0).max(100).nullable().optional(),
  notes: z.string().nullable().optional(),
})

export async function upsertDailyAdsLogAction(
  input: z.infer<typeof upsertDailyAdsLogSchema>
): Promise<void> {
  const { user } = await requireAdmin()
  const parsed = upsertDailyAdsLogSchema.parse(input)
  const db = getErpDb()

  const { error } = await db.from('daily_ads_logs').upsert(
    {
      log_date: parsed.log_date,
      period_ym: parsed.log_date.slice(0, 7),
      channel: parsed.channel,
      spend_amount: Math.round(parsed.spend_amount),
      ad_revenue: Math.round(parsed.ad_revenue),
      total_channel_revenue: Math.round(parsed.total_channel_revenue),
      ctr_pct: parsed.ctr_pct ?? null,
      notes: parsed.notes?.trim() || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'log_date,channel' }
  )
  if (error) wrapDbError(error, 'Gagal menyimpan log iklan harian')
}

export async function deleteDailyAdsLogAction(id: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db.from('daily_ads_logs').delete().eq('id', id)
  if (error) wrapDbError(error, 'Gagal menghapus log iklan')
}

export async function syncMonthAdsLogsToPnlAction(
  periodYm: string
): Promise<{ shopee: number; tiktok: number; metaCpas: number; metaWeb: number }> {
  const { user } = await requireAdmin()
  const db = getErpDb()

  const { data: rows, error } = await db
    .from('daily_ads_logs')
    .select('channel, spend_amount')
    .eq('period_ym', periodYm)
  if (error) wrapDbError(error, 'Gagal membaca log iklan bulanan')

  let shopee = 0
  let tiktok = 0
  let metaCpas = 0
  let metaWeb = 0
  for (const r of rows || []) {
    const amt = Number(r.spend_amount || 0)
    if (r.channel === 'shopee_ads') shopee += amt
    else if (r.channel === 'tiktok_gmv') tiktok += amt
    else if (r.channel === 'meta_cpas') metaCpas += amt
    else if (r.channel === 'meta_web') metaWeb += amt
  }

  const { data: existing } = await db
    .from('monthly_ads_opex')
    .select('*')
    .eq('period_ym', periodYm)
    .maybeSingle()

  const { error: uErr } = await db.from('monthly_ads_opex').upsert(
    {
      period_ym: periodYm,
      shopee_ads: shopee > 0 ? shopee : Number(existing?.shopee_ads || 0),
      tiktok_gmv_ads: tiktok > 0 ? tiktok : Number(existing?.tiktok_gmv_ads || 0),
      meta_ads_cpas: metaCpas > 0 ? metaCpas : Number(existing?.meta_ads_cpas || 0),
      meta_ads_regular: metaWeb > 0 ? metaWeb : Number(existing?.meta_ads_regular || 0),
      kol_external_ads: Number(existing?.kol_external_ads || 0),
      sample_affiliate_cost: Number(existing?.sample_affiliate_cost || 0),
      salaries_bonus: Number(existing?.salaries_bonus || 0),
      asset_capex: Number(existing?.asset_capex || 0),
      utilities_internet: Number(existing?.utilities_internet || 0),
      packaging_extra: Number(existing?.packaging_extra || 0),
      content_software: Number(existing?.content_software || 0),
      event_transport: Number(existing?.event_transport || 0),
      tax_other: Number(existing?.tax_other || 0),
      shrinkage_override: Number(existing?.shrinkage_override || 0),
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'period_ym' }
  )
  if (uErr) wrapDbError(uErr, 'Gagal sinkronisasi spend iklan ke P&L')

  return { shopee, tiktok, metaCpas, metaWeb }
}
