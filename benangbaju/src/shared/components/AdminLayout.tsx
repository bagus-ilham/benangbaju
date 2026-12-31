'use client'

import React, { useState, useRef, Suspense } from 'react'
import { SmartLink as Link, SmartImage as Image } from '@/shared/components'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuthStore } from '@/modules/users/stores/authStore'
import { createBrowserClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import toast from 'react-hot-toast'
import { ErrorBoundary } from '@/shared/components/ErrorBoundary'
import { useFocusTrap } from '@/shared/hooks/useFocusTrap'
import { useSiteSettings } from '@/shared/hooks/useSiteSettings'
import { HandDrawnIcon, type HandDrawnIconName } from '@/shared/components/HandDrawnIcon'
import { getProxiedImageUrl } from '@/lib/getImageUrl'

interface AdminLayoutProps {
  children: React.ReactNode
}

interface AdminMenuItem {
  name: string
  href: string
  matchPath?: string
  matchMarket?: 'ID' | 'MY'
  handDrawnName: HandDrawnIconName
  section?: 'toko' | 'erp'
}

const menuItems: AdminMenuItem[] = [
  { name: 'Dashboard', href: '/admin', handDrawnName: 'home', section: 'toko' },
  { name: 'Analitik Penjualan', href: '/admin/analytics', handDrawnName: 'clipboard-list', section: 'toko' },
  {
    name: 'Pesanan Indonesia',
    href: '/admin/pesanan?market=ID',
    matchPath: '/admin/pesanan',
    matchMarket: 'ID',
    handDrawnName: 'shopping-bag',
    section: 'toko',
  },
  {
    name: 'Pesanan Malaysia',
    href: '/admin/pesanan?market=MY',
    matchPath: '/admin/pesanan',
    matchMarket: 'MY',
    handDrawnName: 'globe',
    section: 'toko',
  },
  { name: 'Kategori', href: '/admin/kategori', handDrawnName: 'grid', section: 'toko' },
  { name: 'Koleksi', href: '/admin/koleksi', handDrawnName: 'grid', section: 'toko' },
  { name: 'Produk', href: '/admin/produk', handDrawnName: 'kancing', section: 'toko' },
  { name: 'Stok & Harga Varian', href: '/admin/stok-harga', handDrawnName: 'tag', section: 'toko' },
  { name: 'Voucher', href: '/admin/voucher', handDrawnName: 'tag', section: 'toko' },
  { name: 'Flash Sale', href: '/admin/flash-sale', handDrawnName: 'tag', section: 'toko' },
  { name: 'Banner Promo', href: '/admin/banner', handDrawnName: 'image', section: 'toko' },
  { name: 'Ulasan Produk', href: '/admin/review', handDrawnName: 'message', section: 'toko' },
  { name: 'Pelanggan', href: '/admin/pelanggan', handDrawnName: 'user', section: 'toko' },
  { name: 'Pengiriman', href: '/admin/pengiriman', handDrawnName: 'truck', section: 'toko' },
  { name: 'Konten & SEO', href: '/admin/cms', handDrawnName: 'globe', section: 'toko' },
  { name: 'Pengaturan Toko', href: '/admin/pengaturan', handDrawnName: 'kancing', section: 'toko' },
  // Keuangan & Produksi (Mini-ERP 2027)
  { name: 'Cashflow & Modal', href: '/admin/keuangan', handDrawnName: 'clipboard-list', section: 'erp' },
  { name: 'Produksi & Kain', href: '/admin/produksi', handDrawnName: 'measuring-tape', section: 'erp' },
  { name: 'Stock Opname (SO)', href: '/admin/stok-opname', handDrawnName: 'package', section: 'erp' },
  { name: 'Penjualan & Retur', href: '/admin/penjualan-offline', handDrawnName: 'shopping-bag', section: 'erp' },
  { name: 'Laba Rugi & KPI', href: '/admin/laba-rugi', handDrawnName: 'sparkles', section: 'erp' },
  { name: 'Tracker Kerja', href: '/admin/tracker-kerja', handDrawnName: 'check-circle', section: 'erp' },
]

const mobileBottomNavItems: { label: string; href: string; icon: HandDrawnIconName }[] = [
  { label: 'Tracker', href: '/admin/tracker-kerja', icon: 'check-circle' },
  { label: 'Kas', href: '/admin/keuangan', icon: 'clipboard-list' },
  { label: 'Produksi', href: '/admin/produksi', icon: 'measuring-tape' },
  { label: 'Penjualan', href: '/admin/penjualan-offline', icon: 'shopping-bag' },
  { label: 'Laba Rugi', href: '/admin/laba-rugi', icon: 'sparkles' },
]

function isMenuItemActive(
  item: AdminMenuItem,
  pathname: string,
  marketParam: string | null
): boolean {
  if (item.matchPath && item.matchMarket) {
    if (pathname !== item.matchPath) return false
    const activeMarket = (marketParam || 'ID').toUpperCase()
    return activeMarket === item.matchMarket
  }
  return pathname === item.href
}

function AdminNavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const marketParam = searchParams.get('market')

  const erpItems = menuItems.filter((item) => item.section === 'erp')
  const tokoItems = menuItems.filter((item) => item.section !== 'erp')

  const renderItem = (item: AdminMenuItem) => {
    const isActive = isMenuItemActive(item, pathname, marketParam)
    return (
      <Link
        key={item.name}
        href={item.href}
        onClick={onNavigate}
        className={cn(
          'group flex items-center px-3 py-2.5 text-xs font-heading font-medium rounded-2xl transition-all duration-200',
          isActive
            ? 'bg-brand-gold text-brand-plum font-semibold shadow-sm'
            : 'text-neutral-600 hover:bg-neutral-100 hover:text-brand-plum'
        )}
      >
        <HandDrawnIcon name={item.handDrawnName} className="mr-3 h-4 w-4 flex-shrink-0" />
        {item.name}
        {isActive && (
          <span
            className="ml-auto w-1 h-1 bg-brand-blue rounded-full"
            aria-hidden="true"
          />
        )}
      </Link>
    )
  }

  return (
    <>
      <div className="px-3 pb-1.5 pt-1 text-[10px] font-heading font-bold uppercase tracking-widest text-brand-plum/60">
        Keuangan &amp; Produksi
      </div>
      {erpItems.map(renderItem)}
      <div className="px-3 pb-1.5 pt-4 text-[10px] font-heading font-bold uppercase tracking-widest text-neutral-400">
        Toko &amp; Katalog
      </div>
      {tokoItems.map(renderItem)}
    </>
  )
}

function MobileBottomNav() {
  const pathname = usePathname()
  return (
    <nav
      aria-label="Navigasi Cepat Mobile"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-neutral-200 bg-brand-cream/95 backdrop-blur-md shadow-[0_-4px_20px_rgba(61,36,82,0.06)] pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-16">
        {mobileBottomNavItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[10px] font-heading font-semibold transition-colors',
                isActive ? 'text-brand-plum' : 'text-neutral-500 hover:text-brand-plum'
              )}
            >
              <span
                className={cn(
                  'flex items-center justify-center w-9 h-7 rounded-full transition-colors',
                  isActive ? 'bg-brand-gold text-brand-plum shadow-xs' : 'bg-transparent'
                )}
              >
                <HandDrawnIcon name={item.icon} className="h-4 w-4" />
              </span>
              <span>{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}

function AdminHeaderTitle() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const marketParam = searchParams.get('market')
  const activeItem = menuItems.find((item) => isMenuItemActive(item, pathname, marketParam))
  return (
    <h1 className="text-sm font-heading font-semibold uppercase tracking-wider text-neutral-700">
      {activeItem?.name || 'CMS Admin'}
    </h1>
  )
}

const SidebarLogo = ({ logoUrl, isMobile }: { logoUrl?: string | null; isMobile?: boolean }) => {
  const activeLogoUrl = getProxiedImageUrl(logoUrl || '/image/svg/logo/logo-benangbaju.svg')

  if (isMobile) {
    return (
      <div className="flex items-center space-x-2">
        <div className="relative h-6 w-20">
          <Image
            src={activeLogoUrl}
            fallbackSrc="/image/svg/logo/logo-benangbaju.svg"
            alt="Logo"
            fill
            sizes="80px"
            className="object-contain object-left"
          />
        </div>
        <span className="text-brand-blue-text font-heading text-[10px] font-bold tracking-wider uppercase bg-brand-blue-soft/10 px-1.5 py-0.5 rounded-xs">
          CMS
        </span>
      </div>
    )
  }

  return (
    <Link href="/admin" className="flex items-center space-x-2">
      <div className="relative h-8 w-24">
        <Image
          src={activeLogoUrl}
          fallbackSrc="/image/svg/logo/logo-benangbaju.svg"
          alt="Logo"
          fill
          sizes="96px"
          className="object-contain object-left"
        />
      </div>
      <span className="text-brand-blue-text font-heading text-[10px] font-bold tracking-wider uppercase bg-brand-blue-soft/10 px-1.5 py-0.5 rounded-xs">
        CMS
      </span>
    </Link>
  )
}

const SidebarFooter = ({
  onLogout,
  onNavigate,
}: {
  onLogout: () => void
  onNavigate?: () => void
}) => {
  return (
    <div className="flex-shrink-0 p-4 border-t border-neutral-200 bg-brand-cream/50">
      <Link
        href="/"
        onClick={onNavigate}
        className="flex items-center w-full px-3 py-2 text-xs font-medium text-neutral-600 hover:text-brand-plum transition-colors"
      >
        <HandDrawnIcon name="external-link" className="mr-3 h-4 w-4" aria-hidden="true" />
        Ke Halaman Toko
      </Link>
      <button
        onClick={() => {
          if (onNavigate) onNavigate()
          onLogout()
        }}
        className="flex items-center w-full px-3 py-2 mt-1 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
      >
        <HandDrawnIcon name="logout" className="mr-3 h-4 w-4 flex-shrink-0" aria-hidden="true" />
        Keluar
      </button>
    </div>
  )
}

export function AdminLayout({ children }: AdminLayoutProps): React.JSX.Element {
  const router = useRouter()
  const supabase = createBrowserClient()
  const { user, profile, clearAuth } = useAuthStore()

  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const sidebarRef = useRef<HTMLDivElement>(null)

  const { logoUrl } = useSiteSettings()

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut()
      if (error) throw error
      clearAuth()
      toast.success('Berhasil keluar.')
      router.push('/masuk')
    } catch (error: unknown) {
      const errMsg = error instanceof Error ? error.message : 'Gagal keluar.'
      toast.error(errMsg)
    }
  }

  // Mobile sidebar focus trap
  useFocusTrap(isSidebarOpen, sidebarRef, {
    onClose: () => setIsSidebarOpen(false),
    condition: () => window.innerWidth < 1024,
  })

  return (
    <div className="flex h-screen bg-neutral-50 overflow-hidden font-sans">
      {/* Sidebar for Desktop */}
      <aside className="hidden lg:flex lg:flex-shrink-0 lg:flex-col w-64 border-r border-neutral-200 bg-brand-cream">
        <div className="flex h-16 items-center px-6 border-b border-neutral-200">
          <SidebarLogo logoUrl={logoUrl} />
        </div>

        <div className="flex flex-col flex-1 overflow-y-auto pt-5 pb-4">
          <nav className="flex-1 px-4 space-y-0.5">
            <Suspense fallback={null}>
              <AdminNavLinks />
            </Suspense>
          </nav>
        </div>

        <SidebarFooter onLogout={handleLogout} />
      </aside>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {isSidebarOpen && (
          <div className="relative z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-neutral-900/40 backdrop-blur-sm"
              onClick={() => setIsSidebarOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              ref={sidebarRef}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="fixed inset-y-0 left-0 flex w-full max-w-xs flex-col bg-brand-cream shadow-xl outline-none"
              role="dialog"
              aria-modal="true"
              aria-label="Menu Admin"
              tabIndex={-1}
            >
              <div className="flex h-16 items-center justify-between px-6 border-b border-neutral-200">
                <SidebarLogo logoUrl={logoUrl} isMobile />
                <button
                  onClick={() => setIsSidebarOpen(false)}
                  className="text-neutral-400 hover:text-brand-plum p-1 cursor-pointer transition-colors duration-200"
                  aria-label="Tutup sidebar"
                >
                  <HandDrawnIcon name="close" className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto pt-5 pb-4 px-4">
                <nav className="space-y-0.5">
                  <Suspense fallback={null}>
                    <AdminNavLinks onNavigate={() => setIsSidebarOpen(false)} />
                  </Suspense>
                </nav>
              </div>

              <SidebarFooter onLogout={handleLogout} onNavigate={() => setIsSidebarOpen(false)} />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 w-0 overflow-hidden">
        <header className="flex h-16 flex-shrink-0 border-b border-neutral-200 bg-brand-cream/95 backdrop-blur-md z-10">
          <button
            onClick={() => setIsSidebarOpen(true)}
            className="px-4 border-r border-neutral-200 text-neutral-500 hover:text-brand-plum lg:hidden cursor-pointer transition-colors duration-200"
            aria-label="Buka menu admin"
            aria-expanded={isSidebarOpen}
          >
            <HandDrawnIcon name="menu" className="h-5 w-5" aria-hidden="true" />
          </button>

          <div className="flex-1 flex justify-between px-4 sm:px-6 lg:px-8">
            <div className="flex items-center">
              <Suspense
                fallback={
                  <h1 className="text-sm font-heading font-semibold uppercase tracking-wider text-neutral-700">
                    CMS Admin
                  </h1>
                }
              >
                <AdminHeaderTitle />
              </Suspense>
            </div>

            <div className="ml-4 flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div
                  className="h-8 w-8 bg-brand-gold text-brand-plum rounded-full flex items-center justify-center text-xs font-sans font-bold uppercase shadow-xs"
                  aria-hidden="true"
                >
                  {profile?.name?.substring(0, 2) || user?.email?.substring(0, 2) || 'AD'}
                </div>
                <div className="hidden md:block">
                  <p className="text-xs font-semibold text-brand-plum">
                    {profile?.name || 'Administrator'}
                  </p>
                  <p className="text-[10px] text-neutral-400 font-heading uppercase tracking-wider">
                    {profile?.role || 'admin'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6 md:p-8 pb-24 lg:pb-8 bg-neutral-50">
          <div className="mx-auto max-w-7xl animate-slide-up">
            <ErrorBoundary>{children}</ErrorBoundary>
          </div>
        </main>

        <Suspense fallback={null}>
          <MobileBottomNav />
        </Suspense>
      </div>
    </div>
  )
}
