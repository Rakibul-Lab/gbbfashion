'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  Loader2,
  Save,
  Megaphone,
  LayoutGrid,
  Images,
  Plus,
  Sparkles,
  ImageIcon,
  Search,
  Star,
  X,
  Check,
  Palette,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AdminSectionMediaManager } from '@/components/admin-section-media'
import { MediaPickerButton } from '@/components/media-picker-button'
import { broadcastSectionMedia } from '@/hooks/use-section-media'
import { useCurrency } from '@/hooks/use-currency'
import {
  DEFAULT_ANNOUNCEMENTS,
  DEFAULT_BAG_THE_VIBE,
  DEFAULT_HERO_BENTO,
  DEFAULT_HOMEPAGE_SECTIONS,
  DEFAULT_PROMO_BANNERS,
  mergeHomepageSections,
  normalizeBagTheVibeContent,
  normalizeHeroBento,
  normalizePromoBanners,
  type BagTheVibeContent,
  type HeroBentoConfig,
  type HomepageSectionConfig,
  type PromoBannerConfig,
} from '@/lib/site-settings-client'
import {
  defaultSectionMedia,
  mergeSectionMedia,
  type SectionMediaMap,
} from '@/lib/section-media'
import {
  colorNamesFromGallery,
  resolveProductColorVariants,
  serializeGalleryImages,
  swatchForColorName,
  type ProductColorVariant,
} from '@/lib/product-colors'

interface CatalogProduct {
  id: string
  name: string
  slug?: string | null
  description: string
  price: number
  originalPrice?: number | null
  category: string
  subCategory?: string | null
  image: string
  secondaryImage?: string | null
  galleryImages?: string | null
  features: string
  rating: number
  stock: number
  inStock: boolean
  badge?: string | null
  colors?: string | null
  collection?: string | null
  hasFlash: boolean
  isNewArrival: boolean
  isPrimeDrop: boolean
  isFeatured: boolean
  sortOrder: number
}

const PRODUCT_CATEGORIES = [
  { value: 'women', label: 'Women' },
  { value: 'men', label: 'Men' },
  { value: 'shoes', label: 'Shoes' },
  { value: 'belt', label: 'Belt' },
  { value: 'kids', label: 'Kids' },
  { value: 'accessories', label: 'Accessories' },
]

const PRESET_COLORS = [
  'Black',
  'Cognac',
  'Brown',
  'Tan',
  'Cream',
  'White',
  'Navy',
  'Burgundy',
  'Olive',
  'Gold',
]

const emptyNewProduct = {
  name: '',
  price: '',
  originalPrice: '',
  description: '',
  category: 'women',
  image: '',
  isPrimeDrop: true,
  isNewArrival: true,
}

export function AdminContentPage() {
  const { symbol: currencySymbol } = useCurrency()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [announcementsText, setAnnouncementsText] = useState(
    DEFAULT_ANNOUNCEMENTS.join('\n')
  )
  const [promoBanners, setPromoBanners] =
    useState<PromoBannerConfig[]>(DEFAULT_PROMO_BANNERS)
  const [homepageSections, setHomepageSections] = useState<HomepageSectionConfig[]>(
    DEFAULT_HOMEPAGE_SECTIONS
  )
  const [sectionMedia, setSectionMedia] = useState<SectionMediaMap>(() =>
    defaultSectionMedia()
  )
  const [bagTheVibe, setBagTheVibe] =
    useState<BagTheVibeContent>(DEFAULT_BAG_THE_VIBE)
  const [heroBento, setHeroBento] =
    useState<HeroBentoConfig>(DEFAULT_HERO_BENTO)

  // Prime Drop & New Arrivals real product state
  const [products, setProducts] = useState<CatalogProduct[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [updatingProductId, setUpdatingProductId] = useState<string | null>(null)
  const [showAddProductForm, setShowAddProductForm] = useState(false)
  const [creatingProduct, setCreatingProduct] = useState(false)
  const [newProduct, setNewProduct] = useState(emptyNewProduct)
  const [newProductColors, setNewProductColors] = useState<string[]>([])
  const [colorInput, setColorInput] = useState('')
  const [catalogSearch, setCatalogSearch] = useState('')

  const loadProducts = useCallback(async () => {
    setProductsLoading(true)
    try {
      const res = await fetch('/api/products', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) {
        setProducts(data)
      }
    } catch {
      toast.error('Failed to load products')
    } finally {
      setProductsLoading(false)
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data.announcements)) {
        setAnnouncementsText(data.announcements.join('\n'))
      }
      setPromoBanners(normalizePromoBanners(data.promoBanners))
      if (Array.isArray(data.homepageSections)) {
        setHomepageSections(mergeHomepageSections(data.homepageSections))
      } else {
        setHomepageSections(mergeHomepageSections(null))
      }
      setSectionMedia(mergeSectionMedia(data.sectionMedia))
      setBagTheVibe(normalizeBagTheVibeContent(data.bagTheVibe))
      setHeroBento(normalizeHeroBento(data.heroBento))
    } catch {
      toast.error('Failed to load content settings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
    void loadProducts()
  }, [load, loadProducts])

  const handleSave = async () => {
    setSaving(true)
    try {
      const announcements = announcementsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)

      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          announcements,
          promoBanners,
          homepageSections,
          sectionMedia,
          bagTheVibe,
          heroBento,
        }),
      })
      if (!res.ok) throw new Error()
      const data = await res.json()
      setSectionMedia(mergeSectionMedia(data.sectionMedia))
      setBagTheVibe(normalizeBagTheVibeContent(data.bagTheVibe))
      setHeroBento(normalizeHeroBento(data.heroBento))
      broadcastSectionMedia(mergeSectionMedia(data.sectionMedia))
      window.dispatchEvent(new CustomEvent('site-settings-updated', { detail: data }))
      toast.success('Storefront content saved')
      await load()
    } catch {
      toast.error('Failed to save content')
    } finally {
      setSaving(false)
    }
  }

  const toggleProductFlag = async (
    product: CatalogProduct,
    field: 'isPrimeDrop' | 'isNewArrival',
    value: boolean
  ) => {
    setUpdatingProductId(product.id)
    try {
      const nextIsPrimeDrop = field === 'isPrimeDrop' ? value : product.isPrimeDrop
      const nextIsNewArrival = field === 'isNewArrival' ? value : product.isNewArrival
      const payload = {
        ...product,
        isPrimeDrop: nextIsPrimeDrop,
        isNewArrival: nextIsNewArrival,
        hasFlash: nextIsNewArrival ? true : product.hasFlash,
      }
      const res = await fetch(`/api/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error('Failed to update product')
      const updated = (await res.json()) as CatalogProduct
      setProducts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      window.dispatchEvent(new CustomEvent('products-updated'))
      toast.success(
        `${updated.name} ${value ? 'added to' : 'removed from'} ${
          field === 'isPrimeDrop' ? 'Prime Drop' : 'New Arrivals'
        }`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update product')
    } finally {
      setUpdatingProductId(null)
    }
  }

  const addColorTag = (raw: string) => {
    const clean = raw.trim()
    if (!clean) return
    if (!newProductColors.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setNewProductColors((prev) => [...prev, clean])
    }
    setColorInput('')
  }

  const removeColorTag = (colorToRemove: string) => {
    setNewProductColors((prev) => prev.filter((c) => c !== colorToRemove))
  }

  const handleCreateShowcaseProduct = async () => {
    const name = newProduct.name.trim()
    const priceNum = Number(newProduct.price)
    const originalPriceNum = newProduct.originalPrice.trim()
      ? Number(newProduct.originalPrice)
      : null
    const description = newProduct.description.trim()
    const image = newProduct.image.trim()

    if (!name) {
      toast.error('Product name is required')
      return
    }
    if (!Number.isFinite(priceNum) || priceNum <= 0) {
      toast.error('Please enter a valid price')
      return
    }
    if (!description) {
      toast.error('Product description is required')
      return
    }
    if (!image) {
      toast.error('Please upload or select a product image')
      return
    }
    if (!newProduct.isPrimeDrop && !newProduct.isNewArrival) {
      toast.error('Select at least Prime Drop or New Arrivals')
      return
    }

    setCreatingProduct(true)
    try {
      const variants: ProductColorVariant[] = newProductColors.map((colorName) => ({
        name: colorName,
        swatch: swatchForColorName(colorName),
        image,
        pricingMode: 'base',
      }))
      const galleryImages = variants.length > 0 ? serializeGalleryImages(variants) : null
      const colors =
        variants.length > 0 ? colorNamesFromGallery(variants) : null

      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          description,
          price: priceNum,
          originalPrice:
            originalPriceNum && Number.isFinite(originalPriceNum) && originalPriceNum > 0
              ? originalPriceNum
              : null,
          category: newProduct.category || 'women',
          image,
          galleryImages,
          colors,
          features: JSON.stringify(['Handcrafted Quality', 'Signature GBB Finish']),
          stock: 100,
          isPrimeDrop: newProduct.isPrimeDrop,
          isNewArrival: newProduct.isNewArrival,
          hasFlash: newProduct.isNewArrival,
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to publish product')
      }
      const created = (await res.json()) as CatalogProduct
      setProducts((prev) => [created, ...prev])
      setNewProduct(emptyNewProduct)
      setNewProductColors([])
      setColorInput('')
      setShowAddProductForm(false)
      window.dispatchEvent(new CustomEvent('products-updated'))
      toast.success(`"${created.name}" published to Prime Drop & New Arrivals`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish product')
    } finally {
      setCreatingProduct(false)
    }
  }

  const activeShowcaseProducts = useMemo(
    () => products.filter((p) => p.isPrimeDrop || p.isNewArrival),
    [products]
  )

  const availableCatalogProducts = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase()
    return products
      .filter((p) => !p.isPrimeDrop && !p.isNewArrival)
      .filter((p) => {
        if (!q) return true
        return (
          p.name.toLowerCase().includes(q) ||
          (p.category || '').toLowerCase().includes(q) ||
          (p.colors || '').toLowerCase().includes(q)
        )
      })
      .slice(0, 8)
  }, [products, catalogSearch])

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="sticky top-14 lg:top-0 z-40 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 sm:py-4 mb-2 bg-slate-50/95 backdrop-blur-md border-b border-slate-200/90 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.35)]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Website content
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Manage announcements, Prime Drop &amp; New Arrivals showcase products, section visibility, and all homepage &amp; shop media.
            </p>
          </div>
          <Button
            className="rounded-lg bg-slate-900 hover:bg-slate-800 text-white shrink-0 shadow-sm"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Save content
          </Button>
        </div>
      </div>

      <Card className="rounded-xl border-slate-200">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-amber-600" />
            Announcement bar
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <Label>Messages (one per line — rotates in the header)</Label>
          <Textarea
            value={announcementsText}
            onChange={(e) => setAnnouncementsText(e.target.value)}
            rows={4}
            className="font-medium"
          />
        </CardContent>
      </Card>

      {/* Hero Showcase (Editorial Bento Grid) */}
      <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="pb-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-amber-600" />
                Hero Showcase (Editorial Bento Grid)
              </CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                {heroBento.enabled
                  ? 'Customize the top hero headline, CTA button, and 7 folder-tab cards. Blank card slots automatically fill from your New Arrivals and Prime Drop products.'
                  : 'Editorial Bento Grid is disabled — storefront is displaying the classic Image / Video Hero (configured under Settings).'}
              </p>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
              <Badge
                className={
                  heroBento.enabled
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50'
                    : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-100'
                }
              >
                {heroBento.enabled ? 'Bento Active' : 'Image Hero Active'}
              </Badge>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <Switch
                  checked={heroBento.enabled}
                  onCheckedChange={(checked) =>
                    setHeroBento((prev) => ({ ...prev, enabled: checked }))
                  }
                />
                <span>{heroBento.enabled ? 'Enabled' : 'Disabled'}</span>
              </label>
            </div>
          </div>
        </CardHeader>
        <CardContent className={`p-4 sm:p-6 space-y-5 transition-opacity ${heroBento.enabled ? '' : 'opacity-50 pointer-events-none'}`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Headline Line 1</Label>
              <Input
                value={heroBento.headlineLine1}
                onChange={(e) =>
                  setHeroBento((prev) => ({ ...prev, headlineLine1: e.target.value }))
                }
                placeholder="Elevate Your Style With"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Headline Line 2</Label>
              <Input
                value={heroBento.headlineLine2}
                onChange={(e) =>
                  setHeroBento((prev) => ({ ...prev, headlineLine2: e.target.value }))
                }
                placeholder="Bold Fashion"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Circular Badge Text</Label>
              <Input
                value={heroBento.badgeText}
                onChange={(e) =>
                  setHeroBento((prev) => ({ ...prev, badgeText: e.target.value }))
                }
                placeholder="DISCOVER OUR SIGNATURE STORY •"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">CTA Button Label</Label>
              <Input
                value={heroBento.ctaLabel}
                onChange={(e) =>
                  setHeroBento((prev) => ({ ...prev, ctaLabel: e.target.value }))
                }
                placeholder="Explore Collections"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">CTA Destination Category</Label>
              <Select
                value={heroBento.ctaCategory}
                onValueChange={(v) =>
                  setHeroBento((prev) => ({ ...prev, ctaCategory: v }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Products</SelectItem>
                  <SelectItem value="new-arrivals">New Arrivals</SelectItem>
                  <SelectItem value="prime-drop">Prime Drop</SelectItem>
                  <SelectItem value="women">Women</SelectItem>
                  <SelectItem value="men">Men</SelectItem>
                  <SelectItem value="shoes">Shoes</SelectItem>
                  <SelectItem value="accessories">Accessories</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Hero Card Slots ({heroBento.enabledSlots.filter(Boolean).length} of 7 enabled)
                </Label>
                <span className="text-[11px] text-slate-400">
                  · Toggle cards on/off · Blank = Auto-Fill
                </span>
              </div>
              {heroBento.enabledSlots.some((v) => !v) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px] text-amber-700 hover:text-amber-800 hover:bg-amber-50"
                  onClick={() =>
                    setHeroBento((prev) => ({
                      ...prev,
                      enabledSlots: [true, true, true, true, true, true, true],
                    }))
                  }
                >
                  Enable All 7
                </Button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Slot 1 · Col 1 Top', color: '#e06d2b' },
                { label: 'Slot 2 · Col 1 Bottom', color: '#f4b942' },
                { label: 'Slot 3 · Col 2 Tall', color: '#7da878' },
                { label: 'Slot 4 · Center Card', color: '#eab308' },
                { label: 'Slot 5 · Col 4 Tall', color: '#6ba9c2' },
                { label: 'Slot 6 · Col 5 Top', color: '#8fc289' },
                { label: 'Slot 7 · Col 5 Bottom', color: '#1b634b' },
              ].map((slotMeta, idx) => {
                const customUrl = heroBento.customSlotImages[idx] || ''
                const isEnabled = heroBento.enabledSlots[idx] !== false
                return (
                  <div
                    key={slotMeta.label}
                    className={`rounded-xl border p-2.5 space-y-2 transition-all ${
                      isEnabled
                        ? 'border-slate-200 bg-slate-50/50'
                        : 'border-slate-200/70 bg-slate-100/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 min-w-0 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: slotMeta.color }}
                        />
                        <span className="truncate">{slotMeta.label}</span>
                      </span>
                      <Switch
                        checked={isEnabled}
                        onCheckedChange={(checked) =>
                          setHeroBento((prev) => {
                            const next = [...prev.enabledSlots]
                            next[idx] = checked
                            return { ...prev, enabledSlots: next }
                          })
                        }
                        aria-label={`Toggle ${slotMeta.label}`}
                      />
                    </div>
                    <div className="relative aspect-[4/3] rounded-lg border border-slate-200 bg-white overflow-hidden">
                      {customUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={customUrl}
                          alt={slotMeta.label}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center text-slate-400">
                          <Sparkles className="h-4 w-4 mb-1 text-amber-500" />
                          <span className="text-[10px] font-medium leading-tight">
                            {isEnabled ? 'Auto: New Arrival / Prime Drop' : 'Card Hidden'}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <MediaPickerButton
                        label={customUrl ? 'Change' : 'Override'}
                        title={slotMeta.label}
                        folder="sections"
                        accept="image"
                        currentUrl={customUrl}
                        className="h-7 text-[11px] bg-slate-900 hover:bg-slate-800 text-white flex-1"
                        onSelect={(url) =>
                          setHeroBento((prev) => {
                            const next = [...prev.customSlotImages]
                            next[idx] = url
                            return { ...prev, customSlotImages: next }
                          })
                        }
                      />
                      {customUrl && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            setHeroBento((prev) => {
                              const next = [...prev.customSlotImages]
                              next[idx] = ''
                              return { ...prev, customSlotImages: next }
                            })
                          }
                          title="Reset to Auto-Fill"
                        >
                          Auto
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Prime Drop & New Arrivals — Strictly Product-Managed */}
      <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 bg-slate-50/50">
          <div>
            <CardTitle className="text-lg flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" />
              The Prime Drop &amp; New Arrivals
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              No default items — this showcase displays only products selected as{' '}
              <strong>Prime Drop</strong> or <strong>New Arrival</strong>. Add new products with price, colors, and description or toggle existing ones below.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => setShowAddProductForm((prev) => !prev)}
            className="rounded-lg bg-[#241a15] hover:bg-[#32241d] text-amber-300 font-semibold gap-1.5 shrink-0 cursor-pointer"
          >
            {showAddProductForm ? (
              <>
                <X className="h-3.5 w-3.5" />
                Close Form
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Add Product
              </>
            )}
          </Button>
        </CardHeader>

        <CardContent className="p-4 sm:p-6 space-y-6">
          {/* Add Product Form (Name, Price, Colors, Description, Image, Prime Drop / New Arrivals) */}
          {showAddProductForm && (
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Add New Product to Prime Drop &amp; New Arrivals
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Creates a full catalog product with price, colors, and description.
                  </p>
                </div>
                <Badge className="bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-100">
                  New Catalog Item
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[180px_1fr] gap-5">
                {/* Product Image Upload / Preview */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold">Product Image *</Label>
                  <div className="relative aspect-[4/3] rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
                    {newProduct.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={newProduct.image}
                        alt={newProduct.name || 'Preview'}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center text-slate-400">
                        <ImageIcon className="h-8 w-8 mb-1 stroke-1 text-slate-300" />
                        <span className="text-[11px] font-medium">Upload or select image</span>
                      </div>
                    )}
                  </div>
                  <MediaPickerButton
                    label="Select / Upload Image"
                    title="Product Image"
                    folder="products"
                    accept="image"
                    currentUrl={newProduct.image}
                    className="h-8 text-xs bg-slate-900 hover:bg-slate-800 text-white w-full"
                    onSelect={(url) =>
                      setNewProduct((prev) => ({ ...prev, image: url }))
                    }
                  />
                  <Input
                    value={newProduct.image}
                    onChange={(e) =>
                      setNewProduct((prev) => ({ ...prev, image: e.target.value }))
                    }
                    placeholder="Or paste image URL..."
                    className="h-8 text-xs font-mono bg-white"
                  />
                </div>

                {/* Product Fields */}
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label className="text-xs font-semibold">Product Name *</Label>
                      <Input
                        value={newProduct.name}
                        onChange={(e) =>
                          setNewProduct((prev) => ({ ...prev, name: e.target.value }))
                        }
                        placeholder="e.g. Signature Pebbled Leather Tote"
                        className="bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Price ({currencySymbol}) *
                      </Label>
                      <Input
                        type="number"
                        min={1}
                        step={1}
                        value={newProduct.price}
                        onChange={(e) =>
                          setNewProduct((prev) => ({ ...prev, price: e.target.value }))
                        }
                        placeholder="e.g. 2450"
                        className="bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Compare-at Price ({currencySymbol}, optional)
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        step={1}
                        value={newProduct.originalPrice}
                        onChange={(e) =>
                          setNewProduct((prev) => ({
                            ...prev,
                            originalPrice: e.target.value,
                          }))
                        }
                        placeholder="e.g. 3200"
                        className="bg-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Category *</Label>
                      <Select
                        value={newProduct.category}
                        onValueChange={(v) =>
                          setNewProduct((prev) => ({ ...prev, category: v }))
                        }
                      >
                        <SelectTrigger className="bg-white">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRODUCT_CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Placement Switches */}
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Showcase Placement</Label>
                      <div className="flex items-center gap-4 h-9 px-3 rounded-md border border-slate-200 bg-white">
                        <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                          <Switch
                            checked={newProduct.isPrimeDrop}
                            onCheckedChange={(v) =>
                              setNewProduct((prev) => ({ ...prev, isPrimeDrop: v }))
                            }
                          />
                          <span>Prime Drop</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-xs font-medium cursor-pointer">
                          <Switch
                            checked={newProduct.isNewArrival}
                            onCheckedChange={(v) =>
                              setNewProduct((prev) => ({ ...prev, isNewArrival: v }))
                            }
                          />
                          <span>New Arrivals</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {/* Colors Input & Swatches */}
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5 text-amber-600" />
                      Colors
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        value={colorInput}
                        onChange={(e) => setColorInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addColorTag(colorInput)
                          }
                        }}
                        placeholder="Type color name (e.g. Black, Cognac) and press Enter"
                        className="bg-white text-xs h-9"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addColorTag(colorInput)}
                        className="h-9 px-3 bg-white"
                      >
                        Add
                      </Button>
                    </div>

                    {/* Selected Color Chips */}
                    {newProductColors.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {newProductColors.map((colorName) => (
                          <span
                            key={colorName}
                            className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-800 shadow-xs"
                          >
                            <span
                              className="w-3 h-3 rounded-full border border-slate-300 shrink-0"
                              style={{ backgroundColor: swatchForColorName(colorName) }}
                            />
                            <span>{colorName}</span>
                            <button
                              type="button"
                              onClick={() => removeColorTag(colorName)}
                              className="text-slate-400 hover:text-red-500 p-0.5 rounded-full cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Quick Preset Colors */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-400 mr-1">Quick add:</span>
                      {PRESET_COLORS.filter(
                        (c) =>
                          !newProductColors.some(
                            (added) => added.toLowerCase() === c.toLowerCase()
                          )
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => addColorTag(preset)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-white hover:border-slate-400 text-[11px] text-slate-600 cursor-pointer"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-slate-300"
                            style={{ backgroundColor: swatchForColorName(preset) }}
                          />
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold">Description *</Label>
                    <Textarea
                      value={newProduct.description}
                      onChange={(e) =>
                        setNewProduct((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      rows={3}
                      placeholder="Describe the material, craftsmanship, dimensions, and key highlights..."
                      className="bg-white text-sm"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAddProductForm(false)}
                      disabled={creatingProduct}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={creatingProduct}
                      onClick={() => void handleCreateShowcaseProduct()}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-semibold px-4 cursor-pointer"
                    >
                      {creatingProduct ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Check className="h-4 w-4 mr-1.5" />
                      )}
                      Publish Product
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Active Prime Drop & New Arrivals Products */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active in Showcase ({activeShowcaseProducts.length})
              </h3>
            </div>

            {productsLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
              </div>
            ) : activeShowcaseProducts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-700">
                  No products selected for Prime Drop or New Arrivals yet
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  The storefront section stays hidden until you add a new product above or enable{' '}
                  <strong>Prime Drop</strong> / <strong>New Arrivals</strong> on an existing product below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                {activeShowcaseProducts.map((product) => {
                  const colorVariants = resolveProductColorVariants({
                    image: product.image || '',
                    secondaryImage: product.secondaryImage,
                    galleryImages: product.galleryImages,
                    colors: product.colors,
                  }).filter((c) => c.name !== 'Default' && c.name !== 'Alternate')
                  const isBusy = updatingProductId === product.id

                  return (
                    <div
                      key={product.id}
                      className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="relative w-14 h-14 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0">
                          {product.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-300 m-auto mt-4" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {product.name}
                            </p>
                            <span className="text-xs font-extrabold text-amber-700">
                              {currencySymbol}
                              {Number(product.price).toLocaleString()}
                            </span>
                            {product.originalPrice &&
                              product.originalPrice > product.price && (
                                <span className="text-[11px] text-slate-400 line-through">
                                  {currencySymbol}
                                  {Number(product.originalPrice).toLocaleString()}
                                </span>
                              )}
                          </div>
                          {colorVariants.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {colorVariants.map((c) => (
                                <span
                                  key={c.name}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-medium text-slate-700"
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-slate-300"
                                    style={{ backgroundColor: c.swatch }}
                                  />
                                  {c.name}
                                </span>
                              ))}
                            </div>
                          )}
                          {product.description && (
                            <p className="text-xs text-slate-500 line-clamp-1">
                              {product.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Switch
                            checked={product.isPrimeDrop}
                            disabled={isBusy}
                            onCheckedChange={(v) =>
                              void toggleProductFlag(product, 'isPrimeDrop', v)
                            }
                          />
                          <span className="flex items-center gap-1">
                            <Star className="h-3 w-3 text-rose-500" />
                            Prime Drop
                          </span>
                        </label>

                        <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Switch
                            checked={product.isNewArrival}
                            disabled={isBusy}
                            onCheckedChange={(v) =>
                              void toggleProductFlag(product, 'isNewArrival', v)
                            }
                          />
                          <span className="flex items-center gap-1">
                            <Sparkles className="h-3 w-3 text-amber-500" />
                            New Arrival
                          </span>
                        </label>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Quick-Add Existing Catalog Products */}
          {products.some((p) => !p.isPrimeDrop && !p.isNewArrival) && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Assign Existing Catalog Products
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    placeholder="Search catalog products..."
                    className="h-8 pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {availableCatalogProducts.map((product) => {
                  const isBusy = updatingProductId === product.id
                  return (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-2.5 bg-slate-50/40"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-10 h-10 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0">
                          {product.image && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-800 truncate">
                            {product.name}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {currencySymbol}
                            {Number(product.price).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            void toggleProductFlag(product, 'isPrimeDrop', true)
                          }
                          className="h-7 px-2 text-[11px] font-semibold cursor-pointer"
                        >
                          + Prime
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          onClick={() =>
                            void toggleProductFlag(product, 'isNewArrival', true)
                          }
                          className="h-7 px-2 text-[11px] font-semibold cursor-pointer"
                        >
                          + Arrival
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Images className="h-5 w-5 text-sky-600" />
            Section &amp; shop media
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AdminSectionMediaManager
            media={sectionMedia}
            onChange={setSectionMedia}
            bagTheVibe={bagTheVibe}
            onBagTheVibeChange={setBagTheVibe}
          />
        </CardContent>
      </Card>

      <Card className="rounded-xl border-slate-200">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <LayoutGrid className="h-5 w-5 text-amber-600" />
            Homepage sections
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-slate-500 mb-2">
            Toggle every homepage block. Prime Bags / Prime Shoes can be shown independently.
            Stories / Reels pull from the Reels admin. Tote / Backpack pulls products by
            subcategory (tote-bag / bag-pack). New Arrivals / Prime Drop products come from
            product flags.
          </p>
          {homepageSections.map((section, index) => (
            <div
              key={section.key}
              className="flex items-center justify-between rounded-lg border border-slate-100 px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">{section.label}</p>
                <p className="text-[11px] font-mono text-slate-400">{section.key}</p>
              </div>
              <Switch
                checked={section.enabled}
                onCheckedChange={(v) =>
                  setHomepageSections((prev) =>
                    prev.map((s, i) => (i === index ? { ...s, enabled: v } : s))
                  )
                }
              />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
