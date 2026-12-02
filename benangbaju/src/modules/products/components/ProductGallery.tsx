'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { SmartImage as Image, HandDrawnIcon } from '@/shared/components'
import { motion, AnimatePresence } from 'framer-motion'
import { ProductImage } from '@/modules/products/types'
import { cn } from '@/lib/utils'
import { getProxiedImageUrl } from '@/lib/getImageUrl'
import { useMarket } from '@/shared/stores/marketStore'
import { useFocusTrap } from '@/shared/hooks/useFocusTrap'

interface ProductGalleryProps {
  images: ProductImage[]
  productName: string
  selectedVariantId?: string | null
  /** Incremented only when the user explicitly clicks a variant option (keeps primary image visible on initial load) */
  variantSelectionTick?: number
  activeImage?: string | null
  setActiveImage?: (url: string) => void
  hideThumbnailsOnDesktop?: boolean
}

export function ProductGallery({
  images,
  productName,
  selectedVariantId,
  variantSelectionTick,
  activeImage: controlledActiveImage,
  setActiveImage: controlledSetActiveImage,
  hideThumbnailsOnDesktop,
}: ProductGalleryProps): React.JSX.Element {
  const market = useMarket()
  const [internalActiveImage, setInternalActiveImage] = useState<string | null>(
    images.find((img) => img.is_primary && !img.variant_id)?.url ||
      images.find((img) => img.is_primary)?.url ||
      images.find((img) => !img.variant_id)?.url ||
      images[0]?.url ||
      null
  )

  const activeImage =
    controlledActiveImage !== undefined ? controlledActiveImage : internalActiveImage
  const setActiveImage = (url: string) => {
    if (controlledSetActiveImage) {
      controlledSetActiveImage(url)
    }
    setInternalActiveImage(url)
  }

  const [zoomPos, setZoomPos] = useState({ x: 0, y: 0 })
  const [isZoomed, setIsZoomed] = useState(false)
  const [isLightboxOpen, setIsLightboxOpen] = useState(false)
  const lightboxRef = useRef<HTMLDivElement>(null)

  useFocusTrap(isLightboxOpen, lightboxRef, {
    onClose: () => setIsLightboxOpen(false),
  })

  const [direction, setDirection] = useState(0)
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    // Check if device is mobile to enable drag and disable zoom
    const mql = window.matchMedia('(max-width: 768px)')
    setIsMobile(mql.matches)
    const handler = (e: MediaQueryListEvent) => setIsMobile(e.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  const paginate = useCallback(
    (newDirection: number) => {
      const currentIndex = images.findIndex((img) => img.url === activeImage)
      let nextIndex = currentIndex + newDirection
      if (nextIndex < 0) nextIndex = images.length - 1
      if (nextIndex >= images.length) nextIndex = 0
      setDirection(newDirection)
      setActiveImage(images[nextIndex].url)
    },
    [images, activeImage]
  )

  // Keyboard shortcut listener for Lightbox (ESC and arrow keys)
  useEffect(() => {
    if (!isLightboxOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsLightboxOpen(false)
      if (e.key === 'ArrowLeft') paginate(-1)
      if (e.key === 'ArrowRight') paginate(1)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isLightboxOpen, activeImage, paginate])

  const prevVariantIdRef = useRef<string | null>(null)
  const prevSelectionTickRef = useRef<number>(variantSelectionTick ?? 0)

  // Auto-switch active image ONLY when the user explicitly selects a variant (never overwrite primary image on initial load)
  useEffect(() => {
    if (!selectedVariantId) return

    if (variantSelectionTick !== undefined) {
      if (variantSelectionTick === 0 || variantSelectionTick === prevSelectionTickRef.current) {
        prevVariantIdRef.current = selectedVariantId
        return
      }
      prevSelectionTickRef.current = variantSelectionTick
    } else {
      // Uncontrolled fallback: skip the initial auto-selected variant on mount
      if (prevVariantIdRef.current === null) {
        prevVariantIdRef.current = selectedVariantId
        return
      }
      if (selectedVariantId === prevVariantIdRef.current) return
    }

    prevVariantIdRef.current = selectedVariantId
    const variantImage = images.find((img) => img.variant_id === selectedVariantId)
    if (variantImage) {
      setDirection(1)
      setActiveImage(variantImage.url)

      if (isMobile) {
        const mobileGallery = document.getElementById('mobile-product-gallery')
        const targetImg = document.getElementById(`gallery-img-${variantImage.id}`)
        if (mobileGallery && targetImg) {
          mobileGallery.scrollTo({ left: targetImg.offsetLeft, behavior: 'smooth' })
        }
      }
    }
  }, [selectedVariantId, variantSelectionTick, images, isMobile])

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isMobile) return // Disable zoom on mobile
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - left) / width) * 100
    const y = ((e.clientY - top) / height) * 100
    setZoomPos({ x, y })
  }



  if (images.length === 0) {
    return (
      <div className="aspect-[3/4] w-full bg-neutral-100 flex items-center justify-center text-xs text-neutral-400 font-sans">
        {market === 'MY' ? 'No product image available' : 'Tidak ada gambar produk'}
      </div>
    )
  }

  const slideVariants = {
    enter: (direction: number) => ({
      x: direction > 0 ? 300 : -300,
      opacity: 0,
    }),
    center: {
      zIndex: 1,
      x: 0,
      opacity: 1,
    },
    exit: (direction: number) => ({
      zIndex: 0,
      x: direction < 0 ? 300 : -300,
      opacity: 0,
    }),
  }

  const currentImageIndex = images.findIndex((img) => img.url === activeImage)
  const activeImageAlt =
    (currentImageIndex >= 0 ? images[currentImageIndex]?.alt_text : null) || productName

  return (
    <div className="flex flex-col w-full group">
      {/* Mobile Swipe Gallery (Native Scroll Snap) */}
      <div className="md:hidden relative w-full aspect-[3/4] overflow-hidden bg-brand-surface/75 border border-brand-plum/10 rounded-2xl">
        <div
          id="mobile-product-gallery"
          className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scrollbar-none scroll-smooth"
          onScroll={(e) => {
            const target = e.target as HTMLDivElement
            const index = Math.round(target.scrollLeft / target.clientWidth)
            if (images[index] && images[index].url !== activeImage) {
              setActiveImage(images[index].url)
            }
          }}
        >
          {images.map((img) => (
            <div
              key={img.id}
              id={`gallery-img-${img.id}`}
              className="w-full h-full flex-shrink-0 snap-center relative cursor-pointer"
              onClick={() => setIsLightboxOpen(true)}
            >
              <Image
                src={getProxiedImageUrl(img.url)}
                alt={img.alt_text || productName}
                fill
                quality={75}
                sizes="(max-width: 768px) 100vw, 500px"
                className="object-cover"
                priority={img.is_primary || images[0].id === img.id}
              />
            </div>
          ))}
        </div>

        {/* Mobile Expand Hint */}
        <button
          type="button"
          onClick={() => setIsLightboxOpen(true)}
          className="absolute top-3 right-3 p-2 bg-brand-plum/60 backdrop-blur-xs text-white rounded-full z-10 cursor-pointer"
          aria-label={market === 'MY' ? 'Zoom image' : 'Perbesar gambar'}
        >
          <HandDrawnIcon name="eye" className="w-3.5 h-3.5 text-white" />
        </button>

        {/* Mobile Swipe Indicators (Dots) */}
        {images.length > 1 && (
          <div className="absolute bottom-4 left-0 right-0 flex justify-center space-x-1.5 z-10 pointer-events-none">
            {images.map((img) => (
              <div
                key={`dot-${img.id}`}
                className={cn(
                  'h-1 transition-all duration-300 rounded-full',
                  activeImage === img.url ? 'w-4 bg-brand-plum' : 'w-1.5 bg-neutral-300/80'
                )}
              />
            ))}
          </div>
        )}
      </div>

      {/* Desktop Focus Image (Framer Motion + Lightbox Trigger) */}
      <div
        role="button"
        tabIndex={0}
        aria-label={
          market === 'MY'
            ? `View ${productName} fullscreen`
            : `Lihat ${productName} layar penuh`
        }
        className="hidden md:block relative aspect-[3/4] w-full bg-brand-surface/75 overflow-hidden border border-brand-plum/10 cursor-zoom-in rounded-2xl shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-plum"
        onMouseEnter={() => {
          setIsZoomed(true)
        }}
        onMouseLeave={() => setIsZoomed(false)}
        onMouseMove={handleMouseMove}
        onClick={() => setIsLightboxOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            setIsLightboxOpen(true)
          }
        }}
      >
        <AnimatePresence initial={false} custom={direction}>
          {activeImage && (
            <motion.div
              key={activeImage}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{
                x: { type: 'spring', stiffness: 300, damping: 30 },
                opacity: { duration: 0.2 },
              }}
              className="absolute inset-0 w-full h-full"
            >
              {/* 1. Base Image (Fast Load, Compressed) */}
              <Image
                src={getProxiedImageUrl(activeImage)}
                alt={activeImageAlt}
                fill
                quality={75}
                sizes="(max-width: 768px) 100vw, 500px"
                className="object-cover"
                style={{
                  transformOrigin: isZoomed && !isMobile ? `${zoomPos.x}% ${zoomPos.y}%` : 'center',
                  transform: isZoomed && !isMobile ? 'scale(2.2)' : 'scale(1)',
                  transition: isZoomed && !isMobile ? 'none' : 'transform 0.3s ease-out',
                }}
                priority
              />

            </motion.div>
          )}
        </AnimatePresence>

        {/* Desktop Expand Hint Badge */}
        <div className="absolute bottom-4 right-4 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <span className="inline-flex items-center space-x-1.5 text-[9px] font-sans font-bold uppercase tracking-wider text-brand-plum bg-brand-gold/90 backdrop-blur-xs px-3 py-1.5 rounded-full border border-brand-gold shadow-xs">
            <HandDrawnIcon name="eye" className="w-3 h-3 text-brand-plum" />
            <span>{market === 'MY' ? 'Click for Fullscreen' : 'Klik Layar Penuh'}</span>
          </span>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      <AnimatePresence>
        {isLightboxOpen && activeImage && (
          <motion.div
            ref={lightboxRef}
            role="dialog"
            aria-modal="true"
            aria-label={
              market === 'MY' ? `${productName} image gallery` : `Galeri foto ${productName}`
            }
            tabIndex={-1}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 md:p-8 outline-none"
          >
            {/* Close Button */}
            <button
              type="button"
              onClick={() => setIsLightboxOpen(false)}
              className="absolute top-4 right-4 md:top-6 md:right-6 p-3 text-white/70 hover:text-white bg-brand-cream/10 hover:bg-brand-cream/20 rounded-full transition-colors z-50 cursor-pointer"
              aria-label={market === 'MY' ? 'Close photo' : 'Tutup foto'}
            >
              <HandDrawnIcon name="close" className="w-6 h-6" />
            </button>

            {/* Counter */}
            <div className="absolute top-6 left-6 text-white/70 text-xs font-sans font-bold uppercase tracking-widest z-50">
              {currentImageIndex >= 0 ? `${currentImageIndex + 1} / ${images.length}` : ''}
            </div>

            {/* Image display */}
            <div className="relative w-full max-w-4xl h-[75vh] md:h-[85vh] flex items-center justify-center">
              <Image
                src={getProxiedImageUrl(activeImage)}
                alt={activeImageAlt}
                fill
                sizes="100vw"
                className="object-contain"
                priority
              />
            </div>

            {/* Nav Arrows */}
            {images.length > 1 && (
              <>
                <button
                  onClick={() => paginate(-1)}
                  className="absolute left-4 top-1/2 -translate-y-1/2 p-3 bg-brand-cream/10 hover:bg-brand-cream/30 text-white rounded-full backdrop-blur-sm transition-colors cursor-pointer"
                  aria-label={market === 'MY' ? 'Previous photo' : 'Foto sebelumnya'}
                >
                  <HandDrawnIcon name="chevron-left" className="w-6 h-6" />
                </button>
                <button
                  onClick={() => paginate(1)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-3 bg-brand-cream/10 hover:bg-brand-cream/30 text-white rounded-full backdrop-blur-sm transition-colors cursor-pointer"
                  aria-label={market === 'MY' ? 'Next photo' : 'Foto berikutnya'}
                >
                  <HandDrawnIcon name="chevron-right" className="w-6 h-6" />
                </button>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Thumbnails (Horizontal Row below the main image) */}
      {images.length > 1 && (
        <div className={cn(hideThumbnailsOnDesktop && 'md:hidden')}>
          <ProductThumbnails
            images={images}
            activeImage={activeImage}
            setActiveImage={(url) => {
              setActiveImage(url)
              if (isMobile) {
                const img = images.find((i) => i.url === url)
                if (img) {
                  const mobileGallery = document.getElementById('mobile-product-gallery')
                  const targetImg = document.getElementById(`gallery-img-${img.id}`)
                  if (mobileGallery && targetImg) {
                    mobileGallery.scrollTo({ left: targetImg.offsetLeft, behavior: 'smooth' })
                  }
                }
              }
            }}
            productName={productName}
          />
        </div>
      )}
    </div>
  )
}

interface ProductThumbnailsProps {
  images: ProductImage[]
  activeImage: string | null
  setActiveImage: (url: string) => void
  productName: string
}

export function ProductThumbnails({
  images,
  activeImage,
  setActiveImage,
  productName,
}: ProductThumbnailsProps): React.JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)

  if (images.length <= 1) return <></>

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = direction === 'left' ? -200 : 200
      scrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' })
    }
  }

  const displayImages = images.filter((img) => !img.variant_id)

  return (
    <div className="relative mt-4 flex items-center group">
      {displayImages.length > 4 && (
        <button
          type="button"
          onClick={() => scroll('left')}
          className="hidden md:flex absolute left-0 z-10 p-1 bg-brand-cream/80 hover:bg-brand-cream shadow-md border border-neutral-100 text-neutral-600 rounded-full opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center"
          aria-label="Scroll left"
        >
          <HandDrawnIcon name="chevron-left" className="w-5 h-5" />
        </button>
      )}

      <div
        ref={scrollRef}
        className="flex flex-row space-x-2 overflow-x-auto pb-2 scrollbar-none scroll-smooth w-full px-1"
      >
        {displayImages.map((img) => (
          <button
            type="button"
            key={img.id}
            onClick={() => setActiveImage(img.url)}
            className={cn(
              'relative aspect-[3/4] w-20 flex-shrink-0 bg-brand-surface/60 border transition-all duration-300 rounded-xl overflow-hidden',
              activeImage === img.url
                ? 'border-brand-gold-stroke opacity-100 shadow-xs ring-2 ring-brand-gold/70'
                : 'border-brand-plum/15 opacity-65 hover:opacity-100'
            )}
          >
            <Image
              src={getProxiedImageUrl(img.url)}
              alt={img.alt_text || productName}
              fill
              sizes="80px"
              className="object-cover"
            />
          </button>
        ))}
      </div>

      {displayImages.length > 4 && (
        <button
          type="button"
          onClick={() => scroll('right')}
          className="hidden md:flex absolute right-0 z-10 p-1 bg-brand-cream/80 hover:bg-brand-cream shadow-md border border-neutral-100 text-neutral-600 rounded-full opacity-0 group-hover:opacity-100 transition-opacity items-center justify-center"
          aria-label="Scroll right"
        >
          <HandDrawnIcon name="chevron-right" className="w-5 h-5" />
        </button>
      )}
    </div>
  )
}
