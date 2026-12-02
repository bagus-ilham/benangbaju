'use client'

import React, { useState, useRef, useEffect, useId, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { useMarket } from '@/shared/stores/marketStore'
import { cn } from '@/lib/utils'

export interface SelectOption {
  label: string
  value: string
}

export interface SelectProps extends Omit<
  React.SelectHTMLAttributes<HTMLSelectElement>,
  'onChange' | 'value'
> {
  label?: string
  options: SelectOption[]
  value?: string
  onChange?: (value: string) => void
  error?: string
  helperText?: string
  placeholder?: string
  searchable?: boolean
  searchPlaceholder?: string
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      className,
      label,
      options,
      value,
      onChange,
      error,
      helperText,
      placeholder: placeholderProp,
      searchable,
      searchPlaceholder: searchPlaceholderProp,
      id: idProp,
      disabled,
      ...props
    },
    ref
  ) => {
    const market = useMarket()
    const isMY = market === 'MY'
    const placeholder = placeholderProp ?? (isMY ? 'Select an option...' : 'Pilih salah satu...')
    const searchPlaceholder = searchPlaceholderProp ?? (isMY ? 'Search options...' : 'Cari opsi...')
    const [isOpen, setIsOpen] = useState(false)
    const [openUpward, setOpenUpward] = useState(false)
    const [searchTerm, setSearchTerm] = useState('')
    const [focusedIndex, setFocusedIndex] = useState<number>(-1)

    const containerRef = useRef<HTMLDivElement>(null)
    const buttonRef = useRef<HTMLButtonElement>(null)
    const listboxRef = useRef<HTMLDivElement>(null)
    const searchInputRef = useRef<HTMLInputElement>(null)

    const generatedId = useId()
    const selectId = idProp ?? generatedId
    const errorId = `${selectId}-error`
    const helperId = `${selectId}-helper`
    const listboxId = `${selectId}-listbox`

    const isSearchable = searchable ?? options.length > 8

    const describedBy =
      [error ? errorId : null, helperText && !error ? helperId : null].filter(Boolean).join(' ') ||
      undefined

    const selectedOption = options.find((opt) => opt.value === value)

    const filteredOptions = useMemo(() => {
      if (!isSearchable || !searchTerm.trim()) return options
      const lower = searchTerm.trim().toLowerCase()
      return options.filter((opt) => opt.label.toLowerCase().includes(lower))
    }, [options, isSearchable, searchTerm])

    const selectedFilteredIndex = filteredOptions.findIndex((opt) => opt.value === value)

    const closeDropdown = useCallback(() => {
      setIsOpen(false)
      setSearchTerm('')
    }, [])

    const toggleOpen = useCallback(() => {
      if (disabled) return
      setIsOpen((prev) => {
        const next = !prev
        if (next && buttonRef.current && typeof window !== 'undefined') {
          const rect = buttonRef.current.getBoundingClientRect()
          const spaceBelow = window.innerHeight - rect.bottom
          const spaceAbove = rect.top
          setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow)
        } else if (!next) {
          setSearchTerm('')
        }
        return next
      })
    }, [disabled])

    useEffect(() => {
      const handleOutsideClick = (e: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
          closeDropdown()
        }
      }

      if (isOpen) {
        document.addEventListener('mousedown', handleOutsideClick)
      }

      return () => {
        document.removeEventListener('mousedown', handleOutsideClick)
      }
    }, [isOpen, closeDropdown])

    // Reset focused index & focus search input if searchable when opened
    useEffect(() => {
      if (isOpen) {
        setFocusedIndex(selectedFilteredIndex >= 0 ? selectedFilteredIndex : 0)
        if (isSearchable) {
          const timer = setTimeout(() => searchInputRef.current?.focus(), 30)
          return () => clearTimeout(timer)
        }
      }
    }, [isOpen, isSearchable, selectedFilteredIndex])

    // Scroll active item into view
    useEffect(() => {
      if (isOpen && focusedIndex >= 0 && listboxRef.current) {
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
    }, [focusedIndex, isOpen])

    const handleSelect = useCallback(
      (val: string) => {
        onChange?.(val)
        closeDropdown()
        buttonRef.current?.focus()
      },
      [onChange, closeDropdown]
    )

    const handleKeyDown = (
      e: React.KeyboardEvent<HTMLButtonElement | HTMLDivElement | HTMLInputElement>
    ) => {
      if (disabled) return

      switch (e.key) {
        case 'Enter':
          e.preventDefault()
          if (!isOpen) {
            toggleOpen()
          } else if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
            handleSelect(filteredOptions[focusedIndex].value)
          }
          break
        case ' ':
          if (e.currentTarget.tagName === 'INPUT') break
          e.preventDefault()
          if (!isOpen) {
            toggleOpen()
          } else if (focusedIndex >= 0 && focusedIndex < filteredOptions.length) {
            handleSelect(filteredOptions[focusedIndex].value)
          }
          break
        case 'ArrowDown':
          e.preventDefault()
          if (!isOpen) {
            toggleOpen()
          } else {
            setFocusedIndex((prev) => (prev < filteredOptions.length - 1 ? prev + 1 : prev))
          }
          break
        case 'ArrowUp':
          e.preventDefault()
          if (!isOpen) {
            toggleOpen()
          } else {
            setFocusedIndex((prev) => (prev > 0 ? prev - 1 : prev))
          }
          break
        case 'Escape':
          if (isOpen) {
            e.preventDefault()
            e.stopPropagation()
            closeDropdown()
            buttonRef.current?.focus()
          }
          break
        case 'Tab':
          if (isOpen) {
            closeDropdown()
          }
          break
      }
    }

    return (
      <div className="w-full flex flex-col space-y-1" ref={containerRef}>
        {label && (
          <label
            htmlFor={selectId}
            className="text-[10px] uppercase tracking-wider font-sans font-bold text-brand-plum/80 transition-colors duration-200"
          >
            {label}
          </label>
        )}

        <div className="relative group">
          {/* Hidden native select for form integration and standard behavior */}
          <select
            ref={ref}
            id={selectId}
            value={value}
            onChange={(e) => onChange?.(e.target.value)}
            disabled={disabled}
            className="sr-only"
            aria-hidden="true"
            tabIndex={-1}
            {...props}
          >
            <option value="" disabled>
              {placeholder}
            </option>
            {options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Custom Select Trigger */}
          <button
            ref={buttonRef}
            type="button"
            disabled={disabled}
            onClick={toggleOpen}
            onKeyDown={handleKeyDown}
            className={cn(
              'w-full flex items-center justify-between bg-brand-card text-xs px-4 py-3.5 border border-brand-plum/15 hover:border-brand-plum/30 rounded-xl text-left transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-brand-gold/40 focus:shadow-xs disabled:opacity-50 disabled:cursor-not-allowed font-sans cursor-pointer',
              {
                'border-brand-gold-stroke bg-white ring-4 ring-brand-gold/40 shadow-xs': isOpen,
                'border-red-500 focus:border-red-500 focus:ring-red-500/10': error,
                'text-neutral-400': !selectedOption,
                'text-brand-plum font-semibold': selectedOption,
              },
              className
            )}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listboxId : undefined}
            aria-describedby={describedBy}
          >
            <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
            <HandDrawnIcon
              name="chevron-down"
              className={cn(
                'w-4 h-4 text-brand-plum/55 transition-transform duration-300 shrink-0 ml-2',
                {
                  'rotate-180 text-brand-plum': isOpen,
                }
              )}
              aria-hidden="true"
            />
          </button>

          {/* Dropdown Menu */}
          <AnimatePresence>
            {isOpen && (
              <motion.div
                initial={{ opacity: 0, y: openUpward ? 8 : -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: openUpward ? 6 : -6, scale: 0.98 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  'absolute z-50 w-full bg-brand-card border border-brand-plum/12 rounded-2xl shadow-[0_18px_48px_-12px_rgba(45,38,64,0.2)] overflow-hidden outline-none font-sans',
                  openUpward ? 'bottom-full mb-2 origin-bottom' : 'top-full mt-2 origin-top'
                )}
              >
                <div className="card-accent-bar" aria-hidden="true" />

                {isSearchable && (
                  <div className="p-2 pt-2.5 border-b border-brand-plum/10 bg-brand-cream/55">
                    <div className="relative flex items-center">
                      <HandDrawnIcon
                        name="search"
                        className="w-3.5 h-3.5 text-brand-plum/50 absolute left-3 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchTerm}
                        onChange={(e) => {
                          setSearchTerm(e.target.value)
                          setFocusedIndex(0)
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder={searchPlaceholder}
                        className="w-full bg-white text-xs pl-8 pr-7 py-2 rounded-xl border border-brand-plum/12 focus:border-brand-gold-stroke focus:ring-2 focus:ring-brand-gold/35 outline-none text-brand-plum placeholder:text-neutral-400 font-sans"
                      />
                      {searchTerm && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchTerm('')
                            setFocusedIndex(0)
                            searchInputRef.current?.focus()
                          }}
                          className="absolute right-2.5 text-neutral-400 hover:text-brand-plum p-0.5 cursor-pointer"
                          aria-label={isMY ? 'Clear search' : 'Hapus pencarian'}
                        >
                          <HandDrawnIcon name="close" className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <div
                  ref={listboxRef}
                  id={listboxId}
                  role="listbox"
                  tabIndex={-1}
                  onKeyDown={handleKeyDown}
                  aria-activedescendant={
                    focusedIndex >= 0 ? `${selectId}-opt-${focusedIndex}` : undefined
                  }
                  className="max-h-56 overflow-y-auto p-1.5 pt-2 space-y-0.5"
                >
                  {filteredOptions.length === 0 ? (
                    <div className="px-4 py-4 text-xs text-neutral-500 text-center font-sans">
                      {searchTerm
                        ? isMY
                          ? `No results for "${searchTerm}"`
                          : `Tidak ada hasil untuk "${searchTerm}"`
                        : isMY
                          ? 'No options available'
                          : 'Tidak ada opsi'}
                    </div>
                  ) : (
                    filteredOptions.map((opt, index) => {
                      const isSelected = opt.value === value
                      const isFocused = index === focusedIndex

                      return (
                        <div
                          key={opt.value}
                          id={`${selectId}-opt-${index}`}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelect(opt.value)}
                          onMouseMove={() => setFocusedIndex(index)}
                          className={cn(
                            'flex items-center justify-between px-3 py-2.5 text-xs font-sans cursor-pointer transition-colors rounded-xl gap-2',
                            isSelected
                              ? 'bg-brand-blue-soft/85 text-brand-plum font-bold'
                              : isFocused
                                ? 'bg-brand-gold/45 text-brand-plum font-medium'
                                : 'text-neutral-600 hover:bg-brand-gold/35 hover:text-brand-plum'
                          )}
                        >
                          <span className="truncate">{opt.label}</span>
                          {isSelected && (
                            <span className="w-4 h-4 rounded-full bg-brand-plum text-brand-cream flex items-center justify-center shrink-0">
                              <HandDrawnIcon
                                name="check"
                                className="w-2.5 h-2.5 brightness-0 invert"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </div>
                      )
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {error && (
          <span id={errorId} className="text-[10px] text-red-500 tracking-wide font-sans">
            {error}
          </span>
        )}

        {!error && helperText && (
          <span id={helperId} className="text-[10px] text-neutral-500 tracking-wide font-sans">
            {helperText}
          </span>
        )}
        {props.name && <input type="hidden" name={props.name} value={value ?? ''} />}
      </div>
    )
  }
)

Select.displayName = 'Select'
