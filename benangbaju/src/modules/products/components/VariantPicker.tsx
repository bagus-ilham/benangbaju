'use client'
/* eslint-disable react-hooks/set-state-in-effect */

import React, { useMemo } from 'react'
import { motion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { ProductVariant } from '@/modules/products/types'
import { useMarket } from '@/shared/stores/marketStore'
import { translateVariantAttrName } from '@/lib/i18n'

interface VariantPickerProps {
  variants: ProductVariant[]
  selectedVariantId: string | null
  onVariantSelect: (variant: ProductVariant | null, isUserInitiated?: boolean) => void
}

const COLOR_SWATCH_KEYWORDS: Array<{ keywords: string[]; hex: string }> = [
  { keywords: ['hitam', 'black', 'jet black', 'onyx'], hex: '#1F1F23' },
  { keywords: ['broken white', 'ivory', 'off white', 'bw'], hex: '#F6F4EE' },
  { keywords: ['putih', 'white'], hex: '#FFFFFF' },
  { keywords: ['cream', 'krem', 'oat', 'beige', 'sand', 'ecru'], hex: '#EFE6D5' },
  { keywords: ['navy', 'dongker'], hex: '#1E2D4D' },
  { keywords: ['sky', 'baby blue', 'pastel blue', 'powder blue'], hex: '#B9D6E3' },
  { keywords: ['biru', 'blue', 'denim', 'cobalt'], hex: '#4B749F' },
  { keywords: ['sage', 'mint', 'matcha', 'pistachio'], hex: '#A8B89E' },
  { keywords: ['olive', 'army', 'hijau', 'green', 'emerald'], hex: '#556B4E' },
  { keywords: ['dusty pink', 'blush', 'rose', 'pink', 'salem', 'peach'], hex: '#E3B5B8' },
  { keywords: ['maroon', 'burgundy', 'wine', 'merah', 'red', 'terracotta'], hex: '#7A2835' },
  { keywords: ['mocca', 'moka', 'taupe', 'khaki', 'coklat', 'cokelat', 'brown', 'caramel', 'choco'], hex: '#9C7E65' },
  { keywords: ['abu', 'grey', 'gray', 'charcoal', 'silver'], hex: '#8E9299' },
  { keywords: ['plum', 'ungu', 'lilac', 'lavender', 'mauve'], hex: '#8B749B' },
  { keywords: ['butter', 'yellow', 'kuning', 'mustard', 'gold'], hex: '#F0DC8A' },
]

function resolveColorHex(val: string): string | null {
  const lower = val.trim().toLowerCase()
  for (const entry of COLOR_SWATCH_KEYWORDS) {
    if (entry.keywords.some((kw) => lower.includes(kw))) {
      return entry.hex
    }
  }
  return null
}

function isColorAttrName(attrName: string): boolean {
  const lower = attrName.trim().toLowerCase()
  return lower.includes('warna') || lower.includes('color') || lower.includes('colour')
}

export function VariantPicker({
  variants,
  selectedVariantId,
  onVariantSelect,
}: VariantPickerProps): React.JSX.Element | null {
  const market = useMarket()
  const isMY = market === 'MY'

  const attributeGroups = useMemo(() => {
    const groups: Record<string, string[]> = {}

    variants.forEach((v) => {
      v.product_variant_attrs?.forEach((attr) => {
        const name = attr.attr_name
        const val = attr.attr_value
        if (!groups[name]) {
          groups[name] = []
        }
        if (!groups[name].includes(val)) {
          groups[name].push(val)
        }
      })
    })

    return groups
  }, [variants])

  const attributeKeys = useMemo(() => Object.keys(attributeGroups), [attributeGroups])

  const [selectedValues, setSelectedValues] = React.useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    const defaultVariant =
      variants.find((v) => v.is_active && (isMY ? (v.stock_my ?? 0) > 0 : v.stock > 0)) ||
      variants.find((v) => v.is_active) ||
      variants[0]

    if (defaultVariant && defaultVariant.product_variant_attrs) {
      defaultVariant.product_variant_attrs.forEach((attr) => {
        initial[attr.attr_name] = attr.attr_value
      })
    }
    return initial
  })

  const onVariantSelectRef = React.useRef(onVariantSelect)
  const userInitiatedRef = React.useRef(false)
  React.useEffect(() => {
    onVariantSelectRef.current = onVariantSelect
  }, [onVariantSelect])

  React.useEffect(() => {
    const isCurrentValidAndInStock = variants.some((v) => {
      if (!v.is_active || !v.product_variant_attrs || v.product_variant_attrs.length === 0) {
        return false
      }
      const stock = isMY
        ? v.price_myr != null && Number(v.price_myr) > 0
          ? (v.stock_my ?? 0)
          : 0
        : v.stock
      if (stock <= 0) return false
      return v.product_variant_attrs.every((attr) => selectedValues[attr.attr_name] === attr.attr_value)
    })

    if (!isCurrentValidAndInStock) {
      const nextDefault =
        variants.find((v) => {
          if (!v.is_active) return false
          return isMY
            ? v.price_myr != null && Number(v.price_myr) > 0 && (v.stock_my ?? 0) > 0
            : v.stock > 0
        }) ||
        variants.find((v) => v.is_active) ||
        variants[0]

      if (nextDefault?.product_variant_attrs) {
        const vals: Record<string, string> = {}
        nextDefault.product_variant_attrs.forEach((attr) => {
          vals[attr.attr_name] = attr.attr_value
        })
        setSelectedValues(vals)
      } else if (variants.length === 0) {
        setSelectedValues({})
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMY, variants])

  React.useEffect(() => {
    if (selectedVariantId) {
      const selectedVariant = variants.find((v) => v.id === selectedVariantId)
      if (selectedVariant && selectedVariant.product_variant_attrs) {
        const vals: Record<string, string> = {}
        selectedVariant.product_variant_attrs.forEach((attr) => {
          vals[attr.attr_name] = attr.attr_value
        })
        setSelectedValues(vals)
      }
    }
  }, [selectedVariantId, variants])

  const visibleOptionsMap = useMemo(() => {
    const visibleMap: Record<string, string[]> = {}

    attributeKeys.forEach((attrName, keyIdx) => {
      const allValues = attributeGroups[attrName] || []
      const precedingKeys = attributeKeys.slice(0, keyIdx)

      const filtered = allValues.filter((value) => {
        return variants.some((v) => {
          if (!v.is_active) return false
          const hasThisAttr = v.product_variant_attrs?.some(
            (a) => a.attr_name === attrName && a.attr_value === value
          )
          if (!hasThisAttr) return false

          return precedingKeys.every((pKey) => {
            const pVal = selectedValues[pKey]
            if (!pVal) return true
            return v.product_variant_attrs?.some(
              (a) => a.attr_name === pKey && a.attr_value === pVal
            )
          })
        })
      })

      visibleMap[attrName] = filtered.length > 0 ? filtered : allValues
    })

    return visibleMap
  }, [attributeKeys, attributeGroups, variants, selectedValues])

  const disabledOptionsMap = useMemo(() => {
    const disabledMap: Record<string, Record<string, boolean>> = {}

    attributeKeys.forEach((attrName, keyIdx) => {
      disabledMap[attrName] = {}
      const visibleVals = visibleOptionsMap[attrName] || attributeGroups[attrName] || []
      const precedingKeys = attributeKeys.slice(0, keyIdx)

      visibleVals.forEach((value) => {
        const matchingVariants = variants.filter((v) => {
          if (!v.is_active) return false
          const hasThisAttr = v.product_variant_attrs?.some(
            (a) => a.attr_name === attrName && a.attr_value === value
          )
          if (!hasThisAttr) return false

          return precedingKeys.every((pKey) => {
            const pVal = selectedValues[pKey]
            if (!pVal) return true
            return v.product_variant_attrs?.some(
              (a) => a.attr_name === pKey && a.attr_value === pVal
            )
          })
        })

        const totalStock = matchingVariants.reduce((sum, v) => {
          const stock = isMY
            ? v.price_myr != null && Number(v.price_myr) > 0
              ? (v.stock_my ?? 0)
              : 0
            : v.stock
          return sum + stock
        }, 0)
        disabledMap[attrName][value] = totalStock <= 0
      })
    })

    return disabledMap
  }, [attributeKeys, attributeGroups, visibleOptionsMap, variants, selectedValues, isMY])

  React.useEffect(() => {
    const isUserInitiated = userInitiatedRef.current
    userInitiatedRef.current = false

    const matchedVariant = variants.find((v) => {
      if (!v.is_active || !v.product_variant_attrs || v.product_variant_attrs.length === 0) {
        return false
      }

      return v.product_variant_attrs.every((attr) => {
        return selectedValues[attr.attr_name] === attr.attr_value
      })
    })

    if (matchedVariant) {
      onVariantSelectRef.current(matchedVariant, isUserInitiated)
    } else {
      onVariantSelectRef.current(null, isUserInitiated)
    }
  }, [selectedValues, variants])

  const handleSelect = (attrName: string, value: string) => {
    if (selectedValues[attrName] === value) {
      const currentMatched = variants.find(
        (v) =>
          v.is_active &&
          v.product_variant_attrs?.length &&
          v.product_variant_attrs.every((attr) => selectedValues[attr.attr_name] === attr.attr_value)
      )
      if (currentMatched) {
        onVariantSelectRef.current(currentMatched, true)
      }
      return
    }

    userInitiatedRef.current = true
    setSelectedValues((prev) => {
      const next = { ...prev, [attrName]: value }

      attributeKeys.forEach((otherName) => {
        if (otherName !== attrName && next[otherName]) {
          const isValidStill = variants.some((v) => {
            if (!v.is_active) return false
            const hasThis = v.product_variant_attrs?.some(
              (a) => a.attr_name === attrName && a.attr_value === value
            )
            const hasOther = v.product_variant_attrs?.some(
              (a) => a.attr_name === otherName && a.attr_value === next[otherName]
            )
            return hasThis && hasOther
          })

          if (!isValidStill) {
            delete next[otherName]
            const validOthers = (attributeGroups[otherName] || []).filter((val) =>
              variants.some((v) => {
                if (!v.is_active) return false
                const hasThis = v.product_variant_attrs?.some(
                  (a) => a.attr_name === attrName && a.attr_value === value
                )
                const hasOther = v.product_variant_attrs?.some(
                  (a) => a.attr_name === otherName && a.attr_value === val
                )
                return hasThis && hasOther
              })
            )
            if (validOthers.length > 0) {
              next[otherName] = validOthers[0]
            }
          }
        }
      })

      return next
    })
  }

  if (attributeKeys.length === 0) {
    return null
  }

  return (
    <div className="space-y-5 py-4 border-t border-b border-brand-plum/10">
      {attributeKeys.map((name) => {
        const optionsToRender = visibleOptionsMap[name] || attributeGroups[name] || []
        if (optionsToRender.length === 0) return null
        const isColorGroup = isColorAttrName(name)

        return (
          <div key={name} className="flex flex-col space-y-2.5">
            <div className="flex items-center space-x-2">
              <span
                id={`label-variant-${name}`}
                className="text-[11px] uppercase tracking-wider font-sans font-bold text-brand-plum/75"
              >
                {isMY ? 'Select' : 'Pilih'} {translateVariantAttrName(name, isMY)}
                {selectedValues[name] ? (
                  <span className="normal-case font-bold text-brand-plum ml-1.5">
                    : {selectedValues[name]}
                  </span>
                ) : (
                  ''
                )}
              </span>
            </div>
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-labelledby={`label-variant-${name}`}
            >
              {optionsToRender.map((val) => {
                const isSelected = selectedValues[name] === val
                const disabled = disabledOptionsMap[name]?.[val] ?? false
                const swatchHex = isColorGroup ? resolveColorHex(val) : null

                return (
                  <motion.button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={disabled}
                    aria-label={`${val}${disabled ? (isMY ? ' - Out of Stock' : ' - Habis Terjual') : ''}`}
                    onClick={() => handleSelect(name, val)}
                    whileHover={!disabled ? { y: -1 } : {}}
                    whileTap={!disabled ? { scale: 0.97 } : {}}
                    transition={{ duration: 0.2 }}
                    className={cn(
                      'relative inline-flex items-center gap-2 px-4 py-2.5 border text-xs font-sans font-bold tracking-wide uppercase transition-all duration-200 disabled:opacity-35 disabled:line-through rounded-xl cursor-pointer select-none',
                      isSelected
                        ? 'border-brand-plum bg-brand-gold/85 text-brand-plum shadow-xs font-bold'
                        : 'bg-brand-card border-brand-plum/15 text-brand-plum hover:border-brand-gold-stroke hover:bg-brand-gold/35'
                    )}
                  >
                    {swatchHex && (
                      <span
                        className="w-3 h-3 rounded-full ring-1 ring-brand-plum/20 shrink-0"
                        style={{ backgroundColor: swatchHex }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{val}</span>
                    {isSelected && (
                      <motion.div
                        layoutId={`active-indicator-${name}`}
                        className="absolute inset-0 border-1.5 border-brand-plum pointer-events-none rounded-xl"
                        transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                        aria-hidden="true"
                      />
                    )}
                  </motion.button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}
