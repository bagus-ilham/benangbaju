import { describe, it, expect } from 'vitest'
import { buildAdsTargetPlan, evaluateRoasStatus, getMonthWeekBucket } from '../ads-utils'
import type { DmMonthlyTarget } from '../types'

const JAN_2027_TARGET: DmMonthlyTarget = {
  id: 't1',
  period_ym: '2027-01',
  phase_label: 'Pra-Ramadan Warm-up & Naik Harga',
  target_omzet_total: 55000000,
  target_omzet_ads_only: 36750000,
  budget_ads_total: 4500000,
  budget_shopee_ads: 2250000,
  budget_tiktok_ads: 1260000,
  budget_meta_ads: 990000,
  budget_sample_affiliate: 500000,
  target_video_count: 30,
  actual_video_count: 0,
  target_live_hours: 100,
  actual_live_hours: 0,
  target_ig_posts: 20,
  actual_ig_posts: 0,
  target_affiliates_active: 15,
  actual_affiliates_active: 0,
  notes: null,
}

describe('DM Ads Target Breakdown Utilities', () => {
  it('breaks down Jan 2027 monthly DM targets into Weekly and Daily channel plans', () => {
    const plan = buildAdsTargetPlan(JAN_2027_TARGET)
    expect(plan.daysInMonth).toBe(31)
    expect(plan.totalMonthlyBudget).toBe(4500000)
    expect(plan.totalWeeklyBudget).toBe(1125000)
    expect(plan.totalDailyBudget).toBe(Math.round(4500000 / 31))

    const shopee = plan.channels.find((c) => c.channel === 'shopee_ads')!
    expect(shopee.monthlyBudget).toBe(2250000)
    expect(shopee.weeklyBudget).toBe(562500)
    expect(shopee.monthlyAdRevTarget).toBe(18000000)
    expect(shopee.monthlyBepRev).toBe(11250000)

    // Meta Website Ads is postponed -> 100% of Meta budget goes to Meta CPAS
    const metaCpas = plan.channels.find((c) => c.channel === 'meta_cpas')!
    const metaWeb = plan.channels.find((c) => c.channel === 'meta_web')!
    expect(metaCpas.monthlyBudget).toBe(990000)
    expect(metaWeb.monthlyBudget).toBe(0)
    expect(metaWeb.rule.postponed).toBe(true)
  })

  it('evaluates ROAS status against Target ROAS and BEP ROAS correctly', () => {
    expect(evaluateRoasStatus('shopee_ads', 100000, 900000).status).toBe('scale')
    expect(evaluateRoasStatus('shopee_ads', 100000, 600000).status).toBe('watch')
    expect(evaluateRoasStatus('shopee_ads', 100000, 400000).status).toBe('cut')
    expect(evaluateRoasStatus('tiktok_gmv', 100000, 800000).status).toBe('cut') // BEP is 8.2x
    expect(evaluateRoasStatus('meta_web', 100000, 500000).status).toBe('scale') // Target is 4.5x
  })

  it('maps day of month to W1-W4 release buckets', () => {
    expect(getMonthWeekBucket('2027-01-01')).toBe(1)
    expect(getMonthWeekBucket('2027-01-07')).toBe(1)
    expect(getMonthWeekBucket('2027-01-14')).toBe(2)
    expect(getMonthWeekBucket('2027-01-21')).toBe(3)
    expect(getMonthWeekBucket('2027-01-31')).toBe(4)
  })
})
