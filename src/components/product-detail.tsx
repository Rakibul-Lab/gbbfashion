'use client'

import { useStore } from '@/lib/store'
import { useShopNavigation } from '@/hooks/use-shop-navigation'
import { useCurrency } from '@/hooks/use-currency'
import { OptimizedImage } from '@/components/optimized-image'
import { productImageContainerClass } from '@/lib/product-image'
import { getCachedProducts, peekCachedProductById } from '@/lib/client-data-cache'
import { AddToCartPlus } from '@/components/add-to-cart-plus'
import { QuantityInput } from '@/components/quantity-input'
import { ProductColorSwatches } from '@/components/product-color-swatches'
import {
  resolveProductColorVariants,
  resolveProductDetailGallery,
  galleryHasExplicitQuantities,
  colorHasSizes,
  getSizeQuantity,
  sumColorQuantity,
  formatVariantSuffix,
  type ProductColorVariant,
} from '@/lib/product-colors'
import {
  consumePendingProductColor,
  consumePendingProductSize,
} from '@/lib/pending-product-color'
import { productUrlPath } from '@/lib/product-slug'
import { syncBrowserUrl } from '@/lib/view-routes'
import { resolveVariantPricing } from '@/lib/product-pricing'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShoppingCart,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Zap,
  Truck,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  FileText,
} from 'lucide-react'
import { useState, useEffect, useMemo, useRef } from 'react'
import { toast } from 'sonner'
import { trackViewItem } from '@/lib/gtm'

interface Product {
  id: string
  name: string
  slug?: string | null
  description: string
  price: number
  originalPrice?: number | null
  category: string
  image: string
  secondaryImage?: string | null
  galleryImages?: string | null
  colors?: string | null
  features?: string | null
  badge: string | null
  stock?: number
  inStock: boolean
}

const badgeColors: Record<string, string> = {
  'Best Seller': 'bg-emerald-100 text-emerald-700 border-emerald-200',
  New: 'bg-teal-100 text-teal-700 border-teal-200',
  Premium: 'bg-amber-100 text-amber-700 border-amber-200',
  Popular: 'bg-rose-100 text-rose-700 border-rose-200',
}

export function ProductDetail() {
  const { selectedProductId, setView, addToCart } = useStore()
  const { goToShop, goToProduct } = useShopNavigation()
  const { format } = useCurrency()
  const [product, setProduct] = useState<Product | null>(null)
  const [related, setRelated] = useState<Product[]>([])
  const [quantity, setQuantity] = useState(1)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [selectedColor, setSelectedColor] = useState('')
  const [selectedSize, setSelectedSize] = useState('')
  const [activeImage, setActiveImage] = useState('')
  const lastViewedId = useRef<string | null>(null)
  /** Identifiers the currently loaded product answers to (id and slug). */
  const loadedKeysRef = useRef<{ id: string; slug: string | null } | null>(null)

  useEffect(() => {
    if (!selectedProductId) {
      setLoading(false)
      setNotFound(true)
      return
    }

    // The same product can be addressed by id or by slug, and the router sets
    // whichever the URL carries. Refetching on that swap would blank the page
    // mid-browse, so bail out when it is the product already on screen.
    const loaded = loadedKeysRef.current
    if (
      loaded &&
      (loaded.id === selectedProductId || loaded.slug === selectedProductId)
    ) {
      return
    }

    const applyLoadedProduct = (data: Product) => {
      setProduct(data)
      loadedKeysRef.current = {
        id: String(data.id),
        slug: typeof data.slug === 'string' ? data.slug : null,
      }
      setQuantity(1)
      const variants = resolveProductColorVariants(data)
      const pendingColor = consumePendingProductColor()
      const matchedPending = pendingColor
        ? variants.find((v) => v.name.toLowerCase() === pendingColor.toLowerCase())
        : null
      const initial = matchedPending || variants[0] || null
      const pendingSize = consumePendingProductSize()
      if (initial) {
        setSelectedColor(initial.name)
        setActiveImage(initial.image || data.image)
        const matchedSize = pendingSize
          ? (initial.sizes || []).find(
              (s) => s.label.trim().toLowerCase() === pendingSize.toLowerCase()
            )
          : null
        setSelectedSize(matchedSize?.label || '')
      } else {
        setSelectedColor('')
        setSelectedSize('')
        setActiveImage(data.image)
      }
      if (lastViewedId.current !== data.id) {
        lastViewedId.current = data.id
        trackViewItem({
          item_id: data.id,
          item_name: data.name,
          item_category: data.category,
          price: data.price,
        })
      }
      if (data.category) {
        getCachedProducts<Product>()
          .then((items) =>
            setRelated(
              Array.isArray(items)
                ? items
                    .filter((i: Product) => i.id !== data.id && i.category === data.category)
                    .slice(0, 4)
                : []
            )
          )
          .catch(console.error)
      }
    }

    const cachedHit = peekCachedProductById<Product>(selectedProductId)
    if (cachedHit) {
      setNotFound(false)
      setLoading(false)
      applyLoadedProduct(cachedHit)
      return
    }

    setLoading(true)
    setNotFound(false)
    setProduct(null)

    fetch(`/api/products/${selectedProductId}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data || data.error || !data.id) {
          setProduct(null)
          setNotFound(true)
          return
        }
        applyLoadedProduct(data)
      })
      .catch(() => {
        setNotFound(true)
        setProduct(null)
      })
      .finally(() => setLoading(false))
  }, [selectedProductId])

  const colorVariants = useMemo(
    () => (product ? resolveProductColorVariants(product) : []),
    [product]
  )

  const gallery = useMemo(
    () => (product ? resolveProductDetailGallery(product, selectedColor) : []),
    [product, selectedColor]
  )

  const activeVariant = useMemo(
    () =>
      selectedColor
        ? colorVariants.find(
            (v) => v.name.toLowerCase() === selectedColor.toLowerCase()
          ) || null
        : null,
    [colorVariants, selectedColor]
  )

  const sizeOptions = useMemo(
    () => (activeVariant && colorHasSizes(activeVariant) ? activeVariant.sizes || [] : []),
    [activeVariant]
  )

  const availableStock = useMemo(() => {
    if (!product) return 0
    if (sizeOptions.length > 0) {
      if (!selectedSize) {
        // Size not chosen yet — don't treat as out of stock (button stays clickable for toast)
        return Math.max(
          1,
          (activeVariant?.sizes || []).reduce((sum, s) => sum + (s.quantity || 0), 0)
        )
      }
      return getSizeQuantity(activeVariant, selectedSize)
    }
    if (galleryHasExplicitQuantities(product.galleryImages)) {
      if (activeVariant) {
        return sumColorQuantity(activeVariant)
      }
      return (
        colorVariants.reduce((sum, v) => sum + sumColorQuantity(v), 0) ||
        (typeof product.stock === 'number' ? product.stock : product.inStock ? 999 : 0)
      )
    }
    if (typeof product.stock === 'number' && product.stock > 0) return product.stock
    return product.inStock ? 999 : 0
  }, [product, activeVariant, sizeOptions, selectedSize, colorVariants])

  const selectionIncomplete =
    (colorVariants.length > 0 && !selectedColor) ||
    (sizeOptions.length > 0 && !selectedSize)

  const purchaseBlocked =
    !selectionIncomplete && availableStock < 1

  useEffect(() => {
    if (quantity > availableStock && availableStock > 0) {
      setQuantity(availableStock)
    }
  }, [availableStock, quantity])

  // Keep selected size valid when color changes — clear if it doesn't belong to the color
  useEffect(() => {
    if (!activeVariant) return
    if (!colorHasSizes(activeVariant)) {
      if (selectedSize) setSelectedSize('')
      return
    }
    const sizes = activeVariant.sizes || []
    const stillValid = sizes.some(
      (s) => s.label.toLowerCase() === selectedSize.toLowerCase()
    )
    if (selectedSize && !stillValid) {
      setSelectedSize('')
    }
  }, [activeVariant, selectedSize])

  /**
   * Keep the address bar in step with the chosen colour.
   *
   * Deliberately a shallow history replace, not appNavigate/router.replace:
   * /products/[id]/[color] is a different route, so a router navigation would
   * re-run the server component and remount the page — which reads as a reload
   * and refetches the product. Only the URL needs to change here; the colour,
   * gallery and price are already driven by local state.
   *
   * Replace rather than push, so a swatch click does not add a history entry.
   */
  useEffect(() => {
    if (!product) return
    syncBrowserUrl(
      productUrlPath(product, selectedColor || null, selectedSize || null),
      'replace'
    )
  }, [product, selectedColor, selectedSize])

  const selectColor = (variant: ProductColorVariant | null) => {
    // On product detail, always keep a color when variants exist (no featured-image fallback)
    if (!variant) {
      const fallback = colorVariants[0]
      if (fallback) {
        setSelectedColor(fallback.name)
        setActiveImage(fallback.image || product?.image || '')
        setSelectedSize('')
      }
      return
    }
    setSelectedColor(variant.name)
    if (variant.image) setActiveImage(variant.image)
    setSelectedSize('')
  }

  const selectThumb = (src: string) => {
    setActiveImage(src)
    const matched = colorVariants.find((v) => v.image === src)
    if (matched) setSelectedColor(matched.name)
  }

  const activeIndex = Math.max(0, gallery.indexOf(activeImage))

  const stepGallery = (dir: -1 | 1) => {
    if (gallery.length < 2) return
    const next = (activeIndex + dir + gallery.length) % gallery.length
    selectThumb(gallery[next])
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-amber-200 border-t-amber-600 rounded-full" />
      </div>
    )
  }

  if (notFound || !product) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-4 px-4">
        <p className="text-lg font-medium text-slate-900">Product not found</p>
        <p className="text-sm text-slate-500 text-center max-w-sm">
          This item may have been removed or is unavailable.
        </p>
        <Button
          onClick={() => goToShop({ category: 'all', shopMode: 'browse' })}
          className="bg-slate-900 hover:bg-slate-800 text-white"
        >
          Browse Products
        </Button>
      </div>
    )
  }

  const features = (product.features ?? '')
    .split('|')
    .map((f) => f.trim())
    .filter(Boolean)

  const displayImage = activeImage || product.image
  const resolvedPricing = resolveVariantPricing(
    activeVariant,
    sizeOptions.length > 0 ? selectedSize : null,
    product.price,
    product.originalPrice
  )
  const unitPrice = resolvedPricing.price
  const unitCompareAt = resolvedPricing.originalPrice
  const hasDiscount =
    unitCompareAt != null && unitCompareAt > unitPrice

  const lineTotal = unitPrice * quantity
  const compareTotal = hasDiscount ? unitCompareAt! * quantity : null
  const discountPercent =
    hasDiscount && unitCompareAt && unitCompareAt > unitPrice
      ? Math.round(((unitCompareAt - unitPrice) / unitCompareAt) * 100)
      : null

  const addCurrentProductToCart = () => {
    if (colorVariants.length > 0 && !selectedColor) {
      toast.error('Please select a color')
      return null
    }

    const color = activeVariant?.name || selectedColor || null

    if (activeVariant && colorHasSizes(activeVariant) && !selectedSize) {
      toast.error('Please select a size')
      return null
    }

    if (availableStock < 1) {
      toast.error('This option is out of stock')
      return null
    }

    const image = displayImage
    addToCart(
      {
        productId: product.id,
        name: product.name,
        price: unitPrice,
        image,
        color,
        colorSwatch: activeVariant?.swatch || null,
        size: sizeOptions.length > 0 ? selectedSize : null,
      },
      quantity
    )

    const suffix = formatVariantSuffix(color, sizeOptions.length > 0 ? selectedSize : null)
    return suffix ? `${product.name} (${suffix})` : product.name
  }

  const handleAddToCart = () => {
    const label = addCurrentProductToCart()
    if (!label) return
    toast.success(`${quantity}× ${label} added to cart`, {
      action: {
        label: 'View Cart',
        onClick: () => setView('cart'),
      },
    })
  }

  const handleBuyNow = () => {
    const label = addCurrentProductToCart()
    if (!label) return
    setView('checkout')
  }

  return (
    <section className="py-6 sm:py-10 bg-white min-h-[60vh]">
      <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-8">
        {/* Breadcrumb Navigation */}
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 mb-6 sm:mb-8 text-xs sm:text-sm text-slate-500 overflow-x-auto scrollbar-hide py-1"
        >
          <Button
            variant="ghost"
            size="sm"
            onClick={() => goToShop({ category: 'all' })}
            className="h-8 px-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
            Shop
          </Button>
          <span className="text-slate-300">/</span>
          <button
            type="button"
            onClick={() => goToShop({ category: product.category })}
            className="hover:text-slate-900 transition-colors capitalize text-xs font-medium shrink-0"
          >
            {product.category}
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-slate-900 font-semibold truncate text-xs">
            {product.name}
          </span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-14 items-start">
          {/* Left Column: Media Gallery (Sticky on Desktop) */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="space-y-4 lg:sticky lg:top-24"
          >
            <div
              className={`relative ${productImageContainerClass} rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-md group overflow-hidden bg-slate-50`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={displayImage}
                  initial={{ opacity: 0.4 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="absolute inset-0"
                >
                  <OptimizedImage
                    src={displayImage}
                    alt={`${product.name}${selectedColor ? ` — ${selectedColor}` : ''}`}
                    fill
                    fit="fill"
                    priority
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="rounded-2xl sm:rounded-3xl transition-transform duration-500 group-hover:scale-105"
                  />
                </motion.div>
              </AnimatePresence>

              {product.badge && (
                <div className="absolute top-4 left-4 z-10">
                  <Badge
                    className={`text-xs font-bold tracking-wide uppercase px-3 py-1 rounded-full shadow-md backdrop-blur-md ${
                      badgeColors[product.badge] || 'bg-slate-900/90 text-white'
                    }`}
                  >
                    {product.badge}
                  </Badge>
                </div>
              )}

              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => stepGallery(-1)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-white/95 border border-slate-200 shadow-lg flex items-center justify-center text-slate-700 opacity-0 group-hover:opacity-100 transition-all hover:bg-white hover:scale-105"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => stepGallery(1)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 z-10 h-10 w-10 rounded-full bg-white/95 border border-slate-200 shadow-lg flex items-center justify-center text-slate-700 opacity-0 group-hover:opacity-100 transition-all hover:bg-white hover:scale-105"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-2 pt-1 scrollbar-hide">
                {gallery.map((src, index) => {
                  const isActive = src === displayImage
                  const colorForThumb = colorVariants.find((v) => v.image === src)
                  return (
                    <button
                      key={`${src}-${index}`}
                      type="button"
                      onClick={() => selectThumb(src)}
                      className={`relative shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border-2 transition-all ${
                        isActive
                          ? 'border-slate-900 ring-2 ring-slate-900/20 shadow-md scale-105'
                          : 'border-slate-200 hover:border-slate-400 opacity-75 hover:opacity-100'
                      }`}
                      title={colorForThumb?.name || `Image ${index + 1}`}
                    >
                      <img
                        src={src}
                        alt=""
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      {colorForThumb && (
                        <span
                          className="absolute bottom-1 right-1 h-3 w-3 rounded-full border border-white shadow-sm"
                          style={{ backgroundColor: colorForThumb.swatch }}
                        />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </motion.div>

          {/* Right Column: Product Info & Purchase Controls */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="flex flex-col"
          >
            <div className="mb-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-800 bg-amber-50 border border-amber-200/80 px-3 py-1 rounded-full">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-600" />
                {product.category}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {product.name}
            </h1>

            {/* Live Stock Status Indicator */}
            <div className="mt-3 flex items-center gap-3">
              {availableStock > 0 ? (
                <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200/80">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  {sizeOptions.length > 0 && selectedSize
                    ? `${availableStock} in stock (${selectedSize})`
                    : 'In Stock — Ready to Dispatch'}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-3 py-1 rounded-full border border-rose-200/80">
                  <span className="h-2 w-2 rounded-full bg-rose-500" />
                  Out of Stock
                </span>
              )}
            </div>

            {/* Pricing Box */}
            <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-slate-50/90 border border-slate-200/70 space-y-1.5 shadow-sm">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-3xl sm:text-4xl font-black text-slate-900 tabular-nums tracking-tight">
                  {format(quantity > 1 ? lineTotal : unitPrice)}
                </span>
                {hasDiscount && (
                  <span className="text-base sm:text-lg text-slate-400 line-through tabular-nums font-medium">
                    {format(quantity > 1 ? compareTotal! : unitCompareAt!)}
                  </span>
                )}
                {discountPercent && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-rose-600 text-white shadow-sm">
                    {discountPercent}% OFF
                  </span>
                )}
              </div>
              {quantity > 1 && (
                <p className="text-xs text-slate-500 font-medium">
                  {format(unitPrice)} each × {quantity} items
                </p>
              )}
            </div>

            <Separator className="my-6" />

            {/* Color Variants */}
            <div className="space-y-3">
              <ProductColorSwatches
                variants={colorVariants}
                selectedName={selectedColor}
                onSelect={selectColor}
                size="lg"
                showLabel
                allowDeselect={false}
              />
              {colorVariants.length > 1 && (
                <p className="text-xs text-slate-400">
                  {colorVariants.length} colors available — click to switch photo
                </p>
              )}
            </div>

            {/* Size Options */}
            {sizeOptions.length > 0 && (
              <div className="mt-5 space-y-2.5">
                <p className="text-sm text-slate-700 font-medium">
                  Size:{' '}
                  <span className="font-bold text-slate-900">
                    {selectedSize || 'Select a size'}
                  </span>
                </p>
                <div
                  className="flex flex-wrap gap-2.5"
                  role="radiogroup"
                  aria-label="Choose size"
                >
                  {sizeOptions.map((sizeRow) => {
                    const qty = getSizeQuantity(activeVariant, sizeRow.label)
                    const sizePricing = resolveVariantPricing(
                      activeVariant,
                      sizeRow.label,
                      product.price,
                      product.originalPrice
                    )
                    const isActive =
                      sizeRow.label.toLowerCase() === selectedSize.toLowerCase()
                    const soldOut = qty < 1
                    return (
                      <button
                        key={sizeRow.label}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        disabled={soldOut}
                        onClick={() => {
                          setSelectedSize(sizeRow.label)
                          setQuantity(1)
                        }}
                        className={`min-w-[4rem] rounded-xl border px-3.5 py-2 text-sm font-semibold transition-all flex flex-col items-center gap-0.5 shadow-sm ${
                          soldOut
                            ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 line-through'
                            : isActive
                              ? 'border-slate-900 bg-slate-900 text-white shadow-md scale-105'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-400 hover:bg-slate-50'
                        }`}
                      >
                        <span>{sizeRow.label}</span>
                        {!soldOut && (
                          <span
                            className={`text-[10px] font-normal tabular-nums ${
                              isActive ? 'text-white/80' : 'text-slate-500'
                            }`}
                          >
                            {format(sizePricing.price)}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Actions: Quantity + Add to Cart (with shake animation) + Buy Now */}
            <div className="mt-7 flex flex-row items-stretch gap-2.5 sm:gap-3.5">
              <QuantityInput
                value={quantity}
                onChange={setQuantity}
                max={availableStock > 0 ? availableStock : 1}
                className="shrink-0"
              />
              <motion.div
                className="flex-1 min-w-0"
                animate={
                  purchaseBlocked
                    ? {}
                    : {
                        x: [0, -4, 4, -4, 4, -2, 2, 0],
                        rotate: [0, -1, 1, -1, 1, 0],
                      }
                }
                transition={
                  purchaseBlocked
                    ? {}
                    : {
                        duration: 0.6,
                        repeat: Infinity,
                        repeatDelay: 3.5,
                        ease: 'easeInOut',
                      }
                }
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                <Button
                  size="lg"
                  onClick={handleAddToCart}
                  disabled={purchaseBlocked}
                  className="w-full h-12 bg-slate-900 hover:bg-black text-white rounded-xl shadow-lg shadow-slate-900/20 px-3 sm:px-5 font-semibold transition-all group"
                >
                  <ShoppingCart className="h-4 w-4 sm:h-5 sm:w-5 mr-2 shrink-0 transition-transform group-hover:scale-110" />
                  <span className="truncate text-sm sm:text-base">Add to Cart</span>
                </Button>
              </motion.div>
              <Button
                size="lg"
                variant="outline"
                onClick={handleBuyNow}
                disabled={purchaseBlocked}
                className="flex-1 min-w-0 h-12 rounded-xl border-2 border-rose-600 bg-rose-50/40 text-rose-700 hover:bg-rose-600 hover:text-white px-3 sm:px-5 font-semibold transition-all shadow-sm"
              >
                <Zap className="h-4 w-4 sm:h-5 sm:w-5 mr-2 shrink-0 fill-current" />
                <span className="truncate text-sm sm:text-base">Buy Now</span>
              </Button>
            </div>

            {/* E-Commerce Trust Assurance Micro-Bar */}
            <div className="mt-6 pt-5 border-t border-[#ece5d9]">
              <div className="rounded-2xl bg-gradient-to-r from-[#f8f5ef] via-[#f4efe6] to-[#f8f5ef] border border-[#e4ddd0] overflow-hidden shadow-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[#e4ddd0]">
                  <div className="group flex items-center gap-3 px-4 py-3.5 transition-colors duration-200 hover:bg-white/60">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105">
                      <Truck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-tight text-[#161210]">
                        Fast Delivery
                      </p>
                      <p className="text-[11px] text-[#7c6d60] mt-0.5">
                        Cash on delivery
                      </p>
                    </div>
                  </div>

                  <div className="group flex items-center gap-3 px-4 py-3.5 transition-colors duration-200 hover:bg-white/60">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105">
                      <ShieldCheck className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-tight text-[#161210]">
                        100% Genuine
                      </p>
                      <p className="text-[11px] text-[#7c6d60] mt-0.5">
                        Authentic quality
                      </p>
                    </div>
                  </div>

                  <div className="group flex items-center gap-3 px-4 py-3.5 transition-colors duration-200 hover:bg-white/60">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#161210] text-[#fafaf9] shadow-sm shrink-0 transition-transform duration-200 group-hover:scale-105">
                      <RefreshCw className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold tracking-tight text-[#161210]">
                        Easy Return
                      </p>
                      <p className="text-[11px] text-[#7c6d60] mt-0.5">
                        Hassle-free policy
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Unified Compact Product Details & Highlights Row */}
        {(product.description || features.length > 0) && (
          <div className="mt-7 sm:mt-9 border-t border-slate-200/80 pt-5">
            <div className="rounded-2xl border border-slate-200/70 bg-gradient-to-r from-slate-50/70 via-white to-slate-50/50 p-4 sm:p-5 shadow-sm">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 items-start">
                {/* Description Column */}
                <div className={`${features.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-1.5`}>
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    <span>Description</span>
                  </div>
                  {product.description ? (
                    <p className="text-slate-600 text-xs sm:text-sm leading-relaxed whitespace-pre-line font-normal">
                      {product.description}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No description provided.</p>
                  )}
                </div>

                {/* Highlights / Features Column (all together in the same compact box!) */}
                {features.length > 0 && (
                  <div className="lg:col-span-5 space-y-2 border-t lg:border-t-0 lg:border-l border-slate-200/80 pt-3 lg:pt-0 lg:pl-6">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-800">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      <span>Highlights</span>
                    </div>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5">
                      {features.map((feature, i) => (
                        <li key={i} className="flex items-center gap-2 text-xs text-slate-700">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="font-medium line-clamp-1">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Related Products */}
        {related.length > 0 && (
          <div className="mt-16 sm:mt-24">
            <div className="flex items-center justify-between mb-8">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Recommended For You
                </span>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1">
                  Related Products
                </h2>
              </div>
              <button
                type="button"
                onClick={() => goToShop({ category: product.category })}
                className="group inline-flex items-center gap-2 rounded-full border border-[#dfd6c7] bg-[#f8f5ef] hover:bg-[#161210] hover:border-[#161210] text-[#161210] hover:text-[#fafaf9] px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.16em] transition-all duration-300 shadow-xs cursor-pointer shrink-0"
              >
                <span>View more</span>
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#161210]/8 group-hover:bg-white/15 transition-colors">
                  <span className="text-xs leading-none group-hover:translate-x-0.5 transition-transform">&rarr;</span>
                </span>
              </button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 lg:gap-8">
              {related.map((p) => {
                const relatedColors = resolveProductColorVariants(p)
                return (
                  <Card
                    key={p.id}
                    className="group overflow-hidden rounded-xl border-slate-200 p-0 gap-0 hover:shadow-lg transition-all duration-300 cursor-pointer h-full flex flex-col"
                    onClick={() => goToProduct({ id: p.id, slug: p.slug })}
                  >
                    <div className={`${productImageContainerClass} rounded-none`}>
                      <OptimizedImage
                        src={p.image}
                        alt={p.name}
                        fill
                        fit="fill"
                        sizes="(max-width: 768px) 50vw, 25vw"
                        className="transition-transform duration-300 group-hover:scale-105"
                      />
                      <div
                        className="absolute bottom-2 right-2 z-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <AddToCartPlus
                          productId={p.id}
                          name={p.name}
                          price={p.price}
                          image={p.image}
                          color={relatedColors[0]?.name}
                          colorSwatch={relatedColors[0]?.swatch}
                          size="sm"
                        />
                      </div>
                    </div>
                    <CardContent className="p-3 sm:p-4 flex flex-col flex-1 gap-2">
                      <h3 className="font-medium text-sm sm:text-base text-slate-900 line-clamp-2">
                        {p.name}
                      </h3>
                      {relatedColors.length > 0 && (
                        <div className="flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                          {relatedColors.slice(0, 5).map((c) => (
                            <span
                              key={c.name}
                              title={c.name}
                              className="h-3.5 w-3.5 rounded-full border border-slate-200"
                              style={{ backgroundColor: c.swatch }}
                            />
                          ))}
                          {relatedColors.length > 5 && (
                            <span className="text-[10px] text-slate-400 self-center">
                              +{relatedColors.length - 5}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="text-sm sm:text-base font-bold text-slate-900 mt-auto">
                        {format(p.price)}
                      </p>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
