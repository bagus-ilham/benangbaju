'use client'

import React, { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}): React.JSX.Element {
  useEffect(() => {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        context: 'GlobalErrorBoundary',
        digest: error.digest || null,
        message: error.message || 'Unhandled root layout error',
      })
    )
  }, [error])

  return (
    <html lang="id">
      <body className="min-h-screen bg-[#FAF8F5] text-[#2D2640] font-sans flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-neutral-200 rounded-2xl p-8 text-center shadow-sm space-y-5">
          <p className="text-[11px] uppercase tracking-[0.2em] font-semibold text-neutral-500">
            Benangbaju
          </p>
          <h1 className="text-xl font-semibold tracking-tight">
            Terjadi Kesalahan Sistem / System Error
          </h1>
          <p className="text-xs text-neutral-600 leading-relaxed">
            Halaman tidak dapat dimuat sementara waktu. Silakan coba muat ulang atau kembali ke
            beranda.
          </p>
          {error.digest && (
            <p className="text-[11px] font-mono text-neutral-500 bg-neutral-50 border border-neutral-200 rounded-lg px-3 py-2 select-all">
              Error ID: {error.digest}
            </p>
          )}
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="px-5 py-2.5 rounded-xl bg-[#2D2640] text-[#FAF8F5] text-xs font-semibold uppercase tracking-wider hover:opacity-90 transition cursor-pointer"
            >
              Coba Lagi / Retry
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="px-5 py-2.5 rounded-xl border border-neutral-300 text-[#2D2640] text-xs font-semibold uppercase tracking-wider hover:bg-neutral-50 transition"
            >
              Beranda / Home
            </a>
          </div>
        </div>
      </body>
    </html>
  )
}
