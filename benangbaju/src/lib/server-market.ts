import { cookies } from 'next/headers'
import type { Market } from '@/shared/stores/marketStore'

/**
 * Reads the active storefront market ('ID' | 'MY') from the `bb_market` cookie on the server.
 * Note: Because `cacheComponents: true` is enabled in next.config.ts, any Server Component calling
 * this helper must be wrapped inside a `<Suspense>` boundary.
 */
export async function getServerMarket(): Promise<Market> {
  const cookieStore = await cookies()
  const raw = cookieStore.get('bb_market')?.value?.toUpperCase()
  return raw === 'MY' ? 'MY' : 'ID'
}
