'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  SmartLink as Link,
  SmartImage as Image,
  HandDrawnIcon,
  MarketSwitcher,
  ScallopEdge,
} from '@/shared/components'
import { motion, AnimatePresence } from 'framer-motion'
import type { User } from '@supabase/supabase-js'
import { cn } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'
import { MegaMenuNavItem } from './MegaMenuNavItem'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface DesktopNavbarProps {
  isScrolled: boolean
  navLinks: { name: string; href: string }[]
  pathname: string
  logoUrl: string | null
  onOpenMobileMenu: () => void
  onToggleSearch: () => void
  isSearchOpen: boolean
  wishlistCount: number
  totalQuantity: number
  animateCart: boolean
  onOpenCart: () => void
  isMounted: boolean
  isAuthenticated: boolean
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  profile: Record<string, any> | null
  user: User | null
  onLogout: () => void
}

export function DesktopNavbar({
  isScrolled,
  navLinks,
  pathname,
  logoUrl,
  onOpenMobileMenu,
  onToggleSearch,
  isSearchOpen,
  wishlistCount,
  totalQuantity,
  animateCart,
  onOpenCart,
  isMounted,
  isAuthenticated,
  profile,
  user,
  onLogout,
}: DesktopNavbarProps) {
  const market = useMarket()
  const isMY = market === 'MY'
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isUserMenuOpen) return
    const handleOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setIsUserMenuOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsUserMenuOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isUserMenuOpen])

  const displayName = profile?.name || user?.email || (isMY ? 'Member' : 'Pelanggan')
  const userInitial = String(displayName).trim().charAt(0).toUpperCase() || 'B'

  return (
    <header
      className={cn(
        'sticky top-0 z-40 w-full bg-brand-cream transition-all duration-300 border-b',
        isScrolled
          ? 'bg-brand-cream/95 backdrop-blur-md border-brand-plum/12 shadow-[0_8px_28px_-14px_rgba(45,38,64,0.16)]'
          : 'border-brand-plum/10'
      )}
    >
      {/* Top Soft Pastel Blue Scalloped Canopy — stays sticky together with the 1-line navbar */}
      <div className="w-full select-none pointer-events-none" aria-hidden="true">
        <div className="w-full h-4 sm:h-5 bg-brand-blue-soft" />
        <ScallopEdge
          direction="down"
          fill="var(--color-brand-blue-soft)"
          stroke="var(--color-brand-blue-stroke)"
          strokeOpacity={0.7}
          tileWidth={72}
          height={28}
          className="-mt-px"
        />
      </div>

      {/* Single-Row Navigation Bar */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex lg:grid lg:grid-cols-[1fr_auto_1fr] items-center justify-between h-14 md:h-[60px] gap-2 sm:gap-4">
          {/* Left Column: Mobile Hamburger + Logo + Market Switcher */}
          <div className="flex items-center justify-start gap-2 sm:gap-3 lg:gap-4 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileMenu}
              className="lg:hidden p-2 -ml-2 shrink-0 cursor-pointer text-neutral-600 hover:text-brand-plum transition-colors duration-200"
              aria-label={isMY ? 'Open menu' : 'Buka menu'}
            >
              <HandDrawnIcon name="menu" className="h-5 w-5" />
            </button>

            <Link
              href="/"
              className="select-none transition-opacity duration-200 flex items-center justify-start whitespace-nowrap py-1 text-brand-plum hover:opacity-85 shrink-0"
            >
              <div className="relative h-7 sm:h-8 md:h-9 w-[96px] sm:w-[116px] md:w-[128px] min-w-[88px]">
                <Image
                  src={getProxiedImageUrl(logoUrl || '/image/svg/logo/logo-benangbaju.svg')}
                  fallbackSrc="/image/svg/logo/logo-benangbaju.svg"
                  alt="Benangbaju Logotype"
                  fill
                  priority
                  unoptimized
                  sizes="(max-width: 768px) 116px, 130px"
                  className="object-contain object-left transition-all duration-300"
                />
              </div>
            </Link>

            <MarketSwitcher variant="compact" isTransparentHome={false} className="shrink-0" />
          </div>

          {/* Center Column: Desktop Navigation Links */}
          <nav
            className="hidden lg:flex items-center justify-center space-x-5 xl:space-x-8"
            aria-label={isMY ? 'Main navigation' : 'Navigasi utama'}
          >
            {navLinks.map((link) => {
              const isMegaMenu =
                link.href === '/kategori' ||
                link.href === '/koleksi' ||
                link.name.toUpperCase() === 'KATEGORI' ||
                link.name.toUpperCase() === 'KOLEKSI'

              const isLinkActive =
                pathname === link.href || (link.href !== '/' && pathname.startsWith(`${link.href}/`))

              if (isMegaMenu) {
                return (
                  <MegaMenuNavItem
                    key={link.name}
                    label={link.name}
                    href={link.href}
                    isActive={isLinkActive}
                    isTransparentHome={false}
                  />
                )
              }

              return (
                <Link
                  key={link.name}
                  href={link.href}
                  className={cn(
                    'relative text-[11px] font-heading font-semibold uppercase tracking-[0.14em] transition-colors duration-200 flex items-center nav-link-underline h-14 md:h-[60px] whitespace-nowrap',
                    isLinkActive
                      ? 'text-brand-plum font-bold'
                      : 'text-neutral-600 hover:text-brand-plum'
                  )}
                >
                  {link.name}
                  {isLinkActive && (
                    <motion.span
                      layoutId="desktop-nav-indicator"
                      className="absolute bottom-2 left-0 right-0 h-0.5 bg-brand-plum rounded-full"
                      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    />
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Right Column: Search, Wishlist, Shopping Bag, Account */}
          <div className="flex items-center justify-end space-x-0.5 sm:space-x-1.5 md:space-x-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleSearch}
              className="p-2 relative group cursor-pointer text-neutral-600 hover:text-brand-plum transition-colors duration-200 rounded-full hover:bg-brand-gold/35"
              aria-label={isMY ? 'Search products' : 'Cari produk'}
              aria-expanded={isSearchOpen}
            >
              <HandDrawnIcon
                name="search"
                className="h-4 w-4 md:h-5 md:w-5 transition-transform duration-200 group-hover:scale-110"
              />
            </button>

            <Link
              href="/wishlist"
              className="p-2 relative group hidden sm:inline-flex cursor-pointer text-neutral-600 hover:text-brand-plum transition-colors duration-200 rounded-full hover:bg-brand-gold/35"
              aria-label="Wishlist"
            >
              <HandDrawnIcon
                name={wishlistCount > 0 ? 'heart-filled' : 'heart'}
                className="h-4 w-4 md:h-5 md:w-5 transition-transform duration-200 group-hover:scale-110"
              />
              {isMounted && wishlistCount > 0 && (
                <motion.span
                  key={`wishlist-badge-${wishlistCount}`}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring' as const, stiffness: 500, damping: 15 }}
                  className="absolute -top-0.5 -right-0.5 bg-brand-gold border border-brand-gold-stroke text-brand-plum text-[9px] font-sans font-bold h-4 w-4 flex items-center justify-center rounded-full leading-none shadow-xs"
                >
                  {wishlistCount}
                </motion.span>
              )}
            </Link>

            <button
              type="button"
              onClick={onOpenCart}
              className="p-2 relative group cursor-pointer text-neutral-600 hover:text-brand-plum transition-colors duration-200 rounded-full hover:bg-brand-gold/35"
              aria-label={isMY ? 'Shopping Bag' : 'Keranjang'}
            >
              <motion.div
                animate={animateCart ? { scale: [1, 1.25, 0.95, 1], rotate: [0, -8, 8, 0] } : {}}
                transition={{ duration: 0.45 }}
                className="relative"
              >
                <HandDrawnIcon
                  name="shopping-bag"
                  className="h-4 w-4 md:h-5 md:w-5 transition-transform duration-200 group-hover:scale-110"
                />
              </motion.div>
              {isMounted && totalQuantity > 0 && (
                <motion.span
                  key={`cart-badge-${totalQuantity}`}
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring' as const, stiffness: 500, damping: 15 }}
                  className="absolute -top-0.5 -right-0.5 bg-brand-plum text-brand-cream text-[9px] font-sans font-bold h-4 w-4 flex items-center justify-center rounded-full leading-none shadow-xs"
                >
                  {totalQuantity}
                </motion.span>
              )}
            </button>

            <div ref={userMenuRef} className="relative z-30">
              {isMounted && isAuthenticated ? (
                <div className="hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    className={cn(
                      'p-1.5 pl-2 pr-2.5 rounded-full border flex items-center gap-1.5 cursor-pointer transition-all duration-200',
                      isUserMenuOpen
                        ? 'bg-brand-gold/75 border-brand-gold-stroke text-brand-plum shadow-2xs'
                        : 'bg-brand-card border-brand-plum/12 hover:border-brand-plum/25 text-brand-plum shadow-2xs'
                    )}
                    aria-label={isMY ? 'User menu' : 'Menu pengguna'}
                    aria-expanded={isUserMenuOpen}
                    aria-haspopup="menu"
                  >
                    <span className="w-5 h-5 rounded-full bg-brand-plum text-brand-cream text-[10px] font-bold flex items-center justify-center shrink-0">
                      {userInitial}
                    </span>
                    <HandDrawnIcon
                      name="chevron-down"
                      className={cn(
                        'h-2.5 w-2.5 opacity-65 transition-transform duration-200',
                        isUserMenuOpen && 'rotate-180 opacity-100'
                      )}
                    />
                  </button>

                  <AnimatePresence>
                    {isUserMenuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.96 }}
                        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute right-0 mt-2.5 w-64 bg-brand-card border border-brand-plum/12 rounded-2xl shadow-[0_18px_48px_-12px_rgba(45,38,64,0.22)] z-50 overflow-hidden font-sans"
                        role="menu"
                      >
                        <div className="card-accent-bar" aria-hidden="true" />
                        <div className="px-4 py-3.5 pt-4 border-b border-brand-plum/10 bg-brand-gold/35 flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-brand-plum text-brand-cream font-bold text-sm flex items-center justify-center shrink-0 shadow-2xs">
                            {userInitial}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] text-brand-blue-text font-accent font-bold leading-none mb-0.5">
                              {isMY ? 'Hello,' : 'Halo,'}
                            </p>
                            <p className="text-xs font-bold text-brand-plum truncate">
                              {profile?.name || user?.email}
                            </p>
                            {profile?.name && user?.email && (
                              <p className="text-[10px] text-neutral-500 truncate">{user.email}</p>
                            )}
                          </div>
                        </div>

                        <div className="p-1.5 space-y-0.5">
                          <Link
                            href="/akun"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 hover:bg-brand-blue-soft/75 hover:text-brand-plum font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <HandDrawnIcon name="user" className="h-4 w-4 shrink-0" />
                            <span>{isMY ? 'My Profile' : 'Profil Saya'}</span>
                          </Link>

                          <Link
                            href="/pesanan"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 hover:bg-brand-blue-soft/75 hover:text-brand-plum font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <HandDrawnIcon name="clipboard-list" className="h-4 w-4 shrink-0" />
                            <span>{isMY ? 'My Orders' : 'Pesanan Saya'}</span>
                          </Link>

                          <Link
                            href="/wishlist"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center justify-between gap-2.5 px-3 py-2 text-xs text-neutral-700 hover:bg-brand-blue-soft/75 hover:text-brand-plum font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5">
                              <HandDrawnIcon name="heart" className="h-4 w-4 shrink-0" />
                              <span>Wishlist</span>
                            </span>
                            {wishlistCount > 0 && (
                              <span className="text-[10px] font-bold bg-brand-gold border border-brand-gold-stroke px-2 py-0.5 rounded-full text-brand-plum">
                                {wishlistCount}
                              </span>
                            )}
                          </Link>

                          <Link
                            href="/akun/alamat"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 hover:bg-brand-blue-soft/75 hover:text-brand-plum font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <HandDrawnIcon name="map-pin" className="h-4 w-4 shrink-0" />
                            <span>{isMY ? 'Saved Addresses' : 'Daftar Alamat'}</span>
                          </Link>

                          <Link
                            href="/akun/notifikasi"
                            role="menuitem"
                            onClick={() => setIsUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 text-xs text-neutral-700 hover:bg-brand-blue-soft/75 hover:text-brand-plum font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <HandDrawnIcon name="bell" className="h-4 w-4 shrink-0" />
                            <span>{isMY ? 'Notifications' : 'Notifikasi'}</span>
                          </Link>

                          {(profile?.role?.toLowerCase() === 'admin' ||
                            profile?.role?.toLowerCase() === 'staff') && (
                            <Link
                              href="/admin"
                              role="menuitem"
                              onClick={() => setIsUserMenuOpen(false)}
                              className="flex items-center gap-2.5 px-3 py-2 text-xs text-brand-plum bg-brand-blue-soft/40 hover:bg-brand-blue-soft font-bold rounded-xl transition-colors mt-1 cursor-pointer"
                            >
                              <div className="h-4 w-4 flex items-center justify-center bg-brand-plum text-brand-cream rounded-[5px] text-[8px] font-bold shrink-0">
                                A
                              </div>
                              <span>Admin Panel</span>
                            </Link>
                          )}
                        </div>

                        <div className="p-1.5 border-t border-brand-plum/10 bg-brand-cream/40">
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsUserMenuOpen(false)
                              onLogout()
                            }}
                            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-red-600 hover:bg-red-50 font-semibold rounded-xl transition-colors cursor-pointer"
                          >
                            <HandDrawnIcon name="logout" className="h-4 w-4 shrink-0" />
                            <span>{isMY ? 'Sign Out' : 'Keluar'}</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <Link
                  href="/masuk"
                  className="hidden sm:inline-flex items-center px-3.5 py-1.5 rounded-full bg-brand-plum hover:bg-[#3B3254] text-brand-cream text-[10px] font-heading font-bold uppercase tracking-widest transition-all duration-200 shadow-2xs ml-1"
                >
                  {isMY ? 'Sign In' : 'Masuk'}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
