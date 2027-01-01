'use client'

import React, { useMemo, useState } from 'react'
import { useAdminCustomers, useAdminToggleCustomerStatus } from '@/app/admin/hooks/useAdmin'
import {
  Button,
  AdminPageHeader,
  HandDrawnIcon,
  AdminSearchInput,
  Pagination,
} from '@/shared/components'
import { useClientPagination } from '@/shared/hooks/useClientPagination'
import { SmartLink as Link } from '@/shared/components'
import toast from 'react-hot-toast'
import { formatDate } from '@/lib/utils/format'
import { motion } from 'framer-motion'

export default function AdminCustomersPage(): React.JSX.Element {
  const { data: customersRes, isLoading, isError, refetch } = useAdminCustomers()
  const customers = useMemo(() => customersRes?.data || [], [customersRes])
  const toggleStatusMutation = useAdminToggleCustomerStatus()

  const [searchQuery, setSearchQuery] = useState('')
  const [countryFilter, setCountryFilter] = useState<'all' | 'ID' | 'MY'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all')

  const handleToggleStatus = async (
    customerId: string,
    currentStatus: boolean,
    customerName: string
  ) => {
    const nextStatus = !currentStatus
    const actionText = nextStatus ? 'mengaktifkan' : 'memblokir'

    if (!confirm(`Apakah Anda yakin ingin ${actionText} akun ${customerName}?`)) {
      return
    }

    try {
      await toggleStatusMutation.mutateAsync({ customerId, isActive: nextStatus })
      toast.success(`Akun ${customerName} berhasil ${nextStatus ? 'diaktifkan' : 'dinonaktifkan'}`)
    } catch (err: unknown) {
      console.error(err)
      const message = err instanceof Error ? err.message : 'Gagal mengubah status akun'
      toast.error(message)
    }
  }

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return customers.filter((customer) => {
      const cCode = customer.country_code === 'MY' ? 'MY' : 'ID'
      if (countryFilter !== 'all' && cCode !== countryFilter) return false
      if (statusFilter === 'active' && !customer.is_active) return false
      if (statusFilter === 'blocked' && customer.is_active) return false
      if (q) {
        const safeName = customer.name || 'User'
        const nameMatch = safeName.toLowerCase().includes(q)
        const emailMatch = customer.email?.toLowerCase().includes(q) || false
        const phoneMatch = customer.phone?.includes(searchQuery.trim()) || false
        return nameMatch || emailMatch || phoneMatch
      }
      return true
    })
  }, [customers, searchQuery, countryFilter, statusFilter])

  const pagination = useClientPagination(filteredCustomers, { initialPageSize: 15 })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <p className="text-neutral-400 text-xs tracking-widest uppercase animate-pulse">
          Memuat data pelanggan...
        </p>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500 text-sm">Gagal memuat data pelanggan.</p>
        <Button onClick={() => refetch()} className="mt-4 text-xs uppercase">
          Coba Lagi
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Manajemen Pelanggan"
        subtitle="Lihat daftar pelanggan terdaftar dan kelola status aktivasi akun mereka."
      >
        <Button
          onClick={() => {
            refetch()
            toast.success('Data diperbarui')
          }}
          variant="outline"
          className="text-xs font-semibold py-2 px-3 border-neutral-200"
        >
          <HandDrawnIcon name="refresh" className="h-3.5 w-3.5 mr-1.5" /> Segarkan
        </Button>
      </AdminPageHeader>

      {/* Search Bar & Filters */}
      <div className="border border-neutral-200 bg-brand-cream p-4 rounded-2xl flex flex-wrap items-center gap-3">
        <AdminSearchInput
          placeholder="Cari pelanggan berdasarkan nama, email, atau telepon..."
          value={searchQuery}
          onChange={(val) => {
            setSearchQuery(val)
            pagination.setPage(1)
          }}
          containerClassName="flex-1 min-w-[200px] max-w-md"
        />
        <select
          value={countryFilter}
          onChange={(e) => {
            setCountryFilter(e.target.value as 'all' | 'ID' | 'MY')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Negara</option>
          <option value="ID">🇮🇩 Indonesia</option>
          <option value="MY">🇲🇾 Malaysia</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | 'active' | 'blocked')
            pagination.setPage(1)
          }}
          className="rounded-xl border border-neutral-300 px-3 py-2 text-xs bg-white"
        >
          <option value="all">Semua Status</option>
          <option value="active">Aktif</option>
          <option value="blocked">Diblokir</option>
        </select>
      </div>

      {/* Customers List Table */}
      <div className="border border-neutral-200 bg-brand-cream rounded-2xl">
        {filteredCustomers.length === 0 ? (
          <div className="text-center py-12 text-neutral-400 text-xs italic">
            {searchQuery
              ? 'Tidak ada pelanggan yang cocok dengan pencarian Anda.'
              : 'Belum ada pelanggan terdaftar.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-sans">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/50 text-neutral-400 uppercase tracking-wider font-semibold">
                  <th className="py-4 px-6">Pelanggan</th>
                  <th className="py-4 px-6">Kontak</th>
                  <th className="py-4 px-6">Bergabung Pada</th>
                  <th className="py-4 px-6 text-center">Status</th>
                  <th className="py-4 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-neutral-700 font-medium">
                {pagination.paginatedItems.map((customer, idx) => (
                  <motion.tr
                    key={customer.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.03 }}
                    className="hover:bg-neutral-50/30"
                  >
                    <td className="py-4 px-6">
                      <div className="flex items-center space-x-3">
                        <div className="h-9 w-9 rounded-2xl bg-neutral-900 text-white flex items-center justify-center text-xs font-bold uppercase shrink-0">
                          {(customer.name || 'U').substring(0, 2)}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-neutral-900 font-bold text-sm">
                              {customer.name || 'No Name'}
                            </p>
                            {customer.country_code === 'MY' ? (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                🇲🇾 MY
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold bg-neutral-100 text-neutral-700 border border-neutral-200">
                                🇮🇩 ID
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-neutral-400 font-mono mt-0.5">
                            {customer.id}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-6 space-y-1">
                      <p className="flex items-center text-neutral-600">
                        <HandDrawnIcon name="mail" className="h-3 w-3 mr-1.5" />
                        <span>{customer.email || '-'}</span>
                      </p>
                      {customer.phone ? (
                        <a
                          href={(() => {
                            let clean = customer.phone.replace(/\D/g, '')
                            if (clean.startsWith('0')) {
                              clean = (customer.country_code === 'MY' ? '60' : '62') + clean.slice(1)
                            }
                            return `https://wa.me/${clean}`
                          })()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center text-neutral-600 hover:text-emerald-700 transition-colors"
                          title="Buka Chat WhatsApp"
                        >
                          <HandDrawnIcon name="whatsapp" className="h-3 w-3 mr-1.5 text-emerald-600" />
                          <span className="hover:underline">{customer.phone}</span>
                        </a>
                      ) : (
                        <p className="flex items-center text-neutral-400">
                          <HandDrawnIcon name="whatsapp" className="h-3 w-3 mr-1.5" />
                          <span>-</span>
                        </p>
                      )}
                    </td>
                    <td className="py-4 px-6">
                      <p className="flex items-center text-neutral-600">
                        <HandDrawnIcon name="clock" className="h-3 w-3 mr-1.5" />
                        <span>{formatDate(customer.created_at)}</span>
                      </p>
                    </td>
                    <td className="py-4 px-6 text-center">
                      <span
                        className={`inline-block text-[9px] uppercase tracking-wider font-bold px-2 py-0.5 rounded-2xl ${customer.is_active
                            ? 'bg-green-50 text-green-700 border border-green-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                      >
                        {customer.is_active ? 'Aktif' : 'Diblokir'}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right flex items-center justify-end space-x-2">
                      <Link href={`/admin/pelanggan/${customer.id}`}>
                        <Button
                          variant="outline"
                          className="text-[10px] py-1.5 px-3 font-bold uppercase border-neutral-200 text-neutral-600 hover:bg-neutral-50"
                        >
                          <HandDrawnIcon name="eye" className="h-3 w-3 mr-1" /> Detail
                        </Button>
                      </Link>
                      {customer.is_active ? (
                        <Button
                          onClick={() =>
                            handleToggleStatus(customer.id, customer.is_active, customer.name)
                          }
                          variant="outline"
                          disabled={toggleStatusMutation.isPending}
                          className="text-[10px] py-1.5 px-3 font-bold uppercase border-red-200 text-red-500 hover:bg-red-50"
                        >
                          <HandDrawnIcon name="close" className="h-3 w-3 mr-1" /> Blokir
                        </Button>
                      ) : (
                        <Button
                          onClick={() =>
                            handleToggleStatus(customer.id, customer.is_active, customer.name)
                          }
                          disabled={toggleStatusMutation.isPending}
                          className="text-[10px] py-1.5 px-3 font-bold uppercase bg-green-600 border border-green-600 hover:bg-green-700 text-white"
                        >
                          <HandDrawnIcon name="check-circle" className="h-3 w-3 mr-1" /> Aktifkan
                        </Button>
                      )}
                    </td>
                  </motion.tr>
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
    </div>
  )
}
