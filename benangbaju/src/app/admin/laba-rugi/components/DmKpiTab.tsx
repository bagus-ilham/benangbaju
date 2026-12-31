'use client'

import React, { useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { useUpdateDmMonthlyActuals } from '@/modules/erp/pnl-hooks'
import { formatIdr } from '@/modules/erp/utils'
import type { ConsolidatedMonthlyPnl, DmMonthlyTarget } from '@/modules/erp/types'
import { formatYm } from './PnlOverviewTab'

interface DmKpiTabProps {
  dmTargets: DmMonthlyTarget[]
  monthlyRows: ConsolidatedMonthlyPnl[]
}

export function DmKpiTab({ dmTargets, monthlyRows }: DmKpiTabProps): React.JSX.Element {
  const updateDmActuals = useUpdateDmMonthlyActuals()

  const [editingKpiYm, setEditingKpiYm] = useState<string | null>(null)
  const [kpiVideo, setKpiVideo] = useState('')
  const [kpiLive, setKpiLive] = useState('')
  const [kpiIg, setKpiIg] = useState('')
  const [kpiAff, setKpiAff] = useState('')
  const [kpiNotes, setKpiNotes] = useState('')

  const handleSaveKpi = async (ym: string) => {
    try {
      await updateDmActuals.mutateAsync({
        period_ym: ym,
        actual_video_count: Math.max(0, Math.round(Number(kpiVideo) || 0)),
        actual_live_hours: Math.max(0, Math.round(Number(kpiLive) || 0)),
        actual_ig_posts: Math.max(0, Math.round(Number(kpiIg) || 0)),
        actual_affiliates_active: Math.max(0, Math.round(Number(kpiAff) || 0)),
        notes: kpiNotes.trim() || null,
      })
      toast.success(`Pencapaian KPI DM ${ym} diperbarui`)
      setEditingKpiYm(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memperbarui KPI DM')
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-gradient-to-br from-brand-gold/65 via-brand-cream to-brand-blue-soft/75 border border-brand-gold-stroke text-brand-plum p-5 shadow-xs grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
          <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">
            Target Omzet 2027
          </p>
          <p className="text-lg font-heading font-bold">Rp1.180.000.000</p>
          <p className="text-[11px] text-neutral-600">Jan 27: Rp55 jt (Total) / Rp36,75 jt (Ads)</p>
        </div>
        <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
          <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">
            Budget Ads 2027
          </p>
          <p className="text-lg font-heading font-bold">Rp90.750.000</p>
          <p className="text-[11px] text-neutral-600">50% Shopee • 28% TikTok • 22% Meta CPAS</p>
        </div>
        <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
          <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">
            Target Video &amp; Live
          </p>
          <p className="text-lg font-heading font-bold">420 Vid / 1.380 Jam</p>
          <p className="text-[11px] text-neutral-600">Auto-sync dari Tracker Kerja Bulanan</p>
        </div>
        <div className="rounded-xl bg-white/80 border border-brand-plum/10 p-3">
          <p className="text-[10px] uppercase tracking-wider text-brand-blue-text font-semibold">
            Proyeksi Laba 2027
          </p>
          <p className="text-lg font-heading font-bold text-emerald-700">+Rp154.959.972</p>
          <p className="text-[11px] text-neutral-600">Rebound dari -Rp36,66 jt (2026)</p>
        </div>
      </div>

      <div className="space-y-3">
        {dmTargets.map((t) => {
          const actualRow = monthlyRows.find((r) => r.period_ym === t.period_ym)
          const actualOmzet = actualRow?.gross_revenue || 0
          const actualAds = actualRow?.total_ads || 0
          const omzetPct =
            t.target_omzet_total > 0
              ? Math.min(100, Math.round((actualOmzet / t.target_omzet_total) * 100))
              : 0
          const isEditing = editingKpiYm === t.period_ym

          return (
            <div
              key={t.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-brand-plum">{formatYm(t.period_ym)}</span>
                    <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-brand-cream text-brand-plum font-medium">
                      {t.phase_label}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Target Keseluruhan: <strong>{formatIdr(t.target_omzet_total)}</strong> • Khusus Dashboard Iklan:{' '}
                    <strong>{formatIdr(t.target_omzet_ads_only)}</strong> • Budget Ads:{' '}
                    <strong>{formatIdr(t.budget_ads_total)}</strong>
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    if (isEditing) {
                      setEditingKpiYm(null)
                    } else {
                      setEditingKpiYm(t.period_ym)
                      setKpiVideo(String(t.actual_video_count))
                      setKpiLive(String(t.actual_live_hours))
                      setKpiIg(String(t.actual_ig_posts))
                      setKpiAff(String(t.actual_affiliates_active))
                      setKpiNotes(t.notes || '')
                    }
                  }}
                >
                  {isEditing ? 'Tutup' : 'Update Aktual KPI'}
                </Button>
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-neutral-600">
                    Realisasi Omzet: <strong className="text-brand-plum">{formatIdr(actualOmzet)}</strong> ({omzetPct}%)
                  </span>
                  <span className="text-neutral-500">
                    Aktual Ads: {formatIdr(actualAds)} / {formatIdr(t.budget_ads_total)}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                  <div className="h-full bg-brand-blue-text transition-all" style={{ width: `${omzetPct}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  {
                    label: 'Video TikTok/Reels',
                    act: t.actual_video_count,
                    tgt: t.target_video_count,
                    unit: 'vid',
                  },
                  {
                    label: 'Jam Live',
                    act: t.actual_live_hours,
                    tgt: t.target_live_hours,
                    unit: 'jam',
                  },
                  {
                    label: 'Post IG Feed/Carousel',
                    act: t.actual_ig_posts,
                    tgt: t.target_ig_posts,
                    unit: 'post',
                  },
                  {
                    label: 'Affiliate Aktif',
                    act: t.actual_affiliates_active,
                    tgt: t.target_affiliates_active,
                    unit: 'org',
                  },
                ].map((k) => {
                  const pct = k.tgt > 0 ? Math.round((k.act / k.tgt) * 100) : 0
                  return (
                    <div key={k.label} className="rounded-xl bg-neutral-50 border border-neutral-100 p-2.5">
                      <p className="text-[10px] text-neutral-500">{k.label}</p>
                      <p className="font-bold text-brand-plum mt-0.5">
                        {k.act} / {k.tgt} {k.unit}{' '}
                        <span
                          className={`text-[10px] ${
                            pct >= 80
                              ? 'text-emerald-600'
                              : pct >= 40
                                ? 'text-amber-600'
                                : 'text-neutral-400'
                          }`}
                        >
                          ({pct}%)
                        </span>
                      </p>
                    </div>
                  )
                })}
              </div>

              {isEditing && (
                <div className="pt-3 border-t border-neutral-200 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-[10px] text-neutral-600">Aktual Video</label>
                      <input
                        type="number"
                        min={0}
                        value={kpiVideo}
                        onChange={(e) => setKpiVideo(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-neutral-600">Aktual Jam Live</label>
                      <input
                        type="number"
                        min={0}
                        value={kpiLive}
                        onChange={(e) => setKpiLive(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-neutral-600">Aktual Post IG</label>
                      <input
                        type="number"
                        min={0}
                        value={kpiIg}
                        onChange={(e) => setKpiIg(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-neutral-600">Affiliate Aktif</label>
                      <input
                        type="number"
                        min={0}
                        value={kpiAff}
                        onChange={(e) => setKpiAff(e.target.value)}
                        className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={kpiNotes}
                      onChange={(e) => setKpiNotes(e.target.value)}
                      placeholder="Catatan evaluasi tim DM bulan ini..."
                      className="flex-1 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs"
                    />
                    <Button
                      size="sm"
                      variant="cta"
                      isLoading={updateDmActuals.isPending}
                      onClick={() => handleSaveKpi(t.period_ym)}
                    >
                      Simpan KPI
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
