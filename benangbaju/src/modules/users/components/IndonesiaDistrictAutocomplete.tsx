'use client'

import React, { useState, useEffect, useRef, useId } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Input, HandDrawnIcon } from '@/shared/components'
import { useDistrictSearch } from '@/modules/shipping/hooks/useShipping'
import { useDebounce } from '@/shared/hooks/useDebounce'
import type { District } from '@/modules/shipping/types'
import { cn } from '@/lib/utils'

interface IndonesiaDistrictAutocompleteProps {
  value: string
  onChange: (value: string) => void
  onSelectDistrict: (district: District) => void
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const trimmed = query.trim()
  if (trimmed.length < 2) return text
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark
        key={idx}
        className="bg-brand-gold/80 text-brand-plum font-bold rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  )
}

export function IndonesiaDistrictAutocomplete({
  value,
  onChange,
  onSelectDistrict,
}: IndonesiaDistrictAutocompleteProps): React.JSX.Element {
  const debouncedQuery = useDebounce(value, 350)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [focusedIndex, setFocusedIndex] = useState(-1)

  const { data: searchResultsRes, isFetching } = useDistrictSearch(debouncedQuery)
  const searchResults = searchResultsRes?.data || []

  const listboxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxId = useId()

  const hasMinChars = value.trim().length >= 2
  const isDropdownVisible =
    showSuggestions &&
    hasMinChars &&
    (isFetching || searchResults.length > 0 || debouncedQuery.trim().length >= 2)

  const handleSelect = (district: District) => {
    onSelectDistrict(district)
    setShowSuggestions(false)
    setFocusedIndex(-1)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return

    switch (e.key) {
      case 'ArrowDown':
        if (searchResults.length === 0) return
        e.preventDefault()
        setFocusedIndex((prev) => (prev < searchResults.length - 1 ? prev + 1 : prev))
        break
      case 'ArrowUp':
        if (searchResults.length === 0) return
        e.preventDefault()
        setFocusedIndex((prev) => (prev > 0 ? prev - 1 : prev))
        break
      case 'Enter':
        if (focusedIndex >= 0 && focusedIndex < searchResults.length) {
          e.preventDefault()
          handleSelect(searchResults[focusedIndex])
        }
        break
      case 'Escape':
        e.preventDefault()
        setShowSuggestions(false)
        setFocusedIndex(-1)
        break
    }
  }

  useEffect(() => {
    if (showSuggestions && focusedIndex >= 0 && listboxRef.current) {
      const optionEl = listboxRef.current.children[focusedIndex] as HTMLElement
      if (optionEl) {
        const listbox = listboxRef.current
        const optionTop = optionEl.offsetTop
        const optionBottom = optionTop + optionEl.offsetHeight
        const listboxTop = listbox.scrollTop
        const listboxBottom = listboxTop + listbox.clientHeight

        if (optionTop < listboxTop) {
          listbox.scrollTop = optionTop
        } else if (optionBottom > listboxBottom) {
          listbox.scrollTop = optionBottom - listbox.clientHeight
        }
      }
    }
  }, [focusedIndex, showSuggestions])

  return (
    <div className="relative">
      <Input
        ref={inputRef}
        label="Cari Kota / Kecamatan (Ketik min. 2 karakter)*"
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setShowSuggestions(true)
          setFocusedIndex(-1)
        }}
        onFocus={() => {
          if (value.trim().length >= 2) setShowSuggestions(true)
        }}
        onBlur={() => {
          setTimeout(() => setShowSuggestions(false), 220)
        }}
        onKeyDown={handleKeyDown}
        placeholder="Cari cth: Kebayoran Baru atau Bandung..."
        helperText="Pencarian otomatis mengisi provinsi, kota, kecamatan, dan kode pos."
        leftIcon={<HandDrawnIcon name="search" className="w-4 h-4 text-brand-plum/55" />}
        rightIcon={
          isFetching ? (
            <img
              src="/image/svg/logo/logo-jarum-benang.svg"
              alt=""
              className="w-3.5 h-3.5 animate-[spin_3s_linear_infinite] object-contain"
              aria-hidden="true"
            />
          ) : value ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange('')
                setShowSuggestions(false)
                inputRef.current?.focus()
              }}
              className="p-0.5 text-neutral-400 hover:text-brand-plum cursor-pointer"
              aria-label="Hapus pencarian kecamatan"
            >
              <HandDrawnIcon name="close" className="w-3.5 h-3.5" />
            </button>
          ) : null
        }
        aria-expanded={isDropdownVisible}
        aria-autocomplete="list"
        aria-controls={isDropdownVisible ? listboxId : undefined}
        aria-activedescendant={
          focusedIndex >= 0 ? `${listboxId}-opt-${focusedIndex}` : undefined
        }
        role="combobox"
      />

      <AnimatePresence>
        {isDropdownVisible && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute z-50 w-full bg-brand-card border border-brand-plum/12 shadow-[0_18px_48px_-12px_rgba(45,38,64,0.2)] rounded-2xl overflow-hidden mt-2 font-sans text-xs outline-none"
          >
            <div className="card-accent-bar" aria-hidden="true" />

            {isFetching && searchResults.length === 0 ? (
              <div className="px-4 py-4 flex items-center justify-center gap-2 text-brand-plum/70">
                <img
                  src="/image/svg/logo/logo-jarum-benang.svg"
                  alt=""
                  className="w-3.5 h-3.5 animate-[spin_3s_linear_infinite] object-contain"
                  aria-hidden="true"
                />
                <span className="text-[11px] font-medium">Mencari wilayah kecamatan...</span>
              </div>
            ) : searchResults.length > 0 ? (
              <div
                ref={listboxRef}
                id={listboxId}
                role="listbox"
                className="max-h-56 overflow-y-auto p-1.5 pt-2 space-y-0.5"
              >
                {searchResults.map((district, index) => (
                  <div
                    key={district.id}
                    id={`${listboxId}-opt-${index}`}
                    role="option"
                    aria-selected={focusedIndex === index}
                    onMouseDown={(e) => {
                      e.preventDefault()
                      handleSelect(district)
                    }}
                    onClick={() => handleSelect(district)}
                    onMouseMove={() => setFocusedIndex(index)}
                    className={cn(
                      'px-3 py-2.5 cursor-pointer transition-colors select-none text-left rounded-xl flex items-center justify-between gap-3',
                      focusedIndex === index
                        ? 'bg-brand-blue-soft/80 text-brand-plum'
                        : 'hover:bg-brand-gold/35 text-neutral-800'
                    )}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-brand-plum truncate">
                        {renderHighlightedText(
                          `${district.district_name}, ${district.city_name}`,
                          value
                        )}
                      </p>
                      <p className="text-[10px] text-neutral-500 uppercase tracking-wider mt-0.5 truncate">
                        {district.province_name}
                      </p>
                    </div>
                    {district.postal_code && (
                      <span className="text-[10px] font-bold text-brand-plum/80 bg-brand-cream border border-brand-plum/12 px-2 py-0.5 rounded-full shrink-0">
                        {district.postal_code}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="px-4 py-4 text-center text-[11px] text-neutral-500">
                Kecamatan tidak ditemukan untuk &ldquo;{debouncedQuery}&rdquo;. Silakan pilih provinsi secara manual di bawah.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div aria-live="polite" className="sr-only">
        {showSuggestions ? `${searchResults.length} hasil ditemukan.` : ''}
      </div>
    </div>
  )
}
