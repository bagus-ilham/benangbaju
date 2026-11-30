'use client'

import React, { createContext, useContext, useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { cn } from '@/lib/utils'

interface DropdownMenuContextValue {
  isOpen: boolean
  setIsOpen: (val: boolean) => void
  closeMenu: () => void
}

const DropdownMenuContext = createContext<DropdownMenuContextValue | undefined>(undefined)

export function DropdownMenu({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleOutsideClick)
      document.addEventListener('keydown', handleKeyDown)
    }

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  return (
    <DropdownMenuContext.Provider value={{ isOpen, setIsOpen, closeMenu: () => setIsOpen(false) }}>
      <div className="relative inline-block text-left" ref={menuRef}>
        {children}
      </div>
    </DropdownMenuContext.Provider>
  )
}

export function DropdownMenuTrigger({
  children,
  asChild = false,
}: {
  children: React.ReactNode
  asChild?: boolean
}) {
  const ctx = useContext(DropdownMenuContext)
  if (!ctx) throw new Error('DropdownMenuTrigger must be used within DropdownMenu')

  if (asChild) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const child = React.Children.only(children) as React.ReactElement<any>
    return React.cloneElement(child, {
      onClick: (e: React.MouseEvent) => {
        if (child.props && typeof child.props.onClick === 'function') {
          child.props.onClick(e)
        }
        ctx.setIsOpen(!ctx.isOpen)
      },
      'aria-expanded': ctx.isOpen,
      'aria-haspopup': 'menu',
    })
  }

  return (
    <button
      type="button"
      onClick={() => ctx.setIsOpen(!ctx.isOpen)}
      aria-expanded={ctx.isOpen}
      aria-haspopup="menu"
      className="cursor-pointer"
    >
      {children}
    </button>
  )
}

export function DropdownMenuContent({
  children,
  className,
  align = 'right',
}: {
  children: React.ReactNode
  className?: string
  align?: 'left' | 'right' | 'center'
}) {
  const ctx = useContext(DropdownMenuContext)
  if (!ctx) throw new Error('DropdownMenuContent must be used within DropdownMenu')

  return (
    <AnimatePresence>
      {ctx.isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: -6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className={cn(
            'absolute z-50 mt-2 min-w-[180px] bg-brand-card border border-brand-plum/12 rounded-2xl shadow-[0_18px_48px_-12px_rgba(45,38,64,0.2)] p-1.5 pt-2 outline-none font-sans overflow-hidden space-y-0.5',
            {
              'right-0 origin-top-right': align === 'right',
              'left-0 origin-top-left': align === 'left',
              'left-1/2 -translate-x-1/2 origin-top': align === 'center',
            },
            className
          )}
          role="menu"
        >
          <div className="card-accent-bar" aria-hidden="true" />
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function DropdownMenuItem({
  children,
  onClick,
  className,
  disabled = false,
  destructive = false,
  active = false,
  icon,
}: {
  children: React.ReactNode
  onClick?: () => void
  className?: string
  disabled?: boolean
  destructive?: boolean
  active?: boolean
  icon?: React.ReactNode
}) {
  const ctx = useContext(DropdownMenuContext)
  if (!ctx) throw new Error('DropdownMenuItem must be used within DropdownMenu')

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onClick?.()
          ctx.closeMenu()
        }
      }}
      className={cn(
        'w-full text-left px-3 py-2.5 text-xs font-sans transition-colors duration-200 flex items-center justify-between gap-2.5 rounded-xl cursor-pointer',
        disabled
          ? 'opacity-50 cursor-not-allowed text-neutral-400'
          : destructive
            ? 'text-red-600 hover:bg-red-50 font-medium'
            : active
              ? 'bg-brand-blue-soft/85 text-brand-plum font-bold'
              : 'text-neutral-600 hover:bg-brand-gold/45 hover:text-brand-plum font-medium',
        className
      )}
    >
      <span className="flex items-center gap-2 min-w-0 truncate">
        {icon && <span className="shrink-0 flex items-center">{icon}</span>}
        <span className="truncate">{children}</span>
      </span>
      {active && (
        <span className="w-4 h-4 rounded-full bg-brand-plum text-brand-cream flex items-center justify-center shrink-0">
          <HandDrawnIcon name="check" className="w-2.5 h-2.5 brightness-0 invert" aria-hidden="true" />
        </span>
      )}
    </button>
  )
}
