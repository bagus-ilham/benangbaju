'use client'

import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { motion } from 'framer-motion'
import { useAuthStore } from '@/modules/users/stores/authStore'
import { updateOwnProfileAction } from '@/modules/users/actions'
import { createBrowserClient } from '@/lib/supabase/client'
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import { Button, Input, AuthLoading, PageContainer, PageHero, HandDrawnIcon } from '@/shared/components'
import { SmartLink as Link } from '@/shared/components'
import toast from 'react-hot-toast'
import { AccountNavMenu, EditProfileForm, ChangePasswordForm } from './components'
import { useMarket } from '@/shared/stores/marketStore'
import { useWishlistStore } from '@/modules/products/stores/wishlistStore'

const supabase = createBrowserClient()

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: 'spring' as const, stiffness: 260, damping: 25 },
  },
}

export default function AkunPage(): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY'
  const router = useRouter()
  const wishlistCount = useWishlistStore((s) => s.productIds.length)
  const {
    user,
    profile,
    setProfile,
    clearAuth,
    isAuthenticated,
    isLoading: authLoading,
  } = useAuthStore()

  // Form states
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  // Password change states
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [isSavingPassword, setIsSavingPassword] = useState(false)

  // Redirect if not authenticated
  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.push('/masuk?redirect=/akun')
    }
  }, [isAuthenticated, authLoading, router])

  // Initialize form using render-phase derived state (avoids cascading render)
  const [prevProfileId, setPrevProfileId] = useState<string | null>(null)
  if (profile && profile.id !== prevProfileId) {
    setPrevProfileId(profile.id)
    setName(profile.name || '')
    setPhone(profile.phone || '')
  }

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return

    if (!name.trim()) {
      toast.error(isMY ? 'Full name cannot be empty' : 'Nama lengkap tidak boleh kosong')
      return
    }

    setIsSaving(true)
    try {
      const res = await updateOwnProfileAction({
        name: name.trim(),
        phone: phone.trim(),
      })

      if (!res.success || !res.data) {
        throw new Error(
          (!res.success && res.error?.message) ||
            (isMY ? 'Failed to update profile' : 'Gagal memperbarui profil')
        )
      }

      const data = res.data
      const role = data.role === 'admin' || data.role === 'staff' ? data.role : 'customer'
      setProfile({
        ...data,
        role,
      })
      toast.success(isMY ? 'Profile updated successfully' : 'Profil berhasil diperbarui')
    } catch (err: unknown) {
      console.error('Error updating profile:', err)
      const message = err instanceof Error ? err.message : (isMY ? 'Failed to update profile' : 'Gagal memperbarui profil')
      toast.error(message)
    } finally {
      setIsSaving(false)
    }
  }

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPassword || !confirmNewPassword) {
      toast.error(isMY ? 'All password fields are required' : 'Semua kolom kata sandi wajib diisi')
      return
    }
    if (newPassword !== confirmNewPassword) {
      toast.error(isMY ? 'New password confirmation does not match' : 'Konfirmasi kata sandi baru tidak cocok')
      return
    }
    if (newPassword.length < 8) {
      toast.error(isMY ? 'New password must be at least 8 characters' : 'Kata sandi baru harus minimal 8 karakter')
      return
    }

    setIsSavingPassword(true)
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) throw error

      toast.success(isMY ? 'Password updated successfully' : 'Kata sandi berhasil diperbarui')
      setNewPassword('')
      setConfirmNewPassword('')
    } catch (err: unknown) {
      console.error('Error updating password:', err)
      const message = err instanceof Error ? err.message : (isMY ? 'Failed to update password' : 'Gagal memperbarui kata sandi')
      toast.error(message)
    } finally {
      setIsSavingPassword(false)
    }
  }

  const handleSignOut = async () => {
    try {
      await supabase.auth.signOut()
      clearAuth()
      toast.success(isMY ? 'Signed out successfully' : 'Berhasil keluar')
      router.push('/')
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (err) {
      toast.error(isMY ? 'Failed to sign out' : 'Gagal keluar dari akun')
    }
  }

  if (authLoading || !isAuthenticated) {
    return <AuthLoading message={isMY ? 'Loading page...' : 'Memuat halaman...'} />
  }

  return (
    <div className="min-h-screen bg-brand-cream font-sans">
      <PageHero
        eyebrow={isMY ? 'User Profile' : 'Profil Pengguna'}
        title={isMY ? 'My Account' : 'Akun Saya'}
        subtitle={
          isMY
            ? 'Manage your personal information and access your order history.'
            : 'Kelola informasi pribadi Anda dan akses riwayat pesanan Anda.'
        }
      />
      <PageContainer size="lg" className="pt-10 pb-20 md:pb-24 page-content">
        <motion.div initial="hidden" animate="visible" variants={containerVariants}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Quick Navigation Menu */}
            <AccountNavMenu
              itemVariants={itemVariants}
              handleSignOut={handleSignOut}
              userName={profile?.name || name}
              userEmail={user?.email}
            />

            {/* Forms Section */}
            <div className="md:col-span-2 space-y-6">
              {/* Quick Access Tiles */}
              <motion.div variants={itemVariants} className="grid grid-cols-3 gap-3">
                <Link
                  href="/pesanan"
                  className="p-4 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs hover:border-brand-plum/30 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2 group"
                >
                  <div className="w-8 h-8 rounded-xl bg-brand-blue-soft flex items-center justify-center text-brand-plum">
                    <HandDrawnIcon name="clipboard-list" className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-sans font-bold text-brand-plum group-hover:text-brand-blue-text">
                      {isMY ? 'My Orders' : 'Pesanan Saya'}
                    </span>
                    <span className="block text-[10px] text-neutral-500">
                      {isMY ? 'Track shipments' : 'Lacak pengiriman'}
                    </span>
                  </div>
                </Link>

                <Link
                  href="/akun/alamat"
                  className="p-4 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs hover:border-brand-plum/30 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2 group"
                >
                  <div className="w-8 h-8 rounded-xl bg-brand-gold/75 flex items-center justify-center text-brand-plum">
                    <HandDrawnIcon name="map-pin" className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-sans font-bold text-brand-plum group-hover:text-brand-blue-text">
                      {isMY ? 'Addresses' : 'Buku Alamat'}
                    </span>
                    <span className="block text-[10px] text-neutral-500">
                      {isMY ? 'Manage delivery' : 'Kelola tujuan kirim'}
                    </span>
                  </div>
                </Link>

                <Link
                  href="/wishlist"
                  className="p-4 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-2xs hover:border-brand-plum/30 hover:-translate-y-0.5 transition-all flex flex-col justify-between gap-2 group"
                >
                  <div className="w-8 h-8 rounded-xl bg-brand-blue-soft/65 flex items-center justify-center text-brand-plum">
                    <HandDrawnIcon name="heart" className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-sans font-bold text-brand-plum group-hover:text-brand-blue-text">
                      Wishlist ({wishlistCount})
                    </span>
                    <span className="block text-[10px] text-neutral-500">
                      {isMY ? 'Saved items' : 'Produk disimpan'}
                    </span>
                  </div>
                </Link>
              </motion.div>

              {/* Edit Profile Form */}
              <EditProfileForm
                itemVariants={itemVariants}
                email={user?.email || ''}
                name={name}
                setName={setName}
                phone={phone}
                setPhone={setPhone}
                handleUpdateProfile={handleUpdateProfile}
                isSaving={isSaving}
              />

              {/* Change Password Form */}
              <ChangePasswordForm
                itemVariants={itemVariants}
                newPassword={newPassword}
                setNewPassword={setNewPassword}
                confirmNewPassword={confirmNewPassword}
                setConfirmNewPassword={setConfirmNewPassword}
                handleUpdatePassword={handleUpdatePassword}
                isSavingPassword={isSavingPassword}
              />
            </div>
          </div>
        </motion.div>
      </PageContainer>
    </div>
  )
}
