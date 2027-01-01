'use server'

import { collectionService } from './collection.service'
import { requireAdmin } from '@/lib/auth-guard'
import { revalidateStorefrontCache } from '@/lib/cache-revalidation'

// Public Actions
export async function getActiveCollectionsAction(page = 1, limit = 20) {
  return collectionService.getActiveCollections(page, limit)
}

export async function getCollectionBySlugAction(slug: string) {
  return collectionService.getCollectionBySlug(slug)
}

// Admin Actions
export async function getAdminCollectionsAction(page = 1, limit = 100) {
  await requireAdmin()
  return collectionService.adminGetCollections(page, limit)
}

export async function createAdminCollectionAction(
  collectionData: {
    name: string
    slug: string
    description: string | null
    image_url: string | null
    sort_order: number
    is_active: boolean
    starts_at: string | null
    ends_at: string | null
  },
  productIds: string[]
) {
  await requireAdmin()
  const res = await collectionService.adminCreateCollection(collectionData, productIds)
  if (res.success) {
    revalidateStorefrontCache(
      ['collections', 'products', 'homepage-data', `collection-${collectionData.slug}`],
      ['/', '/koleksi']
    )
  }
  return res
}

export async function updateAdminCollectionAction(
  collectionId: string,
  collectionData: {
    name: string
    slug: string
    description: string | null
    image_url: string | null
    sort_order: number
    is_active: boolean
    starts_at: string | null
    ends_at: string | null
  },
  productIds: string[]
) {
  await requireAdmin()
  const res = await collectionService.adminUpdateCollection(
    collectionId,
    collectionData,
    productIds
  )
  if (res.success) {
    revalidateStorefrontCache(
      ['collections', 'products', 'homepage-data', `collection-${collectionData.slug}`],
      ['/', '/koleksi', `/koleksi/${collectionData.slug}`]
    )
  }
  return res
}

export async function deleteAdminCollectionAction(collectionId: string) {
  await requireAdmin()
  const res = await collectionService.adminDeleteCollection(collectionId)
  if (res.success) {
    revalidateStorefrontCache(['collections', 'products', 'homepage-data'], ['/', '/koleksi'])
  }
  return res
}
