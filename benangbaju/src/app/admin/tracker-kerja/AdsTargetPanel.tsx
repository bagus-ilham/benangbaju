'use client'

import React, { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { Pagination } from '@/shared/components/Pagination'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import {
  useUpsertDailyAdsLog,
  useDeleteDailyAdsLog,
  useSyncMonthAdsLogsToPnl,
} from '@/modules/erp/tracker-hooks'
import {
  ACTIVE_ADS_CHANNEL_KEYS,
  ADS_CHANNEL_RULES,
  buildAdsTargetPlan,
  evaluateRoasStatus,
  getMonthWeekBucket,
  type AdsChannelKey,
  type DailyAdsLog,
} from '@/modules/erp/ads-utils'
import { formatPeriodLabel, shiftPeriodKey } from '@/modules/erp/tracker-utils'
import { formatIdr, getTodayWib } from '@/modules/erp/utils'
import type { DmMonthlyTarget } from '@/modules/erp/types'

interface AdsTargetPanelProps {
  monthYm: string
  onChangeMonthYm: (nextYm: string) => void
  monthlyTarget: DmMonthlyTarget | null
  monthAdsLogs: DailyAdsLog[]
}

type Horizon = 'daily' | 'weekly' | 'monthly'

export function AdsTargetPanel({
  monthYm,
  onChangeMonthYm,
  monthlyTarget,
  monthAdsLogs,
}: AdsTargetPanelProps): React.JSX.Element {
  const upsertLog = useUpsertDailyAdsLog()
  const deleteLog = useDeleteDailyAdsLog()
  const syncToPnl = useSyncMonthAdsLogsToPnl()

  const [horizon, setHorizon] = useState<Horizon>('daily')

  // Quick daily ads log form
  const [logDate, setLogDate] = useState<string>(() => {
    const today = getTodayWib()
    return today.startsWith(monthYm) ? today : `${monthYm}-01`
  })
  const [channel, setChannel] = useState<AdsChannelKey>('shopee_ads')
  const [spend, setSpend] = useState('')
  const [adRevenue, setAdRevenue] = useState('')
  const [totalChannelRev, setTotalChannelRev] = useState('')
  const [ctrPct, setCtrPct] = useState('')
  const [notes, setNotes] = useState('')
  const [filterLogChannel, setFilterLogChannel] = useState<'all' | AdsChannelKey>('all')
  const [isEditingLog, setIsEditingLog] = useState(false)

  const filteredAdsLogs = useMemo(() => {
    if (filterLogChannel === 'all') return monthAdsLogs
    return monthAdsLogs.filter((l) => l.channel === filterLogChannel)
  }, [monthAdsLogs, filterLogChannel])

  const logsPagination = useClientPagination(filteredAdsLogs, { initialPageSize: 15 })

  const handleLoadLogForEdit = (l: DailyAdsLog) => {
    setLogDate(l.log_date)
    setChannel(l.channel)
    setSpend(String(l.spend_amount))
    setAdRevenue(String(l.ad_revenue))
    setTotalChannelRev(l.total_channel_revenue ? String(l.total_channel_revenue) : '')
    setCtrPct(l.ctr_pct != null ? String(l.ctr_pct) : '')
    setNotes(l.notes || '')
    setIsEditingLog(true)
    toast('Data log dimuat ke form kiri — silakan ubah & simpan', { icon: '✏️' })
  }

  const plan = useMemo(
    () => (monthlyTarget ? buildAdsTargetPlan(monthlyTarget) : null),
    [monthlyTarget]
  )

  // Roll up actuals per channel for the active month
  const actualByChannel = useMemo(() => {
    const map: Record<AdsChannelKey, { spend: number; adRev: number; totalRev: number; days: number }> = {
      shopee_ads: { spend: 0, adRev: 0, totalRev: 0, days: 0 },
      tiktok_gmv: { spend: 0, adRev: 0, totalRev: 0, days: 0 },
      meta_cpas: { spend: 0, adRev: 0, totalRev: 0, days: 0 },
      meta_web: { spend: 0, adRev: 0, totalRev: 0, days: 0 },
    }
    for (const l of monthAdsLogs) {
      if (!map[l.channel]) continue
      map[l.channel].spend += l.spend_amount
      map[l.channel].adRev += l.ad_revenue
      map[l.channel].totalRev += l.total_channel_revenue
      map[l.channel].days += 1
    }
    return map
  }, [monthAdsLogs])

  // Roll up actuals into W1..W4 buckets
  const weeklyActuals = useMemo(() => {
    const weeks: Record<1 | 2 | 3 | 4, { spend: number; adRev: number; label: string }> = {
      1: { spend: 0, adRev: 0, label: 'W1 (Tgl 1–7)' },
      2: { spend: 0, adRev: 0, label: 'W2 (Tgl 8–14)' },
      3: { spend: 0, adRev: 0, label: 'W3 (Tgl 15–21)' },
      4: { spend: 0, adRev: 0, label: 'W4 (Tgl 22–Akhir)' },
    }
    for (const l of monthAdsLogs) {
      const w = getMonthWeekBucket(l.log_date)
      weeks[w].spend += l.spend_amount
      weeks[w].adRev += l.ad_revenue
    }
    return weeks
  }, [monthAdsLogs])

  const totalMonthSpend = Object.values(actualByChannel).reduce((a, c) => a + c.spend, 0)
  const totalMonthAdRev = Object.values(actualByChannel).reduce((a, c) => a + c.adRev, 0)
  const totalMonthRoas =
    totalMonthSpend > 0 ? Number((totalMonthAdRev / totalMonthSpend).toFixed(1)) : 0

  const handleSubmitLog = async (e: React.FormEvent) => {
    e.preventDefault()
    const sp = Math.max(0, Math.round(Number(spend) || 0))
    const ar = Math.max(0, Math.round(Number(adRevenue) || 0))
    if (sp <= 0 && ar <= 0) {
      toast.error('Isi Spend atau Omzet Dashboard Iklan')
      return
    }
    try {
      await upsertLog.mutateAsync({
        log_date: logDate,
        channel,
        spend_amount: sp,
        ad_revenue: ar,
        total_channel_revenue: Math.max(0, Math.round(Number(totalChannelRev) || 0)),
        ctr_pct: ctrPct ? Number(ctrPct) : null,
        notes: notes.trim() || null,
      })
      const ev = evaluateRoasStatus(channel, sp, ar)
      toast.success(
        `Log ${ADS_CHANNEL_RULES[channel].shortLabel} (${logDate}) tersimpan! ROAS: ${ev.roas}x — ${ev.label}`
      )
      setSpend('')
      setAdRevenue('')
      setTotalChannelRev('')
      setCtrPct('')
      setNotes('')
      setIsEditingLog(false)
      if (!logDate.startsWith(monthYm)) {
        onChangeMonthYm(logDate.slice(0, 7))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyimpan log iklan')
    }
  }

  const handleSyncToPnl = async () => {
    if (totalMonthSpend <= 0) {
      toast.error('Belum ada data spend iklan di bulan ini untuk disinkronkan')
      return
    }
    try {
      const res = await syncToPnl.mutateAsync(monthYm)
      toast.success(
        `Spend ${monthYm} tersinkron ke P&L! SH: ${formatIdr(res.shopee)} • TT: ${formatIdr(res.tiktok)} • Meta: ${formatIdr(res.metaCpas + res.metaWeb)}`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal sinkron ke P&L')
    }
  }

  if (!plan || !monthlyTarget) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-xs text-neutral-500">
        Target bulanan DM belum tersedia untuk periode ini.
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* HEADER + MONTH NAV + HORIZON SWITCHER */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-4 md:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-brand-blue-text">
              Target &amp; Kontrol Iklan Tim DM
            </span>
            <h3 className="text-base md:text-lg font-heading font-bold text-brand-plum">
              {formatPeriodLabel('monthly', monthYm)} — {monthlyTarget.phase_label}
            </h3>
            <p className="text-xs text-neutral-500">
              Pecahan otomatis target <strong>Harian</strong>, <strong>Mingguan (W1–W4)</strong>, &amp;{' '}
              <strong>Bulanan</strong> per channel lengkap dengan batas merah BEP ROAS.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onChangeMonthYm(shiftPeriodKey('monthly', monthYm, -1))}
            >
              ← Bln Sblm
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onChangeMonthYm('2027-01')}>
              Jan 2027
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onChangeMonthYm(shiftPeriodKey('monthly', monthYm, 1))}
            >
              Bln Lanjut →
            </Button>
          </div>
        </div>

        {/* 3 Horizon Summary Cards (Harian | Mingguan | Bulanan) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(
            [
              {
                id: 'daily' as const,
                title: `Target HARIAN (÷${plan.daysInMonth} hr)`,
                budget: plan.totalDailyBudget,
                adRev: plan.totalDailyAdRevTarget,
                storeRev: plan.totalDailyStoreRevTarget,
              },
              {
                id: 'weekly' as const,
                title: 'Target MINGGUAN (W1–W4)',
                budget: plan.totalWeeklyBudget,
                adRev: plan.totalWeeklyAdRevTarget,
                storeRev: plan.totalWeeklyStoreRevTarget,
              },
              {
                id: 'monthly' as const,
                title: 'Target BULANAN (Full)',
                budget: plan.totalMonthlyBudget,
                adRev: plan.totalMonthlyAdRevTarget,
                storeRev: plan.totalMonthlyStoreRevTarget,
              },
            ]
          ).map((card) => {
            const active = horizon === card.id
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => setHorizon(card.id)}
                className={`text-left rounded-2xl p-4 border transition-all cursor-pointer space-y-1.5 ${
                  active
                    ? 'bg-gradient-to-br from-brand-gold/75 via-brand-cream to-brand-blue-soft/65 border-brand-gold-stroke shadow-xs'
                    : 'bg-neutral-50 border-neutral-200 hover:bg-brand-cream/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-brand-plum">
                    {card.title}
                  </span>
                  {active && (
                    <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white text-brand-blue-text border border-brand-blue-stroke">
                      Aktif
                    </span>
                  )}
                </div>
                <p className="text-base font-heading font-bold text-brand-plum">
                  Budget: {formatIdr(card.budget)}
                </p>
                <p className="text-[11px] text-neutral-600">
                  Target Dashboard Iklan: <strong className="text-brand-plum">{formatIdr(card.adRev)}</strong> ({plan.adDashboardTargetRoas}x)
                </p>
                <p className="text-[11px] text-neutral-500">
                  Target Total Toko: <strong>{formatIdr(card.storeRev)}</strong> (Blended {plan.blendedTargetRoas}x)
                </p>
              </button>
            )
          })}
        </div>

        {/* Per-Channel Breakdown Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="py-2.5 pr-3 sticky left-0 bg-white z-10">Channel Iklan</th>
                <th className="py-2.5 pr-3 text-right">
                  Budget {horizon === 'daily' ? 'Harian' : horizon === 'weekly' ? 'Mingguan' : 'Bulanan'}
                </th>
                <th className="py-2.5 pr-3 text-right">Target Omzet Iklan</th>
                <th className="py-2.5 pr-3 text-center">Target / BEP ROAS</th>
                <th className="py-2.5 pr-3 text-right">Aktual Spend (Bln)</th>
                <th className="py-2.5 pr-3 text-right">Aktual Omzet (Bln)</th>
                <th className="py-2.5 text-right">ROAS &amp; Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {plan.channels.map((ch) => {
                const budgetVal =
                  horizon === 'daily'
                    ? ch.dailyBudget
                    : horizon === 'weekly'
                      ? ch.weeklyBudget
                      : ch.monthlyBudget
                const revTargetVal =
                  horizon === 'daily'
                    ? ch.dailyAdRevTarget
                    : horizon === 'weekly'
                      ? ch.weeklyAdRevTarget
                      : ch.monthlyAdRevTarget
                const act = actualByChannel[ch.channel]
                const evalRes = evaluateRoasStatus(ch.channel, act.spend, act.adRev)
                const statusClass =
                  evalRes.status === 'scale'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : evalRes.status === 'watch'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : evalRes.status === 'cut'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-neutral-100 text-neutral-500 border-neutral-200'

                return (
                  <tr
                    key={ch.channel}
                    className={ch.rule.postponed ? 'opacity-60 bg-neutral-50/70' : 'hover:bg-neutral-50 group'}
                  >
                    <td className="py-3 pr-3 sticky left-0 bg-white group-hover:bg-neutral-50 z-10">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${ch.rule.badgeClass}`}
                        >
                          {ch.rule.shortLabel}
                        </span>
                        {ch.rule.postponed && (
                          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-neutral-200 text-neutral-600">
                            Postponed
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500 mt-0.5">{ch.rule.label}</p>
                    </td>
                    <td className="py-3 pr-3 text-right font-bold text-brand-plum whitespace-nowrap">
                      {ch.rule.postponed ? 'Rp0 (Ditunda)' : formatIdr(budgetVal)}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-brand-blue-text whitespace-nowrap">
                      {ch.rule.postponed ? '-' : formatIdr(revTargetVal)}
                    </td>
                    <td className="py-3 pr-3 text-center whitespace-nowrap">
                      {ch.rule.postponed ? (
                        <span className="text-neutral-400">Postponed</span>
                      ) : (
                        <>
                          <span className="font-bold text-emerald-700">{ch.rule.targetRoas}x</span>
                          <span className="text-neutral-400 mx-1">/</span>
                          <span className="font-semibold text-red-600">BEP {ch.rule.bepRoas}x</span>
                        </>
                      )}
                    </td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">{formatIdr(act.spend)}</td>
                    <td className="py-3 pr-3 text-right whitespace-nowrap">{formatIdr(act.adRev)}</td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${statusClass}`}>
                        {ch.rule.postponed
                          ? 'Postponed'
                          : evalRes.status === 'nodata'
                            ? 'Belum Input'
                            : `${evalRes.roas}x • ${evalRes.label}`}
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* W1 - W4 Weekly Release Guardrail Cards */}
        <div className="pt-2 border-t border-neutral-100 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-blue-text">
              Kontrol Rilis Mingguan (W1–W4) — Scale W3–W4 HANYA jika ROAS W1–W2 lolos target!
            </p>
            <Button
              size="sm"
              variant="secondary"
              isLoading={syncToPnl.isPending}
              onClick={handleSyncToPnl}
            >
              Sinkron Spend Bulan Ini ke P&amp;L ({formatIdr(totalMonthSpend)})
            </Button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {([1, 2, 3, 4] as const).map((w) => {
              const wk = weeklyActuals[w]
              const spendPct =
                plan.totalWeeklyBudget > 0
                  ? Math.min(100, Math.round((wk.spend / plan.totalWeeklyBudget) * 100))
                  : 0
              const wkRoas = wk.spend > 0 ? Number((wk.adRev / wk.spend).toFixed(1)) : 0
              return (
                <div key={w} className="rounded-xl border border-neutral-200 bg-brand-cream/50 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-brand-plum">{wk.label}</span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        wkRoas >= plan.adDashboardTargetRoas
                          ? 'bg-emerald-100 text-emerald-800'
                          : wkRoas > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-neutral-100 text-neutral-500'
                      }`}
                    >
                      {wkRoas > 0 ? `ROAS ${wkRoas}x` : '-'}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-600">
                    Spend: <strong className="text-brand-plum">{formatIdr(wk.spend)}</strong> /{' '}
                    {formatIdr(plan.totalWeeklyBudget)}
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-neutral-200 overflow-hidden">
                    <div className="h-full bg-brand-blue-text" style={{ width: `${spendPct}%` }} />
                  </div>
                  <p className="text-[10px] text-neutral-500">
                    Omzet Iklan: <strong>{formatIdr(wk.adRev)}</strong> / {formatIdr(plan.totalWeeklyAdRevTarget)}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* INPUT LOG IKLAN HARIAN + RIWAYAT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
              Input Log Iklan Harian (Tim DM)
            </h3>
            <p className="text-xs text-neutral-500">
              Catat spend &amp; omzet dashboard iklan tiap malam — otomatis cek BEP ROAS &amp; rekap W1–W4!
            </p>
          </div>
          <form onSubmit={handleSubmitLog} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Tanggal</label>
                <input
                  type="date"
                  required
                  value={logDate}
                  onChange={(e) => setLogDate(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Channel Iklan</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as AdsChannelKey)}
                  className="w-full rounded-xl border border-neutral-300 px-2.5 py-2 text-xs bg-white"
                >
                  {ACTIVE_ADS_CHANNEL_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {ADS_CHANNEL_RULES[k].shortLabel} (Target {ADS_CHANNEL_RULES[k].targetRoas}x)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Spend Iklan (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={spend}
                  onChange={(e) => setSpend(e.target.value)}
                  placeholder="cth: 80000"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Omzet Dashboard Iklan (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={adRevenue}
                  onChange={(e) => setAdRevenue(e.target.value)}
                  placeholder="cth: 680000"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                  Omzet Total Channel (Opsional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={totalChannelRev}
                  onChange={(e) => setTotalChannelRev(e.target.value)}
                  placeholder="cth: 1100000"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">CTR % (Opsional)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  value={ctrPct}
                  onChange={(e) => setCtrPct(e.target.value)}
                  placeholder="cth: 2.8"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            {/* Live ROAS Preview */}
            {Number(spend) > 0 && (
              <div className="rounded-xl bg-brand-cream border border-brand-gold-stroke p-3 text-xs flex items-center justify-between">
                <span>Preview ROAS:</span>
                <strong className="text-brand-plum">
                  {evaluateRoasStatus(channel, Number(spend) || 0, Number(adRevenue) || 0).roas}x —{' '}
                  {evaluateRoasStatus(channel, Number(spend) || 0, Number(adRevenue) || 0).label}
                </strong>
              </div>
            )}

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan optimasi (cth: ganti thumbnail SKU Pleats)"
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-xs"
            />

            <Button type="submit" variant="cta" className="w-full" isLoading={upsertLog.isPending}>
              {isEditingLog ? 'Perbarui Log Iklan Harian' : 'Simpan Log Iklan Harian'}
            </Button>
            {isEditingLog && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  setIsEditingLog(false)
                  setSpend('')
                  setAdRevenue('')
                  setTotalChannelRev('')
                  setCtrPct('')
                  setNotes('')
                }}
              >
                Batal Edit
              </Button>
            )}
          </form>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
                Riwayat Log Iklan {formatPeriodLabel('monthly', monthYm)} ({filteredAdsLogs.length})
              </h3>
              <span className="text-xs font-semibold text-brand-blue-text">
                Total Bulan Ini: {formatIdr(totalMonthSpend)} → {formatIdr(totalMonthAdRev)} (ROAS {totalMonthRoas}x)
              </span>
            </div>
            <select
              value={filterLogChannel}
              onChange={(e) => {
                setFilterLogChannel(e.target.value as 'all' | AdsChannelKey)
                logsPagination.setPage(1)
              }}
              className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Semua Channel</option>
              {ACTIVE_ADS_CHANNEL_KEYS.map((k) => (
                <option key={k} value={k}>
                  {ADS_CHANNEL_RULES[k].shortLabel}
                </option>
              ))}
            </select>
          </div>

          {filteredAdsLogs.length === 0 ? (
            <p className="text-xs text-neutral-500 py-10 text-center">
              Belum ada log iklan harian untuk filter ini. Tim DM bisa mulai input di form sebelah kiri setiap malam!
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {logsPagination.paginatedItems.map((l) => {
                  const rule = ADS_CHANNEL_RULES[l.channel]
                  const ev = evaluateRoasStatus(l.channel, l.spend_amount, l.ad_revenue)
                  const badge =
                    ev.status === 'scale'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : ev.status === 'watch'
                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                        : 'bg-red-50 text-red-700 border-red-200'
                  return (
                    <div
                      key={l.id}
                      className="rounded-xl border border-neutral-200 p-3 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-brand-plum">{l.log_date}</span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${rule.badgeClass}`}>
                            {rule.shortLabel}
                          </span>
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge}`}>
                            ROAS {ev.roas}x
                          </span>
                          {l.ctr_pct != null && (
                            <span className="text-[10px] text-neutral-500">CTR {l.ctr_pct}%</span>
                          )}
                        </div>
                        <p className="text-[11px] text-neutral-600">
                          Spend <strong>{formatIdr(l.spend_amount)}</strong> → Omzet Iklan{' '}
                          <strong className="text-emerald-700">{formatIdr(l.ad_revenue)}</strong>
                          {l.notes ? ` • ${l.notes}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 self-end sm:self-center">
                        <button
                          type="button"
                          onClick={() => handleLoadLogForEdit(l)}
                          className="p-1.5 rounded-lg border border-neutral-200 text-neutral-500 hover:text-brand-plum cursor-pointer"
                          title="Edit log iklan"
                        >
                          <HandDrawnIcon name="edit" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('Hapus log iklan ini?')) deleteLog.mutate(l.id)
                          }}
                          className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 cursor-pointer"
                          title="Hapus log iklan"
                        >
                          <HandDrawnIcon name="trash" size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>

              <Pagination
                currentPage={logsPagination.page}
                totalPages={logsPagination.totalPages}
                onPageChange={logsPagination.setPage}
                totalItems={logsPagination.totalItems}
                itemsPerPage={logsPagination.pageSize}
              />
            </>
          )}
        </section>
      </div>
    </div>
  )
}
