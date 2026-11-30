'use client'

import React, { useState, useEffect, Suspense } from 'react'
import { SmartLink as Link, SmartImage as Image } from '@/shared/components'
import { useRouter, useSearchParams } from 'next/navigation'
import { motion } from 'framer-motion'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button, Input, Card, AuthLoading } from '@/shared/components'
import { useMarket } from '@/shared/stores/marketStore'
import { staggerContainer, fadeUpItem } from '@/lib/motion'
import toast from 'react-hot-toast'
import { GoogleOAuthProvider, GoogleLogin, CredentialResponse } from '@react-oauth/google'

function LoginContent({ hasGoogleAuth }: { hasGoogleAuth: boolean }) {
  const market = useMarket()
  const isMY = market === 'MY'
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createBrowserClient()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  // Redirect parameter
  let redirectPath = searchParams.get('redirect') || '/'
  if (!redirectPath.startsWith('/') || redirectPath.startsWith('//')) {
    redirectPath = '/'
  }

  // Detect OAuth error
  useEffect(() => {
    const errorParam = searchParams.get('error')
    if (errorParam === 'oauth_failed') {
      toast.error('Login dengan Google gagal. Coba lagi atau gunakan email.')
      // Clear error parameter from URL without page reload
      const url = new URL(window.location.href)
      url.searchParams.delete('error')
      window.history.replaceState({}, '', url.pathname + url.search)
    }
  }, [searchParams])

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email || !password) {
      toast.error('Email dan kata sandi wajib diisi.')
      return
    }

    setIsLoading(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) throw error

      if (data.user) {
        toast.success('Berhasil masuk!')
        window.location.href = redirectPath
      } else {
        setIsLoading(false)
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Email atau kata sandi salah.'
      toast.error(message)
      setIsLoading(false)
    }
  }

  const handleGoogleSuccess = async (credentialResponse: CredentialResponse) => {
    try {
      if (!credentialResponse.credential) {
        throw new Error('Token otentikasi Google tidak ditemukan.')
      }

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: credentialResponse.credential,
      })

      if (error) throw error

      if (data.user) {
        toast.success('Berhasil masuk dengan Google!')
        window.location.href = redirectPath
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Gagal memulai masuk dengan Google.'
      toast.error(message)
    }
  }

  const handleGoogleError = () => {
    toast.error('Otentikasi Google dibatalkan atau gagal.')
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
        <motion.div variants={staggerContainer} initial="hidden" animate="visible">
          <motion.div variants={fadeUpItem} className="flex flex-col space-y-2 text-center mb-8 items-center">
            {/* Brand identity */}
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
              {isMY ? 'Sign In' : 'Masuk Akun'}
            </h2>
            <p className="text-[11px] md:text-xs text-neutral-600 font-sans">
              {isMY ? 'Please enter your email and password to continue.' : 'Silakan masukkan email dan kata sandi Anda untuk melanjutkan.'}
            </p>
          </motion.div>

          <form onSubmit={handleEmailLogin} className="space-y-5">
            <motion.div variants={fadeUpItem}>
              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                required
                autoComplete="email"
              />
            </motion.div>

            <motion.div variants={fadeUpItem} className="flex flex-col space-y-1 font-sans">
              <div className="flex justify-between items-center">
                <label htmlFor="password" className="text-[10px] uppercase tracking-wider font-sans font-bold text-brand-plum">
                  {isMY ? 'Password' : 'Kata Sandi'}
                </label>
                <Link
                  href="/lupa-password"
                  className="text-[10px] uppercase tracking-wider font-sans font-bold text-neutral-600 hover:text-brand-plum transition-colors inline-block p-2 -m-2"
                >
                  {isMY ? 'Forgot password?' : 'Lupa sandi?'}
                </Link>
              </div>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                className="w-full"
                autoComplete="current-password"
              />
            </motion.div>

            <motion.div variants={fadeUpItem}>
              <Button type="submit" variant="cta" className="w-full mt-2 font-bold" isLoading={isLoading}>
                {isMY ? 'Sign In' : 'Masuk'}
              </Button>
            </motion.div>
          </form>

          {hasGoogleAuth && (
            <>
              {/* Divider */}
              <motion.div variants={fadeUpItem} className="relative my-8">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-neutral-200/80"></div>
                </div>
                <div className="relative flex justify-center text-[10px] uppercase tracking-widest font-sans font-bold">
                  <span className="bg-brand-card px-3 text-neutral-500">
                    {isMY ? 'Or sign in with' : 'Atau masuk dengan'}
                  </span>
                </div>
              </motion.div>

              {/* Google Sign In */}
              <motion.div variants={fadeUpItem} className="flex justify-center w-full">
                <GoogleLogin
                  onSuccess={handleGoogleSuccess}
                  onError={handleGoogleError}
                  theme="outline"
                  size="large"
                  text="signin_with"
                  shape="rectangular"
                />
              </motion.div>
            </>
          )}

          {/* Footer Link */}
          <motion.div
            variants={fadeUpItem}
            className="text-center mt-8 pt-4 border-t border-neutral-100"
          >
            <p className="text-xs text-neutral-600 font-sans">
              {isMY ? "Don't have an account? " : "Belum punya akun? "}
              <Link href="/daftar" className="text-brand-plum font-semibold hover:underline">
                {isMY ? 'Sign up now' : 'Daftar sekarang'}
              </Link>
            </p>
          </motion.div>
        </motion.div>
      </Card>
    </motion.div>
  )
}

export default function LoginPage(): React.JSX.Element {
  const clientId = (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || '').trim()

  return (
    <Suspense fallback={<AuthLoading message="Memuat halaman masuk..." />}>
      {clientId ? (
        <GoogleOAuthProvider clientId={clientId}>
          <LoginContent hasGoogleAuth={true} />
        </GoogleOAuthProvider>
      ) : (
        <LoginContent hasGoogleAuth={false} />
      )}
    </Suspense>
  )
}
