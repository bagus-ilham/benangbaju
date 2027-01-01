import { QueryClient } from '@tanstack/react-query'
import { revalidateCacheTag } from '@/shared/actions/revalidate'

export function invalidateAdminQueries(
  queryClient: QueryClient,
  domains: string[],
  tags: string[] = []
) {
  for (const domain of domains) {
    queryClient.invalidateQueries({ queryKey: ['admin', domain] })
  }
  if (tags.length > 0) {
    void Promise.allSettled(tags.map((tag) => revalidateCacheTag(tag)))
  }
}
