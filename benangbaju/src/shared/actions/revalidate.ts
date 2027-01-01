'use server'

import { revalidateTag } from 'next/cache'
import { requireAdmin } from '@/lib/auth-guard'

export async function revalidateCacheTag(tag: string, profile?: string): Promise<void> {
  await requireAdmin()
  const defaultProfile =
    tag === 'flash-sales' || tag === 'catalog'
      ? 'minutes'
      : tag === 'homepage-data' ||
          tag === 'banners' ||
          tag === 'settings' ||
          tag === 'cms-pages' ||
          tag.startsWith('cms-page-')
        ? 'hours'
        : 'weeks'
  revalidateTag(tag, profile || defaultProfile)
}
