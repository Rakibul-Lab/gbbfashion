'use client'

import { useEffect, useState, useMemo, useCallback } from 'react'
import { useShopNavigation } from '@/hooks/use-shop-navigation'
import { useCurrency } from '@/hooks/use-currency'
import { motion } from 'framer-motion'
import { ArrowRight, Sparkles } from 'lucide-react'
import { trackSelectPromotion } from '@/lib/gtm'
import { FlexCarousel, type FlexCarouselItem } from '@/components/ui/FlexCarousel'
import { resolveProductColorVariants } from '@/lib/product-colors'
import { getCachedProducts } from '@/lib/client-data-cache'

interface StoreProduct {
  id: string
  name: string
  slug?: string | null
  description?: string | null
  price: number
  originalPrice?: number | null
  category?: string | null
  image?: string | null
  secondaryImage?: string | null
  galleryImages?: string | null
  colors?: string | null
  isPrimeDrop?: boolean
  isNewArrival?: boolean
  badge?: string | null
}

export function PromoBanners() {
  const { goToShop, goToProduct } = useShopNavigation()
  const { symbol: currencySymbol } = useCurrency()
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [productsLoaded, setProductsLoaded] = useState(false)
  const [isMounted, setIsMounted] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)

  const [isMobile, setIsMobile] = useState(false)

  const loadProducts = useCallback((force = false) => {
    getCachedProducts<StoreProduct>(force)
      .then((data) => {
        if (Array.isArray(data)) {
          setProducts(data)
        }
      })
      .catch(() => undefined)
      .finally(() => {
        setProductsLoaded(true)
      })
  }, [])

  useEffect(() => {
    setIsMounted(true)
    loadProducts()

    const mq = window.matchMedia('(max-width: 640px)')
    const syncMobile = () => setIsMobile(mq.matches)
    syncMobile()
    mq.addEventListener('change', syncMobile)

    const onProductsUpdated = () => loadProducts(true)
    window.addEventListener('products-updated', onProductsUpdated)
    window.addEventListener('site-settings-updated', onProductsUpdated)
    return () => {
      mq.removeEventListener('change', syncMobile)
      window.removeEventListener('products-updated', onProductsUpdated)
      window.removeEventListener('site-settings-updated', onProductsUpdated)
    }
  }, [loadProducts])

  // Strictly only products flagged as Prime Drop or New Arrival (no default/hardcoded items)
  const showcaseProducts = useMemo(() => {
    return products.filter(
      (p) => Boolean(p.image) && (Boolean(p.isPrimeDrop) || Boolean(p.isNewArrival))
    )
  }, [products])

  // Build items for FlexCarousel
  const carouselItems: FlexCarouselItem[] = useMemo(() => {
    return showcaseProducts.map((p) => {
      const tags: string[] = []
      if (p.isPrimeDrop) tags.push('Prime Drop')
      if (p.isNewArrival) tags.push('New Arrival')
      const tagLabel = tags.join(' · ')
      const priceLabel = p.price ? `${currencySymbol}${Number(p.price).toLocaleString()}` : ''
      const subtitle = [tagLabel, priceLabel].filter(Boolean).join(' — ')

      return {
        src: p.image as string,
        alt: p.name,
        title: p.name,
        subtitle,
        id: p.id,
        slug: p.slug ?? undefined,
        price: p.price,
        category: p.category ?? undefined,
      }
    })
  }, [showcaseProducts, currencySymbol])

  const safeActiveIndex =
    carouselItems.length > 0 ? Math.min(activeIndex, carouselItems.length - 1) : 0
  const activeProduct = showcaseProducts[safeActiveIndex] || null

  const activeColors = useMemo(() => {
    if (!activeProduct) return []
    const variants = resolveProductColorVariants({
      image: activeProduct.image || '',
      secondaryImage: activeProduct.secondaryImage,
      galleryImages: activeProduct.galleryImages,
      colors: activeProduct.colors,
    })
    return variants.filter((v) => v.name !== 'Default' && v.name !== 'Alternate')
  }, [activeProduct])

  const handleSelect = (index: number, item: FlexCarouselItem) => {
    trackSelectPromotion({
      promotion_id: item.id || `carousel_${index}`,
      promotion_name: item.title || 'Prime Drop & New Arrivals',
      creative_name: item.subtitle || 'Product Card',
      creative_slot: `slot_${index}`,
    })

    if (item.id) {
      goToProduct({ id: item.id, slug: item.slug })
    } else if (item.category) {
      goToShop({ category: item.category })
    } else {
      goToShop()
    }
  }

  // Do not render default/empty section when no Prime Drop or New Arrivals products exist
  if (!productsLoaded || carouselItems.length === 0) {
    return null
  }

  return (
    <section className="w-full bg-[#0a0a0c] text-white py-8 sm:py-12 md:py-16 relative overflow-hidden border-y border-white/5">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 pointer-events-none opacity-40">
        <div className="absolute -top-32 left-1/4 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-32 right-1/4 w-96 h-96 bg-stone-500/10 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-3 sm:mb-6 flex flex-col sm:flex-row items-center sm:items-end justify-between gap-3 sm:gap-4 text-center sm:text-left">
        <div>
          <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[11px] sm:text-xs font-semibold tracking-wider uppercase mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Curated Showcase
          </div>
          <h2 className="text-xl sm:text-3xl md:text-4xl font-extrabold tracking-tight uppercase text-white leading-tight">
            The Prime Drop &amp; New Arrivals
          </h2>
          <p className="text-white/60 text-xs sm:text-sm max-w-md mt-1 mx-auto sm:mx-0">
            Swipe or tap any piece to inspect details with our signature liquid lens.
          </p>
        </div>

        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => goToShop({ category: 'all' })}
          className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/15 text-white px-4 py-2 sm:px-5 sm:py-2.5 rounded-full text-xs sm:text-sm font-semibold tracking-wide uppercase transition-all duration-300 backdrop-blur-md cursor-pointer"
        >
          Explore All Products
          <ArrowRight className="w-3.5 h-3.5" />
        </motion.button>
      </div>

      {/* FlexCarousel React Bits component container */}
      <div className="w-full relative select-none h-[360px] sm:h-[460px] md:h-[540px]">
        {isMounted && carouselItems.length > 0 && (
          <FlexCarousel
            items={carouselItems}
            preset="liquid"
            intro="rise"
            cardHeight={isMobile ? 0.45 : 0.52}
            gap={isMobile ? 10 : 14}
            radius={8}
            lensWidth={isMobile ? 0.72 : undefined}
            lensHeight={isMobile ? 0.56 : undefined}
            squeeze={0.2}
            focusOnClick={false}
            captions
            autoplay={carouselItems.length > 1}
            interval={3.5}
            captureWheel={false}
            showArrows={carouselItems.length > 1}
            onChange={(index) => setActiveIndex(index)}
            onSelect={handleSelect}
          />
        )}
      </div>

      {/* Active Product Spotlight Bar (Price, Colors, Description) */}
      {activeProduct && (
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 mt-3 sm:mt-2">
          <div className="rounded-2xl bg-white/[0.04] border border-white/10 backdrop-blur-md p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4">
            <div className="min-w-0 space-y-2 sm:space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                {activeProduct.isPrimeDrop && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[10px] font-bold uppercase tracking-wider">
                    Prime Drop
                  </span>
                )}
                {activeProduct.isNewArrival && (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[10px] font-bold uppercase tracking-wider">
                    New Arrival
                  </span>
                )}
                <div className="flex items-baseline gap-2">
                  <span className="text-base sm:text-lg font-extrabold text-white">
                    {currencySymbol}
                    {Number(activeProduct.price).toLocaleString()}
                  </span>
                  {activeProduct.originalPrice &&
                    activeProduct.originalPrice > activeProduct.price && (
                      <span className="text-xs text-white/40 line-through">
                        {currencySymbol}
                        {Number(activeProduct.originalPrice).toLocaleString()}
                      </span>
                    )}
                </div>
                {activeColors.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 sm:pl-2 sm:border-l sm:border-white/15">
                    {activeColors.slice(0, 5).map((c) => (
                      <span
                        key={c.name}
                        title={c.name}
                        className="inline-flex items-center gap-1 text-[11px] text-white/75"
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                          style={{ backgroundColor: c.swatch }}
                        />
                        <span className="hidden md:inline">{c.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {activeProduct.description && (
                <p className="text-xs sm:text-sm text-white/65 line-clamp-2 leading-relaxed">
                  {activeProduct.description}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() =>
                goToProduct({
                  id: activeProduct.id,
                  slug: activeProduct.slug ?? undefined,
                })
              }
              className="w-full sm:w-auto shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#140e0b] text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer"
            >
              View Product
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

export default PromoBanners
