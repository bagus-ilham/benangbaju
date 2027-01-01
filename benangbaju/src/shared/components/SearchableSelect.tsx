'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { HandDrawnIcon } from './HandDrawnIcon'
import { cn } from '@/lib/utils'

export interface SearchableSelectOption {
  value: string
  label: string
  sublabel?: string
  badge?: string
  rightText?: string
  keywords?: string
  disabled?: boolean
}

export type SearchableOption = SearchableSelectOption

export interface SearchableSelectProps {
  options: SearchableSelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  searchPlaceholder?: string
  emptyMessage?: string
  disabled?: boolean
  className?: string
  maxVisibleOptions?: number
  headerExtra?: React.ReactNode
}

/**
 * Reusable searchable combobox replacing long native <select> lists across Admin & ERP.
 * Supports multi-word token search, keyboard navigation, and mobile-friendly touch sizing.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder = '-- Pilih --',
  searchPlaceholder = 'Ketik untuk mencari...',
  emptyMessage = 'Tidak ada data yang cocok.',
  disabled = false,
  className,
  maxVisibleOptions = 60,
  headerExtra,
}: SearchableSelectProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlightIdx, setHighlightIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options.slice(0, maxVisibleOptions)
    const tokens = q.split(/\s+/).filter(Boolean)
    return options
      .filter((opt) => {
        const haystack =
          `${opt.label} ${opt.sublabel || ''} ${opt.badge || ''} ${opt.keywords || ''}`.toLowerCase()
        return tokens.every((tok) => haystack.includes(tok))
      })
      .slice(0, maxVisibleOptions)
  }, [options, query, maxVisibleOptions])

  const safeHighlight = Math.min(highlightIdx, Math.max(0, filteredOptions.length - 1))

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [open])

  const handleOpen = () => {
    if (disabled) return
    setOpen((prev) => {
      const next = !prev
      if (next) {
        setQuery('')
        setHighlightIdx(0)
        setTimeout(() => inputRef.current?.focus(), 0)
      }
      return next
    })
  }

  const handleSelect = (opt: SearchableSelectOption) => {
    if (opt.disabled) return
    onChange(opt.value)
    setOpen(false)
    setQuery('')
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIdx((prev) => Math.min(filteredOptions.length - 1, prev + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIdx((prev) => Math.max(0, prev - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const target = filteredOptions[safeHighlight]
      if (target) handleSelect(target)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
    }
  }

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        type="button"
        disabled={disabled}
        onClick={handleOpen}
        className={cn(
          'w-full flex items-center justify-between gap-2 rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-left text-xs transition focus:outline-none focus:ring-2 focus:ring-brand-plum/30 focus:border-brand-plum disabled:bg-neutral-100 disabled:cursor-not-allowed cursor-pointer',
          open && 'border-brand-plum ring-2 ring-brand-plum/20'
        )}
      >
        <span className="truncate flex-1">
          {selectedOption ? (
            <span className="font-medium text-brand-plum">
              {selectedOption.badge && (
                <span className="font-mono text-[10px] font-bold text-neutral-500 mr-1.5">
                  [{selectedOption.badge}]
                </span>
              )}
              {selectedOption.label}
              {selectedOption.rightText && (
                <span className="ml-1.5 text-[10px] text-neutral-500">
                  ({selectedOption.rightText})
                </span>
              )}
            </span>
          ) : (
            <span className="text-neutral-400">{placeholder}</span>
          )}
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {value && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
              }}
              className="p-0.5 text-neutral-400 hover:text-red-500"
              title="Kosongkan pilihan"
            >
              <HandDrawnIcon name="close" size={12} />
            </span>
          )}
          <HandDrawnIcon
            name="chevron-down"
            size={13}
            className={cn('text-neutral-400 transition-transform', open && 'rotate-180')}
          />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-xl border border-brand-plum/20 bg-white shadow-lg overflow-hidden">
          <div className="p-2 border-b border-neutral-100 bg-brand-cream/40 space-y-1.5">
            <div className="relative">
              <HandDrawnIcon
                name="search"
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setHighlightIdx(0)
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-neutral-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:border-brand-plum"
              />
            </div>
            {headerExtra}
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-neutral-50">
            {filteredOptions.length === 0 ? (
              <p className="py-5 px-3 text-center text-[11px] text-neutral-400 italic">
                {emptyMessage}
              </p>
            ) : (
              filteredOptions.map((opt, idx) => {
                const isSelected = opt.value === value
                const isHighlighted = idx === safeHighlight
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={opt.disabled}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    onClick={() => handleSelect(opt)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-xs transition flex items-start justify-between gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
                      isSelected
                        ? 'bg-brand-gold/35 text-brand-plum font-semibold'
                        : isHighlighted
                          ? 'bg-brand-cream/70 text-brand-plum'
                          : 'hover:bg-neutral-50 text-neutral-700'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {opt.badge && (
                          <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-brand-plum">
                            {opt.badge}
                          </span>
                        )}
                        <span className="truncate font-medium">{opt.label}</span>
                      </div>
                      {opt.sublabel && (
                        <p className="text-[10px] text-neutral-500 mt-0.5 truncate">
                          {opt.sublabel}
                        </p>
                      )}
                    </div>
                    {opt.rightText && (
                      <span className="text-[10px] font-semibold text-neutral-600 whitespace-nowrap shrink-0 mt-0.5">
                        {opt.rightText}
                      </span>
                    )}
                  </button>
                )
              })
            )}
            {options.length > maxVisibleOptions && !query.trim() && (
              <p className="py-1.5 px-3 text-center text-[10px] text-neutral-400 bg-neutral-50">
                Menampilkan {maxVisibleOptions} dari {options.length} data — ketik kata kunci untuk mencari lebih spesifik.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

