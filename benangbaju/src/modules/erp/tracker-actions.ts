'use server'

import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import { getErpDb, wrapErpDbError } from './server-db'
import {
  type CalendarEventItem,
  type TrackerCadence,
  type WorkTrackerItem,
  type WorkTrackerTemplate,
} from './tracker-utils'
import type { DmMonthlyTarget } from './types'
import type { DailyAdsLog } from './ads-utils'

export interface TrackerBoardData {
  calendarMonthYm: string
  periodKeys: Record<TrackerCadence, string>
  itemsByCadence: Record<TrackerCadence, WorkTrackerItem[]>
  cadenceSummary: Record<TrackerCadence, { total: number; done: number; periodKey: string }>
  monthEvents: CalendarEventItem[]
  monthlyTarget: DmMonthlyTarget | null
  allTargets2027: DmMonthlyTarget[]
  dailyDoneByDate: Record<string, { done: number; total: number }>
  monthAdsLogs: DailyAdsLog[]
}

export async function getWorkTrackerBoardAction(params: {
  dailyKey: string
  weeklyKey: string
  monthlyKey: string
  yearlyKey: string
  calendarMonthYm: string
}): Promise<TrackerBoardData> {
  await requireAdmin()
  const db = getErpDb()

  const activeMonthYm = params.calendarMonthYm || '2027-01'
  const [yStr, mStr] = activeMonthYm.split('-')
  const calYear = Number(yStr) || 2027
  const calMonth = Number(mStr) || 1
  const monthStart = `${calYear}-${String(calMonth).padStart(2, '0')}-01`
  const lastDay = new Date(calYear, calMonth, 0).getDate()
  const monthEnd = `${calYear}-${String(calMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

  const periodKeys: Record<TrackerCadence, string> = {
    daily: params.dailyKey,
    weekly: params.weeklyKey,
    monthly: params.monthlyKey,
    yearly: params.yearlyKey,
  }

  const uniqueKeys = Array.from(new Set(Object.values(periodKeys)))
  const dailyInSameMonth = periodKeys.daily.startsWith(activeMonthYm)

  const [tplRes, logRes, monthDailyLogsRes, calMonthRes, calExtraDayRes, dmRes, adsLogsRes] =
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
      dailyInSameMonth
        ? Promise.resolve({ data: [], error: null })
        : db
            .from('calendar_events')
            .select('*')
            .eq('event_date', periodKeys.daily)
            .order('created_at', { ascending: true }),
      db.from('dm_monthly_targets').select('*').order('period_ym', { ascending: true }),
      db
        .from('daily_ads_logs')
        .select('*')
        .eq('period_ym', activeMonthYm)
        .order('log_date', { ascending: false }),
    ])

  if (tplRes.error) wrapErpDbError(tplRes.error, 'Gagal memuat daftar tugas tracker')
  if (logRes.error) wrapErpDbError(logRes.error, 'Gagal memuat log progres tracker')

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
    daily: { total: 0, done: 0, periodKey: periodKeys.daily },
    weekly: { total: 0, done: 0, periodKey: periodKeys.weekly },
    monthly: { total: 0, done: 0, periodKey: periodKeys.monthly },
    yearly: { total: 0, done: 0, periodKey: periodKeys.yearly },
  }

  const itemsByCadence: Record<TrackerCadence, WorkTrackerItem[]> = {
    daily: [],
    weekly: [],
    monthly: [],
    yearly: [],
  }

  for (const tpl of templates) {
    const pk = periodKeys[tpl.cadence]
    const log = logByTplAndPeriod.get(`${tpl.id}::${pk}`)
    cadenceSummary[tpl.cadence].total += 1
    if (log?.is_done) cadenceSummary[tpl.cadence].done += 1
    itemsByCadence[tpl.cadence].push({
      ...tpl,
      log_id: log?.id || null,
      period_key: pk,
      actual_value: log?.actual_value ?? 0,
      is_done: log?.is_done ?? false,
      notes: log?.notes ?? null,
      completed_at: log?.completed_at ?? null,
    })
  }

  const dailyTotalTpl = cadenceSummary.daily.total
  const dailyDoneByDate: Record<string, { done: number; total: number }> = {}
  for (const l of monthDailyLogsRes.data || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(l.period_key)) continue
    if (!dailyDoneByDate[l.period_key]) {
      dailyDoneByDate[l.period_key] = { done: 0, total: dailyTotalTpl }
    }
    if (l.is_done) dailyDoneByDate[l.period_key].done += 1
  }

  // Merge monthEvents + any extra day events (deduplicated by id)
  const eventMap = new Map<string, CalendarEventItem>()
  for (const ev of [...(calMonthRes.data || []), ...(calExtraDayRes.data || [])]) {
    eventMap.set(ev.id, { ...ev, is_done: Boolean(ev.is_done) })
  }
  const monthEvents = Array.from(eventMap.values()).sort((a, b) =>
    a.event_date.localeCompare(b.event_date)
  )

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
    calendarMonthYm: activeMonthYm,
    periodKeys,
    itemsByCadence,
    cadenceSummary,
    monthEvents,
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
  if (error) wrapErpDbError(error, 'Gagal menyimpan progres tugas')

  // Auto-sync monthly DM routine steppers into dm_monthly_targets (/admin/laba-rugi Tab 3)!
  if (/^\d{4}-\d{2}$/.test(parsed.period_key)) {
    const { data: tpl } = await db
      .from('work_tracker_templates')
      .select('code')
      .eq('id', parsed.template_id)
      .maybeSingle()
    const code = tpl?.code
    if (code === 'M-KONTEN-VID' || code === 'M-LIVE-HOURS' || code === 'M-AFF-LIVE') {
      const col =
        code === 'M-KONTEN-VID'
          ? 'actual_video_count'
          : code === 'M-LIVE-HOURS'
            ? 'actual_live_hours'
            : 'actual_affiliates_active'
      await db
        .from('dm_monthly_targets')
        .update({
          [col]: Math.round(parsed.actual_value),
          updated_at: new Date().toISOString(),
        })
        .eq('period_ym', parsed.period_key)
    }
  }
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
  if (error) wrapErpDbError(error, 'Gagal menambahkan tugas baru')
  return data
}

export async function archiveWorkTrackerTemplateAction(templateId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db
    .from('work_tracker_templates')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', templateId)
  if (error) wrapErpDbError(error, 'Gagal mengarsipkan tugas')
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
  if (error) wrapErpDbError(error, 'Gagal memperbarui tugas rutin')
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
  if (error) wrapErpDbError(error, 'Gagal menambahkan jadwal ke kalender')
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
  if (error) wrapErpDbError(error, 'Gagal memperbarui status jadwal')
}

export async function deleteCalendarEventAction(eventId: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db.from('calendar_events').delete().eq('id', eventId)
  if (error) wrapErpDbError(error, 'Gagal menghapus jadwal')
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
  if (error) wrapErpDbError(error, 'Gagal memperbarui jadwal kalender')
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
  if (error) wrapErpDbError(error, 'Gagal menyimpan log iklan harian')
}

export async function deleteDailyAdsLogAction(id: string): Promise<void> {
  await requireAdmin()
  const db = getErpDb()
  const { error } = await db.from('daily_ads_logs').delete().eq('id', id)
  if (error) wrapErpDbError(error, 'Gagal menghapus log iklan')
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
  if (error) wrapErpDbError(error, 'Gagal membaca log iklan bulanan')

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
  if (uErr) wrapErpDbError(uErr, 'Gagal sinkronisasi spend iklan ke P&L')

  return { shopee, tiktok, metaCpas, metaWeb }
}
