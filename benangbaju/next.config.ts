import type { NextConfig } from 'next'

const isProduction = process.env.NODE_ENV === 'production'

let supabaseHostname: string | null = null
let supabaseOrigin: string | null = null
if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  try {
    const parsed = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
    supabaseHostname = parsed.hostname
    supabaseOrigin = parsed.origin
  } catch {
    supabaseHostname = null
    supabaseOrigin = null
  }
}

const remotePatterns: import('next/dist/shared/lib/image-config').RemotePattern[] = [
  {
    protocol: 'https',
    hostname: '*.supabase.co',
    pathname: '/storage/v1/object/public/**',
  },
]

if (supabaseHostname && !supabaseHostname.endsWith('.supabase.co')) {
  remotePatterns.unshift({
    protocol: 'https',
    hostname: supabaseHostname,
    pathname: '/storage/v1/object/public/**',
  })
}

if (!isProduction) {
  remotePatterns.unshift({
    protocol: 'http',
    hostname: '127.0.0.1',
    port: '54321',
    pathname: '/storage/v1/object/public/**',
  })
}

// Tambahkan domain Cloudflare Worker untuk Cache Gambar
remotePatterns.push({
  protocol: 'https',
  hostname: 'cdn.benangbaju.com',
  pathname: '/**',
})
remotePatterns.push({
  protocol: 'https',
  hostname: 'benangbaju-cdn.bagusilham74.workers.dev',
  pathname: '/**',
})

const scriptSrcDirectives = [
  "'self'",
  "'unsafe-inline'",
  ...(isProduction ? [] : ["'unsafe-eval'"]),
  'https://sandbox.doku.com',
  'https://doku.com',
  'https://jokul.doku.com',
  'https://staging.doku.com',
  'https://static.cloudflareinsights.com',
  'https://vercel.live',
  'https://vercel.com',
  'https://accounts.google.com/gsi/client',
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
].join(' ')

const imgSrcDirectives = [
  "'self'",
  'data:',
  'blob:',
  ...(supabaseOrigin ? [supabaseOrigin] : []),
  'https://*.supabase.co',
  'https://cdn.benangbaju.com',
  'https://benangbaju-cdn.bagusilham74.workers.dev',
  'https://lh3.googleusercontent.com',
  'https://sandbox.doku.com',
  'https://doku.com',
  'https://jokul.doku.com',
  'https://staging.doku.com',
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
].join(' ')

const connectSrcDirectives = [
  "'self'",
  'https://*.supabase.co',
  'wss://*.supabase.co',
  ...(supabaseOrigin ? [supabaseOrigin] : []),
  'https://sandbox.doku.com',
  'https://doku.com',
  'https://jokul.doku.com',
  'https://staging.doku.com',
  'https://static.cloudflareinsights.com',
  'https://vercel.live',
  'https://vercel.com',
  'https://accounts.google.com/gsi/',
  'https://www.googletagmanager.com',
  'https://www.google-analytics.com',
  'https://region1.google-analytics.com',
].join(' ')

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
    remotePatterns,
    qualities: [60, 75],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin-allow-popups',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'cross-origin',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'X-API-Version',
            value: '1.0',
          },
          {
            key: 'Content-Security-Policy',
            value: `default-src 'self'; script-src ${scriptSrcDirectives}; style-src 'self' 'unsafe-inline' https://sandbox.doku.com https://doku.com https://jokul.doku.com https://staging.doku.com https://accounts.google.com/gsi/style; img-src ${imgSrcDirectives}; connect-src ${connectSrcDirectives}; frame-src 'self' https://sandbox.doku.com https://doku.com https://jokul.doku.com https://staging.doku.com https://vercel.live https://vercel.com https://accounts.google.com/gsi/;`
              .replace(/\s+/g, ' ')
              .trim(),
          },
        ],
      },
    ]
  },
  cacheComponents: true,
}

export default nextConfig
