'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button, Input, Card, SmartImage as Image } from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'
import toast from 'react-hot-toast'

export default function ResetPasswordPage(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const router = useRouter()
  const supabase = createBrowserClient()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Ensure user has a valid session (arrived from recovery flow)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search)
      const hashParams = new URLSearchParams(window.location.hash.substring(1))
      const errorMsg = urlParams.get('error_description') || hashParams.get('error_description')

      if (errorMsg) {
        toast.error('Tautan reset kata sandi telah kadaluarsa atau tidak valid. Silakan minta tautan baru.')
        router.push('/lupa-password')
        return
      }
    }

    const checkSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (!session) {
        toast.error('Sesi tidak valid atau telah kadaluarsa. Silakan minta tautan baru.')
        router.push('/lupa-password')
      }
    }
    checkSession()
  }, [supabase, router])

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!password || !confirmPassword) {
      toast.error(isMY ? 'All fields are required.' : 'Semua kolom wajib diisi.')
      return
    }

    if (password !== confirmPassword) {
      toast.error(isMY ? 'Password confirmation does not match.' : 'Konfirmasi kata sandi tidak cocok.')
      return
    }

    if (password.length < 8) {
      toast.error(isMY ? 'Password must be at least 8 characters.' : 'Kata sandi harus minimal 8 karakter.')
      return
    }

    setIsLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: password,
      })

      if (error) throw error

      toast.success('Kata sandi Anda berhasil diperbarui! Silakan masuk kembali.')

      // Log out to clear recovery session and force login
      await supabase.auth.signOut()

      router.push('/masuk')
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Gagal memperbarui kata sandi. Silakan coba lagi.'
      toast.error(message)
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
            {isMY ? 'Reset Password' : 'Reset Kata Sandi'}
          </h2>
          <p className="text-[11px] md:text-xs text-neutral-600 font-sans">
            {isMY ? 'Enter your new password below.' : 'Masukkan kata sandi baru Anda di bawah ini.'}
          </p>
        </div>

        <form onSubmit={handleReset} className="space-y-4">
          <Input
            label={isMY ? "New Password" : "Kata Sandi Baru"}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isMY ? "Min. 8 characters" : "Minimal 8 karakter"}
            required
          />

          <Input
            label={isMY ? "Confirm New Password" : "Konfirmasi Kata Sandi Baru"}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder={isMY ? "Repeat new password" : "Ulangi kata sandi baru"}
            required
          />

          <Button type="submit" variant="cta" className="w-full mt-4" isLoading={isLoading}>
            {isMY ? 'Update Password' : 'Perbarui Kata Sandi'}
          </Button>
        </form>
      </Card>
    </motion.div>
  )
}
