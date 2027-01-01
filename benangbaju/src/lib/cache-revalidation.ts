import { revalidatePath, revalidateTag } from 'next/cache'

function resolveTagProfile(tag: string): 'minutes' | 'hours' | 'weeks' {
  if (tag === 'flash-sales' || tag === 'catalog') {
    return 'minutes'
  }
  if (
    tag === 'homepage-data' ||
    tag === 'banners' ||
    tag === 'settings' ||
    tag === 'cms-pages' ||
    tag.startsWith('cms-page-')
  ) {
    return 'hours'
  }
  return 'weeks'
}

/**
 * Safely revalidates Next.js 16 `use cache` tags and optional route paths inside Server Actions.
 * Wrapped in try/catch so unit tests running outside Next.js request scope never throw.
 */
export function revalidateStorefrontCache(tags: string[], paths: string[] = []): void {
  try {
    const uniqueTags = Array.from(new Set(tags.filter(Boolean)))
    for (const tag of uniqueTags) {
      revalidateTag(tag, resolveTagProfile(tag))
    }
    const uniquePaths = Array.from(new Set(paths.filter(Boolean)))
    for (const p of uniquePaths) {
      revalidatePath(p)
    }
  } catch {
    // No-op outside Next.js request/action runtime (e.g. Vitest)
  }
}
