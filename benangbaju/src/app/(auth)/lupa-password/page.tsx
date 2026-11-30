'use client'

import React, { useState } from 'react'
import { SmartLink as Link, SmartImage as Image } from '@/shared/components'
import { motion } from 'framer-motion'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button, Input, Card } from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'
import toast from 'react-hot-toast'

export default function ForgotPasswordPage(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const supabase = createBrowserClient()
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isSent, setIsSent] = useState(false)

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) {
      toast.error('Email wajib diisi.')
      return
    }

    setIsLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (error) throw error

      toast.success('Tautan reset kata sandi telah dikirim ke email Anda.')
      setIsSent(true)
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Gagal mengirim email reset. Silakan coba lagi.'
      toast.error(message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <motion.div
      className="w-full"
      initial={{ opacity: 0, y: 25 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
    >
      <Card variant="elevated" bordered={true} className="w-full max-w-md p-8 md:p-10 relative overflow-hidden">
        <div className="card-accent-bar" aria-hidden="true" />
        <div className="flex flex-col space-y-2 text-center mb-8 items-center">
          <div className="relative h-6 w-28 mb-1">
            <Image
              src="/image/svg/logo/logo-benangbaju.svg"
              alt="Benangbaju"
              fill
              className="object-contain"
              priority
            />
          </div>
          <h2 className="text-2xl md:text-[26px] font-serif font-medium tracking-tight text-brand-plum">
            {isMY ? 'Forgot Password' : 'Lupa Kata Sandi'}
          </h2>
          <p className="text-[11px] md:text-xs text-neutral-400 font-sans">
            {isMY ? 'Enter your registered email to receive a password reset link.' : 'Masukkan email yang terdaftar untuk menerima tautan reset kata sandi.'}
          </p>
        </div>

        {isSent ? (
          <div className="bg-brand-gold/45 border border-brand-gold-stroke/45 p-6 rounded-2xl text-center space-y-4">
            <p className="text-xs text-neutral-600 leading-relaxed font-sans">
              Kami telah mengirimkan instruksi pemulihan kata sandi ke{' '}
              <strong className="text-brand-plum">{email}</strong>. Silakan periksa kotak masuk
              atau spam email Anda.
            </p>
            <Link href="/masuk" className="w-full block">
              <Button variant="cta" className="w-full">
                Kembali ke Halaman Masuk
              </Button>
            </Link>
          </div>
        ) : (
          <form onSubmit={handleReset} className="space-y-6">
            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              required
            />

            <Button type="submit" variant="cta" className="w-full" isLoading={isLoading}>
              Kirim Tautan Reset
            </Button>
          </form>
        )}

        {/* Footer Link */}
        {!isSent && (
          <div className="text-center mt-8 pt-4 border-t border-neutral-100">
            <p className="text-xs text-neutral-600 font-sans">
              {isMY ? 'Back to ' : 'Kembali ke '}
              <Link href="/masuk" className="text-brand-plum font-semibold hover:underline">
                Halaman Masuk
              </Link>
            </p>
          </div>
        )}
      </Card>
    </motion.div>
  )
}
