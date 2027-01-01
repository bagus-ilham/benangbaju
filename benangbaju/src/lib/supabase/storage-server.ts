import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { SupabaseClient } from '@supabase/supabase-js'
import { safeLogError } from '../logger'
import { CDN_BASE_URL } from '@/lib/constants'

const R2_BUCKET = process.env.R2_BUCKET_NAME || 'benangbaju-assets'

function getR2Client(): S3Client | null {
  if (!process.env.R2_ENDPOINT || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    return null
  }
  return new S3Client({
    region: 'auto',
    endpoint: process.env.R2_ENDPOINT,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  })
}

/**
 * Checks whether any remaining DB record still references `url` (e.g. after duplicating
 * a product, category, collection, banner, or flash sale). Prevents deleting shared live assets.
 */
async function isImageUrlStillReferenced(
  supabase: SupabaseClient,
  url: string,
  bucket: string
): Promise<boolean> {
  try {
    if (bucket === 'products') {
      const { count, error } = await supabase
        .from('product_images')
        .select('id', { count: 'exact', head: true })
        .eq('url', url)
      return !error && (count ?? 0) > 0
    }
    if (bucket === 'categories') {
      const { count, error } = await supabase
        .from('categories')
        .select('id', { count: 'exact', head: true })
        .eq('image_url', url)
      return !error && (count ?? 0) > 0
    }
    if (bucket === 'collections') {
      const { count, error } = await supabase
        .from('collections')
        .select('id', { count: 'exact', head: true })
        .eq('image_url', url)
      return !error && (count ?? 0) > 0
    }
    if (bucket === 'banners') {
      const [desktopRes, mobileRes] = await Promise.all([
        supabase
          .from('banners')
          .select('id', { count: 'exact', head: true })
          .eq('image_url', url),
        supabase
          .from('banners')
          .select('id', { count: 'exact', head: true })
          .eq('image_mobile_url', url),
      ])
      const total =
        (!desktopRes.error ? (desktopRes.count ?? 0) : 0) +
        (!mobileRes.error ? (mobileRes.count ?? 0) : 0)
      return total > 0
    }
    if (bucket === 'flash-sales') {
      const { count, error } = await supabase
        .from('flash_sales')
        .select('id', { count: 'exact', head: true })
        .eq('banner_url', url)
      return !error && (count ?? 0) > 0
    }
    return false
  } catch {
    return false
  }
}

/**
 * Server-side image deletion helper.
 * Skips deletion if another database record still references the same URL (e.g. duplicated items).
 * Deletes R2 CDN assets directly via S3 SDK and legacy Supabase Storage assets via Supabase client.
 */
export async function deleteImageByUrlServer(
  supabase: SupabaseClient,
  url: string,
  bucket: string = 'products'
): Promise<void> {
  try {
    if (!url) return

    if (await isImageUrlStillReferenced(supabase, url, bucket)) {
      return
    }

    if (url.startsWith(`${CDN_BASE_URL}/`)) {
      const key = url.slice(`${CDN_BASE_URL}/`.length)
      if (!key || key.includes('..') || key.startsWith('/') || key.includes('\\')) return

      const r2 = getR2Client()
      if (!r2) {
        safeLogError('R2 credentials missing for server-side delete', { key })
        return
      }

      await r2.send(
        new DeleteObjectCommand({
          Bucket: R2_BUCKET,
          Key: key,
        })
      )
    } else if (url.includes('supabase.co/storage')) {
      const cleanUrl = url.split('?')[0]
      const bucketMarker = `/${bucket}/`
      const markerIndex = cleanUrl.indexOf(bucketMarker)
      let filePath = ''
      if (markerIndex !== -1) {
        filePath = cleanUrl.substring(markerIndex + bucketMarker.length)
      } else {
        const urlParts = cleanUrl.split('/')
        filePath = urlParts[urlParts.length - 1]
      }
      const decodedFilePath = decodeURIComponent(filePath)
      if (!decodedFilePath) return

      const { error } = await supabase.storage.from(bucket).remove([decodedFilePath])
      if (error) {
        safeLogError(`Failed to delete image ${decodedFilePath} from ${bucket}:`, error.message)
      }
    }
  } catch (err) {
    safeLogError('Error in deleteImageByUrlServer:', err)
  }
}
