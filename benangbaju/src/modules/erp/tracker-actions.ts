'use server'

import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth-guard'
import {
  getPeriodKey,
  type TrackerCadence,
  type WorkTrackerItem,
  type WorkTrackerTemplate,
} from './tracker-utils'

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
      'Tabel Tracker Kerja belum ada di database. Jalankan migrasi Supabase (20261227204500_erp_work_tracker_routines.sql) terlebih dahulu.'
    )
  }
  throw new Error(error?.message || fallback)
}

export interface TrackerBoardData {
  cadence: TrackerCadence
  periodKey: string
  items: WorkTrackerItem[]
  cadenceSummary: Record<TrackerCadence, { total: number; done: number; periodKey: string }>
}

export async function getWorkTrackerBoardAction(
  cadence: TrackerCadence,
  periodKey: string
): Promise<TrackerBoardData> {
  await requireAdmin()
  const db = getErpDb()

  const now = new Date()
  const currentKeys: Record<TrackerCadence, string> = {
    daily: cadence === 'daily' ? periodKey : getPeriodKey('daily', now),
    weekly: cadence === 'weekly' ? periodKey : getPeriodKey('weekly', now),
    monthly: cadence === 'monthly' ? periodKey : getPeriodKey('monthly', now),
    yearly: cadence === 'yearly' ? periodKey : getPeriodKey('yearly', now),
  }

  const uniqueKeys = Array.from(new Set(Object.values(currentKeys)))

  const [tplRes, logRes] = await Promise.all([
    db
      .from('work_tracker_templates')
      .select('*')
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    db.from('work_tracker_logs').select('*').in('period_key', uniqueKeys),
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

  return {
    cadence,
    periodKey,
    items,
    cadenceSummary,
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
