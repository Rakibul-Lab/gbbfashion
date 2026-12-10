/** Client-safe defaults (no Node fs imports) */
/** Empty until admin uploads — never force a stock logo/hero. */
export const DEFAULT_LOGO_URL = ''
export const DEFAULT_LOGO_WIDTH = 36
export const DEFAULT_LOGO_HEIGHT = 36
export const MIN_LOGO_DIM = 16
export const MAX_LOGO_DIM = 200

export const DEFAULT_HERO_MEDIA_URL = ''
export const DEFAULT_HERO_MEDIA_TYPE = 'image' as const

export type HeroMediaType = 'image' | 'video'

export type PromoBannerConfig = {
  id: string
  title: string
  subtitle: string
  /** @deprecated use mediaUrl — kept for compatibility */
  image: string
  mediaType: HeroMediaType
  mediaUrl: string
  ctaLabel: string
  linkCategory: string
  enabled: boolean
}

export type HomepageSectionKey =
  | 'hero'
  | 'featuredCollections'
  | 'primeBags'
  | 'primeShoes'
  | 'promoBanners'
  | 'newInTrend'
  | 'newArrivals'
  | 'stories'
  | 'backpackSeries'
  | 'bagTheVibe'
  | 'luxeLeather'
  | 'toteBackpack'
  | 'ownItLeadIt'
  | 'trustBar'

export type HomepageSectionConfig = {
  key: HomepageSectionKey
  label: string
  enabled: boolean
}

export const DEFAULT_ANNOUNCEMENTS = [
  'FREE SHIPPING ON ORDERS OVER ৳2,000',
  'CASH ON DELIVERY AVAILABLE',
  'NEW ARRIVALS JUST DROPPED — SHOP NOW',
]

export const DEFAULT_PROMO_BANNERS: PromoBannerConfig[] = [
  {
    id: 'prime',
    title: 'The Prime Drop',
    subtitle: 'UPTO 50% OFF · Signature Leather',
    image: '',
    mediaType: 'image',
    mediaUrl: '',
    ctaLabel: 'Shop Now',
    linkCategory: 'prime-drop',
    enabled: true,
  },
  {
    id: 'new',
    title: 'New Arrivals',
    subtitle: 'Fresh styles just landed',
    image: '',
    mediaType: 'image',
    mediaUrl: '',
    ctaLabel: 'Explore',
    linkCategory: 'new-arrivals',
    enabled: true,
  },
]

export function normalizePromoBanners(
  saved?: PromoBannerConfig[] | null
): PromoBannerConfig[] {
  const source =
    Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_PROMO_BANNERS
  return source.map((b, i) => {
    const fallback = DEFAULT_PROMO_BANNERS[i] || {
      id: `slide-${i + 1}`,
      title: `Showcase Item ${i + 1}`,
      subtitle: 'Curated Collection',
      image: '',
      mediaType: 'image' as const,
      mediaUrl: '',
      ctaLabel: 'Shop Now',
      linkCategory: 'all',
      enabled: true,
    }
    const rawMedia =
      typeof b.mediaUrl === 'string'
        ? b.mediaUrl.trim()
        : typeof b.image === 'string'
          ? b.image.trim()
          : ''
    // Keep uploads/remote only — never force stock banner art
    const mediaUrl =
      !rawMedia ||
      rawMedia.startsWith('/uploads/') ||
      /^https?:\/\//i.test(rawMedia)
        ? rawMedia
        : ''
    return {
      id: b.id || fallback.id,
      title: b.title || fallback.title,
      subtitle: b.subtitle || fallback.subtitle,
      image: mediaUrl,
      mediaType: b.mediaType === 'video' ? 'video' : 'image',
      mediaUrl,
      ctaLabel: b.ctaLabel || fallback.ctaLabel,
      linkCategory: b.linkCategory || fallback.linkCategory,
      enabled: b.enabled !== false,
    }
  })
}

export const DEFAULT_HOMEPAGE_SECTIONS: HomepageSectionConfig[] = [
  { key: 'hero', label: 'Hero banner', enabled: true },
  { key: 'promoBanners', label: 'The Prime Drop & New Arrivals (Showcase)', enabled: true },
  { key: 'primeBags', label: 'Prime Bags', enabled: true },
  { key: 'primeShoes', label: 'Prime Shoes', enabled: true },
  { key: 'newInTrend', label: 'New In Trend', enabled: true },
  { key: 'newArrivals', label: 'New Arrivals', enabled: true },
  { key: 'stories', label: 'Stories / Reels', enabled: true },
  { key: 'backpackSeries', label: 'Backpack Series', enabled: true },
  { key: 'bagTheVibe', label: 'Bag The Vibe', enabled: true },
  { key: 'luxeLeather', label: 'Luxe Leather Bags', enabled: true },
  { key: 'toteBackpack', label: 'Tote / Backpack', enabled: true },
  { key: 'ownItLeadIt', label: 'Own It Lead It', enabled: true },
  { key: 'trustBar', label: 'Trust Bar', enabled: true },
]

/** Merge saved sections with defaults so new keys always appear in admin */
export function mergeHomepageSections(
  saved?: HomepageSectionConfig[] | null
): HomepageSectionConfig[] {
  const byKey = new Map((saved || []).map((s) => [s.key, s]))

  // Migrate legacy combined "Featured Collections" toggle → Prime Bags / Shoes
  const legacy = byKey.get('featuredCollections')
  if (legacy) {
    if (!byKey.has('primeBags')) {
      byKey.set('primeBags', {
        key: 'primeBags',
        label: 'Prime Bags',
        enabled: legacy.enabled !== false,
      })
    }
    if (!byKey.has('primeShoes')) {
      byKey.set('primeShoes', {
        key: 'primeShoes',
        label: 'Prime Shoes',
        enabled: legacy.enabled !== false,
      })
    }
  }

  return DEFAULT_HOMEPAGE_SECTIONS.map((def) => {
    const existing = byKey.get(def.key)
    return existing ? { ...def, enabled: existing.enabled, label: def.label } : def
  })
}

export type SiteBranding = {
  logoUrl: string
  logoWidth: number
  logoHeight: number
  heroMediaType: HeroMediaType
  heroMediaUrl: string
}

export type SiteContentSettings = {
  announcements: string[]
  promoBanners: PromoBannerConfig[]
  homepageSections: HomepageSectionConfig[]
}

/** Editable Bag The Vibe promo card (Website → section media group). */
export type BagTheVibeContent = {
  badge: string
  title: string
  price: number
  originalPrice: number | null
  productSlug: string
  lifestyleTagline: string
}

export const DEFAULT_BAG_THE_VIBE: BagTheVibeContent = {
  badge: 'TRENDING',
  title: 'Butterfly Design Shoulder Bag',
  price: 1025,
  originalPrice: 2562,
  productSlug: 'butterfly-design-shoulder-bag',
  lifestyleTagline: 'Style that speaks before you do',
}

export function normalizeBagTheVibeContent(value: unknown): BagTheVibeContent {
  const raw =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const price = Number(raw.price)
  const originalRaw = raw.originalPrice
  const originalPrice =
    originalRaw === null || originalRaw === '' || originalRaw === undefined
      ? null
      : Number(originalRaw)

  return {
    badge:
      typeof raw.badge === 'string' && raw.badge.trim()
        ? raw.badge.trim()
        : DEFAULT_BAG_THE_VIBE.badge,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : DEFAULT_BAG_THE_VIBE.title,
    price: Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : DEFAULT_BAG_THE_VIBE.price,
    originalPrice:
      originalPrice != null && Number.isFinite(originalPrice) && originalPrice >= 0
        ? Math.round(originalPrice * 100) / 100
        : null,
    productSlug:
      typeof raw.productSlug === 'string' && raw.productSlug.trim()
        ? raw.productSlug.trim()
        : DEFAULT_BAG_THE_VIBE.productSlug,
    lifestyleTagline:
      typeof raw.lifestyleTagline === 'string' && raw.lifestyleTagline.trim()
        ? raw.lifestyleTagline.trim()
        : DEFAULT_BAG_THE_VIBE.lifestyleTagline,
  }
}

export type HeroBentoConfig = {
  enabled: boolean
  headlineLine1: string
  headlineLine2: string
  ctaLabel: string
  ctaCategory: string
  badgeText: string
  autoFillFromCatalog: boolean
  enabledSlots: boolean[]
  customSlotImages: string[]
}

export const DEFAULT_HERO_BENTO: HeroBentoConfig = {
  enabled: true,
  headlineLine1: 'Elevate Your Style With',
  headlineLine2: 'Bold Fashion',
  ctaLabel: 'Explore Collections',
  ctaCategory: 'all',
  badgeText: 'DISCOVER OUR SIGNATURE STORY •',
  autoFillFromCatalog: true,
  enabledSlots: [true, true, true, true, true, true, true],
  customSlotImages: ['', '', '', '', '', '', ''],
}

export function normalizeHeroBento(value: unknown): HeroBentoConfig {
  const raw =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  const rawEnabled = Array.isArray(raw.enabledSlots) ? raw.enabledSlots : []
  const enabledSlots = Array.from({ length: 7 }, (_, i) => rawEnabled[i] !== false)
  const rawSlots = Array.isArray(raw.customSlotImages) ? raw.customSlotImages : []
  const customSlotImages = Array.from({ length: 7 }, (_, i) => {
    const item = rawSlots[i]
    return typeof item === 'string' ? item.trim() : ''
  })

  return {
    enabled: raw.enabled !== false,
    headlineLine1:
      typeof raw.headlineLine1 === 'string' && raw.headlineLine1.trim()
        ? raw.headlineLine1.trim()
        : DEFAULT_HERO_BENTO.headlineLine1,
    headlineLine2:
      typeof raw.headlineLine2 === 'string' && raw.headlineLine2.trim()
        ? raw.headlineLine2.trim()
        : DEFAULT_HERO_BENTO.headlineLine2,
    ctaLabel:
      typeof raw.ctaLabel === 'string' && raw.ctaLabel.trim()
        ? raw.ctaLabel.trim()
        : DEFAULT_HERO_BENTO.ctaLabel,
    ctaCategory:
      typeof raw.ctaCategory === 'string' && raw.ctaCategory.trim()
        ? raw.ctaCategory.trim()
        : DEFAULT_HERO_BENTO.ctaCategory,
    badgeText:
      typeof raw.badgeText === 'string' && raw.badgeText.trim()
        ? raw.badgeText.trim()
        : DEFAULT_HERO_BENTO.badgeText,
    autoFillFromCatalog: raw.autoFillFromCatalog !== false,
    enabledSlots,
    customSlotImages,
  }
}

export const DEFAULT_CURRENCY_CODE = 'BDT'

/** WhatsApp number with country code, digits only preferred (e.g. 8801335107218) */
export const DEFAULT_WHATSAPP_NUMBER = '8801335107218'

/**
 * Master switch for the sticky WhatsApp chat button. Defaults to on so existing
 * sites (whose saved settings predate this flag) keep the button they have —
 * clearing the number can't hide it, since normalizeWhatsAppNumber falls back
 * to the default.
 */
export const DEFAULT_WHATSAPP_ENABLED = true


/**
 * COD agreement pop-up: the shopper must tick the terms before a Cash on
 * Delivery order is placed. On by default so the terms are shown unless the
 * store deliberately turns them off.
 */
export const DEFAULT_COD_TERMS_ENABLED = true

/** Bangla agreement shown in the COD confirmation pop-up. */
export const COD_TERMS_MESSAGE =
  'আমি পণ্যটি দেখে ও পছন্দ করে অর্ডার কনফার্ম করছি। পণ্যটি হাতে পাওয়ার পর পছন্দ না হলে শুধু ডেলিভারি চার্জ দিয়ে রিটার্ন করে দেব।'

/** Consent line beside the checkbox. */
export const COD_TERMS_CONSENT =
  'আমি উপরোক্ত শর্তাবলিতে সম্মতি প্রকাশ করছি।'

export function normalizeCodTermsEnabled(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  return DEFAULT_COD_TERMS_ENABLED
}

/** Free delivery when cart subtotal is at or above this amount */
export const DEFAULT_FREE_DELIVERY_MIN = 2000

/** Delivery fee when order is below free-delivery threshold */
export const DEFAULT_DELIVERY_CHARGE = 100

/** Footer social profile URLs */
export const DEFAULT_FACEBOOK_URL = 'https://www.facebook.com/GBBFashion'
export const DEFAULT_INSTAGRAM_URL = ''
export const DEFAULT_TIKTOK_URL = ''

/** Footer developer credit text (customizable from admin settings) */
export const DEFAULT_DEVELOPER_CREDIT = 'Ahanaf Adud & Rakibul Hassan'

export function normalizeDeveloperCredit(value: unknown): string {
  if (value === undefined || value === null) return DEFAULT_DEVELOPER_CREDIT
  if (typeof value === 'string') return value.trim()
  return DEFAULT_DEVELOPER_CREDIT
}

export function normalizeSocialUrl(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('www.')) return `https://${trimmed}`
  return trimmed
}

export const WHATSAPP_ICON_PRESETS = [
  { id: 'classic', label: 'Classic' },
  { id: 'soft', label: 'Soft' },
  { id: 'dark', label: 'Dark' },
  { id: 'square', label: 'Rounded' },
  { id: 'outline', label: 'Outline' },
  { id: 'gradient', label: 'Gradient' },
] as const

export type WhatsAppPresetIconId = (typeof WHATSAPP_ICON_PRESETS)[number]['id']
export type WhatsAppIconId = WhatsAppPresetIconId | 'custom'

export const DEFAULT_WHATSAPP_ICON_ID: WhatsAppIconId = 'classic'
export const DEFAULT_WHATSAPP_ICON_URL = ''

export function normalizeWhatsAppIconId(value: unknown): WhatsAppIconId {
  if (value === 'custom') return 'custom'
  if (
    typeof value === 'string' &&
    WHATSAPP_ICON_PRESETS.some((p) => p.id === value)
  ) {
    return value as WhatsAppPresetIconId
  }
  return DEFAULT_WHATSAPP_ICON_ID
}

export function normalizeWhatsAppIconUrl(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_WHATSAPP_ICON_URL
  const trimmed = value.trim()
  if (!trimmed) return DEFAULT_WHATSAPP_ICON_URL
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  return DEFAULT_WHATSAPP_ICON_URL
}

export function normalizeWhatsAppEnabled(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  // Missing/unknown means "not configured yet" — keep the button visible.
  return DEFAULT_WHATSAPP_ENABLED
}

export function normalizeWhatsAppNumber(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_WHATSAPP_NUMBER
  const digits = value.replace(/\D/g, '')
  return digits || DEFAULT_WHATSAPP_NUMBER
}

export function normalizeMoneyAmount(value: unknown, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n < 0) return fallback
  return Math.round(n * 100) / 100
}

export function whatsappChatUrl(phone: string, message?: string): string {
  const digits = phone.replace(/\D/g, '')
  const base = `https://wa.me/${digits}`
  if (!message?.trim()) return base
  return `${base}?text=${encodeURIComponent(message.trim())}`
}

/** Suggested upload sizes shown in admin */
export const HERO_IMAGE_SUGGESTION = {
  width: 1920,
  height: 1080,
  label: '1920 × 1080 px (16:9)',
  maxMb: 5,
  formats: 'JPG, PNG, or WEBP',
}

export const HERO_VIDEO_SUGGESTION = {
  width: 1920,
  height: 1080,
  label: '1920 × 1080 px (16:9)',
  maxMb: null as number | null,
  formats: 'MP4 or WEBM',
  tip: 'No file size limit — video autoplays and loops on the homepage',
}

export const LOGO_SUGGESTION = {
  width: 512,
  height: 512,
  label: '512 × 512 px (square)',
  maxMb: 2,
  formats: 'PNG, JPG, WEBP, or SVG',
  tip: 'Square PNG with transparent background works best for the browser tab icon',
}

export function mimeFromUrl(url: string): string {
  const clean = url.split('?')[0].toLowerCase()
  if (clean.endsWith('.svg')) return 'image/svg+xml'
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg'
  if (clean.endsWith('.webp')) return 'image/webp'
  if (clean.endsWith('.gif')) return 'image/gif'
  if (clean.endsWith('.ico')) return 'image/x-icon'
  return 'image/png'
}
