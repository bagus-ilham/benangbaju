'use client'

import React from 'react'
import { SmartLink as Link, HandDrawnIcon, MarketSwitcher, ScallopEdge } from '@/shared/components'
import { motion, AnimatePresence } from 'framer-motion'
import { useFocusTrap } from '@/shared/hooks/useFocusTrap'
import { MobileMenuAccordionItem } from './MobileMenuAccordionItem'
import type { User } from '@supabase/supabase-js'

import Image from 'next/image'
import { useMarket } from '@/shared/stores/marketStore'

interface MobileMenuDrawerProps {
  isOpen: boolean
  onClose: () => void
  navLinks: { name: string; href: string }[]
  pathname: string
  isAuthenticated: boolean
  isMounted: boolean
  profile?: { name?: string | null; role?: string | null } | null
  user?: User | null
  onLogout?: () => void
}

export function MobileMenuDrawer({
  isOpen,
  onClose,
  navLinks,
  pathname,
  isAuthenticated,
  isMounted,
  profile,
  user,
  onLogout,
}: MobileMenuDrawerProps) {
  const market = useMarket()
  const isMY = market === 'MY'
  const drawerRef = React.useRef<HTMLDivElement>(null)

  useFocusTrap(isOpen, drawerRef, {
    onClose,
  })

  const displayName = profile?.name || user?.email || (isMY ? 'Member' : 'Pelanggan')
  const userInitial = String(displayName).trim().charAt(0).toUpperCase() || 'B'

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-neutral-900/45 backdrop-blur-xs"
            onClick={onClose}
          />
          <motion.div
            ref={drawerRef}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className="relative flex w-full max-w-xs flex-col bg-brand-cream pb-4 shadow-2xl border-r border-brand-plum/10 outline-none overflow-hidden z-10"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi utama"
            tabIndex={-1}
          >
            {/* Matching Soft Pastel Blue Scalloped Top Accent */}
            <div className="w-full select-none pointer-events-none shrink-0" aria-hidden="true">
              <div className="w-full h-3 bg-brand-blue-soft" />
              <ScallopEdge
                direction="down"
                fill="var(--color-brand-blue-soft)"
                stroke="var(--color-brand-blue-stroke)"
                strokeOpacity={0.7}
                tileWidth={48}
                height={16}
                className="-mt-px"
              />
            </div>

            <div className="flex items-center justify-between px-6 pt-3 pb-4 border-b border-brand-plum/10">
              <div className="relative h-8 w-32 min-w-[96px]">
                <Image
                  src="/image/svg/logo/logo-benangbaju.svg"
                  alt="Benangbaju Logo"
                  fill
                  className="object-contain object-left"
                />
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-neutral-400 hover:text-brand-plum transition-colors duration-200 p-1 cursor-pointer"
                aria-label={isMY ? 'Close menu' : 'Tutup menu'}
              >
                <HandDrawnIcon name="close" className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              <MarketSwitcher variant="full" />
              <nav className="flex flex-col space-y-4">
                {navLinks.map((link) => (
                  <MobileMenuAccordionItem
                    key={link.name}
                    label={link.name}
                    href={link.href}
                    pathname={pathname}
                    onClose={onClose}
                  />
                ))}

                {isMounted && (
                  <div className="border-t border-brand-plum/10 pt-5 mt-4 space-y-3">
                    {isAuthenticated ? (
                      <>
                        <div className="mb-3 bg-brand-card border border-brand-plum/12 rounded-2xl p-3.5 flex items-center gap-3 shadow-2xs">
                          <div className="w-9 h-9 rounded-xl bg-brand-plum text-brand-cream font-bold text-sm flex items-center justify-center shrink-0">
                            {userInitial}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs text-brand-blue-text font-accent font-bold leading-none mb-0.5">
                              {isMY ? 'Hello,' : 'Halo,'}
                            </p>
                            <p className="text-sm font-semibold text-brand-plum truncate">
                              {profile?.name || user?.email}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <Link
                            href="/akun"
                            onClick={onClose}
                            className="flex items-center justify-between py-2.5 px-3 rounded-xl text-xs font-heading font-semibold uppercase tracking-wider text-neutral-700 hover:bg-brand-card hover:text-brand-plum transition-colors duration-200"
                          >
                            <span className="flex items-center gap-2.5">
                              <HandDrawnIcon name="user" className="h-4 w-4" />
                              <span>{isMY ? 'My Account' : 'Akun Saya'}</span>
                            </span>
                            <HandDrawnIcon name="chevron-right" className="h-3 w-3 text-neutral-400" />
                          </Link>
                          <Link
                            href="/pesanan"
                            onClick={onClose}
                            className="flex items-center justify-between py-2.5 px-3 rounded-xl text-xs font-heading font-semibold uppercase tracking-wider text-neutral-700 hover:bg-brand-card hover:text-brand-plum transition-colors duration-200"
                          >
                            <span className="flex items-center gap-2.5">
                              <HandDrawnIcon name="clipboard-list" className="h-4 w-4" />
                              <span>{isMY ? 'My Orders' : 'Pesanan Saya'}</span>
                            </span>
                            <HandDrawnIcon name="chevron-right" className="h-3 w-3 text-neutral-400" />
                          </Link>
                          <Link
                            href="/akun/alamat"
                            onClick={onClose}
                            className="flex items-center justify-between py-2.5 px-3 rounded-xl text-xs font-heading font-semibold uppercase tracking-wider text-neutral-700 hover:bg-brand-card hover:text-brand-plum transition-colors duration-200"
                          >
                            <span className="flex items-center gap-2.5">
                              <HandDrawnIcon name="map-pin" className="h-4 w-4" />
                              <span>{isMY ? 'Saved Addresses' : 'Daftar Alamat'}</span>
                            </span>
                            <HandDrawnIcon name="chevron-right" className="h-3 w-3 text-neutral-400" />
                          </Link>
                          <Link
                            href="/akun/notifikasi"
                            onClick={onClose}
                            className="flex items-center justify-between py-2.5 px-3 rounded-xl text-xs font-heading font-semibold uppercase tracking-wider text-neutral-700 hover:bg-brand-card hover:text-brand-plum transition-colors duration-200"
                          >
                            <span className="flex items-center gap-2.5">
                              <HandDrawnIcon name="bell" className="h-4 w-4" />
                              <span>{isMY ? 'Notifications' : 'Notifikasi'}</span>
                            </span>
                            <HandDrawnIcon name="chevron-right" className="h-3 w-3 text-neutral-400" />
                          </Link>

                          {(profile?.role?.toLowerCase() === 'admin' ||
                            profile?.role?.toLowerCase() === 'staff') && (
                            <Link
                              href="/admin"
                              onClick={onClose}
                              className="flex items-center justify-between py-2.5 px-3 rounded-xl text-xs font-heading font-bold uppercase tracking-wider text-brand-plum bg-brand-blue-soft/45 hover:bg-brand-blue-soft transition-colors duration-200"
                            >
                              <span>Admin Panel</span>
                              <HandDrawnIcon name="chevron-right" className="h-3 w-3 text-brand-plum" />
                            </Link>
                          )}
                        </div>

                        <button
                          onClick={() => {
                            onClose()
                            if (onLogout) onLogout()
                          }}
                          className="flex items-center justify-between py-2.5 px-3 rounded-xl w-full text-left text-xs font-heading font-semibold uppercase tracking-wider text-red-600 hover:bg-red-50 transition-colors duration-200 cursor-pointer"
                        >
                          <span>{isMY ? 'Sign Out' : 'Keluar'}</span>
                          <HandDrawnIcon name="logout" className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <Link
                        href="/masuk"
                        onClick={onClose}
                        className="flex items-center justify-center py-3 px-4 rounded-xl bg-brand-plum text-brand-cream text-xs font-heading font-bold uppercase tracking-widest hover:bg-[#3B3254] transition-colors duration-200 shadow-xs"
                      >
                        <span>{isMY ? 'Sign In / Register' : 'Masuk / Daftar Akun'}</span>
                      </Link>
                    )}
                  </div>
                )}
              </nav>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
