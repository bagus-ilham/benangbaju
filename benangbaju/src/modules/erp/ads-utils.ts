import type { DmMonthlyTarget } from './types'

export type AdsChannelKey = 'shopee_ads' | 'tiktok_gmv' | 'meta_cpas' | 'meta_web'

export interface DailyAdsLog {
  id: string
  log_date: string // YYYY-MM-DD
  period_ym: string // YYYY-MM
  channel: AdsChannelKey
  spend_amount: number
  ad_revenue: number
  total_channel_revenue: number
  ctr_pct: number | null
  notes: string | null
}

export interface AdsChannelRule {
  key: AdsChannelKey
  label: string
  shortLabel: string
  targetRoas: number
  bepRoas: number
  minCtrPct: number | null
  badgeClass: string
  postponed?: boolean
}

export const ADS_CHANNEL_RULES: Record<AdsChannelKey, AdsChannelRule> = {
  shopee_ads: {
    key: 'shopee_ads',
    label: 'Shopee Ads (Mesin Profit Utama)',
    shortLabel: 'Shopee Ads',
    targetRoas: 8.0,
    bepRoas: 5.0,
    minCtrPct: 2.5,
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  tiktok_gmv: {
    key: 'tiktok_gmv',
    label: 'TikTok GMV Max (SKU Margin >25%)',
    shortLabel: 'TikTok GMV Max',
    targetRoas: 10.0,
    bepRoas: 8.2,
    minCtrPct: 1.5,
    badgeClass: 'bg-neutral-100 text-neutral-800 border-neutral-300',
  },
  meta_cpas: {
    key: 'meta_cpas',
    label: 'Meta CPAS → Shopee (100% Porsi Meta)',
    shortLabel: 'Meta CPAS',
    targetRoas: 7.0,
    bepRoas: 5.0,
    minCtrPct: 1.5,
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  meta_web: {
    key: 'meta_web',
    label: 'Meta Ads → Website (Postponed Sementara)',
    shortLabel: 'Meta Website',
    targetRoas: 4.5,
    bepRoas: 2.5,
    minCtrPct: 1.5,
    badgeClass: 'bg-neutral-100 text-neutral-500 border-neutral-200',
    postponed: true,
  },
}

export const ACTIVE_ADS_CHANNEL_KEYS: AdsChannelKey[] = [
  'shopee_ads',
  'tiktok_gmv',
  'meta_cpas',
]

export const ADS_CHANNEL_KEYS: AdsChannelKey[] = [
  'shopee_ads',
  'tiktok_gmv',
  'meta_cpas',
  'meta_web',
]

export interface ChannelAdsTargetBreakdown {
  channel: AdsChannelKey
  rule: AdsChannelRule
  monthlyBudget: number
  weeklyBudget: number
  dailyBudget: number
  monthlyAdRevTarget: number
  weeklyAdRevTarget: number
  dailyAdRevTarget: number
  monthlyBepRev: number
}

export interface MonthlyAdsTargetPlan {
  periodYm: string
  daysInMonth: number
  totalMonthlyBudget: number
  totalWeeklyBudget: number
  totalDailyBudget: number
  totalMonthlyAdRevTarget: number
  totalWeeklyAdRevTarget: number
  totalDailyAdRevTarget: number
  totalMonthlyStoreRevTarget: number
  totalWeeklyStoreRevTarget: number
  totalDailyStoreRevTarget: number
  blendedTargetRoas: number
  adDashboardTargetRoas: number
  channels: ChannelAdsTargetBreakdown[]
}

/**
 * Computes exact Daily, Weekly (÷4), and Monthly Ads Budgets & Revenue Targets per channel
 * from a month's DmMonthlyTarget row (2027-01 .. 2027-12).
 */
export function buildAdsTargetPlan(target: DmMonthlyTarget): MonthlyAdsTargetPlan {
  const [yStr, mStr] = target.period_ym.split('-')
  const daysInMonth = new Date(Number(yStr) || 2027, Number(mStr) || 1, 0).getDate()

  const shopeeBudget = target.budget_shopee_ads
  const tiktokBudget = target.budget_tiktok_ads
  // Meta Website Ads postponed for now -> 100% of Meta Ads budget allocated to Meta CPAS -> Shopee
  const metaCpasBudget = target.budget_meta_ads
  const metaWebBudget = 0

  const budgetByChannel: Record<AdsChannelKey, number> = {
    shopee_ads: shopeeBudget,
    tiktok_gmv: tiktokBudget,
    meta_cpas: metaCpasBudget,
    meta_web: metaWebBudget,
  }

  const channels: ChannelAdsTargetBreakdown[] = ADS_CHANNEL_KEYS.map((key) => {
    const rule = ADS_CHANNEL_RULES[key]
    const monthlyBudget = budgetByChannel[key]
    const weeklyBudget = Math.round(monthlyBudget / 4)
    const dailyBudget = Math.round(monthlyBudget / daysInMonth)
    const monthlyAdRevTarget = Math.round(monthlyBudget * rule.targetRoas)
    const weeklyAdRevTarget = Math.round(monthlyAdRevTarget / 4)
    const dailyAdRevTarget = Math.round(monthlyAdRevTarget / daysInMonth)
    const monthlyBepRev = Math.round(monthlyBudget * rule.bepRoas)

    return {
      channel: key,
      rule,
      monthlyBudget,
      weeklyBudget,
      dailyBudget,
      monthlyAdRevTarget,
      weeklyAdRevTarget,
      dailyAdRevTarget,
      monthlyBepRev,
    }
  })

  const totalMonthlyBudget = target.budget_ads_total || channels.reduce((a, c) => a + c.monthlyBudget, 0)
  const totalMonthlyAdRevTarget = channels.reduce((a, c) => a + c.monthlyAdRevTarget, 0)
  const totalMonthlyStoreRevTarget = target.target_omzet_total

  return {
    periodYm: target.period_ym,
    daysInMonth,
    totalMonthlyBudget,
    totalWeeklyBudget: Math.round(totalMonthlyBudget / 4),
    totalDailyBudget: Math.round(totalMonthlyBudget / daysInMonth),
    totalMonthlyAdRevTarget,
    totalWeeklyAdRevTarget: Math.round(totalMonthlyAdRevTarget / 4),
    totalDailyAdRevTarget: Math.round(totalMonthlyAdRevTarget / daysInMonth),
    totalMonthlyStoreRevTarget,
    totalWeeklyStoreRevTarget: Math.round(totalMonthlyStoreRevTarget / 4),
    totalDailyStoreRevTarget: Math.round(totalMonthlyStoreRevTarget / daysInMonth),
    blendedTargetRoas:
      totalMonthlyBudget > 0 ? Number((totalMonthlyStoreRevTarget / totalMonthlyBudget).toFixed(1)) : 0,
    adDashboardTargetRoas:
      totalMonthlyBudget > 0 ? Number((totalMonthlyAdRevTarget / totalMonthlyBudget).toFixed(1)) : 0,
    channels,
  }
}

export type RoasHealthStatus = 'scale' | 'watch' | 'cut' | 'nodata'

export function evaluateRoasStatus(
  channel: AdsChannelKey,
  spend: number,
  adRevenue: number
): { roas: number; status: RoasHealthStatus; label: string } {
  if (spend <= 0) return { roas: 0, status: 'nodata', label: 'Belum Ada Spend' }
  const roas = Number((adRevenue / spend).toFixed(1))
  const rule = ADS_CHANNEL_RULES[channel]
  if (roas >= rule.targetRoas) {
    return { roas, status: 'scale', label: 'LOLOS TARGET (Scale!)' }
  }
  if (roas >= rule.bepRoas) {
    return { roas, status: 'watch', label: 'Di Atas BEP (Optimasi)' }
  }
  return { roas, status: 'cut', label: 'BONCOS (< BEP — Evaluasi/Cut!)' }
}

/**
 * Returns week bucket 1..4 inside a month (1-7 = W1, 8-14 = W2, 15-21 = W3, 22-end = W4).
 */
export function getMonthWeekBucket(dateStr: string): 1 | 2 | 3 | 4 {
  const day = Number(dateStr.slice(8, 10)) || 1
  if (day <= 7) return 1
  if (day <= 14) return 2
  if (day <= 21) return 3
  return 4
}
