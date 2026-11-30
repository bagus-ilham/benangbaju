'use client'

import React, { useState } from 'react'
import type { UserAddress } from '@/modules/shipping/types'
import { Badge } from '@/shared/components/Badge'
import { Button } from '@/shared/components/Button'
import { HandDrawnIcon, MarketFlagIcon } from '@/shared/components'
import { cn } from '@/lib/utils'
import { useMarket } from '@/shared/stores/marketStore'

interface AddressCardProps {
  address: UserAddress
  onEdit?: (address: UserAddress) => void
  onDelete?: (addressId: string) => void
  onSetDefault?: (addressId: string) => void
  onSelect?: (address: UserAddress) => void
  isSelected?: boolean
  showActions?: boolean
  showSelectButton?: boolean
}

export function AddressCard({
  address,
  onEdit,
  onDelete,
  onSetDefault,
  onSelect,
  isSelected = false,
  showActions = true,
  showSelectButton = false,
}: AddressCardProps): React.JSX.Element {
  const market = useMarket()
  const isMY = market === 'MY' || address.country_code === 'MY'
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div
      onClick={() => onSelect?.(address)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect?.(address)
        }
      }}
      role="button"
      tabIndex={0}
      className={cn(
        'p-5 sm:p-6 border text-sm font-sans relative transition-all duration-300 rounded-2xl cursor-pointer hover:-translate-y-1 hover:shadow-md overflow-hidden',
        isSelected
          ? 'border-brand-plum bg-brand-blue-soft/60 ring-1 ring-brand-plum/70 shadow-xs'
          : 'border-brand-plum/12 bg-brand-card shadow-[0_6px_24px_-12px_rgba(45,38,64,0.08)]'
      )}
    >
      {address.is_default && <div className="card-accent-bar" aria-hidden="true" />}

      <div className="flex justify-between items-start mb-2.5">
        <div className="flex items-center flex-wrap gap-2">
          <span className="font-sans text-sm font-bold uppercase tracking-wider text-brand-plum">
            {address.label}
          </span>
          {address.is_default && (
            <Badge variant="gold" className="text-[9px] py-0.5 px-2.5">
              {isMY ? 'Default' : 'Utama'}
            </Badge>
          )}
          {address.country_code === 'MY' && (
            <span className="inline-flex items-center gap-1 text-[9px] font-bold text-brand-plum bg-brand-blue-soft px-2 py-0.5 rounded-full border border-brand-blue-stroke">
              <MarketFlagIcon market="MY" className="w-3 h-3" />
              <span>MY</span>
            </span>
          )}
        </div>
        {isSelected && (
          <span className="text-brand-plum font-bold">
            <HandDrawnIcon name="check-circle" className="h-4.5 w-4.5" />
          </span>
        )}
      </div>

      <div className="space-y-1 text-neutral-600 mb-4 text-xs">
        <p className="font-bold text-brand-plum text-[13px]">{address.recipient_name}</p>
        <p className="text-neutral-500">{address.phone}</p>
        <p className="mt-1.5 leading-relaxed">{address.full_address}</p>
        <p className="text-[11px] text-neutral-500 font-medium">
          {[address.district_name, address.city_name, address.province_name]
            .filter(Boolean)
            .join(', ')}{' '}
          {address.postal_code}
        </p>
      </div>

      {showActions && (
        <div className="flex flex-wrap gap-2 pt-3.5 border-t border-brand-plum/10 items-center justify-between">
          <div className="flex items-center space-x-3">
            {onEdit && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onEdit(address)
                }}
                className="flex items-center text-xs font-semibold text-neutral-600 hover:text-brand-plum transition duration-150 cursor-pointer"
              >
                <HandDrawnIcon name="edit" className="h-3.5 w-3.5 mr-1" /> {isMY ? 'Edit' : 'Ubah'}
              </button>
            )}
            {onDelete && !address.is_default && (
              confirmDelete ? (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-0.5"
                >
                  <span className="text-[10px] text-red-700 font-semibold">
                    {isMY ? 'Delete?' : 'Hapus?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(address.id)
                      setConfirmDelete(false)
                    }}
                    className="text-[10px] font-bold uppercase text-red-600 hover:text-red-800 cursor-pointer"
                  >
                    {isMY ? 'Yes' : 'Ya'}
                  </button>
                  <span className="text-red-200">·</span>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-[10px] font-bold uppercase text-neutral-500 hover:text-brand-plum cursor-pointer"
                  >
                    {isMY ? 'No' : 'Batal'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    setConfirmDelete(true)
                  }}
                  className="flex items-center text-xs font-semibold text-red-500 hover:text-red-700 transition duration-150 cursor-pointer"
                >
                  <HandDrawnIcon name="trash" className="h-3.5 w-3.5 mr-1" />{' '}
                  {isMY ? 'Delete' : 'Hapus'}
                </button>
              )
            )}
          </div>

          {onSetDefault && !address.is_default && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSetDefault(address.id)
              }}
              className="text-xs text-brand-blue-text hover:text-brand-plum hover:underline font-bold transition duration-150 cursor-pointer"
            >
              {isMY ? 'Set as Default' : 'Jadikan Utama'}
            </button>
          )}
        </div>
      )}

      {showSelectButton && !isSelected && onSelect && (
        <div className="pt-2 border-t border-brand-plum/10">
          <Button
            type="button"
            variant="outline"
            className="w-full text-xs py-1.5"
            onClick={(e) => {
              e.stopPropagation()
              onSelect(address)
            }}
          >
            {isMY ? 'Select This Address' : 'Pilih Alamat Ini'}
          </Button>
        </div>
      )}
    </div>
  )
}
