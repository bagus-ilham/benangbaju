'use server'

import { settingsService } from './settings.service'
import { requireAdmin } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'
import type { SiteSetting } from './types'

export async function adminGetSettingsAction() {
  await requireAdmin()
  return settingsService.adminGetSettings()
}

export async function adminUpdateSettingsAction(settings: Record<string, string>) {
  await requireAdmin()
  const res = await settingsService.adminUpdateSettings(settings)
  if (res.success) {
    revalidateStorefrontCache(['settings', 'homepage-data'], ['/'])
  }
  return res
}

export async function adminUpsertSettingsAction(settings: SiteSetting[]) {
  await requireAdmin()
  const res = await settingsService.adminUpsertSettings(settings)
  if (res.success) {
    revalidateStorefrontCache(['settings', 'homepage-data'], ['/'])
  }
  return res
}

export async function getSiteSettingsAction() {
  return settingsService.getSiteSettings()
}

export async function getPaymentFeeConfigsAction() {
  return settingsService.getPaymentFeeConfigs()
}

export async function adminUpdatePaymentFeeConfigAction(
  id: string,
  updates: Partial<import('@/modules/orders/types').PaymentFeeConfig>
) {
  await requireAdmin()
  const res = await settingsService.adminUpdatePaymentFeeConfig(id, updates)
  if (res.success) {
    revalidateStorefrontCache(['settings'], ['/checkout'])
  }
  return res
}
