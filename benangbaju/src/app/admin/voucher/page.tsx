'use client'

import React, { useMemo, useState } from 'react'
import {
  useAdminVouchers,
  useAdminCreateVoucher,
  useAdminUpdateVoucher,
  useAdminDeleteVoucher,
} from '@/app/admin/hooks/useAdmin'
import {
  Button,
  AdminPageHeader,
  AdminSearchInput,
  Pagination,
  HandDrawnIcon,
} from '@/shared/components'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import toast from 'react-hot-toast'
import { createBrowserClient } from '@/lib/supabase/client'
import { formatLocalISO, formatDate, formatIDR, getErrorMessage } from '@/lib/utils/format'
import { formatMYR } from '@/lib/utils'
import { Voucher } from '@/modules/vouchers/types'
import { VoucherFormModal } from './components/VoucherFormModal'

const supabase = createBrowserClient()

export default function AdminVouchersPage(): React.JSX.Element {
  const { data: vouchersRes, isLoading, isError, refetch } = useAdminVouchers()
  const vouchers = useMemo(() => vouchersRes?.data || [], [vouchersRes])

  const createMutation = useAdminCreateVoucher()
  const updateMutation = useAdminUpdateVoucher()
  const deleteMutation = useAdminDeleteVoucher()

  // Filter state
  const [countryFilter, setCountryFilter] = useState<'ALL' | 'GLOBAL' | 'ID' | 'MY'>('ALL')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')

  // Modal control states
  const [isOpen, setIsOpen] = useState(false)
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null)

  // Form states
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [discount_type, setDiscountType] = useState<'percentage' | 'fixed'>('percentage')
  const [value, setValue] = useState(0)
  const [min_purchase, setMinPurchase] = useState(0)
  const [max_discount, setMaxDiscount] = useState<number | null>(null)
  const [usage_limit, setUsageLimit] = useState<number | null>(null)
  const [usage_per_user, setUsagePerUser] = useState(1)
  const [starts_at, setStartsAt] = useState('')
  const [expires_at, setExpiresAt] = useState('')
  const [applicable_countries, setApplicableCountries] = useState<string[]>(['ID', 'MY'])
  const [is_active, setIsActive] = useState(true)
  const [is_hidden, setIsHidden] = useState(false)

  const handleOpenAdd = () => {
    setEditingVoucher(null)
    setCode('')
    setName('')
    setDiscountType('percentage')
    setValue(0)
    setMinPurchase(0)
    setMaxDiscount(null)
    setUsageLimit(null)
    setUsagePerUser(1)
    setStartsAt('')
    setExpiresAt('')
    setApplicableCountries(['ID', 'MY'])
    setIsActive(true)
    setIsHidden(false)
    setIsOpen(true)
  }

  const handleOpenEdit = (v: Voucher) => {
    setEditingVoucher(v)
    setCode(v.code || '')
    setName(v.name || '')
    setDiscountType(
      v.discount_type === 'percentage' || v.discount_type === 'fixed'
        ? v.discount_type
        : 'percentage'
    )
    setValue(Number(v.value) || 0)
    setMinPurchase(Number(v.min_purchase) || 0)
    setMaxDiscount(v.max_discount ? Number(v.max_discount) : null)
    setUsageLimit(v.usage_limit ? Number(v.usage_limit) : null)
    setUsagePerUser(v.usage_per_user || 1)
    setStartsAt(formatLocalISO(v.starts_at))
    setExpiresAt(formatLocalISO(v.expires_at))
    setApplicableCountries(
      v.applicable_countries && v.applicable_countries.length > 0
        ? v.applicable_countries
        : ['ID', 'MY']
    )
    setIsActive(v.is_active !== false)
    setIsHidden(v.is_hidden === true)
    setIsOpen(true)
  }

  const handleDuplicate = (v: Voucher) => {
    setEditingVoucher(null)
    setCode((v.code || '') + '_COPY')
    setName((v.name || '') + ' (Copy)')
    setDiscountType(
      v.discount_type === 'percentage' || v.discount_type === 'fixed'
        ? v.discount_type
        : 'percentage'
    )
    setValue(Number(v.value) || 0)
    setMinPurchase(Number(v.min_purchase) || 0)
    setMaxDiscount(v.max_discount ? Number(v.max_discount) : null)
    setUsageLimit(v.usage_limit ? Number(v.usage_limit) : null)
    setUsagePerUser(v.usage_per_user || 1)
    setStartsAt(formatLocalISO(v.starts_at || ''))
    setExpiresAt(formatLocalISO(v.expires_at || ''))
    setApplicableCountries(
      v.applicable_countries && v.applicable_countries.length > 0
        ? v.applicable_countries
        : ['ID', 'MY']
    )
    setIsActive(v.is_active !== false)
    setIsHidden(v.is_hidden === true)
    setIsOpen(true)
  }

  const handleToggleActive = async (v: Voucher) => {
    try {
      const { error } = await supabase
        .from('vouchers')
        .update({ is_active: !v.is_active })
        .eq('id', v.id)

      if (error) throw error
      toast.success('Status aktif berhasil diubah')
      refetch()
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (err) {
      toast.error('Gagal memperbarui status')
    }
  }

  const handleDelete = async (id: string) => {
    if (
      confirm(
        'Apakah Anda yakin ingin menghapus permanen voucher ini? (Klik tombol Status Aktif/Nonaktif jika hanya ingin menonaktifkan)'
      )
    ) {
      try {
        await deleteMutation.mutateAsync(id)
        toast.success('Voucher berhasil dihapus')
        refetch()
      } catch (err) {
        toast.error(getErrorMessage(err, 'Gagal menghapus voucher'))
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim() || !name.trim() || !starts_at || !expires_at) {
      toast.error('Kode, Nama, Tanggal Mulai & Expired wajib diisi')
      return
    }

    if (applicable_countries.length === 0) {
      toast.error('Pilih minimal 1 negara yang berlaku untuk voucher ini')
      return
    }

    if (starts_at && expires_at && new Date(expires_at) <= new Date(starts_at)) {
      toast.error('Tanggal akhir berlaku (expired) harus setelah tanggal mulai aktif')
      return
    }

    const isMyOnly =
      applicable_countries.length === 1 && applicable_countries[0] === 'MY'
    const payload = {
      code: code.trim().toUpperCase(),
      name: name.trim(),
      currency: (isMyOnly ? 'MYR' : 'IDR') as 'IDR' | 'MYR',
      discount_type,
      value: Number(value) || 0,
      min_purchase: Number(min_purchase) || 0,
      max_discount: max_discount === null || max_discount === 0 ? null : Number(max_discount),
      usage_limit: usage_limit === null || usage_limit === 0 ? null : Number(usage_limit),
      usage_per_user: Number(usage_per_user) || 1,
      starts_at: new Date(starts_at).toISOString(),
      expires_at: new Date(expires_at).toISOString(),
      applicable_countries,
      is_active,
      is_hidden,
    }

    try {
      if (editingVoucher) {
        await updateMutation.mutateAsync({
          voucherId: editingVoucher.id,
          voucherData: payload,
        })
        toast.success('Voucher berhasil diperbarui')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Voucher berhasil ditambahkan')
      }
      setIsOpen(false)
      refetch()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal menyimpan voucher'
      toast.error(message)
    }
  }

  const filteredVouchers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return vouchers.filter((v: Voucher) => {
      const isMY = v.applicable_countries?.includes('MY') && !v.applicable_countries?.includes('ID')
      const isID = v.applicable_countries?.includes('ID') && !v.applicable_countries?.includes('MY')
      const isGlobal = !isMY && !isID

      if (countryFilter === 'GLOBAL' && !isGlobal) return false
      if (countryFilter === 'ID' && !isID) return false
      if (countryFilter === 'MY' && !isMY) return false
      if (statusFilter === 'active' && !v.is_active) return false
      if (statusFilter === 'inactive' && v.is_active) return false
      if (q && !`${v.code} ${v.name}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [vouchers, countryFilter, statusFilter, searchQuery])

  const pagination = useClientPagination(filteredVouchers, { initialPageSize: 15 })

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Kupon & Voucher"
        subtitle="Kelola kode promosi diskon belanja dan subsidi ongkir (Domestik ID / Ekspor MY)."
      >
        <Button
          onClick={handleOpenAdd}
          className="text-xs uppercase font-bold tracking-wider py-2.5 px-4"
        >
          <HandDrawnIcon name="plus" className="h-3.5 w-3.5 mr-1.5" /> Tambah Voucher
        </Button>
      </AdminPageHeader>

      {/* Country Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-neutral-200 pb-3 overflow-x-auto text-xs font-sans">
        {[
          { key: 'ALL', label: `Semua Voucher (${vouchers.length})` },
          {
            key: 'GLOBAL',
            label: `🌐 Global ID & MY (${
              vouchers.filter(
                (v) =>
                  !((v.applicable_countries?.includes('MY') && !v.applicable_countries?.includes('ID')) ||
                    (v.applicable_countries?.includes('ID') && !v.applicable_countries?.includes('MY')))
              ).length
            })`,
          },
          {
            key: 'ID',
            label: `🇮🇩 Khusus ID (${
              vouchers.filter((v) => v.applicable_countries?.includes('ID') && !v.applicable_countries?.includes('MY')).length
            })`,
          },
          {
            key: 'MY',
            label: `🇲🇾 Khusus MY (${
              vouchers.filter((v) => v.applicable_countries?.includes('MY') && !v.applicable_countries?.includes('ID')).length
            })`,
          },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setCountryFilter(tab.key as any)}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap border ${
              countryFilter === tab.key
                ? 'bg-brand-gold text-brand-plum border-brand-gold-stroke/60 shadow-2xs'
                : 'bg-brand-cream border-neutral-200 text-neutral-600 hover:border-neutral-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Status Filter */}
      <div className="border border-neutral-200 bg-brand-cream p-4 rounded-2xl flex flex-wrap items-center gap-3">
        <AdminSearchInput
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val)
            pagination.setPage(1)
          }}
          placeholder="Cari kode atau nama voucher..."
          containerClassName="flex-1 min-w-[200px] max-w-md"
        />
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="inactive">Nonaktif</option>
        </select>
      </div>

      <div className="border border-neutral-200 bg-brand-cream rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-8 space-y-4 animate-pulse">
            <div className="h-4 bg-neutral-200 w-1/4 rounded" />
            <div className="h-10 bg-neutral-100 rounded" />
            <div className="h-10 bg-neutral-100 rounded" />
          </div>
        ) : isError ? (
          <div className="py-24 text-center">
            <p className="text-red-500 text-xs font-semibold uppercase">
              Gagal memuat voucher dari server
            </p>
            <Button
              onClick={() => refetch()}
              variant="outline"
              className="mt-4 text-xs font-bold uppercase border-neutral-200 py-2 px-3 mx-auto block"
            >
              Coba Lagi
            </Button>
          </div>
        ) : filteredVouchers.length === 0 ? (
          <div className="py-24 text-center text-neutral-400 italic text-xs">
            {vouchers.length === 0 ? 'Belum ada kupon diskon ditambahkan.' : 'Tidak ada voucher untuk filter negara ini.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead>
                <tr className="bg-neutral-50/50 border-b border-neutral-200 text-neutral-400 uppercase tracking-widest font-bold text-[10px]">
                  <th className="py-3 px-5">Kode / Nama</th>
                  <th className="py-3 px-4">Tipe Diskon</th>
                  <th className="py-3 px-4 text-center">Batas Penggunaan</th>
                  <th className="py-3 px-4 text-center">Periode Aktif</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-neutral-700 font-medium">
                {pagination.paginatedItems.map((v: Voucher) => (
                  <tr key={v.id} className="hover:bg-neutral-50/20 transition duration-150">
                    <td className="py-4 px-5">
                      <span className="font-bold text-neutral-900 text-sm block font-mono select-all tracking-wider">
                        {v.code}
                      </span>
                      <span className="text-[10px] text-neutral-500 font-normal mt-0.5 block">
                        {v.name}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {v.applicable_countries?.includes('MY') &&
                        !v.applicable_countries?.includes('ID') ? (
                          <span className="inline-block px-1.5 py-0.5 bg-neutral-100 text-neutral-800 text-[9px] font-bold rounded border border-neutral-200">
                            🇲🇾 Khusus Malaysia
                          </span>
                        ) : v.applicable_countries?.includes('ID') &&
                          !v.applicable_countries?.includes('MY') ? (
                          <span className="inline-block px-1.5 py-0.5 bg-neutral-100 text-neutral-800 text-[9px] font-bold rounded border border-neutral-200">
                            🇮🇩 Khusus Indonesia
                          </span>
                        ) : (
                          <span className="inline-block px-1.5 py-0.5 bg-neutral-100 text-neutral-800 text-[9px] font-bold rounded border border-neutral-200">
                            🌐 Semua (ID & MY)
                          </span>
                        )}
                        {v.is_hidden && (
                          <span className="inline-block px-1.5 py-0.5 bg-neutral-200 text-neutral-600 text-[9px] font-bold tracking-widest uppercase rounded">
                            Tersembunyi
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-neutral-600">
                      {(() => {
                        const isMYR =
                          v.currency === 'MYR' ||
                          (v.applicable_countries?.includes('MY') &&
                            !v.applicable_countries?.includes('ID'))
                        return (
                          <>
                            <p className="font-bold text-neutral-900 text-sm">
                              {v.discount_type === 'percentage'
                                ? `${v.value}%`
                                : isMYR
                                  ? formatMYR(v.value)
                                  : formatIDR(v.value)}
                            </p>
                            <p className="text-[10px] text-neutral-450 font-normal">
                              Min Belanja:{' '}
                              {isMYR ? formatMYR(v.min_purchase) : formatIDR(v.min_purchase)}
                            </p>
                            {v.max_discount ? (
                              <p className="text-[10px] text-neutral-400 font-normal">
                                Maks Diskon:{' '}
                                {isMYR ? formatMYR(v.max_discount) : formatIDR(v.max_discount)}
                              </p>
                            ) : null}
                          </>
                        )
                      })()}
                    </td>
                    <td className="py-4 px-4 text-center">
                      <p className="font-semibold">
                        {v.used_count || 0} / {v.usage_limit || '∞'} Terpakai
                      </p>
                      <p className="text-[10px] text-neutral-400 font-normal">
                        Maksimal {v.usage_per_user} per user
                      </p>
                    </td>
                    <td className="py-4 px-4 text-center text-neutral-550 leading-relaxed">
                      <p>{formatDate(v.starts_at)}</p>
                      <p className="text-[10px] text-neutral-400 font-normal">
                        s.d {formatDate(v.expires_at)}
                      </p>
                    </td>
                    <td className="py-4 px-4 text-center">
                      <button
                        onClick={() => handleToggleActive(v)}
                        className={`inline-flex items-center text-[10px] uppercase font-bold tracking-widest px-2.5 py-1 transition rounded-full border ${
                          v.is_active
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-neutral-100 text-neutral-500 border-neutral-200 hover:bg-neutral-200'
                        }`}
                      >
                        {v.is_active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td className="py-4 px-5 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        onClick={() => handleDuplicate(v)}
                        variant="outline"
                        className="p-2 border-neutral-200 text-neutral-600 hover:text-neutral-900"
                        title="Duplikat Voucher"
                      >
                        <HandDrawnIcon name="copy" className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        onClick={() => handleOpenEdit(v)}
                        variant="outline"
                        className="p-2 border-neutral-200 text-neutral-600 hover:text-neutral-900"
                        title="Edit Voucher"
                      >
                        <HandDrawnIcon name="edit" className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        onClick={() => handleDelete(v.id)}
                        variant="outline"
                        className="p-2 border-red-100 text-red-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <HandDrawnIcon name="trash" className="h-3.5 w-3.5" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Pagination
        currentPage={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={pagination.setPage}
        totalItems={pagination.totalItems}
        itemsPerPage={pagination.pageSize}
      />

      {/* Modal Form editor */}
      <VoucherFormModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        isEditing={!!editingVoucher}
        isPending={createMutation.isPending || updateMutation.isPending}
        onSubmit={handleSubmit}
        code={code}
        setCode={setCode}
        name={name}
        setName={setName}
        discount_type={discount_type}
        setDiscountType={setDiscountType}
        value={value}
        setValue={setValue}
        min_purchase={min_purchase}
        setMinPurchase={setMinPurchase}
        max_discount={max_discount}
        setMaxDiscount={setMaxDiscount}
        usage_limit={usage_limit}
        setUsageLimit={setUsageLimit}
        usage_per_user={usage_per_user}
        setUsagePerUser={setUsagePerUser}
        starts_at={starts_at}
        setStartsAt={setStartsAt}
        expires_at={expires_at}
        setExpiresAt={setExpiresAt}
        applicable_countries={applicable_countries}
        setApplicableCountries={setApplicableCountries}
        is_active={is_active}
        setIsActive={setIsActive}
        is_hidden={is_hidden}
        setIsHidden={setIsHidden}
      />
    </div>
  )
}
