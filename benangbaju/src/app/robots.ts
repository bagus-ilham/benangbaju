import { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/siteUrl'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/admin/',
        '/akun',
        '/akun/',
        '/pesanan',
        '/pesanan/',
        '/wishlist',
        '/cart',
        '/checkout',
        '/search',
        '/api',
        '/api/',
        '/api-docs',
        '/masuk',
        '/daftar',
        '/lupa-password',
        '/reset-password',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
