'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Truck,
  RotateCcw,
  Banknote,
  Play,
  Plus,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react'
import { useCurrency } from '@/hooks/use-currency'
import { useStoreCommerce } from '@/hooks/use-store-commerce'
import { useShopNavigation } from '@/hooks/use-shop-navigation'
import {
  DEFAULT_HERO_BENTO,
  DEFAULT_HERO_MEDIA_TYPE,
  DEFAULT_HERO_MEDIA_URL,
  normalizeHeroBento,
  type HeroBentoConfig,
  type HeroMediaType,
} from '@/lib/site-settings-client'
import { collectFrontProductImages } from '@/lib/section-media'
import { getCachedProducts, getCachedSettings } from '@/lib/client-data-cache'

interface HeroProduct {
  id: string
  name: string
  slug?: string | null
  price: number
  image?: string | null
  isNewArrival?: boolean
  isPrimeDrop?: boolean
  isFeatured?: boolean
  category?: string | null
}

type TabSide = 'left' | 'right' | 'none'

interface SlotStyle {
  gradient: string
  tab: TabSide
  label: string
}

const SLOT_STYLES: SlotStyle[] = [
  {
    gradient: 'from-[#e8732a] via-[#d85e1e] to-[#b54512]',
    tab: 'left',
    label: 'Terracotta',
  },
  {
    gradient: 'from-[#f6be48] to-[#df961d]',
    tab: 'none',
    label: 'Saffron',
  },
  {
    gradient: 'from-[#a3c99f] via-[#7ba676] to-[#568452]',
    tab: 'left',
    label: 'Botanical Sage',
  },
  {
    gradient: 'from-[#f0ba1a] via-[#dc9d08] to-[#b57b04]',
    tab: 'none',
    label: 'Marigold',
  },
  {
    gradient: 'from-[#8ec7dc] via-[#67a9c2] to-[#4788a3]',
    tab: 'right',
    label: 'Glacier Mist',
  },
  {
    gradient: 'from-[#b4deb2] via-[#8cc289] to-[#69a066]',
    tab: 'right',
    label: 'Pistachio',
  },
  {
    gradient: 'from-[#1f6b51] to-[#0d402f]',
    tab: 'none',
    label: 'Deep Emerald',
  },
]

interface FolderCardProps {
  slotIndex: number
  product: HeroProduct | null
  customImage: string
  className?: string
  currencySymbol: string
  onSelect: (product: HeroProduct | null) => void
  clipLeftId: string
  clipRightId: string
  delay?: number
}

function FolderCard({
  slotIndex,
  product,
  customImage,
  className = '',
  currencySymbol,
  onSelect,
  clipLeftId,
  clipRightId,
  delay = 0,
}: FolderCardProps) {
  const style = SLOT_STYLES[slotIndex]
  const imgSrc = customImage || product?.image || ''
  const clipPath =
    style.tab === 'left'
      ? `url(#${clipLeftId})`
      : style.tab === 'right'
      ? `url(#${clipRightId})`
      : undefined

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      onClick={() => onSelect(product)}
      role={product ? 'button' : undefined}
      tabIndex={product ? 0 : undefined}
      onKeyDown={(e) => {
        if (product && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onSelect(product)
        }
      }}
      style={clipPath ? { clipPath } : undefined}
      className={`group relative overflow-hidden bg-gradient-to-br ${style.gradient} ${
        style.tab === 'none' ? 'rounded-[22px] sm:rounded-[26px]' : ''
      } shadow-[0_14px_34px_-16px_rgba(20,14,11,0.35)] ${
        product ? 'cursor-pointer' : ''
      } ${className}`}
    >
      {/* Studio radial highlight behind the product */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(255,255,255,0.28),transparent_72%)]"
        aria-hidden="true"
      />

      {imgSrc ? (
        <div
          className={`absolute inset-0 flex items-center justify-center ${
            style.tab !== 'none'
              ? 'pt-5 sm:pt-6 pb-3 px-3 sm:px-4'
              : 'p-2.5 sm:p-3.5'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imgSrc}
            alt={product?.name || `GBB Collection ${slotIndex + 1}`}
            className="max-h-full max-w-full w-auto h-auto object-contain object-center rounded-xl transition-transform duration-500 ease-out group-hover:scale-105 drop-shadow-[0_12px_22px_rgba(0,0,0,0.24)]"
            loading={slotIndex < 4 ? 'eager' : 'lazy'}
          />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <Sparkles className="h-7 w-7 text-white/40" />
        </div>
      )}

      {/* Subtle hover vignette */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

      {/* Product info pill on hover */}
      {product && (
        <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300">
          <div className="min-w-0 rounded-xl bg-black/65 backdrop-blur-md border border-white/15 px-2.5 py-1.5 text-white">
            <div className="flex items-center gap-1.5">
              {product.isPrimeDrop && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  Prime Drop
                </span>
              )}
              {product.isNewArrival && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                  New
                </span>
              )}
            </div>
            <p className="text-[11px] font-bold truncate leading-tight">
              {product.name}
            </p>
            {product.price > 0 && (
              <p className="text-[10px] font-semibold text-amber-300">
                {currencySymbol}
                {Number(product.price).toLocaleString()}
              </p>
            )}
          </div>
          <span className="shrink-0 w-7 h-7 rounded-full bg-amber-400 text-[#161210] flex items-center justify-center shadow-md">
            <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </div>
      )}
    </motion.div>
  )
}

export function HeroSection() {
  const uid = useId().replace(/:/g, '')
  const clipLeftId = `hero-folder-left-${uid}`
  const clipRightId = `hero-folder-right-${uid}`
  const badgePathId = `hero-badge-path-${uid}`

  const { format, symbol: currencySymbol } = useCurrency()
  const { freeDeliveryMin } = useStoreCommerce()
  const { goToShop, goToProduct } = useShopNavigation()

  const [config, setConfig] = useState<HeroBentoConfig>(DEFAULT_HERO_BENTO)
  const [products, setProducts] = useState<HeroProduct[]>([])
  const [classicMediaType, setClassicMediaType] = useState<HeroMediaType>(DEFAULT_HERO_MEDIA_TYPE)
  const [classicMediaUrl, setClassicMediaUrl] = useState<string>(DEFAULT_HERO_MEDIA_URL)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadAll = async (force = false) => {
      try {
        const [settingsData, productsData] = await Promise.all([
          getCachedSettings(force),
          getCachedProducts<HeroProduct>(force),
        ])
        if (cancelled) return

        const list = Array.isArray(productsData) ? productsData : []
        setProducts(list)

        if (settingsData?.heroBento) {
          setConfig(normalizeHeroBento(settingsData.heroBento))
        }

        const configuredType =
          settingsData?.heroMediaType === 'video' ? 'video' : 'image'
        const configuredUrl =
          typeof settingsData?.heroMediaUrl === 'string'
            ? settingsData.heroMediaUrl.trim()
            : DEFAULT_HERO_MEDIA_URL

        if (configuredUrl) {
          setClassicMediaType(configuredType)
          setClassicMediaUrl(configuredUrl)
        } else {
          const featured = collectFrontProductImages(list)
          setClassicMediaType('image')
          setClassicMediaUrl(featured[0] || DEFAULT_HERO_MEDIA_URL)
        }
      } catch {
        // keep defaults
      }
    }

    void loadAll()

    const onSettingsUpdated = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          heroBento?: HeroBentoConfig
          heroMediaType?: HeroMediaType
          heroMediaUrl?: string
        }>
      ).detail
      if (detail?.heroBento) {
        setConfig(normalizeHeroBento(detail.heroBento))
      }
      if (detail?.heroMediaType) {
        setClassicMediaType(detail.heroMediaType)
      }
      if (detail?.heroMediaUrl !== undefined) {
        const next = detail.heroMediaUrl.trim()
        if (next) {
          setClassicMediaUrl(next)
        } else {
          void loadAll(true)
        }
      }
      if (!detail?.heroBento && detail?.heroMediaUrl === undefined) {
        void loadAll(true)
      }
    }
    const onProductsUpdated = () => {
      void loadAll(true)
    }

    window.addEventListener('site-settings-updated', onSettingsUpdated as EventListener)
    window.addEventListener('products-updated', onProductsUpdated)
    return () => {
      cancelled = true
      window.removeEventListener('site-settings-updated', onSettingsUpdated as EventListener)
      window.removeEventListener('products-updated', onProductsUpdated)
    }
  }, [])

  // Enabled slot indices in order (e.g. [0,1,2,3,4,5,6], or [0,2,3,4] if 4 are enabled)
  const enabledIndices = useMemo(() => {
    return [0, 1, 2, 3, 4, 5, 6].filter((i) => config.enabledSlots[i] !== false)
  }, [config.enabledSlots])

  // Auto-fill enabled slots from New Arrivals & Prime Drop products first, then featured/catalog
  const filledProducts: Record<number, HeroProduct | null> = useMemo(() => {
    const withImage = products.filter((p) => Boolean(p.image))
    const newArrivalsAndPrime = withImage.filter(
      (p) => Boolean(p.isNewArrival) || Boolean(p.isPrimeDrop)
    )
    const featured = withImage.filter(
      (p) => !p.isNewArrival && !p.isPrimeDrop && Boolean(p.isFeatured)
    )
    const rest = withImage.filter(
      (p) => !p.isNewArrival && !p.isPrimeDrop && !p.isFeatured
    )

    const pool = [...newArrivalsAndPrime, ...featured, ...rest]
    const map: Record<number, HeroProduct | null> = {}
    enabledIndices.forEach((slotIdx, orderIdx) => {
      map[slotIdx] = pool.length > 0 ? pool[orderIdx % pool.length] ?? null : null
    })
    return map
  }, [products, enabledIndices])

  const avatarProducts = useMemo(() => {
    return enabledIndices
      .map((idx) => filledProducts[idx])
      .filter((p): p is HeroProduct => Boolean(p?.image))
      .slice(0, 2)
  }, [filledProducts, enabledIndices])

  const handleCardSelect = (product: HeroProduct | null) => {
    if (product) {
      goToProduct({ id: product.id, slug: product.slug ?? undefined })
    } else {
      goToShop({ category: config.ctaCategory || 'all' })
    }
  }

  const scrollToShowcase = () => {
    if (typeof document === 'undefined') return
    const target =
      document.getElementById('stories-section') ||
      document.getElementById('stories-anchor')
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <section id="hero-section" className="relative w-full overflow-hidden bg-[#fdfbf7] text-[#161210] scroll-mt-28">
      {!config.enabled ? (
        /* Classic Full-Width Image / Video Hero when Editorial Bento Hero is disabled */
        <div className="relative w-full h-[55dvh] sm:h-[70dvh] lg:h-[min(100dvh,900px)] min-h-[280px] sm:min-h-[400px] max-h-[900px] bg-slate-900">
          {classicMediaUrl ? (
            classicMediaType === 'video' ? (
              <video
                key={classicMediaUrl}
                ref={videoRef}
                src={classicMediaUrl}
                className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
                autoPlay
                muted
                loop
                playsInline
                preload="auto"
                controls={false}
                disablePictureInPicture
                aria-label="GBB Fashion hero video"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={classicMediaUrl}
                src={classicMediaUrl}
                alt="GBB Fashion hero"
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            )
          ) : null}
        </div>
      ) : (
        <>
          {/* Hidden SVG ClipPaths for smooth rounded folder-tab shapes */}
          <svg width="0" height="0" className="absolute pointer-events-none" aria-hidden="true">
        <defs>
          <clipPath id={clipLeftId} clipPathUnits="objectBoundingBox">
            <path d="M 0,0.08 Q 0,0 0.08,0 L 0.50,0 C 0.57,0 0.59,0.085 0.67,0.085 L 0.92,0.085 Q 1,0.085 1,0.165 L 1,0.92 Q 1,1 0.92,1 L 0.08,1 Q 0,1 0,0.92 Z" />
          </clipPath>
          <clipPath id={clipRightId} clipPathUnits="objectBoundingBox">
            <path d="M 1,0.08 Q 1,0 0.92,0 L 0.50,0 C 0.43,0 0.41,0.085 0.33,0.085 L 0.08,0.085 Q 0,0.085 0,0.165 L 0,0.92 Q 0,1 0.08,1 L 0.92,1 Q 1,1 1,0.92 Z" />
          </clipPath>
        </defs>
      </svg>

      {/* Main Editorial Bento Container */}
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-7 pb-10 sm:pt-10 sm:pb-14">
        {/* Top Row: Circular Video Badge | Bold Headline | Avatars + Button */}
        <div className="flex items-center justify-between gap-4 mb-6 sm:mb-9">
          {/* Left Rotating Circular Badge */}
          <button
            type="button"
            onClick={scrollToShowcase}
            aria-label="Discover our signature story"
            className="hidden sm:flex relative w-20 h-20 items-center justify-center shrink-0 group cursor-pointer"
          >
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full animate-[spin_20s_linear_infinite]"
            >
              <defs>
                <path
                  id={badgePathId}
                  d="M 50, 50 m -36, 0 a 36,36 0 1,1 72,0 a 36,36 0 1,1 -72,0"
                />
              </defs>
              <text className="fill-[#4a3a30] text-[9.5px] font-bold uppercase tracking-[0.2em]">
                <textPath href={`#${badgePathId}`} startOffset="0%">
                  {config.badgeText}
                </textPath>
              </text>
            </svg>
            <span className="absolute w-7 h-7 rounded-full bg-[#161210] text-amber-400 flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
              <Play className="w-3 h-3 fill-current ml-0.5" />
            </span>
          </button>

          {/* Center Two-Line Bold Headline */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex-1 text-center"
          >
            <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-[54px] font-extrabold tracking-tight text-[#161210] leading-[1.08]">
              <span className="block">{config.headlineLine1}</span>
              <span className="block text-[#2b1f18]">{config.headlineLine2}</span>
            </h1>
          </motion.div>

          {/* Right Overlapping Product Avatars + Plus Button */}
          <button
            type="button"
            onClick={() => goToShop({ category: 'new-arrivals' })}
            aria-label="View New Arrivals"
            className="hidden sm:flex items-center shrink-0 group cursor-pointer"
          >
            <div className="flex items-center -space-x-2.5">
              {avatarProducts.map((item) => (
                <div
                  key={item.id}
                  className="w-10 h-10 rounded-full border-2 border-[#fdfbf7] overflow-hidden bg-amber-100 shadow-sm"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.image || ''}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
              <span className="w-10 h-10 rounded-full border-2 border-[#fdfbf7] bg-[#161210] text-white flex items-center justify-center shadow-sm group-hover:bg-amber-600 transition-colors">
                <Plus className="w-4 h-4" />
              </span>
            </div>
          </button>
        </div>

        {/* Desktop Adaptive Layout */}
        {enabledIndices.length === 7 ? (
          /* Exact 5-Column Asymmetric Folder-Tab Grid when all 7 cards are enabled */
          <div className="hidden lg:grid lg:grid-cols-5 gap-4 items-end">
            {/* Column 1: Top Tall Folder + Bottom Small Card */}
            <div className="flex flex-col gap-4">
              <FolderCard
                slotIndex={0}
                product={filledProducts[0]}
                customImage={config.customSlotImages[0] || ''}
                className="h-[285px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.05}
              />
              <FolderCard
                slotIndex={1}
                product={filledProducts[1]}
                customImage={config.customSlotImages[1] || ''}
                className="h-[130px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.12}
              />
            </div>

            {/* Column 2: Full Tall Folder Card */}
            <div>
              <FolderCard
                slotIndex={2}
                product={filledProducts[2]}
                customImage={config.customSlotImages[2] || ''}
                className="h-[365px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.16}
              />
            </div>

            {/* Column 3 (Center): Center Card + Explore Collections Pill CTA */}
            <div className="flex flex-col items-center gap-4">
              <FolderCard
                slotIndex={3}
                product={filledProducts[3]}
                customImage={config.customSlotImages[3] || ''}
                className="w-full h-[255px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.2}
              />
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
                className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-5 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
              >
                <span>{config.ctaLabel}</span>
                <ArrowUpRight className="w-4 h-4 text-amber-400" />
              </motion.button>
            </div>

            {/* Column 4: Full Tall Folder Card (Mirrored Tab) */}
            <div>
              <FolderCard
                slotIndex={4}
                product={filledProducts[4]}
                customImage={config.customSlotImages[4] || ''}
                className="h-[365px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.24}
              />
            </div>

            {/* Column 5: Top Tall Folder (Mirrored Tab) + Bottom Small Card */}
            <div className="flex flex-col gap-4">
              <FolderCard
                slotIndex={5}
                product={filledProducts[5]}
                customImage={config.customSlotImages[5] || ''}
                className="h-[285px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.28}
              />
              <FolderCard
                slotIndex={6}
                product={filledProducts[6]}
                customImage={config.customSlotImages[6] || ''}
                className="h-[130px]"
                currencySymbol={currencySymbol}
                onSelect={handleCardSelect}
                clipLeftId={clipLeftId}
                clipRightId={clipRightId}
                delay={0.32}
              />
            </div>
          </div>
        ) : (
          /* Adaptive Balanced Editorial Grid when 0–6 cards are enabled */
          <div className="hidden lg:block space-y-7">
            {enabledIndices.length === 6 && (
              <div className="grid grid-cols-5 gap-4 items-end">
                <div className="flex flex-col gap-4">
                  <FolderCard
                    slotIndex={enabledIndices[0]}
                    product={filledProducts[enabledIndices[0]]}
                    customImage={config.customSlotImages[enabledIndices[0]] || ''}
                    className="h-[235px]"
                    currencySymbol={currencySymbol}
                    onSelect={handleCardSelect}
                    clipLeftId={clipLeftId}
                    clipRightId={clipRightId}
                    delay={0.05}
                  />
                  <FolderCard
                    slotIndex={enabledIndices[1]}
                    product={filledProducts[enabledIndices[1]]}
                    customImage={config.customSlotImages[enabledIndices[1]] || ''}
                    className="h-[130px]"
                    currencySymbol={currencySymbol}
                    onSelect={handleCardSelect}
                    clipLeftId={clipLeftId}
                    clipRightId={clipRightId}
                    delay={0.1}
                  />
                </div>
                <FolderCard
                  slotIndex={enabledIndices[2]}
                  product={filledProducts[enabledIndices[2]]}
                  customImage={config.customSlotImages[enabledIndices[2]] || ''}
                  className="h-[365px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.15}
                />
                <div className="flex flex-col items-center gap-4">
                  <FolderCard
                    slotIndex={enabledIndices[3]}
                    product={filledProducts[enabledIndices[3]]}
                    customImage={config.customSlotImages[enabledIndices[3]] || ''}
                    className="w-full h-[255px]"
                    currencySymbol={currencySymbol}
                    onSelect={handleCardSelect}
                    clipLeftId={clipLeftId}
                    clipRightId={clipRightId}
                    delay={0.2}
                  />
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-5 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
                  >
                    <span>{config.ctaLabel}</span>
                    <ArrowUpRight className="w-4 h-4 text-amber-400" />
                  </motion.button>
                </div>
                <FolderCard
                  slotIndex={enabledIndices[4]}
                  product={filledProducts[enabledIndices[4]]}
                  customImage={config.customSlotImages[enabledIndices[4]] || ''}
                  className="h-[365px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.24}
                />
                <FolderCard
                  slotIndex={enabledIndices[5]}
                  product={filledProducts[enabledIndices[5]]}
                  customImage={config.customSlotImages[enabledIndices[5]] || ''}
                  className="h-[365px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.28}
                />
              </div>
            )}

            {enabledIndices.length === 5 && (
              <div className="grid grid-cols-5 gap-4 items-end">
                <FolderCard
                  slotIndex={enabledIndices[0]}
                  product={filledProducts[enabledIndices[0]]}
                  customImage={config.customSlotImages[enabledIndices[0]] || ''}
                  className="h-[355px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.05}
                />
                <FolderCard
                  slotIndex={enabledIndices[1]}
                  product={filledProducts[enabledIndices[1]]}
                  customImage={config.customSlotImages[enabledIndices[1]] || ''}
                  className="h-[315px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.1}
                />
                <div className="flex flex-col items-center gap-4">
                  <FolderCard
                    slotIndex={enabledIndices[2]}
                    product={filledProducts[enabledIndices[2]]}
                    customImage={config.customSlotImages[enabledIndices[2]] || ''}
                    className="w-full h-[250px]"
                    currencySymbol={currencySymbol}
                    onSelect={handleCardSelect}
                    clipLeftId={clipLeftId}
                    clipRightId={clipRightId}
                    delay={0.15}
                  />
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-5 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
                  >
                    <span>{config.ctaLabel}</span>
                    <ArrowUpRight className="w-4 h-4 text-amber-400" />
                  </motion.button>
                </div>
                <FolderCard
                  slotIndex={enabledIndices[3]}
                  product={filledProducts[enabledIndices[3]]}
                  customImage={config.customSlotImages[enabledIndices[3]] || ''}
                  className="h-[315px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.2}
                />
                <FolderCard
                  slotIndex={enabledIndices[4]}
                  product={filledProducts[enabledIndices[4]]}
                  customImage={config.customSlotImages[enabledIndices[4]] || ''}
                  className="h-[355px]"
                  currencySymbol={currencySymbol}
                  onSelect={handleCardSelect}
                  clipLeftId={clipLeftId}
                  clipRightId={clipRightId}
                  delay={0.25}
                />
              </div>
            )}

            {enabledIndices.length >= 1 && enabledIndices.length <= 4 && (
              <>
                <div
                  className={`grid gap-4 mx-auto ${
                    enabledIndices.length === 4
                      ? 'grid-cols-4 max-w-6xl'
                      : enabledIndices.length === 3
                      ? 'grid-cols-3 max-w-4xl'
                      : enabledIndices.length === 2
                      ? 'grid-cols-2 max-w-2xl'
                      : 'grid-cols-1 max-w-md'
                  }`}
                >
                  {enabledIndices.map((slotIdx, i) => (
                    <FolderCard
                      key={slotIdx}
                      slotIndex={slotIdx}
                      product={filledProducts[slotIdx]}
                      customImage={config.customSlotImages[slotIdx] || ''}
                      className="h-[340px]"
                      currencySymbol={currencySymbol}
                      onSelect={handleCardSelect}
                      clipLeftId={clipLeftId}
                      clipRightId={clipRightId}
                      delay={i * 0.06}
                    />
                  ))}
                </div>
                <div className="flex justify-center">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-8 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
                  >
                    <span>{config.ctaLabel}</span>
                    <ArrowUpRight className="w-4 h-4 text-amber-400" />
                  </motion.button>
                </div>
              </>
            )}

            {enabledIndices.length === 0 && (
              <div className="flex justify-center pt-2">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-8 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
                >
                  <span>{config.ctaLabel}</span>
                  <ArrowUpRight className="w-4 h-4 text-amber-400" />
                </motion.button>
              </div>
            )}
          </div>
        )}

        {/* Mobile & Tablet Responsive Bento Grid */}
        <div className="lg:hidden space-y-4">
          {enabledIndices.length > 0 && (
            <div
              className={`grid gap-3 ${
                enabledIndices.length === 1
                  ? 'grid-cols-1 max-w-sm mx-auto'
                  : 'grid-cols-2 sm:grid-cols-3'
              }`}
            >
              {enabledIndices.map((slotIdx, idx) => {
                const isOddLast =
                  enabledIndices.length > 1 &&
                  enabledIndices.length % 2 === 1 &&
                  idx === enabledIndices.length - 1
                return (
                  <FolderCard
                    key={slotIdx}
                    slotIndex={slotIdx}
                    product={filledProducts[slotIdx]}
                    customImage={config.customSlotImages[slotIdx] || ''}
                    className={`${
                      enabledIndices.length === 1
                        ? 'h-[280px]'
                        : isOddLast
                        ? 'h-[180px] sm:h-[220px] col-span-2 sm:col-span-1'
                        : 'h-[195px] sm:h-[225px]'
                    }`}
                    currencySymbol={currencySymbol}
                    onSelect={handleCardSelect}
                    clipLeftId={clipLeftId}
                    clipRightId={clipRightId}
                  />
                )
              })}
            </div>
          )}

          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={() => goToShop({ category: config.ctaCategory || 'all' })}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#161210] hover:bg-[#2a201b] text-white px-7 py-3.5 text-sm font-semibold tracking-wide shadow-lg shadow-black/15 transition-colors cursor-pointer"
            >
              <span>{config.ctaLabel}</span>
              <ArrowUpRight className="w-4 h-4 text-amber-400" />
            </button>
          </div>
        </div>
      </div>
        </>
      )}

      {/* Storefront Trust Strip — Warm Champagne-Stone & Obsidian Editorial */}
      <div className="bg-gradient-to-r from-[#f8f5ef] via-[#f2ede3] to-[#f8f5ef] border-y border-[#e4ddd0] text-[#161210]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#e4ddd0]">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2 }}
              className="group py-4 sm:py-5 px-4 flex items-center justify-center gap-3.5 transition-colors duration-300 hover:bg-white/60"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm ring-1 ring-black/10 shrink-0 transition-transform duration-300 group-hover:scale-105">
                <Truck className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#7c6d60]">
                  Free Shipping
                </p>
                <p className="text-xs sm:text-sm font-bold text-[#161210] tracking-tight mt-0.5">
                  On Orders Over {format(freeDeliveryMin)}
                </p>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.3 }}
              className="group py-4 sm:py-5 px-4 flex items-center justify-center gap-3.5 transition-colors duration-300 hover:bg-white/60"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm ring-1 ring-black/10 shrink-0 transition-transform duration-300 group-hover:scale-105">
                <RotateCcw className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#7c6d60]">
                  Easy Returns
                </p>
                <p className="text-xs sm:text-sm font-bold text-[#161210] tracking-tight mt-0.5">
                  7-Day Return Policy
                </p>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.4 }}
              className="group py-4 sm:py-5 px-4 flex items-center justify-center gap-3.5 transition-colors duration-300 hover:bg-white/60"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm ring-1 ring-black/10 shrink-0 transition-transform duration-300 group-hover:scale-105">
                <Banknote className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-[10px] font-bold tracking-[0.2em] uppercase text-[#7c6d60]">
                  Cash on Delivery
                </p>
                <p className="text-xs sm:text-sm font-bold text-[#161210] tracking-tight mt-0.5">
                  Pay When You Receive
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
