'use client'

import React, { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { HandDrawnIcon } from '@/shared/components/HandDrawnIcon'
import { cn } from '@/lib/utils'

interface FaqItem {
  q: string
  a: string
}

interface CaraBelanjaFaqProps {
  title: string
  faqs: FaqItem[]
}

export function CaraBelanjaFaq({ title, faqs }: CaraBelanjaFaqProps): React.JSX.Element {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0)

  return (
    <div className="space-y-4 pt-2">
      <div className="space-y-1">
        <span className="inline-block text-sm font-accent font-bold text-brand-blue-text">FAQ</span>
        <h2 className="text-xl font-serif font-semibold tracking-tight text-brand-plum">{title}</h2>
      </div>

      <div className="space-y-2.5">
        {faqs.map((faq, idx) => {
          const isOpen = openFaqIdx === idx
          return (
            <div
              key={idx}
              className="bg-brand-card border border-brand-plum/12 rounded-2xl overflow-hidden shadow-2xs"
            >
              <button
                type="button"
                onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                className="w-full flex items-center justify-between px-5 py-4 text-left text-xs sm:text-sm font-sans font-semibold text-brand-plum hover:bg-brand-gold/25 transition-colors cursor-pointer gap-3"
                aria-expanded={isOpen}
              >
                <span>{faq.q}</span>
                <HandDrawnIcon
                  name="chevron-down"
                  className={cn(
                    'w-4 h-4 shrink-0 text-brand-plum/60 transition-transform duration-200',
                    isOpen && 'rotate-180 text-brand-plum'
                  )}
                />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="overflow-hidden"
                  >
                    <p className="px-5 pb-4 text-xs text-neutral-600 leading-relaxed border-t border-brand-plum/8 pt-3">
                      {faq.a}
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
    </div>
  )
}
