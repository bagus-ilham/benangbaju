'use client'

import React, { useMemo } from 'react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts'
import { formatIdr } from '@/modules/erp/utils'
import type { ConsolidatedMonthlyPnl, YearlyPnlSummary } from '@/modules/erp/types'

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

export function formatYm(ym: string): string {
  const [y, m] = ym.split('-')
  const idx = Number(m) - 1
  return `${MONTH_NAMES[idx] || m} ${y?.slice(-2) || ''}`
}

interface PnlOverviewTabProps {
  monthlyRows: ConsolidatedMonthlyPnl[]
  filteredMonthlyRows: ConsolidatedMonthlyPnl[]
  yearlySummaries: YearlyPnlSummary[]
  selectedYear: 'all' | '2027' | '2026' | '2025'
  onSelectYear: (yr: 'all' | '2027' | '2026' | '2025') => void
}

export function PnlOverviewTab({
  monthlyRows,
  filteredMonthlyRows,
  yearlySummaries,
  selectedYear,
  onSelectYear,
}: PnlOverviewTabProps): React.JSX.Element {
  const chartData = useMemo(() => {
    return MONTH_NAMES.map((label, idx) => {
      const m = idx + 1
      const mStr = String(m).padStart(2, '0')
      const r25 = monthlyRows.find((r) => r.period_ym === `2025-${mStr}`)
      const r26 = monthlyRows.find((r) => r.period_ym === `2026-${mStr}`)
      const r27 = monthlyRows.find((r) => r.period_ym === `2027-${mStr}`)
      return {
        bulan: label,
        omzet2025: Math.round((r25?.gross_revenue || 0) / 1000000),
        omzet2026: Math.round((r26?.gross_revenue || 0) / 1000000),
        omzet2027: Math.round((r27?.gross_revenue || 0) / 1000000),
      }
    })
  }, [monthlyRows])

  return (
    <div className="space-y-6">
      {/* 3-YEAR EXECUTIVE CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {yearlySummaries.map((ys) => {
          const is2027 = ys.year === 2027
          const profitPos = ys.real_net_profit >= 0
          return (
            <div
              key={ys.year}
              className={`rounded-2xl p-5 border shadow-xs space-y-3 ${
                is2027
                  ? 'bg-gradient-to-br from-brand-gold/70 via-brand-cream to-brand-blue-soft/75 text-brand-plum border-brand-gold-stroke'
                  : 'bg-white text-brand-plum border-neutral-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-[10px] font-bold uppercase tracking-widest px-2.5 py-0.5 rounded-full ${
                    is2027
                      ? 'bg-white/85 border border-brand-plum/15 text-brand-plum'
                      : 'bg-brand-cream text-brand-plum'
                  }`}
                >
                  {is2027 ? '2027 (LIVE + TARGET RP1,18 M)' : `AUDIT ${ys.year}`}
                </span>
                <span className="text-[11px] text-neutral-600">
                  {ys.qty_sold.toLocaleString('id-ID')} pcs
                </span>
              </div>

              <div>
                <p className="text-[11px] text-neutral-600">Omzet Kotor</p>
                <p className="text-xl font-heading font-bold">{formatIdr(ys.gross_revenue)}</p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px] pt-2 border-t border-brand-plum/10">
                <div>
                  <span className="text-neutral-500 block">Take Rate MP</span>
                  <strong>{ys.take_rate_pct}%</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block">Blended ROAS</span>
                  <strong>{ys.blended_roas}x</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block">Total Iklan</span>
                  <strong>{formatIdr(ys.total_ads)}</strong>
                </div>
                <div>
                  <span className="text-neutral-500 block">Laba Bersih Riil</span>
                  <strong className={profitPos ? 'text-emerald-700' : 'text-red-600'}>
                    {formatIdr(ys.real_net_profit)}
                  </strong>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 3-YEAR REVENUE COMPARISON CHART */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
        <div>
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Grafik Tren Omzet Bulanan: 2025 vs 2026 vs 2027 (dalam Juta Rp)
          </h3>
          <p className="text-xs text-neutral-500">
            Puncak historis Ramadan/Lebaran ada di bulan Maret (~Rp195–200 jt). Data 2027 otomatis menggabungkan Order Web + Penjualan Offline + Upload Shopee/TikTok.
          </p>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
              <XAxis dataKey="bulan" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} unit="jt" />
              <Tooltip formatter={(val) => [`Rp${Number(val)} jt`, '']} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="omzet2025" name="2025" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="omzet2026" name="2026" fill="#E8DCAA" radius={[4, 4, 0, 0]} />
              <Bar dataKey="omzet2027" name="2027 (Live)" fill="#567A83" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* MONTHLY P&L TABLE */}
      <section className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-heading uppercase tracking-wider font-semibold text-brand-plum">
            Rincian Laba Rugi Bulanan
          </h3>
          <div className="flex gap-1.5">
            {(['2027', '2026', '2025', 'all'] as const).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => onSelectYear(yr)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                  selectedYear === yr
                    ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke'
                    : 'bg-neutral-50 text-neutral-600 border-neutral-200'
                }`}
              >
                {yr === 'all' ? 'Semua (36 Bln)' : yr}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 text-[10px] uppercase tracking-wider text-neutral-500">
                <th className="py-2.5 pr-3 sticky left-0 bg-white z-10">Bulan</th>
                <th className="py-2.5 pr-3 text-right">Qty</th>
                <th className="py-2.5 pr-3 text-right">Omzet Kotor</th>
                <th className="py-2.5 pr-3 text-right">Take Rate</th>
                <th className="py-2.5 pr-3 text-right">Dana Cair</th>
                <th className="py-2.5 pr-3 text-right">HPP</th>
                <th className="py-2.5 pr-3 text-right">Iklan (ROAS)</th>
                <th className="py-2.5 pr-3 text-right">Opex</th>
                <th className="py-2.5 pr-3 text-right">Retur/Hilang</th>
                <th className="py-2.5 text-right">Laba Bersih Riil</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredMonthlyRows.map((r) => (
                <tr key={r.period_ym} className="hover:bg-neutral-50 group">
                  <td className="py-2.5 pr-3 font-semibold text-brand-plum whitespace-nowrap sticky left-0 bg-white group-hover:bg-neutral-50 z-10">
                    {formatYm(r.period_ym)}
                  </td>
                  <td className="py-2.5 pr-3 text-right text-neutral-600">{r.qty_sold}</td>
                  <td className="py-2.5 pr-3 text-right font-medium">{formatIdr(r.gross_revenue)}</td>
                  <td className="py-2.5 pr-3 text-right text-amber-700">{r.take_rate_pct}%</td>
                  <td className="py-2.5 pr-3 text-right">{formatIdr(r.net_payout)}</td>
                  <td className="py-2.5 pr-3 text-right text-neutral-600">{formatIdr(r.hpp_total)}</td>
                  <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                    {formatIdr(r.total_ads)}{' '}
                    <span className="text-[10px] text-neutral-400">({r.blended_roas}x)</span>
                  </td>
                  <td className="py-2.5 pr-3 text-right text-neutral-600">{formatIdr(r.total_opex)}</td>
                  <td className="py-2.5 pr-3 text-right text-red-500">
                    {r.shrinkage_loss > 0 ? `-${formatIdr(r.shrinkage_loss)}` : 'Rp0'}
                  </td>
                  <td
                    className={`py-2.5 text-right font-bold whitespace-nowrap ${
                      r.real_net_profit >= 0 ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {formatIdr(r.real_net_profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
