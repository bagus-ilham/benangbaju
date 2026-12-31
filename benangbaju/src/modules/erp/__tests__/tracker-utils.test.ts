import { describe, it, expect } from 'vitest'
import {
  buildMonthCalendarGrid,
  getPeriodKey,
  shiftPeriodKey,
  formatPeriodLabel,
  computeTrackerProgress,
} from '../tracker-utils'

describe('Work Tracker Utilities', () => {
  it('generates canonical period keys for daily, weekly, monthly, and yearly', () => {
    const sample = new Date('2027-01-05T05:00:00.000Z') // Tue, 5 Jan 2027 12:00 WIB (ISO Week 01)
    expect(getPeriodKey('daily', sample)).toBe('2027-01-05')
    expect(getPeriodKey('weekly', sample)).toBe('2027-W01')
    expect(getPeriodKey('monthly', sample)).toBe('2027-01')
    expect(getPeriodKey('yearly', sample)).toBe('2027')
  })

  it('uses Asia/Jakarta WIB timezone so 00:00-07:00 WIB on Jan 1 2027 resolves to 2027-01-01', () => {
    // 2026-12-31 23:39 UTC === 2027-01-01 06:39 WIB
    const earlyJan1Wib = new Date('2026-12-31T23:39:00.000Z')
    expect(getPeriodKey('daily', earlyJan1Wib)).toBe('2027-01-01')
    expect(getPeriodKey('monthly', earlyJan1Wib)).toBe('2027-01')
    expect(getPeriodKey('yearly', earlyJan1Wib)).toBe('2027')
  })

  it('shifts period keys forward and backward cleanly across boundaries', () => {
    expect(shiftPeriodKey('daily', '2027-01-31', 1)).toBe('2027-02-01')
    expect(shiftPeriodKey('daily', '2027-01-01', -1)).toBe('2026-12-31')
    expect(shiftPeriodKey('weekly', '2027-W01', 1)).toBe('2027-W02')
    expect(shiftPeriodKey('monthly', '2026-12', 1)).toBe('2027-01')
    expect(shiftPeriodKey('yearly', '2027', -1)).toBe('2026')
  })

  it('formats readable Indonesian labels for each cadence', () => {
    expect(formatPeriodLabel('monthly', '2027-01')).toBe('Januari 2027')
    expect(formatPeriodLabel('yearly', '2027')).toBe('Tahun 2027')
    expect(formatPeriodLabel('daily', '2027-01-05')).toContain('5 Januari 2027')
    expect(formatPeriodLabel('weekly', '2027-W01')).toContain('Minggu 01')
  })

  it('computes overall and per-category completion progress accurately', () => {
    const summary = computeTrackerProgress([
      { is_done: true, actual_value: 1, target_value: 1, category: 'konten' },
      { is_done: false, actual_value: 0, target_value: 1, category: 'konten' },
      { is_done: true, actual_value: 1, target_value: 1, category: 'ads' },
      { is_done: true, actual_value: 2.5, target_value: 2.5, category: 'live' },
    ])

    expect(summary.total).toBe(4)
    expect(summary.doneCount).toBe(3)
    expect(summary.pct).toBe(75)
    expect(summary.byCategory.konten).toEqual({ total: 2, done: 1, pct: 50 })
    expect(summary.byCategory.ads).toEqual({ total: 1, done: 1, pct: 100 })
  })

  it('builds a Monday-first calendar grid containing all days of Jan 2027', () => {
    const grid = buildMonthCalendarGrid(2027, 1) // Jan 1 2027 is Friday -> offset 4
    expect(grid.length % 7).toBe(0)
    const inJan = grid.filter((c) => c.inCurrentMonth)
    expect(inJan.length).toBe(31)
    expect(inJan[0].dateStr).toBe('2027-01-01')
    expect(inJan[30].dateStr).toBe('2027-01-31')
  })
})
