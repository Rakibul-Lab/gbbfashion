'use client'

import { useState, useEffect, useCallback, useMemo, useRef, Fragment } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useStore } from '@/lib/store'
import { productThumbClass } from '@/lib/product-image'
import {
  parseGalleryImages,
  serializeGalleryImages,
  colorNamesFromGallery,
  galleryHasExplicitQuantities,
  sumColorQuantity,
  swatchForColorName,
  SUGGESTED_SIZE_LABELS,
  type ProductColorVariant,
  type ProductSizeStock,
  type VariantPricingMode,
} from '@/lib/product-colors'
import { defaultPricingPatch, resolveColorPricing } from '@/lib/product-pricing'
import { VariantPricingFields } from '@/components/admin/variant-pricing-fields'
import {
  parseReelColors,
  serializeReelColors,
  type ReelColorVariant,
} from '@/lib/reel-colors'
import { inStockFromQuantity, normalizeStock } from '@/lib/stock'
import { useSiteLogo } from '@/hooks/use-site-logo'
import { signOut } from 'next-auth/react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  Package,
  Video,
  ShoppingCart,
  Users,
  Home,
  ExternalLink,
  Lock,
  ShieldCheck,
  LogOut,
  Plus,
  Pencil,
  Trash2,
  Loader2,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  ArrowRight,
  TrendingUp,
  DollarSign,
  Menu,
  X,
  Settings,
  Upload,
  ImageIcon,
  RotateCcw,
  Save,
  FileText,
  FolderTree,
  LayoutGrid,
  Images,
  Sparkles,
  Star,
  UserCircle,
  Truck,
  MessageCircle,
  Banknote,
  Share2,
  Mail,
  Construction,
  CheckCircle2,
  FileSpreadsheet,
  Download,
  ArrowLeftRight,
  PackagePlus,
  CalendarClock,
  Code,
  Smartphone,
  Send,
  Copy,
  Eye,
  EyeOff,
} from 'lucide-react'
import { OrderInvoiceDialog, type InvoiceOrder } from '@/components/order-invoice'
import { AddOrderPage } from '@/components/add-order-page'
import { OrderConfirmDialog } from '@/components/order-confirm-dialog'
import { OrderExchangeView } from '@/components/order-exchange-view'
import { AdminLiveClock } from '@/components/admin-live-clock'
import { OrderCashReceivedDialog } from '@/components/order-cash-received-dialog'
import { OrderReturnExchangeDialog } from '@/components/order-return-exchange-dialog'
import { MediaLibraryModal, type MediaItem } from '@/components/media-library-modal'
import { MediaPickerButton } from '@/components/media-picker-button'
import { AdminCategoriesPage } from '@/components/admin-categories-page'
import { AdminContentPage } from '@/components/admin-content-page'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { exportToExcel, exportToPdf } from '@/lib/admin-export'
import { AdminUsersPage } from '@/components/admin-users-page'
import { AdminProfilePage } from '@/components/admin-profile-page'
import { useCurrency, broadcastCurrency } from '@/hooks/use-currency'
import { useStoreCommerce, broadcastStoreSettings } from '@/hooks/use-store-commerce'
import {
  CURRENCIES,
  currencyLabel,
  DEFAULT_CURRENCY_CODE,
  formatMoney as formatCurrencyAmount,
} from '@/lib/currency'
import {
  DEFAULT_DELIVERY_CHARGE,
  DEFAULT_FACEBOOK_URL,
  DEFAULT_FREE_DELIVERY_MIN,
  DEFAULT_INSTAGRAM_URL,
  DEFAULT_TIKTOK_URL,
  DEFAULT_DEVELOPER_CREDIT,
  DEFAULT_WHATSAPP_ICON_ID,
  DEFAULT_WHATSAPP_ICON_URL,
  DEFAULT_WHATSAPP_ENABLED,
  DEFAULT_COD_TERMS_ENABLED,
  COD_TERMS_MESSAGE,
  COD_TERMS_CONSENT,
  DEFAULT_WHATSAPP_NUMBER,
  WHATSAPP_ICON_PRESETS,
  type WhatsAppIconId,
} from '@/lib/site-settings-client'
import {
  DEFAULT_INVOICE_EMAIL,
  INVOICE_EMAIL_TEMPLATES,
  normalizeInvoiceEmailSettings,
  type InvoiceEmailSettings,
  type InvoiceEmailTemplateId,
} from '@/lib/invoice-email-settings'
import {
  DEFAULT_MAINTENANCE,
  normalizeMaintenanceSettings,
  type MaintenanceSettings,
} from '@/lib/maintenance-settings'
import {
  DEFAULT_SMS_SETTINGS,
  OTP_EXPIRY_MAX_MINUTES,
  OTP_EXPIRY_MIN_MINUTES,
  SMS_PRESET_DEFAULTS,
  clampOtpExpiryMinutes,
  normalizeSmsSettings,
  type SmsGatewayPreset,
  type SmsHttpMethod,
  type SmsPhoneFormat,
  type SmsSettings,
} from '@/lib/sms-settings'
import { broadcastMaintenance } from '@/hooks/use-maintenance-mode'
import { WhatsAppIconButton } from '@/components/whatsapp-icon'
import {
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  paymentMethodLabel,
  paymentStatusLabel,
} from '@/lib/payment'
import { lineNet, orderTotals } from '@/lib/order-money'
import {
  orderStatusLabel,
  PARTIAL_DELIVERY_STATUS,
} from '@/lib/order-status'
import {
  resolveOrderItemColor,
  resolveOrderItemSize,
} from '@/lib/product-stock'
import { resolveOrderItemImage, resolveOrderItemArticleNumber } from '@/lib/order-items'
import {
  isReturnFinalStatus,
  isReturnPendingStatus,
  RETURN_RECORD_STATUS,
} from '@/lib/order-returns'
// Using simple CSS-based chart instead of recharts for performance

// ─── Types ───────────────────────────────────────────────────────────────────

interface Product {
  id: string
  name: string
  description: string
  price: number
  originalPrice: number | null
  category: string
  image: string
  secondaryImage: string | null
  galleryImages: string | null
  features: string
  rating: number
  stock: number
  inStock: boolean
  badge: string | null
  colors: string | null
  collection: string | null
  hasFlash: boolean
  subCategory: string | null
  isNewArrival: boolean
  isPrimeDrop: boolean
  isFeatured: boolean
  sortOrder: number
  createdAt: string
}

interface OrderItem {
  id: string
  productId?: string | null
  productName: string
  quantity: number
  price: number
  /** Discount for this whole line (not per unit). */
  discount?: number | null
}

interface OrderReturnItem {
  id: string
  orderItemId: string
  quantity: number
  productName: string
  unitPrice?: number
  exchangeUnitPrice?: number | null
  exchangeProductName?: string | null
  exchangeColor?: string | null
  exchangeSize?: string | null
}

interface OrderReturnRecord {
  id: string
  type: string
  status: string
  reason?: string | null
  notes?: string | null
  refundAmount: number
  restocked?: boolean
  createdAt: string
  items: OrderReturnItem[]
}

interface Order {
  id: string
  customerName: string
  customerEmail: string
  customerPhone: string
  shippingAddress?: string
  city?: string
  state?: string
  zipCode?: string
  totalAmount: number
  /** Order-level discount, on top of any per-item discounts. */
  discount?: number | null
  status: string
  paymentMethod?: string
  paymentStatus?: string
  sslCardType?: string | null
  sslBankTranId?: string | null
  transactionId?: string | null
  paidAt?: string | null
  /** SMS OTP checkout verification — see src/lib/checkout-sms.ts */
  smsVerificationRequired?: boolean
  smsVerified?: boolean
  smsVerifiedAt?: string | null
  smsVerifiedPhone?: string | null
  smsFailReason?: string | null
  smsOtpSendCount?: number
  items: OrderItem[]
  returns?: OrderReturnRecord[]
  createdAt: string
  updatedAt?: string
}

/** Human label for why a checkout never passed phone verification. */
const smsFailReasonLabels: Record<string, string> = {
  expired: 'Code expired',
  wrong_code: 'Wrong code',
  abandoned: 'Never completed',
  gateway_error: 'SMS never sent',
  out_of_stock: 'Sold out',
  blocked: 'Too many tries',
}

/**
 * One glance should tell an admin whether an order cleared phone verification.
 * `sms_pending` is the important one: that row is NOT a sale.
 */
function OrderSmsBadge({ order }: { order: Order }) {
  const verified = Boolean(order.smsVerified)

  if (verified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
        <CheckCircle2 className="h-3 w-3" />
        Verified
      </span>
    )
  }

  // Placed before the feature existed / while it was switched off — saying
  // "not verified" here would be noise, not information.
  if (!order.smsVerificationRequired && order.status !== 'sms_pending') {
    return <span className="text-xs text-slate-300">—</span>
  }

  if (order.status === 'sms_pending') {
    return (
      <span className="inline-flex flex-col items-start gap-0.5">
        <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
          <X className="h-3 w-3" />
          Not verified
        </span>
        {order.smsFailReason ? (
          <span className="text-[10px] text-slate-400">
            {smsFailReasonLabels[order.smsFailReason] || order.smsFailReason}
          </span>
        ) : (
          <span className="text-[10px] text-slate-400">Awaiting code</span>
        )}
      </span>
    )
  }

  // Real order that got through without a code (gateway outage fail-open, or
  // an order placed before verification was switched on).
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-200">
        <X className="h-3 w-3" />
        Not verified
      </span>
      {order.smsFailReason ? (
        <span className="text-[10px] text-slate-400">
          {smsFailReasonLabels[order.smsFailReason] || order.smsFailReason}
        </span>
      ) : null}
    </span>
  )
}

interface Reel {
  id: string
  title: string
  productName: string
  price: number
  originalPrice: number | null
  videoSrc: string
  videoThumbnail: string
  thumbnail: string
  stock: number
  colors: string | null
  isActive: boolean
  sortOrder: number
  createdAt: string
}

interface User {
  id: string
  name: string
  email: string
  role: string
  source?: string
  phone: string | null
  createdAt: string
}

type AdminPage =
  | 'overview'
  | 'products'
  | 'categories'
  | 'content'
  | 'reels'
  | 'orders'
  | 'users'
  | 'profile'
  | 'settings'
  | 'order-confirm'
  | 'order-exchange'
  | 'add-order'

const ADMIN_PAGES = new Set<AdminPage>([
  'overview',
  'products',
  'categories',
  'content',
  'reels',
  'orders',
  'users',
  'profile',
  'settings',
  'order-confirm',
  'order-exchange',
  'add-order',
])

function parseAdminPage(raw: string | null | undefined): AdminPage {
  const value = String(raw || '').trim().toLowerCase()
  return ADMIN_PAGES.has(value as AdminPage) ? (value as AdminPage) : 'overview'
}

function adminPathForPage(page: AdminPage) {
  return page === 'overview' ? '/admin' : `/admin?page=${encodeURIComponent(page)}`
}

/** Deep link to the full-page order confirm view. */
function adminPathForOrderConfirm(orderId: string) {
  return `/admin?page=order-confirm&orderId=${encodeURIComponent(orderId)}`
}

/** Deep link to the full-page exchange manager. */
function adminPathForOrderExchange(orderId: string) {
  return `/admin?page=order-exchange&orderId=${encodeURIComponent(orderId)}`
}

// ─── Constants ───────────────────────────────────────────────────────────────

const statusColors: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-700',
  processing: 'bg-teal-100 text-teal-700',
  shipped: 'bg-cyan-100 text-cyan-700',
  delivered: 'bg-emerald-100 text-emerald-700',
  returning: 'bg-amber-100 text-amber-900',
  exchanging: 'bg-orange-100 text-orange-900',
  returned: 'bg-violet-100 text-violet-700',
  exchanged: 'bg-orange-100 text-orange-800',
  cancelled: 'bg-red-100 text-red-700',
  sms_pending: 'bg-rose-100 text-rose-700',
  [PARTIAL_DELIVERY_STATUS]: 'bg-sky-100 text-sky-800',
}

function orderItemBaseName(productName: string): string {
  const sep = ' — '
  const idx = productName.lastIndexOf(sep)
  return idx === -1 ? productName : productName.slice(0, idx).trim()
}

function summarizeOrderVariants(items: OrderItem[]): {
  colors: string[]
  sizes: string[]
} {
  const colors = new Set<string>()
  const sizes = new Set<string>()
  for (const item of items) {
    const color = resolveOrderItemColor(null, item.productName)
    const size = resolveOrderItemSize(null, item.productName)
    if (color) colors.add(color)
    if (size) sizes.add(size)
  }
  return { colors: [...colors], sizes: [...sizes] }
}

type OrderDatePreset = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'year' | 'custom'
type OrderSort = 'newest' | 'oldest'

function startOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfDay(d: Date) {
  const x = new Date(d)
  x.setHours(23, 59, 59, 999)
  return x
}

function getOrderDateBounds(
  preset: OrderDatePreset,
  customFrom?: string,
  customTo?: string,
): { start: Date | null; end: Date | null } {
  const now = new Date()
  const todayStart = startOfDay(now)
  const todayEnd = endOfDay(now)

  switch (preset) {
    case 'today':
      return { start: todayStart, end: todayEnd }
    case 'yesterday': {
      const y = new Date(todayStart)
      y.setDate(y.getDate() - 1)
      return { start: startOfDay(y), end: endOfDay(y) }
    }
    case 'week': {
      const start = new Date(todayStart)
      const day = start.getDay()
      const mondayOffset = day === 0 ? 6 : day - 1
      start.setDate(start.getDate() - mondayOffset)
      return { start, end: todayEnd }
    }
    case 'month':
      return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: todayEnd }
    case 'year':
      return { start: new Date(now.getFullYear(), 0, 1), end: todayEnd }
    case 'custom': {
      if (!customFrom && !customTo) return { start: null, end: null }
      return {
        start: customFrom ? startOfDay(new Date(customFrom)) : null,
        end: customTo ? endOfDay(new Date(customTo)) : null,
      }
    }
    default:
      return { start: null, end: null }
  }
}

function orderMatchesDateRange(
  createdAt: string | Date,
  preset: OrderDatePreset,
  customFrom?: string,
  customTo?: string,
): boolean {
  if (preset === 'all') return true
  const { start, end } = getOrderDateBounds(preset, customFrom, customTo)
  if (!start && !end) return true
  const created = new Date(createdAt)
  if (Number.isNaN(created.getTime())) return false
  if (start && created < start) return false
  if (end && created > end) return false
  return true
}

function orderMatchesSearch(order: Order, q: string): boolean {
  if (!q) return true
  const variantSummary = summarizeOrderVariants(order.items)
  return (
    order.id.toLowerCase().includes(q) ||
    order.customerName.toLowerCase().includes(q) ||
    order.customerEmail.toLowerCase().includes(q) ||
    order.customerPhone.toLowerCase().includes(q) ||
    order.status.toLowerCase().includes(q) ||
    (order.paymentStatus ?? '').toLowerCase().includes(q) ||
    (order.smsVerified ? 'verified' : 'not verified').includes(q) ||
    (order.smsVerifiedPhone ?? '').toLowerCase().includes(q) ||
    String(order.totalAmount).includes(q) ||
    variantSummary.colors.some((c) => c.toLowerCase().includes(q)) ||
    variantSummary.sizes.some((s) => s.toLowerCase().includes(q)) ||
    order.items.some(
      (item) =>
        item.productName.toLowerCase().includes(q) ||
        orderItemBaseName(item.productName).toLowerCase().includes(q),
    )
  )
}

const paymentStatusColors: Record<string, string> = {
  unpaid: 'bg-slate-100 text-slate-700',
  pending: 'bg-amber-100 text-amber-700',
  paid: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
  cancelled: 'bg-orange-100 text-orange-700',
}

/** Fallback if Categories CMS has not been seeded yet */
const fallbackCategoryOptions = [
  { value: 'women', label: "Women's Bags" },
  { value: 'men', label: "Men's Bags" },
  { value: 'shoes', label: 'Shoes' },
  { value: 'belt', label: 'Belt' },
  { value: 'kids', label: 'Kids' },
  { value: 'accessories', label: 'Accessories' },
]

type CatalogCategory = {
  slug: string
  label: string
  isActive: boolean
  specialType: string | null
  subcategories: { slug: string; label: string; isActive?: boolean }[]
}

const CATEGORIES_UPDATED_EVENT = 'gbb:categories-updated'

const badgeOptions = [
  { value: '', label: 'None' },
  { value: 'Best Seller', label: 'Best Seller' },
  { value: 'New', label: 'New' },
  { value: 'Premium', label: 'Premium' },
  { value: 'Popular', label: 'Popular' },
  { value: 'Sale', label: 'Sale' },
]

const collectionOptions = [
  { value: '', label: 'None' },
  { value: 'bags', label: 'Prime Bags (homepage)' },
  { value: 'shoes', label: 'Prime Shoes (homepage)' },
]

const emptyProduct: Omit<Product, 'id' | 'createdAt'> = {
  name: '',
  description: '',
  price: 0,
  originalPrice: null,
  category: 'women',
  image: '',
  secondaryImage: null,
  galleryImages: null,
  features: '',
  rating: 0,
  stock: 0,
  inStock: false,
  badge: null,
  colors: null,
  collection: null,
  hasFlash: false,
  subCategory: null,
  isNewArrival: false,
  isPrimeDrop: false,
  isFeatured: false,
  sortOrder: 0,
}

const emptyReel: Omit<Reel, 'id' | 'createdAt'> = {
  title: '',
  productName: '',
  price: 0,
  originalPrice: null,
  videoSrc: '',
  videoThumbnail: '',
  thumbnail: '',
  stock: 50,
  colors: null,
  isActive: true,
  sortOrder: 0,
}

const PRODUCTS_PER_PAGE = 10
const REELS_PER_PAGE = 10

const nativeSelectClassName =
  'border-input bg-transparent flex h-9 w-full items-center rounded-md border px-3 py-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50'

// ─── Component ───────────────────────────────────────────────────────────────

export function AdminDashboard() {
  const setView = useStore((s) => s.setView)
  const setUser = useStore((s) => s.setUser)
  const user = useStore((s) => s.user)
  const {
    developerCredit,
    deliveryCharge: currentDeliveryCharge,
    freeDeliveryMin: currentFreeDeliveryMin,
  } = useStoreCommerce()
  const { logoUrl, logoWidth, logoHeight } = useSiteLogo()
  const { symbol: currencySymbol, format: formatMoney, code: currencyCode } = useCurrency()
  const router = useRouter()
  const searchParams = useSearchParams()

  // Navigation — restored from /admin?page=… on refresh.
  // Start from the server-safe default and let the effect below apply the URL,
  // otherwise the server renders "overview" while the client renders "orders"
  // on first pass and React reports a hydration mismatch.
  const [activePage, setActivePageState] = useState<AdminPage>('overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  useEffect(() => {
    try {
      const saved = localStorage.getItem('gbb_admin_sidebar_collapsed')
      if (saved !== null) {
        setSidebarCollapsed(saved === 'true')
      }
    } catch {}
  }, [])

  const toggleSidebarCollapse = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem('gbb_admin_sidebar_collapsed', String(next))
      } catch {}
      return next
    })
  }, [])
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const profileDropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        profileDropdownRef.current &&
        !profileDropdownRef.current.contains(event.target as Node)
      ) {
        setProfileDropdownOpen(false)
      }
    }
    if (profileDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [profileDropdownOpen])

  const pageFromUrl = searchParams?.get('page') ?? ''
  const orderIdFromUrl = searchParams?.get('orderId') ?? ''

  const goToPage = useCallback(
    (page: AdminPage) => {
      setActivePageState(page)
      const next = adminPathForPage(page)
      if (typeof window !== 'undefined') {
        const current = `${window.location.pathname}${window.location.search}`
        if (current === next) return
      }
      router.replace(next, { scroll: false })
    },
    [router]
  )

  /** Open the full-page confirm view for an order (replaces the old modal). */
  const openOrderConfirmPage = useCallback(
    (orderId: string) => {
      setActivePageState('order-confirm')
      router.push(adminPathForOrderConfirm(orderId), { scroll: false })
    },
    [router]
  )

  /** Open the full-page exchange manager for an order. */
  const openOrderExchangePage = useCallback(
    (orderId: string) => {
      setActivePageState('order-exchange')
      router.push(adminPathForOrderExchange(orderId), { scroll: false })
    },
    [router]
  )

  useEffect(() => {
    const fromUrl = parseAdminPage(pageFromUrl)
    setActivePageState((prev) => (prev === fromUrl ? prev : fromUrl))
  }, [pageFromUrl])

  // Data
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  /** Bulk cleanup of stale, never-verified checkout attempts */
  const [clearUnverifiedOpen, setClearUnverifiedOpen] = useState(false)
  const [clearingUnverified, setClearingUnverified] = useState(false)
  const [cancelledModalOpen, setCancelledModalOpen] = useState(false)
  const [reels, setReels] = useState<Reel[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategory[]>([])
  const [loading, setLoading] = useState(true)

  // Product editor (inline — no modal)
  const [productEditorOpen, setProductEditorOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [productForm, setProductForm] = useState(emptyProduct)
  const [savingProduct, setSavingProduct] = useState(false)
  /** WordPress-style media picker target */
  const [mediaPicker, setMediaPicker] = useState<null | 'primary' | number>(null)
  const [colorVariants, setColorVariants] = useState<ProductColorVariant[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [productPage, setProductPage] = useState(1)

  // Reel dialog
  const [reelDialogOpen, setReelDialogOpen] = useState(false)
  const [editingReel, setEditingReel] = useState<Reel | null>(null)
  const [reelForm, setReelForm] = useState(emptyReel)
  const [reelColorVariants, setReelColorVariants] = useState<ReelColorVariant[]>([])
  const [savingReel, setSavingReel] = useState(false)
  const [reelSearch, setReelSearch] = useState('')
  const [reelStatusFilter, setReelStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [reelPage, setReelPage] = useState(1)

  // Overview state (Date filtering & Sort)
  const [overviewDatePreset, setOverviewDatePreset] = useState<OrderDatePreset>('all')
  const [overviewDateFrom, setOverviewDateFrom] = useState('')
  const [overviewDateTo, setOverviewDateTo] = useState('')
  const [overviewSort, setOverviewSort] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest')

  // Order state
  const [orderFilter, setOrderFilter] = useState('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [orderDatePreset, setOrderDatePreset] = useState<OrderDatePreset>('all')
  const [orderDateFrom, setOrderDateFrom] = useState('')
  const [orderDateTo, setOrderDateTo] = useState('')
  const [orderSort, setOrderSort] = useState<OrderSort>('newest')
  const [orderPage, setOrderPage] = useState(1)
  const [ordersPerPage, setOrdersPerPage] = useState(15)
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null)
  const [draftOrderStatuses, setDraftOrderStatuses] = useState<Record<string, string>>({})
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null)
  const [invoiceOrder, setInvoiceOrder] = useState<InvoiceOrder | null>(null)
  // The confirm view is a full page now, driven by ?orderId= rather than state,
  // so a refresh or a pasted link lands back on the same order.
  const [cashReceivedOrder, setCashReceivedOrder] = useState<Order | null>(null)
  const [returnExchangeOrder, setReturnExchangeOrder] = useState<Order | null>(null)
  const orderTableScrollRef = useRef<HTMLDivElement | null>(null)
  const hasOrderTableDraggedRef = useRef(false)
  const [isOrderTableDragging, setIsOrderTableDragging] = useState(false)

  /** Order awaiting confirmation to be sent back to Exchanging. */
  const [reopenExchangeOrder, setReopenExchangeOrder] = useState<Order | null>(null)

  // Delete confirmation
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'product' | 'reel' | 'order'; id: string } | null>(null)

  // ─── Data fetching ─────────────────────────────────────────────────────────

  // no-store on every admin read: these endpoints send public Cache-Control
  // headers for the storefront, so without it the browser can serve a cached
  // copy and the admin shows stale stock right after a mutation.
  const fetchProducts = useCallback(async () => {
    try {
      const res = await fetch('/api/products', { cache: 'no-store' })
      const data = await res.json()
      // A failed request answers with { error }, not a list. Assigning that
      // would crash every `products.filter(...)` on the dashboard, so keep the
      // last good list and surface the failure in the console instead.
      if (!res.ok || !Array.isArray(data)) {
        console.error('Products fetch failed', data)
        return
      }
      setProducts(data)
    } catch (error) {
      console.error(error)
    }
  }, [])

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok || !Array.isArray(data)) {
        console.error('Orders fetch failed', data)
        return
      }
      setOrders(data)
    } catch (error) {
      console.error(error)
    }
  }, [])

  const fetchReels = useCallback(async () => {
    try {
      const res = await fetch('/api/reels', { cache: 'no-store' })
      const data = await res.json()
      if (!res.ok || !Array.isArray(data)) {
        console.error('Reels fetch failed', data)
        return
      }
      setReels(data)
    } catch (error) {
      console.error(error)
    }
  }, [])

  const fetchUsers = useCallback(async () => {
    try {
      const res = await fetch('/api/users', { cache: 'no-store' })
      const data = await res.json()
      if (Array.isArray(data)) setUsers(data)
    } catch (error) {
      console.error(error)
    }
  }, [])

  const fetchCatalogCategories = useCallback(async () => {
    try {
      const res = await fetch('/api/categories?all=1', { cache: 'no-store' })
      if (!res.ok) return
      const data = (await res.json()) as CatalogCategory[]
      if (Array.isArray(data)) setCatalogCategories(data)
    } catch (error) {
      console.error(error)
    }
  }, [])

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      await Promise.all([
        fetchProducts(),
        fetchOrders(),
        fetchReels(),
        fetchUsers(),
        fetchCatalogCategories(),
      ])
      setLoading(false)
    }
    load()
  }, [fetchProducts, fetchOrders, fetchReels, fetchUsers, fetchCatalogCategories])

  /**
   * Live refresh for the overview "today" tiles.
   *
   * Orders only, every 30s, and paused while the tab is hidden. This used to
   * run every second and also refetch products and broadcast
   * `products-updated` — which wipes the shared products cache, so every
   * component using getCachedProducts() refetched once a second too. That one
   * timer was enough to keep the whole app, storefront included, busy.
   * Products do not change on their own; the mutation handlers already
   * refresh them.
   */
  useEffect(() => {
    if (activePage !== 'overview') return
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      void fetchOrders()
    }
    const interval = window.setInterval(tick, 30_000)
    return () => window.clearInterval(interval)
  }, [activePage, fetchOrders])


  useEffect(() => {
    const onUpdated = () => {
      void fetchCatalogCategories()
    }
    window.addEventListener(CATEGORIES_UPDATED_EVENT, onUpdated)
    return () => window.removeEventListener(CATEGORIES_UPDATED_EVENT, onUpdated)
  }, [fetchCatalogCategories])

  // Product categories only (exclude New Arrivals / Prime Drop nav specials)
  const categoryOptions = (() => {
    const fromCms = catalogCategories
      .filter((c) => c.isActive !== false && !c.specialType)
      .map((c) => ({ value: c.slug, label: c.label }))
    if (fromCms.length === 0) return fallbackCategoryOptions
    // Keep current product category visible even if inactive/missing from list
    if (
      productForm.category &&
      !fromCms.some((c) => c.value === productForm.category)
    ) {
      return [
        ...fromCms,
        { value: productForm.category, label: `${productForm.category} (current)` },
      ]
    }
    return fromCms
  })()

  const subcategoryOptions = (() => {
    const cat = catalogCategories.find((c) => c.slug === productForm.category)
    if (!cat) return [] as { value: string; label: string }[]
    return (cat.subcategories || [])
      .filter((s) => s.isActive !== false && s.slug)
      .map((s) => ({ value: s.slug, label: s.label || s.slug }))
  })()

  // ─── Stats ─────────────────────────────────────────────────────────────────

  /**
   * Orders that must not count as sales: cancelled ones, plus sneaky
   * `sms_pending` rows — a checkout that never passed phone verification is a
   * captured lead, not revenue.
   */
  const isExcludedFromStats = (o: Order) => {
    const status = (o.status || '').toLowerCase().trim()
    return status === 'cancelled' || status === 'sms_pending'
  }

  const activeOrders = orders.filter((o) => !isExcludedFromStats(o))

  /**
   * Revenue actually kept from an order.
   *
   * `totalAmount` is the invoiced value and does not move when goods come back,
   * so refunds from COMPLETED returns are subtracted here — otherwise a fully
   * returned order still reads as a full sale. Exchange records are skipped on
   * purpose: their refundAmount is a price *adjustment* that confirm has
   * already applied to totalAmount, so deducting it would double-count.
   */
  const netOrderRevenue = (o: Order) => {
    // Partial delivery: totalAmount is already just the courier fee, and no
    // return refund applies to it.
    if (o.status === PARTIAL_DELIVERY_STATUS) {
      return orderTotals(o).total
    }
    const refunded = (o.returns || []).reduce((sum, r) => {
      if (r.status !== RETURN_RECORD_STATUS.COMPLETED) return sum
      if (r.type !== 'return') return sum
      return sum + (Number(r.refundAmount) || 0)
    }, 0)
    return Math.max(0, Math.round((o.totalAmount - refunded) * 100) / 100)
  }

  const totalProducts = products.length
  const totalOrders = activeOrders.length
  const totalRevenue = activeOrders.reduce((sum, o) => sum + netOrderRevenue(o), 0)
  const totalUsers = users.length

  const isSameLocalDay = (iso: string | undefined, now = new Date()) => {
    if (!iso) return false
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return false
    return (
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate()
    )
  }

  const todayProducts = products.filter((p) => isSameLocalDay(p.createdAt)).length
  const todaysOrdersList = orders.filter((o) => isSameLocalDay(o.createdAt))
  const todayOrders = todaysOrdersList.filter(
    (o) => !isExcludedFromStats(o) && o.status !== PARTIAL_DELIVERY_STATUS
  ).length
  const todayRevenue = todaysOrdersList
    .filter((o) => !isExcludedFromStats(o))
    .reduce((sum, o) => sum + netOrderRevenue(o), 0)
  const todayDelivered = orders.filter(
    (o) =>
      o.status === 'delivered' &&
      (isSameLocalDay(o.updatedAt) || isSameLocalDay(o.createdAt))
  ).length
  const todayCancelled = orders.filter(
    (o) =>
      (o.status === 'cancelled' || o.status === PARTIAL_DELIVERY_STATUS) &&
      (isSameLocalDay(o.updatedAt) || isSameLocalDay(o.createdAt))
  ).length

  const revenueByCategory = categoryOptions.map((cat) => {
    const catProducts = products.filter((p) => p.category === cat.value)
    const catProductIds = new Set(catProducts.map((p) => p.id))
    // Only this category's own lines count. Summing whole order totals would
    // credit an order that spans two categories fully to both of them.
    const revenue = activeOrders.reduce((sum, o) => {
      // Partial-delivery goods came back, so they are not category sales.
      if (o.status === PARTIAL_DELIVERY_STATUS) return sum
      return (
        sum +
        o.items
          .filter((item) => item.productId && catProductIds.has(item.productId))
          .reduce((lineSum, item) => lineSum + lineNet(item), 0)
      )
    }, 0)
    return {
      name: cat.label.split(' ')[0],
      products: catProducts.length,
      revenue: Math.round(revenue),
    }
  })

  // Filtered orders & products for Overview based on selected date range
  const overviewFilteredOrders = useMemo(() => {
    return activeOrders.filter((o) =>
      orderMatchesDateRange(o.createdAt, overviewDatePreset, overviewDateFrom, overviewDateTo)
    )
  }, [activeOrders, overviewDatePreset, overviewDateFrom, overviewDateTo])

  const overviewFilteredProducts = useMemo(() => {
    if (overviewDatePreset === 'all') return products
    return products.filter((p) =>
      orderMatchesDateRange(p.createdAt, overviewDatePreset, overviewDateFrom, overviewDateTo)
    )
  }, [products, overviewDatePreset, overviewDateFrom, overviewDateTo])

  /**
   * Cancelled orders for the same date range. Built from `orders`, not
   * `activeOrders`, because cancellations are filtered out of that list.
   * Partial deliveries are included too: the goods came back, so they belong
   * in the cancelled count alongside full cancellations. `sms_pending` stays
   * out because it never became an order.
   */
  const overviewCancelledOrders = useMemo(() => {
    return orders.filter(
      (o) =>
        (o.status === 'cancelled' || o.status === PARTIAL_DELIVERY_STATUS) &&
        orderMatchesDateRange(
          o.createdAt,
          overviewDatePreset,
          overviewDateFrom,
          overviewDateTo
        )
    )
  }, [orders, overviewDatePreset, overviewDateFrom, overviewDateTo])

  // Overview metrics derived from filtered data
  const overviewProductCount = overviewFilteredProducts.length
  const overviewOrderCount = overviewFilteredOrders.filter(
    (o) => o.status !== PARTIAL_DELIVERY_STATUS
  ).length
  const overviewRevenue = overviewFilteredOrders.reduce(
    (sum, o) => sum + netOrderRevenue(o),
    0
  )
  const overviewItemsSold = overviewFilteredOrders.reduce(
    // Partial-delivery goods were never kept by the customer, so they are not
    // units sold even though the order still earns its delivery charge.
    (sum, o) =>
      o.status === PARTIAL_DELIVERY_STATUS
        ? sum
        : sum + o.items.reduce((iSum, it) => iSum + (it.quantity || 1), 0),
    0
  )
  // Via orderTotals so discounts are accounted for. Inferring shipping as
  // (total − subtotal) yields (shipping − discounts) on a discounted order,
  // which clamps to zero and under-reports delivery income.
  const overviewDeliveryCharges = overviewFilteredOrders.reduce(
    (sum, o) => sum + orderTotals(o).shipping,
    0
  )

  /**
   * The slice of the delivery total that came from partial deliveries — the
   * goods went back but the courier fee stood, so for those orders the fee is
   * the entire amount collected. Already inside overviewDeliveryCharges; shown
   * separately so the figure can be reconciled at a glance.
   */
  const overviewPartialDeliveryCharges = overviewFilteredOrders.reduce(
    (sum, o) =>
      o.status === PARTIAL_DELIVERY_STATUS ? sum + orderTotals(o).shipping : sum,
    0
  )
  const overviewPartialDeliveryCount = overviewFilteredOrders.filter(
    (o) => o.status === PARTIAL_DELIVERY_STATUS
  ).length

  const overviewCancelledCount = overviewCancelledOrders.length
  const overviewCancelledItems = overviewCancelledOrders.reduce(
    (sum, o) => sum + o.items.reduce((iSum, it) => iSum + (it.quantity || 1), 0),
    0
  )
  const overviewCancelledOnlyCount = overviewCancelledOrders.filter(
    (o) => o.status === 'cancelled'
  ).length
  const overviewPartialInCancelledCount =
    overviewCancelledCount - overviewCancelledOnlyCount

  /** Revenue excluding the courier fee — what the goods actually earned. */
  const overviewNetRevenue = overviewRevenue - overviewDeliveryCharges

  // Sorted recent orders for Overview
  const overviewRecentOrders = useMemo(() => {
    const list = [...overviewFilteredOrders]
    list.sort((a, b) => {
      const ta = new Date(a.createdAt).getTime()
      const tb = new Date(b.createdAt).getTime()
      if (overviewSort === 'oldest') return ta - tb
      if (overviewSort === 'highest') return b.totalAmount - a.totalAmount
      if (overviewSort === 'lowest') return a.totalAmount - b.totalAmount
      return tb - ta
    })
    return list.slice(0, 7)
  }, [overviewFilteredOrders, overviewSort])

  const recentOrders = orders.slice(0, 5)

  // ─── Product handlers ──────────────────────────────────────────────────────

  const handleSaveProduct = async () => {
    if (!productForm.name.trim()) {
      toast.error('Product name is required')
      return
    }
    if (!productForm.image.trim()) {
      toast.error('Please upload a product image')
      return
    }
    setSavingProduct(true)
    try {
      const galleryImages = serializeGalleryImages(colorVariants)
      const colors = colorNamesFromGallery(colorVariants)
      const secondaryImage =
        productForm.secondaryImage ||
        colorVariants.find((v) => v.image && v.image !== productForm.image)?.image ||
        null
      const stock =
        colorVariants.length > 0
          ? colorVariants.reduce((sum, v) => sum + sumColorQuantity(v), 0)
          : normalizeStock(productForm.stock, 0)
      const payload = {
        ...productForm,
        rating: 0,
        stock,
        inStock: inStockFromQuantity(stock),
        galleryImages,
        colors,
        secondaryImage,
      }
      if (editingProduct) {
        const res = await fetch(`/api/products/${editingProduct.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error()
        toast.success('Product updated')
      } else {
        const res = await fetch('/api/products', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error()
        toast.success('Product published')
      }
      setProductEditorOpen(false)
      setEditingProduct(null)
      setProductForm(emptyProduct)
      setColorVariants([])
      fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
    } catch {
      toast.error('Failed to save product')
    } finally {
      setSavingProduct(false)
    }
  }

  const closeProductEditor = () => {
    setProductEditorOpen(false)
    setEditingProduct(null)
    setProductForm(emptyProduct)
    setColorVariants([])
  }

  const handleMediaLibrarySelect = (url: string) => {
    if (mediaPicker === 'primary') {
      setProductForm((p) => ({ ...p, image: url }))
      toast.success('Featured image selected')
    } else if (typeof mediaPicker === 'number') {
      const index = mediaPicker
      setColorVariants((prev) =>
        prev.map((v, i) => (i === index ? { ...v, image: url } : v))
      )
      toast.success('Color image selected')
    }
    setMediaPicker(null)
  }

  const addColorVariant = () => {
    setColorVariants((prev) => [
      ...prev,
      {
        name: `Color ${prev.length + 1}`,
        swatch: '#1a1a1a',
        image: '',
        quantity: undefined,
        pricingMode: 'base',
      },
    ])
  }

  const removeColorVariant = (index: number) => {
    setColorVariants((prev) => prev.filter((_, i) => i !== index))
  }

  const updateColorVariantQuantity = (index: number, raw: string) => {
    const trimmed = raw.trim()
    if (trimmed === '') {
      setColorVariants((prev) =>
        prev.map((v, i) => (i === index ? { ...v, quantity: undefined } : v))
      )
      return
    }
    const quantity = normalizeStock(trimmed, 0)
    setColorVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, quantity } : v))
    )
  }

  const updateColorVariant = (index: number, patch: Partial<ProductColorVariant>) => {
    setColorVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, ...patch } : v))
    )
  }

  const setColorPricingMode = (index: number, mode: VariantPricingMode) => {
    updateColorVariant(
      index,
      defaultPricingPatch(mode, productForm.price, productForm.originalPrice)
    )
  }

  const setSizePricingMode = (
    colorIndex: number,
    sizeIndex: number,
    mode: VariantPricingMode
  ) => {
    const variant = colorVariants[colorIndex]
    const colorBase = resolveColorPricing(
      variant,
      productForm.price || 0,
      productForm.originalPrice
    )
    updateColorSize(
      colorIndex,
      sizeIndex,
      defaultPricingPatch(mode, colorBase.price, colorBase.originalPrice)
    )
  }

  // Stock quantity = sum of per-color / per-size quantities when color gallery is used
  useEffect(() => {
    if (!productEditorOpen) return
    if (colorVariants.length === 0) return
    const stock = colorVariants.reduce((sum, v) => sum + sumColorQuantity(v), 0)
    setProductForm((p) =>
      p.stock === stock && p.inStock === inStockFromQuantity(stock)
        ? p
        : { ...p, stock, inStock: inStockFromQuantity(stock) }
    )
  }, [colorVariants, productEditorOpen])

  const syncColorQuantityFromSizes = (
    variant: ProductColorVariant
  ): ProductColorVariant => {
    const sizes = variant.sizes || []
    if (sizes.length === 0) return variant
    return {
      ...variant,
      quantity: sizes.reduce((sum, s) => sum + normalizeStock(s.quantity, 0), 0),
    }
  }

  const addSizeToColor = (colorIndex: number, label = '') => {
    setColorVariants((prev) =>
      prev.map((v, i) => {
        if (i !== colorIndex) return v
        const sizes: ProductSizeStock[] = [
          ...(v.sizes || []),
          { label: label || '', quantity: undefined, pricingMode: 'base' },
        ]
        return syncColorQuantityFromSizes({ ...v, sizes })
      })
    )
  }

  const updateColorSize = (
    colorIndex: number,
    sizeIndex: number,
    patch: Partial<ProductSizeStock>
  ) => {
    setColorVariants((prev) =>
      prev.map((v, i) => {
        if (i !== colorIndex) return v
        const sizes = [...(v.sizes || [])]
        sizes[sizeIndex] = { ...sizes[sizeIndex], ...patch }
        return syncColorQuantityFromSizes({ ...v, sizes })
      })
    )
  }

  const removeColorSize = (colorIndex: number, sizeIndex: number) => {
    setColorVariants((prev) =>
      prev.map((v, i) => {
        if (i !== colorIndex) return v
        const sizes = (v.sizes || []).filter((_, si) => si !== sizeIndex)
        if (sizes.length === 0) {
          return { ...v, sizes: undefined }
        }
        return syncColorQuantityFromSizes({ ...v, sizes })
      })
    )
  }

  const handleDeleteProduct = async (id: string) => {
    try {
      const res = await fetch(`/api/products/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to delete product'
        )
      }
      toast.success('Product deleted')
      if (editingProduct?.id === id) {
        setEditingProduct(null)
        setProductForm(emptyProduct)
        setColorVariants([])
      }
      fetchProducts()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete product')
    }
  }

  const openEditProduct = (product: Product) => {
    setEditingProduct(product)
    setProductForm({
      name: product.name,
      description: product.description,
      price: product.price,
      originalPrice: product.originalPrice,
      category: product.category,
      image: product.image,
      secondaryImage: product.secondaryImage,
      galleryImages: product.galleryImages ?? null,
      features: product.features,
      rating: 0,
      stock: typeof product.stock === 'number' ? product.stock : product.inStock ? 100 : 0,
      inStock: product.inStock,
      badge: product.badge,
      colors: product.colors,
      collection: product.collection,
      hasFlash: product.hasFlash,
      subCategory: product.subCategory ?? null,
      isNewArrival: product.isNewArrival ?? false,
      isPrimeDrop: product.isPrimeDrop ?? false,
      isFeatured: product.isFeatured ?? false,
      sortOrder: product.sortOrder ?? 0,
    })
    const productStock =
      typeof product.stock === 'number' ? product.stock : product.inStock ? 100 : 0
    const fromGallery = parseGalleryImages(product.galleryImages)
    const seedLegacyQty = (variants: ProductColorVariant[]) => {
      if (!variants.length) return variants
      if (galleryHasExplicitQuantities(product.galleryImages)) return variants
      // Migrate old products: put existing total stock on the first color
      return variants.map((v, i) => ({
        ...v,
        quantity: i === 0 ? productStock : 0,
      }))
    }
    if (fromGallery.some((v) => v.image)) {
      setColorVariants(seedLegacyQty(fromGallery))
    } else {
      // Build variants from legacy colors + featured/secondary images
      const legacy = parseGalleryImages(product.colors)
      setColorVariants(
        seedLegacyQty(
          legacy.map((v, i) => ({
            ...v,
            image: i === 0 ? product.image : product.secondaryImage || product.image,
          }))
        )
      )
    }
    setProductEditorOpen(true)
    goToPage('products')
    void fetchCatalogCategories()
  }

  const openCreateProduct = () => {
    setEditingProduct(null)
    setProductForm({ ...emptyProduct })
    setColorVariants([])
    setProductEditorOpen(true)
    goToPage('products')
    void fetchCatalogCategories()
  }

  // ─── Reel handlers ────────────────────────────────────────────────────────

  const addReelColorVariant = () => {
    setReelColorVariants((prev) => [
      ...prev,
      { name: `Color ${prev.length + 1}`, hex: '#1a1a1a', image: '' },
    ])
  }

  const removeReelColorVariant = (index: number) => {
    setReelColorVariants((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSaveReel = async () => {
    if (!reelForm.title.trim()) {
      toast.error('Reel title is required')
      return
    }
    if (!reelForm.productName.trim()) {
      toast.error('Product name is required')
      return
    }
    if (!reelForm.videoSrc.trim()) {
      toast.error('Please upload a reel video')
      return
    }
    if (!reelForm.thumbnail.trim()) {
      toast.error('Please upload a product image')
      return
    }
    if (!reelForm.price || reelForm.price <= 0) {
      toast.error('Enter a valid product price')
      return
    }
    setSavingReel(true)
    try {
      const stock = normalizeStock(reelForm.stock, 0)
      const payload = {
        ...reelForm,
        stock,
        colors: serializeReelColors(reelColorVariants),
        videoThumbnail: reelForm.videoThumbnail || reelForm.thumbnail,
      }
      if (editingReel) {
        const res = await fetch(`/api/reels/${editingReel.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(typeof data.error === 'string' ? data.error : 'Failed to update')
        }
        toast.success('Reel updated')
      } else {
        const res = await fetch('/api/reels', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(typeof data.error === 'string' ? data.error : 'Failed to create')
        }
        toast.success('Reel created')
      }
      setReelDialogOpen(false)
      setEditingReel(null)
      setReelForm(emptyReel)
      setReelColorVariants([])
      fetchReels()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save reel')
    } finally {
      setSavingReel(false)
    }
  }

  const handleDeleteReel = async (id: string) => {
    try {
      const res = await fetch(`/api/reels/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      toast.success('Reel deleted')
      fetchReels()
    } catch {
      toast.error('Failed to delete reel')
    }
  }

  const openEditReel = (reel: Reel) => {
    setEditingReel(reel)
    setReelForm({
      title: reel.title,
      productName: reel.productName,
      price: reel.price,
      originalPrice: reel.originalPrice,
      videoSrc: reel.videoSrc,
      videoThumbnail: reel.videoThumbnail,
      thumbnail: reel.thumbnail,
      stock: typeof reel.stock === 'number' ? reel.stock : 0,
      colors: reel.colors,
      isActive: reel.isActive,
      sortOrder: reel.sortOrder,
    })
    setReelColorVariants(parseReelColors(reel.colors))
    setReelDialogOpen(true)
  }

  const openCreateReel = () => {
    setEditingReel(null)
    setReelForm(emptyReel)
    setReelColorVariants([])
    setReelDialogOpen(true)
  }

  // ─── Order handlers ────────────────────────────────────────────────────────

  const handleConfirmOrder = async (orderId: string) => {
    setSavingOrderId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'processing' }),
      })
      if (!res.ok) throw new Error()
      toast.success('Order confirmed')
      goToPage('orders')
      setDraftOrderStatuses((prev) => {
        const next = { ...prev }
        delete next[orderId]
        return next
      })
      fetchOrders()
      fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
    } catch {
      toast.error('Failed to confirm order')
    } finally {
      setSavingOrderId(null)
    }
  }

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    setSavingOrderId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      const updated = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(
          typeof updated?.error === 'string' ? updated.error : 'Failed to update order'
        )
      }
      toast.success(
        updated?.stockRestored
          ? 'Order cancelled — stock restored to inventory'
          : updated?.stockDeducted
            ? 'Order re-opened — stock deducted from inventory'
            : status === 'delivered'
              ? 'Order marked delivered'
              : status === 'cancelled'
                ? 'Order cancelled'
                : 'Order status saved'
      )
      setDraftOrderStatuses((prev) => {
        const next = { ...prev }
        delete next[orderId]
        return next
      })
      if (updated && updated.id) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, ...updated } : o))
        )
      } else {
        fetchOrders()
      }
      fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update order')
    } finally {
      setSavingOrderId(null)
    }
  }

  const handleCashReceived = async (orderId: string) => {
    setSavingOrderId(orderId)
    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentStatus: PAYMENT_STATUS.PAID }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to mark cash received'
        )
      }
      toast.success('Cash received — payment marked as paid')
      setCashReceivedOrder(null)
      if (invoiceOrder?.id === orderId) {
        setInvoiceOrder({
          ...invoiceOrder,
          paymentStatus: PAYMENT_STATUS.PAID,
          paidAt: data.paidAt || new Date().toISOString(),
        })
      }
      fetchOrders()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to mark cash received')
    } finally {
      setSavingOrderId(null)
    }
  }

  const pendingReturnForOrder = (order: Order) =>
    order.returns?.find((r) => r.status === RETURN_RECORD_STATUS.PENDING) || null

  const handleConfirmReturn = async (order: Order) => {
    const pending = pendingReturnForOrder(order)
    if (!pending) {
      toast.error('No pending return/exchange found')
      return
    }
    setSavingOrderId(order.id)
    try {
      const res = await fetch(
        `/api/orders/${order.id}/returns/${pending.id}/confirm`,
        { method: 'POST' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to confirm'
        )
      }
      toast.success(
        pending.type === 'exchange'
          ? 'Exchange confirmed — stock & order total updated'
          : 'Return confirmed — stock updated'
      )
      if (data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? { ...o, ...data.order } : o))
        )
      } else {
        fetchOrders()
      }
      void fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm')
    } finally {
      setSavingOrderId(null)
    }
  }

  const handleCancelReturn = async (order: Order) => {
    const pending = pendingReturnForOrder(order)
    if (!pending) {
      toast.error('No pending return/exchange found')
      return
    }
    setSavingOrderId(order.id)
    try {
      const res = await fetch(
        `/api/orders/${order.id}/returns/${pending.id}/cancel`,
        { method: 'POST' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to cancel'
        )
      }
      toast.success('Pending return/exchange cancelled')
      if (data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? { ...o, ...data.order } : o))
        )
      } else {
        fetchOrders()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel')
    } finally {
      setSavingOrderId(null)
    }
  }

  /**
   * Send a completed exchange back to the exchanging tab. The API reverses the
   * confirm exactly — stock both ways and the pre-exchange total — so this is
   * worth confirming before it runs.
   */
  const handleReopenExchange = async (order: Order) => {
    const completed = (order.returns || []).find(
      (r) => r.type === 'exchange' && r.status === RETURN_RECORD_STATUS.COMPLETED
    )
    if (!completed) {
      toast.error('No completed exchange found for this order')
      return
    }
    setReopenExchangeOrder(null)
    setSavingOrderId(order.id)
    try {
      const res = await fetch(
        `/api/orders/${order.id}/returns/${completed.id}/reopen`,
        { method: 'POST' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to reopen exchange'
        )
      }
      toast.success('Exchange reopened — order moved back to Exchanging')
      if (data.order) {
        setOrders((prev) =>
          prev.map((o) => (o.id === data.order.id ? { ...o, ...data.order } : o))
        )
      } else {
        fetchOrders()
      }
      void fetchProducts()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reopen exchange')
    } finally {
      setSavingOrderId(null)
    }
  }

  const handleDeleteOrder = async (id: string) => {
    try {
      const res = await fetch(`/api/orders/${id}`, { method: 'DELETE' })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        throw new Error(
          typeof data?.error === 'string' ? data.error : 'Failed to delete order'
        )
      }
      toast.success(
        data?.stockRestored
          ? 'Order deleted — stock restored to inventory'
          : 'Order deleted'
      )
      if (invoiceOrder?.id === id) setInvoiceOrder(null)
      if (expandedOrder === id) setExpandedOrder(null)
      setDraftOrderStatuses((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
      fetchOrders()
      fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete order')
    }
  }

  // ─── Logout / leave admin ──────────────────────────────────────────────────

  const handleLogout = async () => {
    await signOut({ redirect: false })
    setUser(null)
    setView('login', { replace: true, syncUrl: false })
    router.replace('/login')
  }

  // ─── Delete dialog ─────────────────────────────────────────────────────────

  const confirmDelete = () => {
    if (!deleteTarget) return
    if (deleteTarget.type === 'product') {
      handleDeleteProduct(deleteTarget.id)
    } else if (deleteTarget.type === 'reel') {
      handleDeleteReel(deleteTarget.id)
    } else {
      handleDeleteOrder(deleteTarget.id)
    }
    setDeleteDialogOpen(false)
    setDeleteTarget(null)
  }

  const openDeleteDialog = (type: 'product' | 'reel' | 'order', id: string) => {
    setDeleteTarget({ type, id })
    setDeleteDialogOpen(true)
  }

  // ─── Filtered + paginated data ─────────────────────────────────────────────

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.badge ?? '').toLowerCase().includes(q)
    )
  }, [products, productSearch])

  const productTotalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE))
  const paginatedProducts = useMemo(() => {
    const page = Math.min(productPage, productTotalPages)
    const start = (page - 1) * PRODUCTS_PER_PAGE
    return filteredProducts.slice(start, start + PRODUCTS_PER_PAGE)
  }, [filteredProducts, productPage, productTotalPages])

  const filteredReels = useMemo(() => {
    const q = reelSearch.trim().toLowerCase()
    return reels.filter((r) => {
      if (reelStatusFilter === 'active' && !r.isActive) return false
      if (reelStatusFilter === 'inactive' && r.isActive) return false
      if (!q) return true
      return (
        r.title.toLowerCase().includes(q) ||
        r.productName.toLowerCase().includes(q) ||
        String(r.price).includes(q)
      )
    })
  }, [reels, reelSearch, reelStatusFilter])

  const reelTotalPages = Math.max(1, Math.ceil(filteredReels.length / REELS_PER_PAGE))
  const paginatedReels = useMemo(() => {
    const page = Math.min(reelPage, reelTotalPages)
    const start = (page - 1) * REELS_PER_PAGE
    return filteredReels.slice(start, start + REELS_PER_PAGE)
  }, [filteredReels, reelPage, reelTotalPages])

  useEffect(() => {
    setProductPage(1)
  }, [productSearch])

  useEffect(() => {
    setReelPage(1)
  }, [reelSearch, reelStatusFilter])

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    let list =
      orderFilter === 'all' ? orders : orders.filter((o) => o.status === orderFilter)

    list = list.filter((o) =>
      orderMatchesDateRange(o.createdAt, orderDatePreset, orderDateFrom, orderDateTo),
    )

    if (q) {
      list = list.filter((o) => orderMatchesSearch(o, q))
    }

    return [...list].sort((a, b) => {
      const ta = new Date(a.createdAt).getTime()
      const tb = new Date(b.createdAt).getTime()
      return orderSort === 'oldest' ? ta - tb : tb - ta
    })
  }, [
    orders,
    orderFilter,
    orderSearch,
    orderDatePreset,
    orderDateFrom,
    orderDateTo,
    orderSort,
  ])

  useEffect(() => {
    setOrderPage(1)
  }, [orderFilter, orderSearch, orderDatePreset, orderDateFrom, orderDateTo, orderSort, ordersPerPage])

  const orderTotalPages = Math.max(1, Math.ceil(filteredOrders.length / ordersPerPage))
  const paginatedOrders = useMemo(() => {
    const page = Math.min(orderPage, orderTotalPages)
    const start = (page - 1) * ordersPerPage
    return filteredOrders.slice(start, start + ordersPerPage)
  }, [filteredOrders, orderPage, orderTotalPages, ordersPerPage])

  const setOrderTableScrollRef = useCallback((wrapper: HTMLDivElement | null) => {
    if (!wrapper) {
      orderTableScrollRef.current = null
      return
    }
    const container =
      wrapper.querySelector<HTMLDivElement>('[data-slot="table-container"]') || wrapper
    orderTableScrollRef.current = container
  }, [])

  const handleOrderTableMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    // [data-no-drag] opts a region out of drag-to-scroll. Without it, dragging
    // across text to select it is swallowed as a horizontal scroll instead.
    if (
      target.closest(
        'button, a, input, select, textarea, [role="button"], [role="combobox"], [data-no-drag]'
      )
    ) {
      return
    }

    const wrapper = e.currentTarget
    const container =
      wrapper.querySelector<HTMLDivElement>('[data-slot="table-container"]') ||
      orderTableScrollRef.current ||
      wrapper
    if (!container) return

    const startX = e.clientX
    const startScrollLeft = container.scrollLeft
    let isDragging = false

    const onMouseMove = (moveEvent: MouseEvent) => {
      const dx = moveEvent.clientX - startX
      if (Math.abs(dx) > 3) {
        if (!isDragging) {
          isDragging = true
          hasOrderTableDraggedRef.current = true
          setIsOrderTableDragging(true)
          document.body.style.userSelect = 'none'
          document.body.style.cursor = 'grabbing'
        }
        moveEvent.preventDefault()
        container.scrollLeft = startScrollLeft - dx
      }
    }

    const onDragStart = (dragEvent: DragEvent) => {
      dragEvent.preventDefault()
    }

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
      window.removeEventListener('dragstart', onDragStart)
      if (isDragging) {
        document.body.style.userSelect = ''
        document.body.style.cursor = ''
        setIsOrderTableDragging(false)
        setTimeout(() => {
          hasOrderTableDraggedRef.current = false
        }, 80)
      } else {
        hasOrderTableDraggedRef.current = false
      }
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    window.addEventListener('dragstart', onDragStart)
  }

  const handleScrollOrderTable = (direction: 'left' | 'right') => {
    const el = orderTableScrollRef.current
    if (!el) return
    const offset = direction === 'left' ? -350 : 350
    el.scrollBy({ left: offset, behavior: 'smooth' })
  }

  const ordersHaveActiveFilters =
    orderSearch.trim().length > 0 ||
    orderFilter !== 'all' ||
    orderDatePreset !== 'all'

  const productExportColumns = [
    { key: 'name', header: 'Name', width: 28 },
    { key: 'category', header: 'Category', width: 14 },
    { key: 'subCategory', header: 'Subcategory', width: 14 },
    { key: 'badge', header: 'Badge', width: 12 },
    { key: 'collection', header: 'Collection', width: 14 },
    { key: 'price', header: 'Price', width: 10 },
    { key: 'originalPrice', header: 'Compare at', width: 12 },
    { key: 'stock', header: 'Stock', width: 8 },
    { key: 'inStock', header: 'In stock', width: 10 },
    { key: 'colors', header: 'Colors', width: 22 },
    { key: 'hasFlash', header: 'Flash', width: 8 },
    { key: 'isNewArrival', header: 'New arrival', width: 12 },
    { key: 'isPrimeDrop', header: 'Prime drop', width: 12 },
    { key: 'isFeatured', header: 'Featured', width: 10 },
    { key: 'createdAt', header: 'Created', width: 18 },
  ]

  const orderExportBaseColumns = [
    { key: 'id', header: 'Order ID', width: 28 },
    { key: 'createdAt', header: 'Date', width: 18 },
    { key: 'customerName', header: 'Customer', width: 18 },
    { key: 'customerPhone', header: 'Phone', width: 14 },
    { key: 'customerEmail', header: 'Email', width: 22 },
    { key: 'status', header: 'Status', width: 12 },
    { key: 'paymentMethod', header: 'Payment method', width: 14 },
    { key: 'paymentStatus', header: 'Payment status', width: 14 },
    { key: 'totalAmount', header: 'Total', width: 10 },
  ]

  const orderExportTailColumns = [
    { key: 'shippingAddress', header: 'Shipping Address', width: 48 },
  ]

  const buildProductExportRows = () =>
    filteredProducts.map((p) => {
      const colors = parseGalleryImages(p.galleryImages)
        .map((c) => c.name)
        .filter(Boolean)
      const legacyColors = (p.colors || '')
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean)
      return {
        name: p.name,
        category: p.category,
        subCategory: p.subCategory || '',
        badge: p.badge || '',
        collection: p.collection || '',
        price: Math.round(p.price),
        originalPrice: p.originalPrice != null ? Math.round(p.originalPrice) : '',
        stock: p.stock,
        inStock: p.inStock ? 'Yes' : 'No',
        colors: (colors.length ? colors : legacyColors).join(', '),
        hasFlash: p.hasFlash ? 'Yes' : 'No',
        isNewArrival: p.isNewArrival ? 'Yes' : 'No',
        isPrimeDrop: p.isPrimeDrop ? 'Yes' : 'No',
        isFeatured: p.isFeatured ? 'Yes' : 'No',
        createdAt: new Date(p.createdAt).toLocaleString(),
      }
    })

  const formatOrderShippingAddress = (o: Order) =>
    [
      o.shippingAddress?.trim(),
      [o.city, o.state].filter((part) => part && String(part).trim()).join(', '),
      o.zipCode?.trim(),
    ]
      .filter(Boolean)
      .join(', ')

  const buildOrderExport = () => {
    const maxItems = Math.max(
      1,
      ...filteredOrders.map((o) => (Array.isArray(o.items) ? o.items.length : 0))
    )

    const itemColumns = Array.from({ length: maxItems }, (_, index) => ({
      key: `item${index + 1}`,
      header: `Item ${index + 1}`,
      width: 32,
    }))

    const columns = [
      ...orderExportBaseColumns,
      ...itemColumns,
      ...orderExportTailColumns,
    ]

    const rows = filteredOrders.map((o) => {
      const row: Record<string, string | number | null | undefined> = {
        id: o.id,
        createdAt: new Date(o.createdAt).toLocaleString(),
        customerName: o.customerName,
        customerPhone: o.customerPhone,
        customerEmail: o.customerEmail || '',
        status: o.status,
        paymentMethod: o.paymentMethod || '',
        paymentStatus: o.paymentStatus || '',
        totalAmount: Math.round(o.totalAmount),
        shippingAddress: formatOrderShippingAddress(o),
      }

      for (let i = 0; i < maxItems; i++) {
        const item = o.items[i]
        row[`item${i + 1}`] = item
          ? `${item.productName} ×${item.quantity} @ ${Math.round(item.price)}`
          : ''
      }

      return row
    })

    return { columns, rows }
  }

  const handleExportProducts = async (format: 'excel' | 'pdf') => {
    try {
      const rows = buildProductExportRows()
      if (format === 'excel') {
        await exportToExcel('products', 'Products', productExportColumns, rows, {
          brandTitle: 'GBB Fashion Product Catalog',
          brandSubtitle: 'www.gbbfashion.com',
        })
      } else {
        await exportToPdf('Products', 'products', productExportColumns, rows, {
          brandTitle: 'GBB Fashion Product Catalog',
          brandSubtitle: 'www.gbbfashion.com',
        })
      }
      toast.success(format === 'excel' ? 'Excel exported' : 'PDF exported')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed')
    }
  }

  const handleExportOrders = async (format: 'excel' | 'pdf') => {
    try {
      const { columns, rows } = buildOrderExport()
      const exportOpts = {
        grandTotalKey: 'totalAmount',
        grandTotalLabel: 'Grand Total',
        brandTitle: 'GBB Fashion Online Orders',
        brandSubtitle: 'www.gbbfashion.com',
      }
      if (format === 'excel') {
        await exportToExcel('orders', 'Orders', columns, rows, exportOpts)
      } else {
        await exportToPdf('Orders', 'orders', columns, rows, exportOpts)
      }
      toast.success(format === 'excel' ? 'Excel exported' : 'PDF exported')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed')
    }
  }

  // ─── Sidebar navigation items ──────────────────────────────────────────────

  const navSections = useMemo(
    () => [
      {
        title: 'Core Management',
        items: [
          { page: 'overview' as AdminPage, icon: LayoutDashboard, label: 'Overview' },
          {
            page: 'orders' as AdminPage,
            icon: ShoppingCart,
            label: 'Orders',
            badge:
              orders.filter((o) => o.status === 'pending').length > 0
                ? `${orders.filter((o) => o.status === 'pending').length} New`
                : null,
            badgeColor: 'amber' as const,
          },
          {
            page: 'products' as AdminPage,
            icon: Package,
            label: 'Products',
            badge: products.length > 0 ? String(products.length) : null,
            badgeColor: 'slate' as const,
          },
          { page: 'categories' as AdminPage, icon: FolderTree, label: 'Categories' },
        ],
      },
      {
        title: 'Showcase & Content',
        items: [
          { page: 'content' as AdminPage, icon: LayoutGrid, label: 'Website CMS' },
          { page: 'reels' as AdminPage, icon: Video, label: 'Reels & Stories' },
        ],
      },
      {
        title: 'System & Admin',
        items: [
          { page: 'users' as AdminPage, icon: Users, label: 'Customers & Staff' },
          { page: 'settings' as AdminPage, icon: Settings, label: 'Store Settings' },
          { page: 'profile' as AdminPage, icon: UserCircle, label: 'Admin Profile' },
        ],
      },
    ],
    [orders, products]
  )

  // ─── Loading state ─────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#18120e]">
        <div className="flex flex-col items-center gap-3">
          <div className="relative">
            <Loader2 className="h-10 w-10 animate-spin text-amber-500" />
            <div className="absolute inset-0 rounded-full blur-md bg-amber-500/20" />
          </div>
          <p className="text-xs font-semibold text-[#d4c3b5] uppercase tracking-widest">
            Loading GBB Console...
          </p>
        </div>
      </div>
    )
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex bg-[#faf8f5] text-[#221813] font-sans antialiased">
      {/* Sidebar overlay on mobile */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#140e0b]/70 backdrop-blur-sm lg:hidden transition-opacity"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar — luxury warm espresso & cognac leather atelier */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh flex-col bg-gradient-to-b from-[#241a15] via-[#1c1410] to-[#150f0c] text-[#fbf6f1] border-r border-[#3a2a20] transform transition-all duration-300 ease-in-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-20' : 'lg:w-72'} w-72`}
      >
        {/* Subtle top ambient warm amber glow */}
        <div
          className="pointer-events-none absolute top-0 left-0 right-0 h-44 bg-gradient-to-b from-amber-600/15 via-amber-800/5 to-transparent blur-xl"
          aria-hidden="true"
        />

        {/* Brand Header */}
        <div className={`relative ${sidebarCollapsed ? 'lg:px-3 lg:justify-center' : 'px-5'} px-5 py-5 flex items-center justify-between border-b border-[#36271e] shrink-0`}>
          <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'gap-3'} gap-3 min-w-0`}>
            {/* Logo Badge: crisp white background with warm gold/bronze border so the logo pops out with 100% clarity */}
            <div className="relative shrink-0 p-1.5 rounded-xl bg-white border border-amber-500/40 shadow-sm shadow-black/15 ring-1 ring-amber-400/25">
              <span
                className="relative block shrink-0 overflow-hidden rounded-lg bg-white"
                style={{
                  width: sidebarCollapsed ? 36 : Math.max(Math.min(logoWidth, 44), 38),
                  height: sidebarCollapsed ? 36 : Math.max(Math.min(logoHeight, 44), 38),
                }}
              >
                <img
                  src={logoUrl}
                  alt="GBB Fashion"
                  className="absolute inset-0 h-full w-full object-contain object-center"
                />
              </span>
            </div>
            <div className={`min-w-0 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-base tracking-wider text-[#fdf9f5] uppercase truncate">
                  GBB Fashion
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-[10px] font-bold text-emerald-400 tracking-widest uppercase">
                  Live
                </span>
              </div>
            </div>
          </div>
          <button
            className="lg:hidden text-[#bda89b] hover:text-white p-1 rounded-lg hover:bg-[#2c2019] transition-colors shrink-0"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Section Groups */}
        <nav className={`flex-1 min-h-0 overflow-y-auto ${sidebarCollapsed ? 'lg:px-2' : 'px-3.5'} px-3.5 py-4 space-y-6`}>
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div className={`px-3 pb-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-[#a89384]">
                  {section.title}
                </p>
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  // The order-confirm page has no nav entry of its own; keep
                  // Orders highlighted so the sidebar never looks unselected.
                  const isActive =
                    activePage === item.page ||
                    ((activePage === 'order-confirm' ||
                      activePage === 'order-exchange' ||
                      activePage === 'add-order') &&
                      item.page === 'orders')
                  return (
                    <button
                      key={item.page}
                      title={sidebarCollapsed ? item.label : undefined}
                      onClick={() => {
                        goToPage(item.page)
                        setSidebarOpen(false)
                      }}
                      className={`group w-full flex items-center ${
                        sidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between px-3'
                      } px-3 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 cursor-pointer ${
                        isActive
                          ? 'bg-gradient-to-r from-amber-600/25 via-amber-700/10 to-transparent text-amber-300 shadow-xs border-l-2 border-amber-400 font-bold'
                          : 'text-[#cbbab0] hover:bg-[#2c2019] hover:text-[#fdf9f5]'
                        }`}
                    >
                      <div className={`flex items-center ${sidebarCollapsed ? 'lg:justify-center' : 'gap-3'} gap-3 min-w-0`}>
                        <div
                          className={`p-1.5 rounded-lg transition-colors ${
                            isActive
                              ? 'bg-amber-600/30 text-amber-300 ring-1 ring-amber-500/40'
                              : 'bg-[#271d17] text-[#bda89b] group-hover:bg-[#34261e] group-hover:text-[#fdf9f5]'
                            }`}
                        >
                          <item.icon className="h-4 w-4 shrink-0" />
                        </div>
                        <span className={`truncate ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{item.label}</span>
                      </div>

                      {/* Badges */}
                      <div className={sidebarCollapsed ? 'lg:hidden' : 'block'}>
                        {item.badge ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide shadow-xs ${
                              item.badgeColor === 'amber'
                                ? 'bg-amber-500 text-[#17100d] shadow-amber-500/30 animate-pulse'
                                : 'bg-[#2b1f18] text-[#cbbab0] border border-[#3e2e24]'
                                }`}
                          >
                            {item.badge}
                          </span>
                        ) : isActive ? (
                          <div className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-sm shadow-amber-400/80" />
                        ) : null}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Sidebar Minimizer Toggle */}
        <div className="shrink-0 border-t border-[#36271e] bg-[#160f0c]/90 p-2.5">
          <button
            type="button"
            onClick={toggleSidebarCollapse}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden lg:flex w-full items-center justify-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-[#cbbab0] hover:text-[#fdf9f5] hover:bg-[#2c2019] border border-[#36271e] hover:border-amber-500/30 transition-all cursor-pointer group shadow-xs"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="h-4 w-4 text-amber-400 group-hover:scale-110 transition-transform" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 text-amber-400 group-hover:-translate-x-0.5 transition-transform" />
                <span className="font-bold tracking-wide uppercase text-[11px] text-[#bda89b] group-hover:text-amber-300">Collapse Menu</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Spacer so main content clears the fixed sidebar on desktop */}
      <div className={`hidden lg:block shrink-0 transition-all duration-300 ${sidebarCollapsed ? 'w-20' : 'w-72'}`} aria-hidden />

      {/* Main content */}
      <main className="flex-1 min-w-0 min-h-screen flex flex-col bg-[#faf8f5]">
        {/* Modern Top Header (Desktop & Mobile) */}
        <header className="sticky top-0 z-30 bg-[#faf8f5]/90 backdrop-blur-md border-b border-[#eae1d6] px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#5a483c] hover:text-[#221813] hover:bg-[#ede5dc] transition-colors"
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop Sidebar Collapse Toggle Button */}
            <button
              type="button"
              onClick={toggleSidebarCollapse}
              className="hidden lg:flex p-2 rounded-xl text-[#5a483c] hover:text-[#221813] hover:bg-[#ede5dc] border border-[#e5dcce] bg-white transition-all shadow-xs cursor-pointer items-center justify-center"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label="Toggle sidebar width"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4 text-[#735e50]" />
              ) : (
                <ChevronLeft className="h-4 w-4 text-[#735e50]" />
              )}
            </button>

            <div className="flex items-center gap-2 text-base sm:text-lg text-[#221813]">
              <span className="text-[#8a776a] font-semibold">GBB</span>
              <ChevronRight className="h-4 w-4 text-[#b5a396] shrink-0" />
              <h1 className="capitalize text-[#221813] font-extrabold tracking-tight">
                {activePage}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            {/* Live Store Status indicator */}
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-50/90 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span>Store Live &amp; Synced</span>
            </div>

            {/* Quick Visit Store Link — opens in a new tab so admin work is never lost */}
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              title="Open the storefront in a new tab"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#241a15] hover:bg-[#32241d] text-amber-300 text-xs font-bold tracking-wide transition-all duration-200 shadow-sm border border-[#3d2b21] active:scale-95 cursor-pointer"
            >
              <Home className="h-3.5 w-3.5 text-amber-400" />
              <span>Visit Store</span>
              <ExternalLink className="h-3 w-3 text-amber-400/80" />
            </a>

            {/* Profile Dropdown Menu */}
            {user && (
              <div className="relative" ref={profileDropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileDropdownOpen((prev) => !prev)}
                  className="flex items-center gap-2 p-1 pl-2.5 pr-2 rounded-full border border-[#e5dcce] hover:border-[#cfc2af] bg-white hover:bg-[#f5eee4] transition-all text-left cursor-pointer shadow-xs active:scale-95"
                  aria-expanded={profileDropdownOpen}
                  aria-haspopup="true"
                >
                  <span className="text-xs font-bold text-[#4a3a30] hidden sm:inline max-w-[120px] truncate">
                    {user.name}
                  </span>
                  <span className="w-7 h-7 rounded-full bg-gradient-to-br from-amber-500 to-amber-700 text-[#17100d] font-black text-xs flex items-center justify-center shadow-xs">
                    {user.name ? user.name[0].toUpperCase() : 'A'}
                  </span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[#8a776a] transition-transform duration-200 ${
                      profileDropdownOpen ? 'rotate-180 text-amber-600' : ''
                    }`}
                  />
                </button>

                {/* Dropdown Panel */}
                <AnimatePresence>
                  {profileDropdownOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.96 }}
                      transition={{ duration: 0.15, ease: 'easeOut' }}
                      className="absolute right-0 top-full mt-2 w-52 rounded-2xl bg-white border border-[#e5dcce] shadow-xl shadow-black/10 p-1.5 z-50 overflow-hidden"
                    >
                      {/* User identity preview */}
                      <div className="px-3 py-2 border-b border-[#f2eae1] mb-1 bg-[#faf7f3] rounded-xl">
                        <p className="text-xs font-extrabold text-[#221813] truncate">{user.name}</p>
                        <p className="text-[10px] text-[#8a776a] truncate mt-0.5">{user.email}</p>
                      </div>

                      {/* Button 1: Profile */}
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false)
                          goToPage('profile')
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-[#4a3a30] hover:text-[#17100d] hover:bg-[#f6eee5] transition-colors text-left cursor-pointer"
                      >
                        <UserCircle className="h-4 w-4 text-amber-600 shrink-0" />
                        <span>Profile</span>
                      </button>

                      {/* Button 2: Logout */}
                      <button
                        type="button"
                        onClick={() => {
                          setProfileDropdownOpen(false)
                          handleLogout()
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 transition-colors text-left cursor-pointer"
                      >
                        <LogOut className="h-4 w-4 text-red-500 shrink-0" />
                        <span>Logout</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </div>
        </header>

        {/* Page content */}
        <div className="p-4 sm:p-6 lg:p-8 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.2 }}
            >
              {activePage === 'overview' && OverviewPage()}
              {activePage === 'products' && ProductsPage()}
              {activePage === 'categories' && <AdminCategoriesPage />}
              {activePage === 'content' && <AdminContentPage />}
              {activePage === 'reels' && ReelsPage()}
              {activePage === 'orders' && OrdersPage()}
              {activePage === 'users' && (
                <AdminUsersPage users={users} onRefresh={fetchUsers} />
              )}
              {activePage === 'profile' && <AdminProfilePage />}
              {activePage === 'settings' && <SettingsPage />}
              {activePage === 'order-confirm' && OrderConfirmPage()}
              {activePage === 'order-exchange' && OrderExchangePage()}
              {activePage === 'add-order' && AddOrderPageView()}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className="mt-auto border-t border-slate-200 bg-white px-4 py-4">
          {developerCredit ? (
            <p className="text-xs text-slate-500 text-center">
              Developed by:{' '}
              <span className="text-slate-600">
                {developerCredit.replace(/^developed by:?\s*/i, '')}
              </span>
            </p>
          ) : null}
        </footer>
      </main>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Confirm Delete</DialogTitle>
          </DialogHeader>
          <p className="text-slate-600 text-sm">
            Are you sure you want to delete this {deleteTarget?.type}? This action cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Back-to-exchanging confirmation */}
      <Dialog
        open={!!reopenExchangeOrder}
        onOpenChange={(open) => {
          if (!open) setReopenExchangeOrder(null)
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-violet-600" />
              Move back to Exchanging?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              Order{' '}
              <span className="font-mono font-medium text-slate-900">
                {reopenExchangeOrder?.id}
              </span>{' '}
              will return to the Exchanging tab so you can edit and confirm it
              again.
            </p>
            <ul className="space-y-1 rounded-lg border border-violet-100 bg-violet-50/60 p-3 text-xs text-violet-900">
              <li>• Replacement units go back into stock</li>
              <li>• Returned units are taken out of stock again</li>
              <li>• The order total is restored to its pre-exchange value</li>
            </ul>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={savingOrderId === reopenExchangeOrder?.id}
              onClick={() => setReopenExchangeOrder(null)}
            >
              Cancel
            </Button>
            <Button
              className="bg-violet-700 text-white hover:bg-violet-800"
              disabled={savingOrderId === reopenExchangeOrder?.id}
              onClick={() => {
                if (reopenExchangeOrder) {
                  void handleReopenExchange(reopenExchangeOrder)
                }
              }}
            >
              {savingOrderId === reopenExchangeOrder?.id ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4 mr-1.5" />
              )}
              Back to exchanging
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancelled Orders Summary Modal */}
      <Dialog open={cancelledModalOpen} onOpenChange={setCancelledModalOpen}>
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <X className="h-4 w-4" />
              Cancelled Orders
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                <p className="text-[11px] font-medium text-red-700">Cancelled Orders</p>
                <p className="text-xl font-bold text-red-900 tabular-nums mt-0.5">
                  {overviewCancelledCount}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-600">Cancelled Units</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {overviewCancelledItems} pcs
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11px] font-medium text-slate-600">Today&apos;s Cancelled</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
                  {todayCancelled}
                </p>
              </div>
            </div>

            {overviewCancelledOrders.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-8">
                No cancelled orders in this range.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {overviewCancelledOrders.slice(0, 12).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {o.customerName}{' '}
                        <span className="font-mono text-xs text-slate-400">#{o.id.slice(-8)}</span>
                        {o.status === PARTIAL_DELIVERY_STATUS ? (
                          <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                            Partial
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {o.customerPhone} · {o.items.reduce((s, it) => s + (it.quantity || 1), 0)} pcs ·{' '}
                        {new Date(o.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatMoney(o.totalAmount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelledModalOpen(false)}>
              Close
            </Button>
            <Button
              className="bg-slate-900 hover:bg-slate-800 text-white"
              onClick={() => {
                setCancelledModalOpen(false)
                setOrderFilter('cancelled')
                goToPage('orders')
              }}
            >
              View All in Orders
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrderCashReceivedDialog
        open={!!cashReceivedOrder}
        onOpenChange={(open) => {
          if (!open) setCashReceivedOrder(null)
        }}
        order={cashReceivedOrder}
        currencySymbol={currencySymbol}
        confirming={cashReceivedOrder ? savingOrderId === cashReceivedOrder.id : false}
        onConfirm={() => {
          if (cashReceivedOrder) void handleCashReceived(cashReceivedOrder.id)
        }}
      />
      <OrderReturnExchangeDialog
        open={!!returnExchangeOrder}
        onOpenChange={(open) => {
          if (!open) setReturnExchangeOrder(null)
        }}
        order={returnExchangeOrder}
        products={products}
        currencySymbol={currencySymbol}
        onCompleted={(updated) => {
          setOrders((prev) =>
            prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o))
          )
          setReturnExchangeOrder(null)
          void fetchProducts()
      window.dispatchEvent(new CustomEvent('products-updated'))
        }}
      />

      <OrderInvoiceDialog
        open={!!invoiceOrder}
        onOpenChange={(open) => {
          if (!open) setInvoiceOrder(null)
        }}
        order={invoiceOrder}
        logoUrl={logoUrl}
        currencySymbol={currencySymbol}
      />

      <MediaLibraryModal
        open={mediaPicker !== null}
        onOpenChange={(open) => {
          if (!open) setMediaPicker(null)
        }}
        currentUrl={
          mediaPicker === 'primary'
            ? productForm.image
            : typeof mediaPicker === 'number'
              ? colorVariants[mediaPicker]?.image || ''
              : ''
        }
        title={
          mediaPicker === 'primary'
            ? 'Select featured image'
            : typeof mediaPicker === 'number'
              ? `Select image — ${colorVariants[mediaPicker]?.name || 'color'}`
              : 'Media library'
        }
        folder="products"
        accept="image"
        onSelect={handleMediaLibrarySelect}
      />

      {/* Product Dialog removed — inline editor on Products page */}

      {/* Reel Dialog */}
      <Dialog
        open={reelDialogOpen}
        onOpenChange={(open) => {
          setReelDialogOpen(open)
          if (!open) {
            setEditingReel(null)
            setReelForm(emptyReel)
            setReelColorVariants([])
          }
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] sm:max-w-6xl lg:max-w-7xl max-h-[92vh] overflow-y-auto p-0 gap-0">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-slate-100">
            <DialogTitle className="text-xl">
              {editingReel ? 'Edit reel' : 'Add new reel'}
            </DialogTitle>
            <p className="text-sm text-slate-500 font-normal">
              Upload the video, product photos, and inventory in one place.
            </p>
          </DialogHeader>

          <div className="px-6 py-5 space-y-6">
            {/* Title + status */}
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-end">
              <div className="space-y-2">
                <Label htmlFor="reel-title">Reel title *</Label>
                <Input
                  id="reel-title"
                  value={reelForm.title}
                  onChange={(e) => setReelForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Butterfly Bag — Soft Leather"
                  className="h-11"
                />
              </div>
              <div className="flex items-center gap-3 pb-1">
                <Switch
                  checked={reelForm.isActive}
                  onCheckedChange={(v) => setReelForm((p) => ({ ...p, isActive: v }))}
                />
                <Label>Active on storefront</Label>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Video column */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Reel video</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    MP4 / WEBM / MOV · up to 80MB
                  </p>
                </div>

                <div className="relative aspect-[9/16] max-h-[360px] mx-auto w-full max-w-[220px] rounded-xl border border-slate-200 bg-slate-900 overflow-hidden shadow-sm">
                  {reelForm.videoSrc ? (
                    <video
                      src={reelForm.videoSrc}
                      className="absolute inset-0 h-full w-full object-cover"
                      controls
                      muted
                      playsInline
                      poster={reelForm.videoThumbnail || reelForm.thumbnail || undefined}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2 p-4 text-center">
                      <Video className="h-8 w-8 opacity-50" />
                      <p className="text-xs">No video yet</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 justify-center">
                  <MediaPickerButton
                    label="Select / Upload video"
                    title="Reel video — media library"
                    folder="reels"
                    accept="video"
                    currentUrl={reelForm.videoSrc}
                    className="h-9 bg-slate-900 hover:bg-slate-800 text-white"
                    onSelect={(url) => {
                      setReelForm((p) => ({ ...p, videoSrc: url }))
                      toast.success('Reel video selected')
                    }}
                  />
                  {reelForm.videoSrc ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setReelForm((p) => ({ ...p, videoSrc: '' }))}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <Label>Video poster (optional)</Label>
                  <div className="flex items-center gap-3">
                    <div className="relative h-16 w-12 rounded-lg border border-slate-200 bg-white overflow-hidden shrink-0">
                      {reelForm.videoThumbnail ? (
                        <img
                          src={reelForm.videoThumbnail}
                          alt="Poster"
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                          <ImageIcon className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                    <MediaPickerButton
                      label="Select / Upload poster"
                      title="Reel video poster"
                      folder="reels"
                      accept="image"
                      currentUrl={reelForm.videoThumbnail || ''}
                      variant="outline"
                      className="h-8 text-xs"
                      onSelect={(url) => {
                        setReelForm((p) => ({ ...p, videoThumbnail: url }))
                        toast.success('Poster selected')
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Product column */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Reel product</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Name, pricing, stock, and product photo
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reel-product-name">Product name *</Label>
                  <Input
                    id="reel-product-name"
                    value={reelForm.productName}
                    onChange={(e) => setReelForm((p) => ({ ...p, productName: e.target.value }))}
                    placeholder="Product shown in this reel"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label>Price ({currencySymbol}) *</Label>
                    <Input
                      type="number"
                      min={0}
                      value={reelForm.price || ''}
                      onChange={(e) =>
                        setReelForm((p) => ({ ...p, price: parseFloat(e.target.value) || 0 }))
                      }
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Compare-at ({currencySymbol})</Label>
                    <Input
                      type="number"
                      min={0}
                      value={reelForm.originalPrice ?? ''}
                      onChange={(e) =>
                        setReelForm((p) => ({
                          ...p,
                          originalPrice: e.target.value ? parseFloat(e.target.value) : null,
                        }))
                      }
                      placeholder="Optional"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="reel-stock">Stock amount *</Label>
                    <Input
                      id="reel-stock"
                      type="number"
                      min={0}
                      step={1}
                      value={reelForm.stock}
                      onChange={(e) =>
                        setReelForm((p) => ({
                          ...p,
                          stock: normalizeStock(e.target.value, 0),
                        }))
                      }
                    />
                    <p className="text-[11px] text-slate-400">
                      {inStockFromQuantity(reelForm.stock)
                        ? `${reelForm.stock} units available`
                        : 'Out of stock'}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Sort order</Label>
                    <Input
                      type="number"
                      value={reelForm.sortOrder}
                      onChange={(e) =>
                        setReelForm((p) => ({
                          ...p,
                          sortOrder: parseInt(e.target.value, 10) || 0,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Product image *</Label>
                  <div className="flex items-start gap-3">
                    <div className="relative h-28 w-28 rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                      {reelForm.thumbnail ? (
                        <img
                          src={reelForm.thumbnail}
                          alt="Product"
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-1">
                          <ImageIcon className="h-6 w-6 opacity-40" />
                          <span className="text-[10px]">Required</span>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <MediaPickerButton
                        label="Select / Upload image"
                        title="Reel product image"
                        folder="reels"
                        accept="image"
                        currentUrl={reelForm.thumbnail}
                        className="h-9 bg-slate-900 hover:bg-slate-800 text-white"
                        onSelect={(url) => {
                          setReelForm((p) => ({ ...p, thumbnail: url }))
                          toast.success('Product image selected')
                        }}
                      />
                      {reelForm.thumbnail ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2"
                          onClick={() => setReelForm((p) => ({ ...p, thumbnail: '' }))}
                        >
                          Remove
                        </Button>
                      ) : null}
                      <p className="text-[11px] text-slate-400 max-w-[180px]">
                        Square product photo shown with the reel
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Color / product image variants */}
            <div className="rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Product color images</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Optional — add color photos shoppers can browse with this reel
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={addReelColorVariant}>
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add color
                </Button>
              </div>
              <div className="p-4 space-y-3 bg-slate-50/40">
                {reelColorVariants.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-500">
                    No color images yet. Add colors if this reel product has multiple variants.
                  </div>
                ) : (
                  reelColorVariants.map((variant, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-1 sm:grid-cols-[88px_1fr_auto] gap-3 items-start rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <div className="relative aspect-square w-[88px] rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                        {variant.image ? (
                          <img
                            src={variant.image}
                            alt={variant.name}
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : (
                          <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                            <ImageIcon className="h-5 w-5" />
                          </div>
                        )}
                      </div>
                      <div className="space-y-2 min-w-0">
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                          <Input
                            value={variant.name}
                            onChange={(e) =>
                              setReelColorVariants((prev) =>
                                prev.map((v, i) =>
                                  i === index ? { ...v, name: e.target.value } : v
                                )
                              )
                            }
                            placeholder="Color name"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={
                                /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(variant.hex)
                                  ? variant.hex
                                  : '#888888'
                              }
                              onChange={(e) =>
                                setReelColorVariants((prev) =>
                                  prev.map((v, i) =>
                                    i === index ? { ...v, hex: e.target.value } : v
                                  )
                                )
                              }
                              className="h-10 w-12 cursor-pointer rounded border border-slate-200 bg-white p-1"
                            />
                            <Input
                              value={variant.hex}
                              onChange={(e) =>
                                setReelColorVariants((prev) =>
                                  prev.map((v, i) =>
                                    i === index ? { ...v, hex: e.target.value } : v
                                  )
                                )
                              }
                              className="w-[100px]"
                              placeholder="#1a1a1a"
                            />
                          </div>
                        </div>
                        <MediaPickerButton
                          label="Select / Upload color image"
                          title={`Reel color — ${variant.name || 'image'}`}
                          folder="reels"
                          accept="image"
                          currentUrl={variant.image}
                          variant="outline"
                          className="h-8 text-xs w-fit"
                          onSelect={(url) => {
                            setReelColorVariants((prev) =>
                              prev.map((v, i) => (i === index ? { ...v, image: url } : v))
                            )
                            toast.success('Color image selected')
                          }}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-red-500 hover:text-red-700 shrink-0"
                        onClick={() => removeReelColorVariant(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-slate-100 bg-slate-50/80">
            <Button
              variant="outline"
              onClick={() => setReelDialogOpen(false)}
              disabled={savingReel}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void handleSaveReel()}
              disabled={savingReel}
              className="bg-slate-900 hover:bg-slate-800 text-white min-w-[120px]"
            >
              {savingReel ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              {editingReel ? 'Update reel' : 'Publish reel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )

  // ─── Overview Page ─────────────────────────────────────────────────────────

  function OverviewPage() {
    const isFiltered = overviewDatePreset !== 'all' || overviewSort !== 'newest'

    const statCards = [
      {
        label: isFiltered ? 'Filtered Products' : 'Total Products',
        value: overviewProductCount,
        icon: Package,
        color: 'text-slate-700',
        bg: 'bg-slate-100',
        badge: isFiltered ? 'Selected range' : 'All-time',
      },
      {
        label: isFiltered ? 'Filtered Orders' : 'Total Orders',
        value: overviewOrderCount,
        icon: ShoppingCart,
        color: 'text-emerald-600',
        bg: 'bg-emerald-50',
        badge: `${overviewItemsSold} pcs sold`,
      },
      {
        label: isFiltered ? 'Filtered Cancelled' : 'Cancelled Orders',
        value: overviewCancelledCount,
        icon: X,
        color: 'text-red-600',
        bg: 'bg-red-50',
        badge: `${overviewCancelledItems} pcs cancelled`,
        note: `${overviewCancelledOnlyCount} cancelled · ${overviewPartialInCancelledCount} partial delivery`,
        onClick: () => setCancelledModalOpen(true),
      },
      {
        label: isFiltered ? 'Filtered Partial' : 'Partial Delivery',
        value: overviewPartialDeliveryCount,
        icon: RotateCcw,
        color: 'text-sky-600',
        bg: 'bg-sky-50',
        badge:
          overviewPartialDeliveryCharges > 0
            ? `${formatMoney(overviewPartialDeliveryCharges)} delivery fee`
            : 'Returned parcels',
      },
      {
        label: isFiltered ? `Filtered Revenue (${currencySymbol})` : `Total Revenue (${currencySymbol})`,
        value: formatMoney(overviewRevenue),
        icon: DollarSign,
        color: 'text-amber-600',
        bg: 'bg-amber-50',
        badge: isFiltered ? 'Date filtered' : 'Active orders',
      },
      {
        label: `Delivery Charge (${currencySymbol})`,
        value: formatMoney(overviewDeliveryCharges),
        icon: Truck,
        color: 'text-indigo-600',
        bg: 'bg-indigo-50',
        // Call out the partial-delivery slice when there is one, so the total
        // is reconcilable; otherwise keep showing the configured base fee.
        badge:
          overviewPartialDeliveryCharges > 0
            ? `Incl. ${formatMoney(overviewPartialDeliveryCharges)} from ${overviewPartialDeliveryCount} partial`
            : `Base fee: ${currencySymbol}${currentDeliveryCharge}`,
      },
      {
        label: `Net Revenue (${currencySymbol})`,
        value: formatMoney(overviewNetRevenue),
        icon: TrendingUp,
        color: 'text-emerald-700',
        bg: 'bg-emerald-50',
        badge: 'Excl. delivery',
      },
      {
        label: 'Items Sold (Qty)',
        value: overviewItemsSold,
        icon: PackagePlus,
        color: 'text-teal-600',
        bg: 'bg-teal-50',
        badge: 'Total units',
      },
      {
        label: 'Total Users',
        value: totalUsers,
        icon: Users,
        color: 'text-rose-600',
        bg: 'bg-rose-50',
        badge: 'Registered',
      },
    ]

    const todayStatCards = [
      {
        label: "Today's Products",
        value: todayProducts,
        icon: PackagePlus,
        color: 'text-sky-700',
        bg: 'bg-sky-50',
      },
      {
        label: "Today's Orders",
        value: todayOrders,
        icon: ShoppingCart,
        color: 'text-teal-700',
        bg: 'bg-teal-50',
      },
      {
        label: `Today's Revenue (${currencySymbol})`,
        value: formatMoney(todayRevenue),
        icon: DollarSign,
        color: 'text-amber-700',
        bg: 'bg-amber-50',
      },
      {
        label: "Today's Delivered",
        value: todayDelivered,
        icon: Truck,
        color: 'text-emerald-700',
        bg: 'bg-emerald-50',
      },
      {
        label: "Today's Cancelled",
        value: todayCancelled,
        icon: X,
        color: 'text-red-600',
        bg: 'bg-red-50',
        onClick: () => setCancelledModalOpen(true),
      },
    ]

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
              Dashboard Overview
            </h2>
            <p className="text-slate-500 text-sm mt-1">
              Welcome back, {user?.name || 'Admin'}
            </p>
          </div>
          <div
            className="inline-flex items-center gap-3 rounded-2xl border border-slate-800/10 bg-slate-950 px-3.5 py-2 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.55)]"
            title="Live dashboard clock"
          >
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400/25 to-amber-600/10 ring-1 ring-amber-400/30">
              <CalendarClock className="h-4 w-4 text-amber-300" />
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-950" />
              </span>
            </div>
            <div className="pr-0.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-300/90">
                Live
              </p>
              <AdminLiveClock />
            </div>
          </div>
        </div>

        {/* Overview Filters & Sorting Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-amber-600" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Analytics Range & Sort
              </span>
              {isFiltered && (
                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-800 border-amber-200 font-normal">
                  Active filter
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={overviewDatePreset}
                onValueChange={(v) =>
                  setOverviewDatePreset(
                    v === 'today' ||
                      v === 'yesterday' ||
                      v === 'week' ||
                      v === 'month' ||
                      v === 'year' ||
                      v === 'custom'
                      ? v
                      : 'all'
                  )
                }
              >
                <SelectTrigger className="w-[140px] h-8 text-xs">
                  <SelectValue placeholder="Date range" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All-time</SelectItem>
                  <SelectItem value="today">Today</SelectItem>
                  <SelectItem value="yesterday">Yesterday</SelectItem>
                  <SelectItem value="week">This week</SelectItem>
                  <SelectItem value="month">This month</SelectItem>
                  <SelectItem value="year">This year</SelectItem>
                  <SelectItem value="custom">Custom range</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={overviewSort}
                onValueChange={(v) =>
                  setOverviewSort(
                    v === 'oldest' || v === 'highest' || v === 'lowest' ? v : 'newest'
                  )
                }
              >
                <SelectTrigger className="w-[145px] h-8 text-xs">
                  <SelectValue placeholder="Sort orders" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="oldest">Oldest first</SelectItem>
                  <SelectItem value="highest">Highest total</SelectItem>
                  <SelectItem value="lowest">Lowest total</SelectItem>
                </SelectContent>
              </Select>

              {isFiltered && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-slate-500 hover:text-slate-900"
                  onClick={() => {
                    setOverviewDatePreset('all')
                    setOverviewDateFrom('')
                    setOverviewDateTo('')
                    setOverviewSort('newest')
                  }}
                >
                  <RotateCcw className="h-3 w-3 mr-1" />
                  Reset
                </Button>
              )}
            </div>
          </div>

          {overviewDatePreset === 'custom' && (
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <Label htmlFor="overview-date-from" className="text-xs text-slate-600 shrink-0">
                  From:
                </Label>
                <Input
                  id="overview-date-from"
                  type="date"
                  value={overviewDateFrom}
                  onChange={(e) => setOverviewDateFrom(e.target.value)}
                  className="w-full sm:w-[150px] h-8 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="overview-date-to" className="text-xs text-slate-600 shrink-0">
                  To:
                </Label>
                <Input
                  id="overview-date-to"
                  type="date"
                  value={overviewDateTo}
                  onChange={(e) => setOverviewDateTo(e.target.value)}
                  className="w-full sm:w-[150px] h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>

        {/* Stat cards */}
        {/* 9 tiles: clean 3x3 grid on medium/large screens */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5">
          {statCards.map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card
                className={`rounded-xl border-slate-200 h-full ${
                  'onClick' in stat && stat.onClick
                    ? 'cursor-pointer hover:border-red-200 hover:shadow-sm transition-all'
                    : ''
                }`}
                onClick={'onClick' in stat ? stat.onClick : undefined}
              >
                <CardContent className="p-3.5 sm:p-4 flex flex-col justify-between h-full space-y-2">
                  <div className="flex items-start justify-between gap-1.5">
                    <div className={`h-8 w-8 rounded-lg ${stat.bg} flex items-center justify-center shrink-0`}>
                      <stat.icon className={`h-4 w-4 ${stat.color}`} />
                    </div>
                    {stat.badge && (
                      <span className="text-[10px] text-slate-400 font-medium truncate max-w-[90px]" title={stat.badge}>
                        {stat.badge}
                      </span>
                    )}
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 font-medium leading-tight">{stat.label}</p>
                    <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums tracking-tight">{stat.value}</p>
                    {'note' in stat && stat.note ? (
                      <p className="text-[10px] text-slate-500 font-medium mt-0.5 leading-snug">
                        {stat.note}
                      </p>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Today's live stats */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-3">
            <p className="text-sm font-semibold text-slate-800 tracking-tight">Today</p>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              Live
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {todayStatCards.map((stat, i) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.08 }}
              >
                <Card
                  className={`rounded-xl border-slate-200 bg-gradient-to-br from-white to-slate-50/80 ${
                    'onClick' in stat && stat.onClick
                      ? 'cursor-pointer hover:border-red-200 hover:shadow-sm transition-all'
                      : ''
                  }`}
                  onClick={'onClick' in stat ? stat.onClick : undefined}
                >
                  <CardContent className="p-4 sm:p-6">
                    <div className="flex items-center gap-3">
                      <div
                        className={`h-10 w-10 rounded-lg ${stat.bg} flex items-center justify-center`}
                      >
                        <stat.icon className={`h-5 w-5 ${stat.color}`} />
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">{stat.label}</p>
                        <p className="text-xl font-bold text-slate-900 tabular-nums">
                          {stat.value}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>

        {/* Products by Category Chart */}
        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-amber-600" />
              Products by Category
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {revenueByCategory.map((cat) => {
                const maxProducts = Math.max(...revenueByCategory.map(c => c.products), 1)
                const widthPct = (cat.products / maxProducts) * 100
                return (
                  <div key={cat.name} className="flex items-center gap-3">
                    <span className="text-sm text-slate-600 w-24 shrink-0 truncate">{cat.name}</span>
                    <div className="flex-1 h-7 bg-slate-100 rounded-md overflow-hidden relative">
                      <div
                        className="h-full bg-amber-600 rounded-md transition-all duration-500 flex items-center justify-end pr-2"
                        style={{ width: `${Math.max(widthPct, 8)}%` }}
                      >
                        <span className="text-xs font-medium text-white">{cat.products}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Recent Orders */}
        <Card className="rounded-xl border-slate-200">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-lg">Recent Orders</CardTitle>
              {isFiltered && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing sorted results matching your active date & sort selection
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-amber-600 hover:text-amber-700"
              onClick={() => goToPage('orders')}
            >
              View All
            </Button>
          </CardHeader>
          <CardContent>
            {overviewRecentOrders.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                {isFiltered ? 'No orders match the selected date range' : 'No orders yet'}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Order ID</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead className="min-w-[180px]">Items</TableHead>
                      <TableHead>Total</TableHead>
                      <TableHead>Payment</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {overviewRecentOrders.map((order) => (
                      <TableRow key={order.id}>
                        <TableCell className="font-mono text-xs">
                          {order.id}
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-slate-900">{order.customerName}</p>
                            <p className="text-xs text-slate-500">{order.customerEmail}</p>
                          </div>
                        </TableCell>
                        <TableCell className="align-middle">
                          <div className="space-y-1.5 py-1 min-w-[160px] max-w-[240px]">
                            {order.items.slice(0, 2).map((item) => {
                              const itemImg = resolveOrderItemImage(item, products)
                              const baseName = orderItemBaseName(item.productName)
                              return (
                                <div key={item.id} className="flex items-center gap-2">
                                  <div
                                    className={`${productThumbClass} w-8 h-8 rounded-md border border-slate-200 shrink-0 bg-slate-50 overflow-hidden`}
                                  >
                                    {itemImg ? (
                                      <img
                                        src={itemImg}
                                        alt={item.productName}
                                        className="absolute inset-0 h-full w-full object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-slate-300">
                                        <Package className="h-3.5 w-3.5" />
                                      </div>
                                    )}
                                  </div>
                                  <p
                                    className="text-xs font-medium text-slate-800 line-clamp-1"
                                    title={item.productName}
                                  >
                                    {baseName} {item.quantity > 1 ? `×${item.quantity}` : ''}
                                  </p>
                                </div>
                              )
                            })}
                            {order.items.length > 2 && (
                              <p className="text-[10px] text-slate-400 pl-10">
                                +{order.items.length - 2} more item{order.items.length - 2 > 1 ? 's' : ''}
                              </p>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">
                          {currencySymbol}{order.totalAmount.toLocaleString()}
                        </TableCell>
                        <TableCell>
                          <div className="space-y-0.5">
                            <p className="text-xs font-medium text-slate-800">
                              {paymentMethodLabel(order.paymentMethod)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {paymentStatusLabel(order.paymentStatus)}
                              {order.paymentStatus !== 'paid' && order.status !== 'cancelled'
                                ? ` · Due ${currencySymbol}${order.totalAmount.toLocaleString()}`
                                : ''}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`text-xs ${statusColors[order.status] || 'bg-slate-100 text-slate-700'}`}
                          >
                            {orderStatusLabel(order.status)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-slate-600 tabular-nums">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-3">
              <Button
                onClick={openCreateProduct}
                className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
              >
                <Plus className="h-4 w-4 mr-1" />
                Add Product
              </Button>
              <Button
                onClick={openCreateReel}
                variant="outline"
                className="rounded-lg"
              >
                <Video className="h-4 w-4 mr-1" />
                Add Reel
              </Button>
              <Button
                onClick={() => goToPage('orders')}
                variant="outline"
                className="rounded-lg"
              >
                <ShoppingCart className="h-4 w-4 mr-1" />
                View Orders
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Products Page ─────────────────────────────────────────────────────────

  function ProductEditor() {
    return (
      <div className="space-y-5 max-w-6xl">
        {/* Top bar — WooCommerce style */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-20 bg-slate-50/95 backdrop-blur-sm py-3 -mt-1 border-b border-slate-200/80">
          <div className="flex items-center gap-3 min-w-0">
            <Button variant="ghost" size="sm" onClick={closeProductEditor} className="shrink-0 -ml-2">
              <ArrowLeft className="h-4 w-4 mr-1" />
              Products
            </Button>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-semibold text-slate-900 truncate">
                {editingProduct ? 'Edit product' : 'Add new product'}
              </h2>
              <p className="text-xs text-slate-500">
                {editingProduct ? `Editing “${editingProduct.name}”` : 'Create a product like WooCommerce — upload images, set price & publish'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" onClick={closeProductEditor} disabled={savingProduct}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveProduct}
              disabled={savingProduct}
              className="bg-[#7F54B3] hover:bg-[#6d47a0] text-white shadow-sm"
            >
              {savingProduct ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
              {editingProduct ? 'Update' : 'Publish'}
            </Button>
          </div>
        </div>

        {/* Title */}
        <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
          <CardContent className="p-4 sm:p-5 space-y-2">
            <Label htmlFor="product-name" className="text-slate-600 text-xs uppercase tracking-wider font-semibold">
              Product name
            </Label>
            <Input
              id="product-name"
              value={productForm.name}
              onChange={(e) => setProductForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Product name"
              className="h-12 text-lg font-medium border-slate-200 focus-visible:ring-[#7F54B3]/30"
            />
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
          {/* Main column */}
          <div className="space-y-5 min-w-0">
            {/* Description */}
            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-white">
                <h3 className="text-sm font-semibold text-slate-900">Product description</h3>
              </div>
              <CardContent className="p-4 sm:p-5">
                <Textarea
                  value={productForm.description}
                  onChange={(e) => setProductForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Write a detailed product description…"
                  rows={6}
                  className="min-h-[140px] border-slate-200 resize-y"
                />
              </CardContent>
            </Card>

            {/* Product data */}
            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-white">
                <h3 className="text-sm font-semibold text-slate-900">Product data</h3>
                <p className="text-xs text-slate-500 mt-0.5">Base pricing used when colors/sizes are set to “Base”</p>
              </div>
              <CardContent className="p-4 sm:p-5 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Price ({currencySymbol}) *</Label>
                    <Input
                      type="number"
                      min={0}
                      value={productForm.price || ''}
                      onChange={(e) =>
                        setProductForm((p) => ({ ...p, price: parseFloat(e.target.value) || 0 }))
                      }
                      placeholder="0"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Compare-at price ({currencySymbol})</Label>
                    <Input
                      type="number"
                      min={0}
                      value={productForm.originalPrice ?? ''}
                      onChange={(e) =>
                        setProductForm((p) => ({
                          ...p,
                          originalPrice: e.target.value ? parseFloat(e.target.value) : null,
                        }))
                      }
                      placeholder="Optional higher price"
                    />
                    <p className="text-[11px] text-slate-400">Shown as struck-through original price on storefront</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Features</Label>
                  <Input
                    value={productForm.features}
                    onChange={(e) => setProductForm((p) => ({ ...p, features: e.target.value }))}
                    placeholder="Feature 1 | Feature 2 | Feature 3"
                  />
                  <p className="text-[11px] text-slate-400">Separate features with a pipe (|)</p>
                </div>
              </CardContent>
            </Card>

            {/* Featured image */}
            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-white">
                <h3 className="text-sm font-semibold text-slate-900">Featured image</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Main catalog image · Recommended 1200 × 1200 px · Max 5MB
                </p>
              </div>
              <CardContent className="p-4 sm:p-5">
                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  <div className="relative w-full sm:w-44 aspect-square rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 overflow-hidden shrink-0">
                    {productForm.image ? (
                      <img
                        src={productForm.image}
                        alt="Featured"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : (
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 gap-2 p-4 text-center">
                        <ImageIcon className="h-8 w-8 opacity-40" />
                        <p className="text-xs">No image</p>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Button
                      type="button"
                      className="h-9 bg-slate-900 hover:bg-slate-800 text-white"
                      onClick={() => setMediaPicker('primary')}
                    >
                      <Images className="h-3.5 w-3.5 mr-1.5" />
                      Select / Upload image
                    </Button>
                    {productForm.image ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setProductForm((p) => ({ ...p, image: '' }))}
                      >
                        Remove
                      </Button>
                    ) : null}
                    <p className="text-[11px] text-slate-400 max-w-xs">
                      Open the media library to pick an existing image or upload a new one
                      (WordPress-style).
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Color gallery — multiple images linked to swatches */}
            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 sm:px-5 py-3 border-b border-slate-100 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Color gallery</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Image, swatch, sizes, and stock per color — total stock updates automatically
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={addColorVariant}
                  className="shrink-0"
                >
                  <Plus className="h-3.5 w-3.5 mr-1" />
                  Add color
                </Button>
              </div>
              <CardContent className="p-4 sm:p-5 space-y-4">
                {colorVariants.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
                    No color images yet. Click <span className="font-medium text-slate-700">Add color</span> and
                    upload a photo for each swatch.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {colorVariants.map((variant, index) => {
                      const hasSizes = Boolean(variant.sizes && variant.sizes.length > 0)
                      const usedSizeLabels = new Set(
                        (variant.sizes || []).map((s) => s.label.trim().toLowerCase())
                      )
                      return (
                        <div
                          key={index}
                          className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row gap-4">
                            {/* Image + media actions */}
                            <div className="flex sm:flex-col items-center gap-3 sm:w-28 shrink-0">
                              <div className="relative aspect-square w-24 sm:w-full rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                                {variant.image ? (
                                  <img
                                    src={variant.image}
                                    alt={variant.name}
                                    className="absolute inset-0 h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="absolute inset-0 flex items-center justify-center text-slate-300">
                                    <ImageIcon className="h-6 w-6" />
                                  </div>
                                )}
                              </div>
                              <div className="flex flex-col gap-1.5 w-full min-w-0">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 w-full text-xs"
                                  onClick={() => setMediaPicker(index)}
                                >
                                  <Images className="h-3 w-3 mr-1 shrink-0" />
                                  Select / Upload
                                </Button>
                                {variant.image ? (
                                  <button
                                    type="button"
                                    className="text-[11px] text-slate-500 hover:text-slate-800 underline-offset-2 hover:underline"
                                    onClick={() =>
                                      setColorVariants((prev) =>
                                        prev.map((v, i) =>
                                          i === index ? { ...v, image: '' } : v
                                        )
                                      )
                                    }
                                  >
                                    Clear image
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            {/* Fields */}
                            <div className="flex-1 min-w-0 space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                <div className="sm:col-span-5 space-y-1.5">
                                  <Label className="text-xs text-slate-500">Color name</Label>
                                  <Input
                                    value={variant.name}
                                    onChange={(e) =>
                                      setColorVariants((prev) =>
                                        prev.map((v, i) =>
                                          i === index ? { ...v, name: e.target.value } : v
                                        )
                                      )
                                    }
                                    placeholder="e.g. Black"
                                  />
                                </div>
                                <div className="sm:col-span-4 space-y-1.5">
                                  <Label className="text-xs text-slate-500">Swatch</Label>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="color"
                                      value={
                                        /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(variant.swatch)
                                          ? variant.swatch
                                          : '#888888'
                                      }
                                      onChange={(e) =>
                                        setColorVariants((prev) =>
                                          prev.map((v, i) =>
                                            i === index
                                              ? { ...v, swatch: e.target.value }
                                              : v
                                          )
                                        )
                                      }
                                      className="h-10 w-11 shrink-0 cursor-pointer rounded-md border border-slate-200 bg-white p-1"
                                      title="Swatch color"
                                    />
                                    <Input
                                      value={variant.swatch}
                                      onChange={(e) =>
                                        setColorVariants((prev) =>
                                          prev.map((v, i) =>
                                            i === index
                                              ? { ...v, swatch: e.target.value }
                                              : v
                                          )
                                        )
                                      }
                                      placeholder="#1a1a1a"
                                      className="font-mono text-sm"
                                    />
                                  </div>
                                </div>
                                <div className="sm:col-span-3 space-y-1.5">
                                  <Label
                                    htmlFor={`color-qty-${index}`}
                                    className="text-xs text-slate-500"
                                  >
                                    {hasSizes ? 'Total qty' : 'Qty'}
                                  </Label>
                                  <Input
                                    id={`color-qty-${index}`}
                                    type="number"
                                    min={0}
                                    step={1}
                                    readOnly={hasSizes}
                                    value={
                                      hasSizes
                                        ? sumColorQuantity(variant)
                                        : typeof variant.quantity === 'number' &&
                                          Number.isFinite(variant.quantity)
                                          ? variant.quantity
                                          : ''
                                    }
                                    onChange={(e) => {
                                      if (hasSizes) return
                                      updateColorVariantQuantity(index, e.target.value)
                                    }}
                                    placeholder="e.g. 10"
                                    inputMode="numeric"
                                    className={hasSizes ? 'bg-slate-50' : undefined}
                                  />
                                </div>
                              </div>

                              {!hasSizes ? (
                                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
                                  <VariantPricingFields
                                    idPrefix={`color-${index}`}
                                    mode={variant.pricingMode}
                                    price={variant.price}
                                    originalPrice={variant.originalPrice}
                                    currencySymbol={currencySymbol}
                                    basePrice={productForm.price || 0}
                                    baseOriginalPrice={productForm.originalPrice}
                                    onModeChange={(mode) => setColorPricingMode(index, mode)}
                                    onPriceChange={(price) =>
                                      updateColorVariant(index, { price })
                                    }
                                    onOriginalPriceChange={(originalPrice) =>
                                      updateColorVariant(index, { originalPrice })
                                    }
                                  />
                                </div>
                              ) : null}

                              {/* Sizes for this color */}
                              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <p className="text-xs font-medium text-slate-800">
                                      Sizes for this color
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      Per-size stock and pricing — each size uses base or custom price
                                    </p>
                                  </div>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs"
                                    onClick={() => addSizeToColor(index)}
                                  >
                                    <Plus className="h-3 w-3 mr-1" />
                                    Add size
                                  </Button>
                                </div>

                                {!hasSizes ? (
                                  <div className="flex flex-wrap gap-1.5">
                                    {SUGGESTED_SIZE_LABELS.filter(
                                      (label) => !usedSizeLabels.has(label.toLowerCase())
                                    )
                                      .slice(0, 8)
                                      .map((label) => (
                                        <button
                                          key={label}
                                          type="button"
                                          onClick={() => addSizeToColor(index, label)}
                                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:border-slate-400 hover:text-slate-900"
                                        >
                                          + {label}
                                        </button>
                                      ))}
                                  </div>
                                ) : (
                                  <div className="space-y-3">
                                    {(variant.sizes || []).map((sizeRow, sizeIndex) => {
                                      const colorBase = resolveColorPricing(
                                        variant,
                                        productForm.price || 0,
                                        productForm.originalPrice
                                      )
                                      return (
                                        <div
                                          key={sizeIndex}
                                          className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-2.5"
                                        >
                                          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_72px_auto] gap-2 items-end">
                                            <div className="space-y-1 min-w-0">
                                              <Label className="text-[11px] text-slate-500">
                                                Size
                                              </Label>
                                              <Input
                                                value={sizeRow.label}
                                                onChange={(e) =>
                                                  updateColorSize(index, sizeIndex, {
                                                    label: e.target.value,
                                                  })
                                                }
                                                placeholder="e.g. M"
                                                className="h-9"
                                              />
                                            </div>
                                            <div className="space-y-1 min-w-0">
                                              <Label className="text-[11px] text-slate-500 flex items-center gap-1">
                                                <span>Article No</span>
                                                <span className="text-[10px] text-slate-400 font-normal">(Admin only)</span>
                                              </Label>
                                              <Input
                                                value={sizeRow.articleNumber || ''}
                                                onChange={(e) =>
                                                  updateColorSize(index, sizeIndex, {
                                                    articleNumber: e.target.value || undefined,
                                                  })
                                                }
                                                placeholder="e.g. ART-102"
                                                className="h-9 font-mono text-xs"
                                              />
                                            </div>
                                            <div className="space-y-1">
                                              <Label className="text-[11px] text-slate-500">
                                                Qty
                                              </Label>
                                              <Input
                                                type="number"
                                                min={0}
                                                step={1}
                                                value={
                                                  typeof sizeRow.quantity === 'number' &&
                                                    Number.isFinite(sizeRow.quantity)
                                                    ? sizeRow.quantity
                                                    : ''
                                                }
                                                onChange={(e) => {
                                                  const raw = e.target.value.trim()
                                                  updateColorSize(index, sizeIndex, {
                                                    quantity:
                                                      raw === ''
                                                        ? undefined
                                                        : normalizeStock(raw, 0),
                                                  })
                                                }}
                                                placeholder="0"
                                                className="h-9"
                                                inputMode="numeric"
                                              />
                                            </div>
                                            <Button
                                              type="button"
                                              variant="ghost"
                                              size="icon"
                                              className="h-9 w-9 text-red-500 hover:text-red-700 hover:bg-red-50 self-end"
                                              onClick={() => removeColorSize(index, sizeIndex)}
                                              aria-label="Remove size"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" />
                                            </Button>
                                          </div>
                                          <div className="border-t border-slate-100 pt-2.5">
                                            <div className="rounded-md bg-slate-50/80 border border-slate-100 px-2.5 py-2">
                                              <VariantPricingFields
                                                idPrefix={`color-${index}-size-${sizeIndex}`}
                                                compact
                                                mode={sizeRow.pricingMode}
                                                price={sizeRow.price}
                                                originalPrice={sizeRow.originalPrice}
                                                currencySymbol={currencySymbol}
                                                basePrice={colorBase.price}
                                                baseOriginalPrice={colorBase.originalPrice}
                                                onModeChange={(mode) =>
                                                  setSizePricingMode(index, sizeIndex, mode)
                                                }
                                                onPriceChange={(price) =>
                                                  updateColorSize(index, sizeIndex, { price })
                                                }
                                                onOriginalPriceChange={(originalPrice) =>
                                                  updateColorSize(index, sizeIndex, { originalPrice })
                                                }
                                              />
                                            </div>
                                          </div>
                                        </div>
                                      )
                                    })}
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                      {SUGGESTED_SIZE_LABELS.filter(
                                        (label) =>
                                          !usedSizeLabels.has(label.toLowerCase())
                                      )
                                        .slice(0, 6)
                                        .map((label) => (
                                          <button
                                            key={label}
                                            type="button"
                                            onClick={() => addSizeToColor(index, label)}
                                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600 hover:border-slate-400"
                                          >
                                            + {label}
                                          </button>
                                        ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="text-red-500 hover:text-red-700 hover:bg-red-50 shrink-0 self-start"
                              onClick={() => removeColorVariant(index)}
                              aria-label="Remove color"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Sidebar — sticky without inner scrollbar; tall columns stick from the bottom as you scroll */}
          <div className="space-y-5 xl:sticky xl:top-[min(1.25rem,calc(100vh-100%))] xl:self-start">
            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 py-3 border-b border-slate-100 bg-gradient-to-r from-[#7F54B3]/10 to-transparent">
                <h3 className="text-sm font-semibold text-slate-900">Publish</h3>
              </div>
              <CardContent className="p-4 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="product-stock">Stock quantity</Label>
                  <Input
                    id="product-stock"
                    type="number"
                    min={0}
                    step={1}
                    value={
                      colorVariants.length > 0
                        ? productForm.stock
                        : productForm.stock > 0
                          ? productForm.stock
                          : ''
                    }
                    readOnly={colorVariants.length > 0}
                    onChange={(e) => {
                      if (colorVariants.length > 0) return
                      const raw = e.target.value.trim()
                      const stock = raw === '' ? 0 : normalizeStock(raw, 0)
                      setProductForm((p) => ({
                        ...p,
                        stock,
                        inStock: inStockFromQuantity(stock),
                      }))
                    }}
                    placeholder="e.g. 10"
                    className={colorVariants.length > 0 ? 'bg-slate-50' : undefined}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-slate-400">
                      {colorVariants.length > 0
                        ? 'Auto total from color / size quantities'
                        : 'Units available for sale'}
                    </p>
                    <Badge
                      variant={inStockFromQuantity(productForm.stock) ? 'default' : 'destructive'}
                      className="text-[10px]"
                    >
                      {inStockFromQuantity(productForm.stock)
                        ? `${productForm.stock} in stock`
                        : 'Out of stock'}
                    </Badge>
                  </div>
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">Flash delivery</p>
                    <p className="text-[11px] text-slate-400">Highlight quick shipping</p>
                  </div>
                  <Switch
                    checked={productForm.hasFlash}
                    onCheckedChange={(v) => setProductForm((p) => ({ ...p, hasFlash: v }))}
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                      New Arrivals
                    </p>
                    <p className="text-[11px] text-slate-400">Show in New Arrivals shop</p>
                  </div>
                  <Switch
                    checked={productForm.isNewArrival}
                    onCheckedChange={(v) =>
                      setProductForm((p) => ({ ...p, isNewArrival: v, hasFlash: v || p.hasFlash }))
                    }
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      <Star className="h-3.5 w-3.5 text-rose-600" />
                      Prime Drop
                    </p>
                    <p className="text-[11px] text-slate-400">Show in Prime Drop shop</p>
                  </div>
                  <Switch
                    checked={productForm.isPrimeDrop}
                    onCheckedChange={(v) =>
                      setProductForm((p) => ({ ...p, isPrimeDrop: v }))
                    }
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-slate-800">Featured</p>
                    <p className="text-[11px] text-slate-400">
                      New In Trend + fills empty homepage/front image areas
                    </p>
                  </div>
                  <Switch
                    checked={productForm.isFeatured}
                    onCheckedChange={(v) =>
                      setProductForm((p) => ({ ...p, isFeatured: v }))
                    }
                  />
                </div>
                <Separator />
                <Button
                  onClick={handleSaveProduct}
                  disabled={savingProduct}
                  className="w-full bg-[#7F54B3] hover:bg-[#6d47a0] text-white"
                >
                  {savingProduct ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                  {editingProduct ? 'Update product' : 'Publish product'}
                </Button>
                <Button variant="ghost" className="w-full" onClick={closeProductEditor} disabled={savingProduct}>
                  Cancel
                </Button>
              </CardContent>
            </Card>

            <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
              <div className="px-4 py-3 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">Product organization</h3>
              </div>
              <CardContent className="p-4 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="product-category">Category *</Label>
                  <select
                    id="product-category"
                    className={nativeSelectClassName}
                    value={productForm.category}
                    onChange={(e) =>
                      setProductForm((p) => ({
                        ...p,
                        category: e.target.value,
                        subCategory: null,
                      }))
                    }
                  >
                    {categoryOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="product-subcategory">Subcategory</Label>
                  <select
                    id="product-subcategory"
                    className={nativeSelectClassName}
                    value={productForm.subCategory || '__none__'}
                    disabled={subcategoryOptions.length === 0}
                    onChange={(e) => {
                      const v = e.target.value
                      setProductForm((p) => ({
                        ...p,
                        subCategory: v === '__none__' ? null : v,
                      }))
                    }}
                  >
                    <option value="__none__">
                      {subcategoryOptions.length === 0
                        ? 'No subcategories for this category'
                        : 'None'}
                    </option>
                    {subcategoryOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                    {productForm.subCategory &&
                      !subcategoryOptions.some((o) => o.value === productForm.subCategory) && (
                        <option value={productForm.subCategory}>
                          {productForm.subCategory} (current)
                        </option>
                      )}
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Managed under Categories → edit category → Subcategories
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="product-badge">Badge</Label>
                  <select
                    id="product-badge"
                    className={nativeSelectClassName}
                    value={productForm.badge || '__none__'}
                    onChange={(e) => {
                      const v = e.target.value
                      setProductForm((p) => ({ ...p, badge: v === '__none__' ? null : v }))
                    }}
                  >
                    {badgeOptions.map((opt) => (
                      <option key={opt.value || '__none__'} value={opt.value || '__none__'}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="product-collection">Homepage collection</Label>
                  <select
                    id="product-collection"
                    className={nativeSelectClassName}
                    value={productForm.collection || '__none__'}
                    onChange={(e) => {
                      const v = e.target.value
                      setProductForm((p) => ({
                        ...p,
                        collection: v === '__none__' ? null : v,
                      }))
                    }}
                  >
                    {collectionOptions.map((opt) => (
                      <option key={opt.value || '__none__'} value={opt.value || '__none__'}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-400">
                    Assign to Prime Bags or Prime Shoes carousel on the homepage
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    )
  }

  function ProductsPage() {
    if (productEditorOpen) {
      return ProductEditor()
    }

    const currentPage = Math.min(productPage, productTotalPages)
    const from = filteredProducts.length === 0 ? 0 : (currentPage - 1) * PRODUCTS_PER_PAGE + 1
    const to = Math.min(currentPage * PRODUCTS_PER_PAGE, filteredProducts.length)

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Products</h2>
            <p className="text-slate-500 text-sm mt-1">
              {filteredProducts.length} of {products.length} products
              {productSearch.trim() ? ' matching search' : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg"
                  disabled={filteredProducts.length === 0}
                >
                  <Download className="h-4 w-4 mr-1.5" />
                  Export
                  <ChevronDown className="h-3.5 w-3.5 ml-1.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => handleExportProducts('excel')}>
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Export Excel
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExportProducts('pdf')}>
                  <FileText className="h-4 w-4 mr-2" />
                  Export PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              onClick={openCreateProduct}
              className="bg-[#7F54B3] hover:bg-[#6d47a0] text-white rounded-lg shadow-sm"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add product
            </Button>
          </div>
        </div>

        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={productSearch}
            onChange={(e) => setProductSearch(e.target.value)}
            placeholder="Search by name, category, or badge..."
            className="pl-9"
          />
        </div>

        <Card className="rounded-xl border-slate-200 shadow-sm overflow-hidden p-0 gap-0">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead>Image</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Colors</TableHead>
                    <TableHead>Price ({currencySymbol})</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedProducts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-10 text-slate-500">
                        No products found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedProducts.map((product) => (
                      <TableRow key={product.id} className="hover:bg-slate-50/60">
                        <TableCell>
                          <div className={`${productThumbClass} w-11 rounded-lg border border-slate-100`}>
                            <img
                              src={product.image}
                              alt={product.name}
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <div>
                            <button
                              type="button"
                              onClick={() => openEditProduct(product)}
                              className="font-medium text-slate-900 line-clamp-1 text-left hover:text-[#7F54B3] transition-colors"
                            >
                              {product.name}
                            </button>
                            {product.badge && (
                              <Badge variant="secondary" className="text-[10px] mt-0.5">
                                {product.badge}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="capitalize text-slate-600">{product.category}</TableCell>
                        <TableCell>
                          {(() => {
                            const colors = parseGalleryImages(
                              product.galleryImages
                            ).filter((c) => c.name)
                            if (colors.length === 0) {
                              const legacy = (product.colors || '')
                                .split(',')
                                .map((n) => n.trim())
                                .filter(Boolean)
                              if (legacy.length === 0) {
                                return (
                                  <span className="text-xs text-slate-400">—</span>
                                )
                              }
                              return (
                                <div className="flex flex-wrap items-center gap-1.5 max-w-[140px]">
                                  {legacy.slice(0, 6).map((name) => (
                                    <span
                                      key={name}
                                      title={name}
                                      className="inline-block h-4 w-4 rounded-full border border-slate-200"
                                      style={{
                                        backgroundColor: swatchForColorName(name),
                                      }}
                                    />
                                  ))}
                                  {legacy.length > 6 ? (
                                    <span className="text-[10px] text-slate-400">
                                      +{legacy.length - 6}
                                    </span>
                                  ) : null}
                                </div>
                              )
                            }
                            return (
                              <div className="flex flex-wrap items-center gap-1.5 max-w-[160px]">
                                {colors.slice(0, 6).map((c) => (
                                  <span
                                    key={`${c.name}-${c.swatch}`}
                                    title={c.name}
                                    className="inline-block h-4 w-4 rounded-full border border-slate-200 shrink-0"
                                    style={{ backgroundColor: c.swatch || '#888' }}
                                  />
                                ))}
                                {colors.length > 6 ? (
                                  <span className="text-[10px] text-slate-400">
                                    +{colors.length - 6}
                                  </span>
                                ) : null}
                              </div>
                            )
                          })()}
                        </TableCell>
                        <TableCell className="font-medium">{currencySymbol}{product.price.toLocaleString()}</TableCell>
                        <TableCell>
                          {(() => {
                            const qty =
                              typeof product.stock === 'number'
                                ? product.stock
                                : product.inStock
                                  ? 100
                                  : 0
                            const available = qty > 0
                            return (
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`text-sm font-semibold tabular-nums ${available ? 'text-slate-900' : 'text-red-600'
                                    }`}
                                >
                                  {qty}
                                </span>
                                <Badge
                                  variant={available ? 'secondary' : 'destructive'}
                                  className="text-[10px] font-normal"
                                >
                                  {available ? 'In stock' : 'Out'}
                                </Badge>
                              </div>
                            )
                          })()}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditProduct(product)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-700"
                              onClick={() => openDeleteDialog('product', product.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {filteredProducts.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                <p className="text-sm text-slate-500">
                  Showing {from}–{to} of {filteredProducts.length}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setProductPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Prev
                  </Button>
                  <span className="text-sm font-medium text-slate-700 tabular-nums px-2">
                    {currentPage} / {productTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= productTotalPages}
                    onClick={() => setProductPage((p) => Math.min(productTotalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Reels Page ────────────────────────────────────────────────────────────

  function ReelsPage() {
    const currentPage = Math.min(reelPage, reelTotalPages)
    const from = filteredReels.length === 0 ? 0 : (currentPage - 1) * REELS_PER_PAGE + 1
    const to = Math.min(currentPage * REELS_PER_PAGE, filteredReels.length)

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Reels</h2>
            <p className="text-slate-500 text-sm mt-1">
              {filteredReels.length} of {reels.length} reels
              {reelSearch.trim() || reelStatusFilter !== 'all' ? ' matching filters' : ''}
            </p>
          </div>
          <Button
            onClick={openCreateReel}
            className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add Reel
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              value={reelSearch}
              onChange={(e) => setReelSearch(e.target.value)}
              placeholder="Search by title, product name, or price..."
              className="pl-9"
            />
          </div>
          <Select
            value={reelStatusFilter}
            onValueChange={(v) =>
              setReelStatusFilter(v === 'active' || v === 'inactive' ? v : 'all')
            }
          >
            <SelectTrigger className="w-full sm:w-[160px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Card className="rounded-xl border-slate-200">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Thumb</TableHead>
                    <TableHead>Title</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Price ({currencySymbol})</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Order</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedReels.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-slate-500">
                        {reels.length === 0
                          ? 'No reels yet. Create your first reel!'
                          : 'No reels match your search'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedReels.map((reel) => (
                      <TableRow key={reel.id}>
                        <TableCell>
                          <div className={`${productThumbClass} w-12 rounded-lg`}>
                            <img
                              src={reel.videoThumbnail || reel.thumbnail}
                              alt={reel.title}
                              className="absolute inset-0 h-full w-full object-fill"
                            />
                          </div>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-slate-900 line-clamp-1">{reel.title}</p>
                        </TableCell>
                        <TableCell className="text-slate-600 line-clamp-1 max-w-[180px]">
                          {reel.productName}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">
                              {currencySymbol}{reel.price.toLocaleString()}
                            </span>
                            {reel.originalPrice != null && (
                              <span className="text-xs text-slate-400 line-through">
                                {currencySymbol}{reel.originalPrice.toLocaleString()}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span
                            className={`text-sm font-semibold tabular-nums ${(reel.stock ?? 0) > 0 ? 'text-slate-900' : 'text-red-600'
                              }`}
                          >
                            {typeof reel.stock === 'number' ? reel.stock : 0}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={`text-[10px] ${reel.isActive
                              ? 'bg-emerald-500 text-white hover:bg-emerald-500'
                              : 'bg-slate-500 text-white hover:bg-slate-500'
                              }`}
                          >
                            {reel.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-slate-600">#{reel.sortOrder}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => openEditReel(reel)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-red-500 hover:text-red-700"
                              onClick={() => openDeleteDialog('reel', reel.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {filteredReels.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
                <p className="text-sm text-slate-500">
                  Showing {from}–{to} of {filteredReels.length}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage <= 1}
                    onClick={() => setReelPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-4 w-4 mr-1" />
                    Prev
                  </Button>
                  <span className="text-sm font-medium text-slate-700 tabular-nums px-2">
                    {currentPage} / {reelTotalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={currentPage >= reelTotalPages}
                    onClick={() => setReelPage((p) => Math.min(reelTotalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // ─── Order Confirm Page ────────────────────────────────────────────────────

  /**
   * Full-page replacement for the old confirm modal. The order is resolved from
   * ?orderId= rather than component state so refreshing or sharing the link
   * lands on the same order.
   */
  function OrderConfirmPage() {
    const order = orders.find((o) => o.id === orderIdFromUrl) ?? null

    if (!order) {
      return (
        <Card className="rounded-xl border-slate-200">
          <CardContent className="py-12 text-center space-y-3">
            {loading ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin text-slate-400 mx-auto" />
                <p className="text-sm text-slate-500">Loading order…</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-800">Order not found</p>
                <p className="text-xs text-slate-500">
                  {orderIdFromUrl
                    ? `No order matches ${orderIdFromUrl}. It may have been deleted.`
                    : 'No order was specified.'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => goToPage('orders')}
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to orders
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )
    }

    return (
      <div className="space-y-3">
        <Button
          size="sm"
          variant="outline"
          className="rounded-lg h-8"
          onClick={() => goToPage('orders')}
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
          Back to orders
        </Button>

        <OrderConfirmDialog
          variant="page"
          open
          onOpenChange={(next) => {
            if (!next) goToPage('orders')
          }}
          order={order}
          products={products}
          currencySymbol={currencySymbol}
          confirming={savingOrderId === order.id}
          onOrderUpdated={(updated) => {
            setOrders((prev) =>
              prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)),
            )
            fetchProducts()
          }}
          onConfirm={() => void handleConfirmOrder(order.id)}
          onCancelOrder={async (orderId) => {
            await handleUpdateOrderStatus(orderId, 'cancelled')
            goToPage('orders')
          }}
        />
      </div>
    )
  }

  // ─── Order Exchange Page ───────────────────────────────────────────────────

  /** Full-page exchange manager, resolved from ?orderId= like the confirm page. */
  function OrderExchangePage() {
    const order = orders.find((o) => o.id === orderIdFromUrl) ?? null

    if (!order) {
      return (
        <Card className="rounded-xl border-slate-200">
          <CardContent className="py-12 text-center space-y-3">
            {loading ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin text-slate-400 mx-auto" />
                <p className="text-sm text-slate-500">Loading order…</p>
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-slate-800">Order not found</p>
                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-lg"
                  onClick={() => goToPage('orders')}
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to orders
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      )
    }

    return (
      <OrderExchangeView
        // Remount when the exchange state really changes (reopen, confirm, new
        // record) so the form re-seeds, but not on every background refetch.
        key={`${order.id}:${order.status}:${order.returns?.length ?? 0}`}
        order={order}
        products={products}
        currencySymbol={currencySymbol}
        onBack={() => goToPage('orders')}
        onUpdated={() => {
          void fetchOrders()
          void fetchProducts()
        }}
      />
    )
  }

  // ─── Add Order Page ────────────────────────────────────────────────────────

  function AddOrderPageView() {
    return (
      <AddOrderPage
        products={products}
        currencySymbol={currencySymbol}
        deliveryCharge={currentDeliveryCharge}
        freeDeliveryMin={currentFreeDeliveryMin}
        onBack={() => goToPage('orders')}
        onCreated={() => {
          void (async () => {
            await fetchOrders()
            void fetchProducts()
            window.dispatchEvent(new CustomEvent('products-updated'))
            goToPage('orders')
          })()
        }}
      />
    )
  }

  // ─── Orders Page ───────────────────────────────────────────────────────────

  function OrdersPage() {
    const statusFilters = [
      'all',
      'pending',
      'processing',
      'shipped',
      'delivered',
      'returning',
      'exchanging',
      'returned',
      'exchanged',
      // Cancelled at the door, but the delivery charge was collected.
      PARTIAL_DELIVERY_STATUS,
      'cancelled',
      // Not a sale — checkout attempts that never passed phone verification.
      'sms_pending',
    ]
    // expand + Actions + Customer + Items + Color + Size + Total + Date +
    // Status + SMS verify + Payment + Order ID + Manage
    const orderColSpan = 13

    // Never-verified attempts are worth keeping as leads, but they shouldn't
    // pile up forever. Offer a cleanup for the genuinely stale ones only.
    const STALE_UNVERIFIED_MS = 7 * 24 * 60 * 60 * 1000
    const staleUnverified = orders.filter(
      (o) =>
        o.status === 'sms_pending' &&
        Date.now() - new Date(o.createdAt).getTime() > STALE_UNVERIFIED_MS
    )

    const handleClearUnverified = async () => {
      setClearingUnverified(true)
      let removed = 0
      try {
        for (const order of staleUnverified) {
          const res = await fetch(`/api/orders/${order.id}`, { method: 'DELETE' })
          if (res.ok) removed += 1
        }
        await fetchOrders()
        toast.success(
          removed > 0
            ? `Removed ${removed} unverified attempt${removed === 1 ? '' : 's'}`
            : 'Nothing left to remove'
        )
      } catch {
        toast.error('Could not clear unverified attempts')
      } finally {
        setClearingUnverified(false)
        setClearUnverifiedOpen(false)
      }
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Orders</h2>
            <p className="text-slate-500 text-sm mt-1">
              {filteredOrders.length} of {orders.length} orders
              {ordersHaveActiveFilters ? ' matching filters' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white shrink-0"
              onClick={() => goToPage('add-order')}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add order
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-lg shrink-0"
                  disabled={filteredOrders.length === 0}
                >
                  <Download className="h-4 w-4 mr-1.5" />
                  Export
                  <ChevronDown className="h-3.5 w-3.5 ml-1.5 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => handleExportOrders('excel')}>
                  <FileSpreadsheet className="h-4 w-4 mr-2" />
                  Export Excel
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExportOrders('pdf')}>
                  <FileText className="h-4 w-4 mr-2" />
                  Export PDF
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Search by order ID, customer, product, color, size..."
                className="pl-9"
              />
            </div>
            <Select
              value={orderDatePreset}
              onValueChange={(v) =>
                setOrderDatePreset(
                  v === 'today' ||
                    v === 'yesterday' ||
                    v === 'week' ||
                    v === 'month' ||
                    v === 'year' ||
                    v === 'custom'
                    ? v
                    : 'all',
                )
              }
            >
              <SelectTrigger className="w-full lg:w-[180px]">
                <SelectValue placeholder="Date" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All dates</SelectItem>
                <SelectItem value="today">Today</SelectItem>
                <SelectItem value="yesterday">Yesterday</SelectItem>
                <SelectItem value="week">This week</SelectItem>
                <SelectItem value="month">This month</SelectItem>
                <SelectItem value="year">This year</SelectItem>
                <SelectItem value="custom">Custom range</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={orderSort}
              onValueChange={(v) => setOrderSort(v === 'oldest' ? 'oldest' : 'newest')}
            >
              <SelectTrigger className="w-full lg:w-[160px]">
                <SelectValue placeholder="Sort" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest first</SelectItem>
                <SelectItem value="oldest">Oldest first</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {orderDatePreset === 'custom' && (
            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
              <div className="flex items-center gap-2">
                <Label htmlFor="order-date-from" className="text-sm text-slate-600 shrink-0">
                  From
                </Label>
                <Input
                  id="order-date-from"
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => setOrderDateFrom(e.target.value)}
                  className="w-full sm:w-[160px]"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label htmlFor="order-date-to" className="text-sm text-slate-600 shrink-0">
                  To
                </Label>
                <Input
                  id="order-date-to"
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => setOrderDateTo(e.target.value)}
                  className="w-full sm:w-[160px]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Status filters & Scroll Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {statusFilters.map((status) => (
              <Button
                key={status}
                variant={orderFilter === status ? 'default' : 'outline'}
                size="sm"
                className={`rounded-lg ${orderFilter === status ? 'bg-slate-900 hover:bg-slate-800 text-white' : ''
                  }`}
                onClick={() => setOrderFilter(status)}
              >
                {status === 'all' ? 'All' : orderStatusLabel(status)}
                {status !== 'all' && (
                  <span className="ml-1.5 text-xs opacity-70">
                    ({orders.filter((o) => o.status === status).length})
                  </span>
                )}
              </Button>
            ))}
            {orderFilter === 'sms_pending' && staleUnverified.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                className="rounded-lg border-rose-200 text-rose-700 hover:bg-rose-50"
                onClick={() => setClearUnverifiedOpen(true)}
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Clear {staleUnverified.length} older than 7 days
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-auto">
            <span className="text-xs text-slate-400 mr-1 hidden md:inline">Scroll table:</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 rounded-lg"
              title="Scroll table left (or drag / wheel)"
              onClick={() => handleScrollOrderTable('left')}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 rounded-lg"
              title="Scroll table right (or drag / wheel)"
              onClick={() => handleScrollOrderTable('right')}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Table */}
        <Card className="rounded-xl border-slate-200">
          <CardContent className="p-0">
            <div
              ref={setOrderTableScrollRef}
              onMouseDown={handleOrderTableMouseDown}
              className={`w-full relative select-none ${isOrderTableDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            >
              {/* table-auto: each column is measured from its own content, so a
                  column whose rows only hold one icon stays narrow instead of
                  reserving a fixed width. Cells inherit whitespace-nowrap, and
                  auto layout gives min-content protection, so nothing overflows —
                  the wrapper scrolls instead. Widths are bounded only where text
                  must truncate (customer email, order id). */}
              <Table className="w-full table-auto">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-center px-1" />
                    <TableHead className="pl-2 pr-4">Actions</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead>Color</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Total ({currencySymbol})</TableHead>
                    <TableHead className="pr-3">Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>SMS verify</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead>Order ID</TableHead>
                    <TableHead className="pl-2 pr-6 text-right">Manage</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredOrders.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={orderColSpan} className="text-center py-8 text-slate-500">
                        No orders found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedOrders.map((order) => {
                      const variantSummary = summarizeOrderVariants(order.items)
                      const isPending = order.status === 'pending'
                      const isRmaPending = isReturnPendingStatus(order.status)
                      const isRmaFinal = isReturnFinalStatus(order.status)
                      const isDelivered = order.status === 'delivered'
                      const pendingRma = pendingReturnForOrder(order)
                      return (
                        <Fragment key={order.id}>
                          <TableRow
                            onClick={(e) => {
                              const target = e.target as HTMLElement
                              if (target.closest('button, a, input, select, textarea, [role="button"], [role="combobox"]')) {
                                return
                              }
                              if (hasOrderTableDraggedRef.current) {
                                return
                              }
                              setExpandedOrder(expandedOrder === order.id ? null : order.id)
                            }}
                            className={`cursor-pointer transition-colors hover:bg-slate-50/80 ${expandedOrder === order.id ? 'bg-slate-50/70 font-medium' : ''
                              }`}
                          >
                            <TableCell className="text-center px-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setExpandedOrder(expandedOrder === order.id ? null : order.id)
                                }}
                                className="text-slate-400 hover:text-slate-600 p-1"
                                title={expandedOrder === order.id ? 'Collapse details' : 'View details'}
                              >
                                {expandedOrder === order.id ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </TableCell>
                            <TableCell className="pl-2 pr-4">
                              {/* Leading column now, so content starts at the left.
                                  The default branch still pins its fixed icon slots
                                  right via ml-auto so they line up row to row. */}
                              <div className="flex items-center justify-start gap-1.5">
                                {isPending ? (
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      size="sm"
                                      className="h-8 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white px-3 shrink-0"
                                      disabled={savingOrderId === order.id}
                                      onClick={() => openOrderConfirmPage(order.id)}
                                    >
                                      {savingOrderId === order.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                                      ) : (
                                        <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                      )}
                                      Confirm
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 w-8 p-0 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 shrink-0"
                                      disabled={savingOrderId === order.id}
                                      title="Cancel order"
                                      onClick={() => handleUpdateOrderStatus(order.id, 'cancelled')}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ) : isRmaPending ? (
                                  <div className="flex items-center gap-1.5">
                                    <Button
                                      size="sm"
                                      className="h-8 w-8 p-0 rounded-lg bg-amber-700 hover:bg-amber-800 text-white shrink-0"
                                      disabled={savingOrderId === order.id || !pendingRma}
                                      title={
                                        order.status === 'exchanging'
                                          ? 'Manage exchange — edit products, variants and address, then confirm'
                                          : 'Confirm return'
                                      }
                                      aria-label={
                                        order.status === 'exchanging'
                                          ? 'Manage exchange'
                                          : 'Confirm return'
                                      }
                                      onClick={() => {
                                        // Exchanges open the manager page so the
                                        // admin can edit products/variants first;
                                        // returns still confirm directly.
                                        if (order.status === 'exchanging') {
                                          openOrderExchangePage(order.id)
                                        } else {
                                          void handleConfirmReturn(order)
                                        }
                                      }}
                                    >
                                      {savingOrderId === order.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                      ) : (
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                      )}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 w-8 p-0 rounded-lg shrink-0"
                                      disabled={savingOrderId === order.id || !pendingRma}
                                      title="Cancel pending return/exchange"
                                      aria-label="Cancel pending return/exchange"
                                      onClick={() => void handleCancelReturn(order)}
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 w-8 p-0 rounded-lg shrink-0"
                                      title="View invoice"
                                      onClick={() => setInvoiceOrder(order)}
                                    >
                                      <FileText className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ) : isRmaFinal ? (
                                  <div className="flex items-center gap-1.5">
                                    {order.status === 'exchanged' && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8 w-8 p-0 rounded-lg border-violet-200 text-violet-700 hover:bg-violet-50 shrink-0"
                                        disabled={savingOrderId === order.id}
                                        title="Go back to Exchanging — rolls back stock and total, then reopens for editing"
                                        aria-label="Move back to exchanging"
                                        onClick={() => setReopenExchangeOrder(order)}
                                      >
                                        {savingOrderId === order.id ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <RotateCcw className="h-3.5 w-3.5" />
                                        )}
                                      </Button>
                                    )}
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-8 w-8 p-0 rounded-lg shrink-0"
                                      title="View invoice"
                                      onClick={() => setInvoiceOrder(order)}
                                    >
                                      <FileText className="h-3.5 w-3.5" />
                                    </Button>
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-1.5">
                                      <Select
                                        value={draftOrderStatuses[order.id] ?? order.status}
                                        onValueChange={(value) =>
                                          setDraftOrderStatuses((prev) => ({
                                            ...prev,
                                            [order.id]: value,
                                          }))
                                        }
                                      >
                                        <SelectTrigger className="h-8 w-28 text-xs shrink-0">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="pending">Pending</SelectItem>
                                          <SelectItem value="processing">Processing</SelectItem>
                                          <SelectItem value="shipped">Shipped</SelectItem>
                                          <SelectItem value="delivered">Delivered</SelectItem>
                                          <SelectItem value={PARTIAL_DELIVERY_STATUS}>
                                            Partial delivery
                                          </SelectItem>
                                          <SelectItem value="cancelled">Cancelled</SelectItem>
                                        </SelectContent>
                                      </Select>
                                      {(draftOrderStatuses[order.id] ?? order.status) !==
                                        order.status && (
                                          <Button
                                            size="sm"
                                            className="h-8 w-8 p-0 rounded-lg bg-slate-900 hover:bg-slate-800 text-white shrink-0"
                                            disabled={savingOrderId === order.id}
                                            title={`Save status: ${draftOrderStatuses[order.id] ?? order.status}`}
                                            aria-label="Save status change"
                                            onClick={() =>
                                              handleUpdateOrderStatus(
                                                order.id,
                                                draftOrderStatuses[order.id] ?? order.status
                                              )
                                            }
                                          >
                                            {savingOrderId === order.id ? (
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <Save className="h-3.5 w-3.5" />
                                            )}
                                          </Button>
                                        )}
                                    </div>

                                    {/* Exchange + Invoice. Cash received and Delete
                                        now live in the trailing column. */}
                                    <div className="flex items-center gap-1.5">
                                      {/* Return / Exchange */}
                                      {order.status === 'delivered' ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-8 w-8 p-0 rounded-lg border-amber-200 text-amber-800 hover:bg-amber-50 shrink-0"
                                          title="Return / Exchange"
                                          onClick={() => setReturnExchangeOrder(order)}
                                        >
                                          <ArrowLeftRight className="h-3.5 w-3.5" />
                                        </Button>
                                      ) : null}

                                      {/* Direct Cancel Order button */}
                                      {order.status !== 'cancelled' &&
                                      order.status !== 'sms_pending' ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-8 w-8 p-0 rounded-lg border-red-200 text-red-600 hover:text-red-700 hover:bg-red-50 shrink-0"
                                          disabled={savingOrderId === order.id}
                                          title="Cancel order"
                                          aria-label="Cancel order"
                                          onClick={() =>
                                            void handleUpdateOrderStatus(order.id, 'cancelled')
                                          }
                                        >
                                          <X className="h-3.5 w-3.5" />
                                        </Button>
                                      ) : null}

                                      {/* Invoice */}
                                      {order.status !== 'cancelled' ? (
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="h-8 w-8 p-0 rounded-lg shrink-0"
                                          title="View invoice"
                                          onClick={() => setInvoiceOrder(order)}
                                        >
                                          <FileText className="h-3.5 w-3.5" />
                                        </Button>
                                      ) : null}
                                    </div>
                                  </>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="select-text">
                              {/* Bounded on the inner div, not the cell: auto table
                                  layout ignores max-width on a td. */}
                              <div className="max-w-[220px]">
                                <p className="font-medium text-slate-900 leading-snug truncate" title={order.customerName}>{order.customerName}</p>
                                <p className="text-xs text-slate-500 truncate" title={order.customerEmail}>{order.customerEmail}</p>
                                <p className="text-xs text-slate-400">{order.customerPhone}</p>
                              </div>
                            </TableCell>
                            <TableCell className="align-middle select-text">
                              <div className="space-y-2 py-1 max-w-[240px]">
                                {order.items.map((item) => {
                                  const itemImg = resolveOrderItemImage(item, products)
                                  const baseName = orderItemBaseName(item.productName)
                                  const itemColor = resolveOrderItemColor(null, item.productName)
                                  const itemSize = resolveOrderItemSize(null, item.productName)
                                  const itemArticle = resolveOrderItemArticleNumber(item, products)
                                  return (
                                    <div key={item.id} className="flex items-center gap-2.5">
                                      <div
                                        className={`${productThumbClass} w-10 h-10 rounded-md border border-slate-200 shrink-0 bg-slate-50 overflow-hidden`}
                                      >
                                        {itemImg ? (
                                          <img
                                            src={itemImg}
                                            alt={item.productName}
                                            draggable={false}
                                            className="absolute inset-0 h-full w-full object-cover pointer-events-none select-none"
                                          />
                                        ) : (
                                          <div className="flex h-full w-full items-center justify-center text-slate-300">
                                            <Package className="h-4 w-4" />
                                          </div>
                                        )}
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p
                                          className="text-xs font-medium text-slate-900 line-clamp-1 leading-snug"
                                          title={item.productName}
                                        >
                                          {baseName}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                          <span className="font-semibold text-slate-700">×{item.quantity}</span>
                                          {itemColor && (
                                            <span className="text-slate-500">· {itemColor}</span>
                                          )}
                                          {itemSize && (
                                            <span className="text-slate-400">({itemSize})</span>
                                          )}
                                          {itemArticle && (
                                            <span
                                              className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-700 border border-slate-200"
                                              title={`Article Number: ${itemArticle}`}
                                            >
                                              Art: {itemArticle}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm text-slate-600 select-text">
                              {variantSummary.colors.length > 0 ? (
                                <span className="line-clamp-2" title={variantSummary.colors.join(', ')}>
                                  {variantSummary.colors.join(', ')}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm text-slate-600 select-text">
                              {variantSummary.sizes.length > 0 ? (
                                <span className="line-clamp-2" title={variantSummary.sizes.join(', ')}>
                                  {variantSummary.sizes.join(', ')}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </TableCell>
                            <TableCell className="font-medium tabular-nums select-text">
                              {currencySymbol}{order.totalAmount.toLocaleString()}
                            </TableCell>
                            <TableCell className="pr-3 text-sm text-slate-600 tabular-nums whitespace-nowrap select-text">
                              {new Date(order.createdAt).toLocaleDateString()}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  className={`text-xs ${statusColors[order.status] || 'bg-slate-100 text-slate-700'}`}
                                >
                                  {orderStatusLabel(order.status)}
                                </Badge>
                                {(order.returns?.length ?? 0) > 0 && (
                                  <Badge
                                    variant="outline"
                                    className="text-[10px] border-amber-300 text-amber-800 bg-amber-50"
                                    title="Return / exchange history"
                                  >
                                    RMA ×{order.returns!.length}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell className="select-text">
                              <OrderSmsBadge order={order} />
                            </TableCell>
                            <TableCell className="select-text">
                              <div className="space-y-1 min-w-[8.5rem]">
                                <p className="text-xs font-semibold text-slate-800">
                                  {paymentMethodLabel(order.paymentMethod)}
                                </p>
                                <Badge
                                  className={`text-[10px] ${paymentStatusColors[order.paymentStatus || 'unpaid'] ||
                                    'bg-slate-100 text-slate-700'
                                    }`}
                                >
                                  {paymentStatusLabel(order.paymentStatus)}
                                </Badge>
                                {order.paymentStatus !== 'paid' &&
                                  order.paymentStatus !== 'refunded' &&
                                  order.status !== 'cancelled' ? (
                                  <p className="text-[10px] font-medium text-orange-600">
                                    Due {currencySymbol}
                                    {order.totalAmount.toLocaleString()}
                                  </p>
                                ) : order.paymentStatus === 'paid' ? (
                                  <p className="text-[10px] text-emerald-600">Fully paid</p>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell className="pr-3 font-mono text-xs select-text">
                              {/* cuid ids run ~25 chars; cap the width here so the
                                  column does not stretch, full id on hover. */}
                              <span className="block max-w-[150px] truncate" title={order.id}>
                                {order.id}
                              </span>
                            </TableCell>
                            {/* Trailing column: cash settlement and deletion, kept
                                apart from the everyday actions at the start. */}
                            <TableCell className="pl-2 pr-6">
                              <div className="flex items-center justify-end gap-1.5">
                                {order.paymentMethod === PAYMENT_METHODS.COD &&
                                order.paymentStatus !== PAYMENT_STATUS.PAID &&
                                order.status === 'delivered' ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-8 w-8 p-0 rounded-lg border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800 shrink-0"
                                    title="Cash received"
                                    disabled={savingOrderId === order.id}
                                    onClick={() => setCashReceivedOrder(order)}
                                  >
                                    {savingOrderId === order.id ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Banknote className="h-3.5 w-3.5" />
                                    )}
                                  </Button>
                                ) : null}

                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-8 w-8 p-0 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 shrink-0"
                                  title={
                                    isDelivered
                                      ? 'Delete order — removes it from revenue and returns its units to stock'
                                      : 'Delete order'
                                  }
                                  onClick={() => openDeleteDialog('order', order.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                          {expandedOrder === order.id && (
                            <TableRow className="hover:bg-transparent cursor-default">
                              {/* select-text overrides the select-none the drag-to-scroll
                                  wrapper puts on the whole table, so this panel's
                                  details can actually be selected and copied. */}
                              <TableCell
                                colSpan={orderColSpan}
                                data-no-drag=""
                                className="select-text cursor-text border-l-4 border-emerald-500 bg-emerald-50/40 px-8 py-4"
                              >
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-3">
                                    <p className="text-sm font-medium text-slate-700">Order Items</p>
                                    {isPending ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                          size="sm"
                                          className="rounded-lg h-8 bg-emerald-700 hover:bg-emerald-800 text-white"
                                          disabled={savingOrderId === order.id}
                                          onClick={() => openOrderConfirmPage(order.id)}
                                        >
                                          {savingOrderId === order.id ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                          ) : (
                                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                          )}
                                          Confirm order
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                          disabled={savingOrderId === order.id}
                                          onClick={() => handleUpdateOrderStatus(order.id, 'cancelled')}
                                        >
                                          <X className="h-3.5 w-3.5 mr-1.5" />
                                          Cancel order
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                          title="Delete order"
                                          onClick={() => openDeleteDialog('order', order.id)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                          Delete
                                        </Button>
                                      </div>
                                    ) : isRmaPending ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                          size="sm"
                                          className="rounded-lg h-8 bg-amber-700 hover:bg-amber-800 text-white"
                                          disabled={savingOrderId === order.id || !pendingRma}
                                          onClick={() => {
                                            if (order.status === 'exchanging') {
                                              openOrderExchangePage(order.id)
                                            } else {
                                              void handleConfirmReturn(order)
                                            }
                                          }}
                                        >
                                          {savingOrderId === order.id ? (
                                            <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                          ) : (
                                            <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                                          )}
                                          {order.status === 'exchanging'
                                            ? 'Confirm exchange'
                                            : 'Confirm return'}
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8"
                                          disabled={savingOrderId === order.id || !pendingRma}
                                          onClick={() => void handleCancelReturn(order)}
                                        >
                                          Cancel
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8"
                                          onClick={() => setInvoiceOrder(order)}
                                        >
                                          <FileText className="h-3.5 w-3.5 mr-1.5" />
                                          Invoice
                                        </Button>
                                      </div>
                                    ) : isRmaFinal ? (
                                      <div className="flex flex-wrap items-center gap-2">
                                        {order.status === 'exchanged' && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="rounded-lg h-8 border-violet-300 text-violet-800 hover:bg-violet-50"
                                            disabled={savingOrderId === order.id}
                                            onClick={() => setReopenExchangeOrder(order)}
                                          >
                                            {savingOrderId === order.id ? (
                                              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                            ) : (
                                              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                                            )}
                                            Back to exchanging
                                          </Button>
                                        )}
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8"
                                          onClick={() => setInvoiceOrder(order)}
                                        >
                                          <FileText className="h-3.5 w-3.5 mr-1.5" />
                                          Invoice
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          className="rounded-lg h-8 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                          onClick={() => openDeleteDialog('order', order.id)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                                          Delete
                                        </Button>
                                      </div>
                                    ) : (
                                      <div className="flex flex-wrap items-center gap-2">
                                        {order.paymentMethod === PAYMENT_METHODS.COD &&
                                          order.paymentStatus !== PAYMENT_STATUS.PAID &&
                                          order.status === 'delivered' && (
                                            <Button
                                              size="sm"
                                              className="rounded-lg h-8 bg-emerald-700 hover:bg-emerald-800 text-white"
                                              disabled={savingOrderId === order.id}
                                              onClick={() => setCashReceivedOrder(order)}
                                            >
                                              {savingOrderId === order.id ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                                              ) : (
                                                <Banknote className="h-3.5 w-3.5 mr-1.5" />
                                              )}
                                              Cash received
                                            </Button>
                                          )}
                                        {order.status === 'delivered' && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="rounded-lg h-8 border-amber-300 text-amber-900 hover:bg-amber-50"
                                            onClick={() => setReturnExchangeOrder(order)}
                                          >
                                            <ArrowLeftRight className="h-3.5 w-3.5 mr-1.5" />
                                            Return / Exchange
                                          </Button>
                                        )}
                                        {order.status !== 'cancelled' && (
                                          <Button
                                            size="sm"
                                            variant="outline"
                                            className="rounded-lg h-8"
                                            onClick={() => setInvoiceOrder(order)}
                                          >
                                            <FileText className="h-3.5 w-3.5 mr-1.5" />
                                            Invoice
                                          </Button>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                  {isPending && (
                                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                                      Confirm this order to mark as processing, or cancel if requested by the customer.
                                    </p>
                                  )}
                                  {isRmaPending && (
                                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                      {order.status === 'exchanging'
                                        ? 'Exchange pending — confirm to update stock (restore returned variant and deduct the new one).'
                                        : 'Return pending — confirm when goods are received to restock inventory.'}
                                    </p>
                                  )}
                                  {isRmaFinal && (
                                    <p className="text-xs text-violet-800 bg-violet-50 border border-violet-100 rounded-lg px-3 py-2">
                                      This order is closed after return/exchange. Only invoice and delete are available.
                                    </p>
                                  )}
                                  <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
                                    <div className="grid grid-cols-[1fr_88px_72px_88px_64px_88px] gap-2 px-3 py-2 bg-slate-50 text-[11px] font-medium uppercase tracking-wide text-slate-500">
                                      <span>Product</span>
                                      <span>Color</span>
                                      <span>Size</span>
                                      <span>Article No</span>
                                      <span className="text-right">Qty</span>
                                      <span className="text-right">Total</span>
                                    </div>
                                    {order.items.map((item) => {
                                      const color = resolveOrderItemColor(null, item.productName)
                                      const size = resolveOrderItemSize(null, item.productName)
                                      const itemImg = resolveOrderItemImage(item, products)
                                      const itemArticle = resolveOrderItemArticleNumber(item, products)
                                      return (
                                        <div
                                          key={item.id}
                                          className="grid grid-cols-[1fr_88px_72px_88px_64px_88px] gap-2 px-3 py-2 text-sm border-t border-slate-100 items-center"
                                        >
                                          <div className="flex items-center gap-2.5 min-w-0">
                                            <div
                                              className={`${productThumbClass} w-8 h-8 rounded-md border border-slate-200 shrink-0 bg-slate-50 overflow-hidden`}
                                            >
                                              {itemImg ? (
                                                <img
                                                  src={itemImg}
                                                  alt={item.productName}
                                                  className="absolute inset-0 h-full w-full object-cover"
                                                />
                                              ) : (
                                                <div className="flex h-full w-full items-center justify-center text-slate-300">
                                                  <Package className="h-3.5 w-3.5" />
                                                </div>
                                              )}
                                            </div>
                                            <span className="text-slate-700 line-clamp-2">
                                              {orderItemBaseName(item.productName)}
                                            </span>
                                          </div>
                                          <span className="text-slate-600">
                                            {color || '—'}
                                          </span>
                                          <span className="text-slate-600">
                                            {size || '—'}
                                          </span>
                                          <span className="font-mono text-xs text-slate-700">
                                            {itemArticle ? (
                                              <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 border border-slate-200">
                                                {itemArticle}
                                              </span>
                                            ) : (
                                              <span className="text-slate-400">—</span>
                                            )}
                                          </span>
                                          <span className="text-slate-600 text-right tabular-nums">
                                            {item.quantity}
                                          </span>
                                          <span className="font-medium text-slate-900 text-right tabular-nums">
                                            {currencySymbol}{(item.price * item.quantity).toLocaleString()}
                                          </span>
                                        </div>
                                      )
                                    })}
                                  </div>
                                  <Separator />
                                  <div className="text-sm text-slate-600">
                                    <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">
                                      Customer
                                    </p>
                                    <div className="space-y-0.5">
                                      <p>
                                        <span className="text-slate-500">Customer name: </span>
                                        <span className="font-medium text-slate-900">
                                          {order.customerName || '—'}
                                        </span>
                                      </p>
                                      <p>
                                        <span className="text-slate-500">Phone no: </span>
                                        {order.customerPhone ? (
                                          <a
                                            href={`tel:${order.customerPhone}`}
                                            className="font-medium text-slate-900 hover:text-emerald-700 hover:underline"
                                            title="Call customer"
                                          >
                                            {order.customerPhone}
                                          </a>
                                        ) : (
                                          <span className="font-medium text-slate-900">—</span>
                                        )}
                                      </p>
                                      <p>
                                        <span className="text-slate-500">Email: </span>
                                        {order.customerEmail ? (
                                          <a
                                            href={`mailto:${order.customerEmail}`}
                                            className="font-medium text-slate-900 hover:text-emerald-700 hover:underline"
                                            title="Email customer"
                                          >
                                            {order.customerEmail}
                                          </a>
                                        ) : (
                                          <span className="font-medium text-slate-900">—</span>
                                        )}
                                      </p>
                                    </div>
                                  </div>
                                  {(order.shippingAddress || order.city) && (
                                    <>
                                      <Separator />
                                      <div className="text-sm text-slate-600">
                                        <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">
                                          Shipping
                                        </p>
                                        <p>
                                          {[
                                            order.shippingAddress,
                                            [order.city, order.state].filter(Boolean).join(', '),
                                            order.zipCode,
                                          ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                        </p>
                                      </div>
                                    </>
                                  )}
                                  <Separator />
                                  <div className="text-sm text-slate-600 space-y-1">
                                    <p className="text-xs uppercase tracking-wider text-slate-400">
                                      Payment
                                    </p>
                                    <p>
                                      <span className="font-medium text-slate-800">
                                        {paymentMethodLabel(order.paymentMethod)}
                                      </span>
                                      {' · '}
                                      {paymentStatusLabel(order.paymentStatus)}
                                    </p>
                                    {order.paymentStatus === 'paid' ? (
                                      <p className="text-xs text-emerald-600">
                                        Fully paid
                                        {order.paidAt
                                          ? ` · ${new Date(order.paidAt).toLocaleString()}`
                                          : ''}
                                      </p>
                                    ) : (
                                      <p className="text-xs text-orange-600 font-medium">
                                        Balance due: {currencySymbol}
                                        {order.totalAmount.toLocaleString()}
                                        {order.paymentMethod === PAYMENT_METHODS.COD
                                          ? ' · collect when delivered'
                                          : ''}
                                      </p>
                                    )}
                                    {order.transactionId ? (
                                      <p className="font-mono text-xs text-slate-500">
                                        Tran ID: {order.transactionId}
                                      </p>
                                    ) : null}
                                    {order.sslBankTranId ? (
                                      <p className="font-mono text-xs text-slate-500">
                                        Bank tran: {order.sslBankTranId}
                                      </p>
                                    ) : null}
                                    {order.sslCardType ? (
                                      <p className="text-xs text-slate-500">Via: {order.sslCardType}</p>
                                    ) : null}
                                  </div>
                                  {(order.returns?.length ?? 0) > 0 && (
                                    <>
                                      <Separator />
                                      <div className="space-y-3">
                                        <p className="text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                          <ArrowLeftRight className="h-3.5 w-3.5" />
                                          Return / Exchange
                                        </p>
                                        {order.returns!.map((rma) => (
                                          <div
                                            key={rma.id}
                                            className="rounded-lg border border-amber-200/80 bg-amber-50/40 px-3 py-3 space-y-2.5"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div className="flex flex-wrap items-center gap-1.5">
                                                <Badge
                                                  className={
                                                    rma.type === 'exchange'
                                                      ? 'bg-amber-100 text-amber-900 hover:bg-amber-100'
                                                      : 'bg-violet-100 text-violet-800 hover:bg-violet-100'
                                                  }
                                                >
                                                  {rma.type === 'exchange' ? 'Exchange' : 'Return'}
                                                </Badge>
                                                {rma.status === 'pending' ? (
                                                  <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">
                                                    Awaiting confirm
                                                  </Badge>
                                                ) : rma.status === 'cancelled' ? (
                                                  <Badge variant="outline" className="text-slate-500">
                                                    Cancelled
                                                  </Badge>
                                                ) : (
                                                  <Badge
                                                    variant="outline"
                                                    className="border-emerald-200 text-emerald-700 bg-emerald-50"
                                                  >
                                                    Confirmed
                                                  </Badge>
                                                )}
                                                {rma.reason ? (
                                                  <span className="text-xs text-slate-600">
                                                    {rma.reason}
                                                  </span>
                                                ) : null}
                                              </div>
                                              <span className="text-[11px] text-slate-500">
                                                {new Date(rma.createdAt).toLocaleString()}
                                              </span>
                                            </div>

                                            <div className="space-y-2">
                                              {rma.items.map((line) => {
                                                const fromColor = resolveOrderItemColor(
                                                  null,
                                                  line.productName
                                                )
                                                const fromSize = resolveOrderItemSize(
                                                  null,
                                                  line.productName
                                                )
                                                const toName =
                                                  line.exchangeProductName ||
                                                  (line.exchangeColor || line.exchangeSize
                                                    ? [
                                                      orderItemBaseName(line.productName),
                                                      [line.exchangeColor, line.exchangeSize]
                                                        .filter(Boolean)
                                                        .join(' / '),
                                                    ]
                                                      .filter(Boolean)
                                                      .join(' — ')
                                                    : null)
                                                const toColor =
                                                  line.exchangeColor ||
                                                  (toName
                                                    ? resolveOrderItemColor(null, toName)
                                                    : '')
                                                const toSize =
                                                  line.exchangeSize ||
                                                  (toName
                                                    ? resolveOrderItemSize(null, toName)
                                                    : '')
                                                const isExchange =
                                                  rma.type === 'exchange' && !!toName

                                                return (
                                                  <div
                                                    key={line.id}
                                                    className="rounded-md border border-slate-200 bg-white px-3 py-2.5"
                                                  >
                                                    {isExchange ? (
                                                      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
                                                        <div>
                                                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                                                            From
                                                          </p>
                                                          <p className="text-sm font-medium text-slate-800">
                                                            {orderItemBaseName(line.productName)}
                                                          </p>
                                                          <p className="text-xs text-slate-500 mt-0.5">
                                                            {[
                                                              fromColor && `Color: ${fromColor}`,
                                                              fromSize && `Size: ${fromSize}`,
                                                              `Qty: ${line.quantity}`,
                                                              typeof line.unitPrice === 'number' &&
                                                              `${currencySymbol}${Math.round(line.unitPrice).toLocaleString()}`,
                                                            ]
                                                              .filter(Boolean)
                                                              .join(' · ')}
                                                          </p>
                                                        </div>
                                                        <div className="hidden sm:flex items-center justify-center pt-5 text-amber-700">
                                                          <ArrowLeftRight className="h-4 w-4" />
                                                        </div>
                                                        <div>
                                                          <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 mb-1">
                                                            To
                                                          </p>
                                                          <p className="text-sm font-medium text-slate-800">
                                                            {orderItemBaseName(toName!)}
                                                          </p>
                                                          <p className="text-xs text-slate-500 mt-0.5">
                                                            {[
                                                              toColor && `Color: ${toColor}`,
                                                              toSize && `Size: ${toSize}`,
                                                              `Qty: ${line.quantity}`,
                                                              typeof (line.exchangeUnitPrice ??
                                                                line.unitPrice) === 'number' &&
                                                              `${currencySymbol}${Math.round(
                                                                Number(
                                                                  line.exchangeUnitPrice ??
                                                                  line.unitPrice
                                                                )
                                                              ).toLocaleString()}`,
                                                            ]
                                                              .filter(Boolean)
                                                              .join(' · ')}
                                                          </p>
                                                        </div>
                                                      </div>
                                                    ) : (
                                                      <div>
                                                        <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700 mb-1">
                                                          Returned
                                                        </p>
                                                        <p className="text-sm font-medium text-slate-800">
                                                          {orderItemBaseName(line.productName)}
                                                        </p>
                                                        <p className="text-xs text-slate-500 mt-0.5">
                                                          {[
                                                            fromColor && `Color: ${fromColor}`,
                                                            fromSize && `Size: ${fromSize}`,
                                                            `Qty: ${line.quantity}`,
                                                            typeof line.unitPrice === 'number' &&
                                                            `${currencySymbol}${Math.round(line.unitPrice).toLocaleString()}`,
                                                          ]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                        </p>
                                                      </div>
                                                    )}
                                                  </div>
                                                )
                                              })}
                                            </div>

                                            {rma.notes ? (
                                              <div className="rounded-md bg-white/80 border border-slate-200 px-3 py-2">
                                                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-0.5">
                                                  Notes
                                                </p>
                                                <p className="text-sm text-slate-700 whitespace-pre-wrap">
                                                  {rma.notes}
                                                </p>
                                              </div>
                                            ) : null}

                                            {(Math.abs(rma.refundAmount) > 0.009 ||
                                              rma.restocked !== undefined) && (
                                                <p className="text-[11px] text-slate-500">
                                                  {[
                                                    rma.type === 'exchange' &&
                                                      Math.abs(rma.refundAmount) > 0.009
                                                      ? rma.refundAmount > 0
                                                        ? `Price adjustment: +${currencySymbol}${Math.round(rma.refundAmount).toLocaleString()}`
                                                        : `Price adjustment: ${currencySymbol}${Math.round(rma.refundAmount).toLocaleString()}`
                                                      : rma.type !== 'exchange' &&
                                                        rma.refundAmount > 0
                                                        ? `Refund: ${currencySymbol}${Math.round(rma.refundAmount).toLocaleString()}`
                                                        : null,
                                                    rma.restocked === true && 'Restocked',
                                                    rma.restocked === false && 'Not restocked',
                                                  ]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                                </p>
                                              )}
                                          </div>
                                        ))}
                                      </div>
                                    </>
                                  )}
                                  <Separator />
                                  <div className="flex items-center justify-between text-sm font-semibold">
                                    <span>Total</span>
                                    <span>{currencySymbol}{order.totalAmount.toLocaleString()}</span>
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
            {/* Pagination */}
            {filteredOrders.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/50">
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span>
                    Showing{' '}
                    <strong className="font-semibold text-slate-900">
                      {(orderPage - 1) * ordersPerPage + 1}
                    </strong>{' '}
                    to{' '}
                    <strong className="font-semibold text-slate-900">
                      {Math.min(orderPage * ordersPerPage, filteredOrders.length)}
                    </strong>{' '}
                    of{' '}
                    <strong className="font-semibold text-slate-900">{filteredOrders.length}</strong> orders
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-400">·</span>
                    <span>Per page:</span>
                    <Select
                      value={String(ordersPerPage)}
                      onValueChange={(val) => {
                        setOrdersPerPage(Number(val))
                        setOrderPage(1)
                      }}
                    >
                      <SelectTrigger className="h-7 w-[68px] text-xs bg-white rounded-md">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="10">10</SelectItem>
                        <SelectItem value="15">15</SelectItem>
                        <SelectItem value="25">25</SelectItem>
                        <SelectItem value="50">50</SelectItem>
                        <SelectItem value="100">100</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs rounded-lg"
                    disabled={orderPage <= 1}
                    onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                    Previous
                  </Button>
                  <div className="flex items-center gap-1 px-1.5 text-xs text-slate-600">
                    <span>Page</span>
                    <strong className="font-semibold text-slate-900">{orderPage}</strong>
                    <span>of</span>
                    <strong className="font-semibold text-slate-900">{orderTotalPages}</strong>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 text-xs rounded-lg"
                    disabled={orderPage >= orderTotalPages}
                    onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Dialog open={clearUnverifiedOpen} onOpenChange={setClearUnverifiedOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Clear unverified attempts?</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-slate-600">
              This permanently deletes{' '}
              <span className="font-semibold text-slate-900">
                {staleUnverified.length}
              </span>{' '}
              checkout attempt{staleUnverified.length === 1 ? '' : 's'} that never passed
              phone verification and are more than 7 days old. No stock or payment is
              affected. Recent attempts are kept.
            </p>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setClearUnverifiedOpen(false)}
                disabled={clearingUnverified}
              >
                Keep them
              </Button>
              <Button
                className="bg-rose-600 hover:bg-rose-700 text-white"
                onClick={() => void handleClearUnverified()}
                disabled={clearingUnverified}
              >
                {clearingUnverified ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4 mr-2" />
                )}
                Delete {staleUnverified.length}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

  // ─── Settings Page ─────────────────────────────────────────────────────────

  function SettingsPage() {
    const [logoUrl, setLogoUrl] = useState('')
    const [logoWidth, setLogoWidth] = useState(36)
    const [logoHeight, setLogoHeight] = useState(36)
    const [widthInput, setWidthInput] = useState('36')
    const [heightInput, setHeightInput] = useState('36')
    const [uploading, setUploading] = useState(false)
    const [savingSize, setSavingSize] = useState(false)
    const [loadingLogo, setLoadingLogo] = useState(true)

    const [heroMediaType, setHeroMediaType] = useState<'image' | 'video'>('image')
    const [heroMediaUrl, setHeroMediaUrl] = useState('')
    const [uploadingHero, setUploadingHero] = useState(false)
    const [selectedCurrency, setSelectedCurrency] = useState(currencyCode || DEFAULT_CURRENCY_CODE)
    const [savingCurrency, setSavingCurrency] = useState(false)
    const [whatsappEnabled, setWhatsappEnabled] = useState(DEFAULT_WHATSAPP_ENABLED)
    const [codTermsEnabled, setCodTermsEnabled] = useState(DEFAULT_COD_TERMS_ENABLED)
    const [savingCodTerms, setSavingCodTerms] = useState(false)
    const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_WHATSAPP_NUMBER)
    const [whatsappIconId, setWhatsappIconId] = useState<WhatsAppIconId>(DEFAULT_WHATSAPP_ICON_ID)
    const [whatsappIconUrl, setWhatsappIconUrl] = useState(DEFAULT_WHATSAPP_ICON_URL)
    const [uploadingWhatsappIcon, setUploadingWhatsappIcon] = useState(false)
    const [freeDeliveryMin, setFreeDeliveryMin] = useState(String(DEFAULT_FREE_DELIVERY_MIN))
    const [deliveryCharge, setDeliveryCharge] = useState(String(DEFAULT_DELIVERY_CHARGE))
    const [facebookUrl, setFacebookUrl] = useState(DEFAULT_FACEBOOK_URL)
    const [instagramUrl, setInstagramUrl] = useState(DEFAULT_INSTAGRAM_URL)
    const [tiktokUrl, setTiktokUrl] = useState(DEFAULT_TIKTOK_URL)
    const [developerCreditInput, setDeveloperCreditInput] = useState(
      developerCredit || DEFAULT_DEVELOPER_CREDIT
    )
    const [savingDeveloperCredit, setSavingDeveloperCredit] = useState(false)
    const [savingCommerce, setSavingCommerce] = useState(false)

    const [invoiceEmail, setInvoiceEmail] = useState<InvoiceEmailSettings>(DEFAULT_INVOICE_EMAIL)
    const [savingInvoiceEmail, setSavingInvoiceEmail] = useState(false)
    const [testEmailTo, setTestEmailTo] = useState('')
    const [sendingTestEmail, setSendingTestEmail] = useState(false)

    const [maintenance, setMaintenance] = useState<MaintenanceSettings>(DEFAULT_MAINTENANCE)
    const [savingMaintenance, setSavingMaintenance] = useState(false)

    const [sms, setSms] = useState<SmsSettings>(DEFAULT_SMS_SETTINGS)
    const [loadingSms, setLoadingSms] = useState(true)
    const [savingSms, setSavingSms] = useState(false)
    const [showApiKey, setShowApiKey] = useState(false)
    const [testSmsPhone, setTestSmsPhone] = useState('')
    const [sendingTestSms, setSendingTestSms] = useState(false)

    /** Preset only fills the blanks — whatever the admin already typed wins. */
    const applySmsPreset = (preset: SmsGatewayPreset) => {
      const defaults = SMS_PRESET_DEFAULTS[preset]
      setSms((prev) => ({
        ...prev,
        preset,
        gatewayUrl: defaults.gatewayUrl ?? prev.gatewayUrl,
        httpMethod: (defaults.httpMethod as SmsHttpMethod) ?? prev.httpMethod,
        apiKeyParam: defaults.apiKeyParam ?? prev.apiKeyParam,
        phoneParam: defaults.phoneParam ?? prev.phoneParam,
        messageParam: defaults.messageParam ?? prev.messageParam,
        senderIdParam: defaults.senderIdParam ?? prev.senderIdParam,
        extraParams: defaults.extraParams ?? prev.extraParams,
      }))
    }

    const handleSaveSms = async () => {
      setSavingSms(true)
      try {
        const res = await fetch('/api/admin/sms-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(normalizeSmsSettings(sms)),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save SMS settings')
          return
        }
        setSms(normalizeSmsSettings(data))
        // Storefront needs to know immediately whether checkout now asks for a code.
        window.dispatchEvent(new CustomEvent('site-settings-updated', { detail: {} }))
        toast.success('SMS settings saved')
      } catch {
        toast.error('Could not save SMS settings')
      } finally {
        setSavingSms(false)
      }
    }

    const handleTestSms = async () => {
      const phone = testSmsPhone.trim()
      if (!phone) {
        toast.error('Enter a mobile number to send the test to')
        return
      }
      setSendingTestSms(true)
      try {
        const res = await fetch('/api/admin/sms-test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, sms: normalizeSmsSettings(sms) }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.ok) {
          toast.error(data.error || 'Test SMS failed', {
            description: data.responseText
              ? `Gateway said: ${String(data.responseText).slice(0, 160)}`
              : undefined,
          })
          return
        }
        toast.success('Test SMS sent — check the handset', {
          description: data.responseText
            ? `Gateway said: ${String(data.responseText).slice(0, 160)}`
            : undefined,
        })
      } catch {
        toast.error('Could not reach the SMS gateway')
      } finally {
        setSendingTestSms(false)
      }
    }

    const broadcastBranding = (next: {
      logoUrl?: string
      logoWidth?: number
      logoHeight?: number
      heroMediaType?: 'image' | 'video'
      heroMediaUrl?: string
      currencyCode?: string
    }) => {
      window.dispatchEvent(new CustomEvent('site-logo-updated', { detail: next }))
      window.dispatchEvent(new CustomEvent('site-settings-updated', { detail: next }))
      if (next.currencyCode) broadcastCurrency(next.currencyCode)
    }

    const syncDims = (width: number, height: number) => {
      setLogoWidth(width)
      setLogoHeight(height)
      setWidthInput(String(width))
      setHeightInput(String(height))
    }

    useEffect(() => {
      fetch('/api/settings', { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (typeof data?.logoUrl === 'string') setLogoUrl(data.logoUrl)
          const w =
            typeof data?.logoWidth === 'number'
              ? data.logoWidth
              : typeof data?.logoSize === 'number'
                ? data.logoSize
                : 36
          const h =
            typeof data?.logoHeight === 'number'
              ? data.logoHeight
              : typeof data?.logoSize === 'number'
                ? data.logoSize
                : 36
          syncDims(w, h)
          if (data?.heroMediaType === 'video' || data?.heroMediaType === 'image') {
            setHeroMediaType(data.heroMediaType)
          }
          if (typeof data?.heroMediaUrl === 'string') setHeroMediaUrl(data.heroMediaUrl)
          if (typeof data?.currencyCode === 'string' && data.currencyCode) {
            setSelectedCurrency(data.currencyCode)
          }
          if (typeof data?.whatsappEnabled === 'boolean') {
            setWhatsappEnabled(data.whatsappEnabled)
          }
          if (typeof data?.codTermsEnabled === 'boolean') {
            setCodTermsEnabled(data.codTermsEnabled)
          }
          if (typeof data?.whatsappNumber === 'string') {
            setWhatsappNumber(data.whatsappNumber || DEFAULT_WHATSAPP_NUMBER)
          }
          if (data?.whatsappIconId) {
            setWhatsappIconId(data.whatsappIconId as WhatsAppIconId)
          }
          if (typeof data?.whatsappIconUrl === 'string') {
            setWhatsappIconUrl(data.whatsappIconUrl)
          }
          if (data?.freeDeliveryMin !== undefined && data?.freeDeliveryMin !== null) {
            setFreeDeliveryMin(String(data.freeDeliveryMin))
          }
          if (data?.deliveryCharge !== undefined && data?.deliveryCharge !== null) {
            setDeliveryCharge(String(data.deliveryCharge))
          }
          if (typeof data?.facebookUrl === 'string') {
            setFacebookUrl(data.facebookUrl)
          }
          if (typeof data?.instagramUrl === 'string') {
            setInstagramUrl(data.instagramUrl)
          }
          if (typeof data?.tiktokUrl === 'string') {
            setTiktokUrl(data.tiktokUrl)
          }
          if (typeof data?.developerCredit === 'string') {
            setDeveloperCreditInput(data.developerCredit)
          }
          if (data?.invoiceEmail) {
            setInvoiceEmail(normalizeInvoiceEmailSettings(data.invoiceEmail))
          }
          if (data?.maintenance) {
            setMaintenance(normalizeMaintenanceSettings(data.maintenance))
          }
        })
        .catch(() => undefined)
        .finally(() => setLoadingLogo(false))
    }, [])

    // Gateway credentials live behind the admin-only route — the public
    // /api/settings response deliberately omits them.
    useEffect(() => {
      fetch('/api/admin/sms-settings', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data) setSms(normalizeSmsSettings(data))
        })
        .catch(() => undefined)
        .finally(() => setLoadingSms(false))
    }, [])

    const handleSaveMaintenance = async (next?: MaintenanceSettings) => {
      const payload = normalizeMaintenanceSettings(next ?? maintenance)
      setSavingMaintenance(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maintenance: payload }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save maintenance settings')
          return
        }
        const saved = normalizeMaintenanceSettings(data.maintenance)
        setMaintenance(saved)
        broadcastMaintenance(saved)
        toast.success(
          saved.enabled
            ? 'Maintenance mode is ON — storefront shows the maintenance page'
            : 'Maintenance mode is OFF — storefront is live'
        )
      } catch {
        toast.error('Could not save maintenance settings')
      } finally {
        setSavingMaintenance(false)
      }
    }

    const handleSaveInvoiceEmail = async () => {
      setSavingInvoiceEmail(true)
      try {
        const payload = normalizeInvoiceEmailSettings(invoiceEmail)
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ invoiceEmail: payload }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save email template')
          return
        }
        setInvoiceEmail(normalizeInvoiceEmailSettings(data.invoiceEmail))
        toast.success('Invoice email settings saved')
      } catch {
        toast.error('Could not save email template')
      } finally {
        setSavingInvoiceEmail(false)
      }
    }

    const handleTestInvoiceEmail = async () => {
      const to = testEmailTo.trim()
      if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
        toast.error('Enter a valid email address for the test send')
        return
      }
      setSendingTestEmail(true)
      try {
        const res = await fetch('/api/settings/invoice-email/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to,
            invoiceEmail: normalizeInvoiceEmailSettings(invoiceEmail),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Test email failed')
          return
        }
        toast.success(data.message || `Test email sent to ${to}`)
      } catch {
        toast.error('Test email failed')
      } finally {
        setSendingTestEmail(false)
      }
    }

    const handleSaveCurrency = async (code: string) => {
      setSelectedCurrency(code)
      setSavingCurrency(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currencyCode: code }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save currency')
          return
        }
        const nextCode = data.currencyCode || code
        setSelectedCurrency(nextCode)
        broadcastCurrency(nextCode)
        toast.success(`Currency updated to ${currencyLabel(CURRENCIES.find(c => c.code === nextCode) || CURRENCIES[0])}`)
      } catch {
        toast.error('Could not save currency')
      } finally {
        setSavingCurrency(false)
      }
    }

    const handleSaveCodTerms = async () => {
      setSavingCodTerms(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ codTermsEnabled }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save checkout settings')
          return
        }
        if (typeof data.codTermsEnabled === 'boolean') {
          setCodTermsEnabled(data.codTermsEnabled)
        }
        toast.success(
          codTermsEnabled
            ? 'COD terms pop-up enabled'
            : 'COD terms pop-up disabled'
        )
      } catch {
        toast.error('Could not save checkout settings')
      } finally {
        setSavingCodTerms(false)
      }
    }

    const handleSaveCommerce = async () => {
      setSavingCommerce(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            whatsappEnabled,
            whatsappNumber,
            whatsappIconId,
            whatsappIconUrl,
            freeDeliveryMin: Number(freeDeliveryMin),
            deliveryCharge: Number(deliveryCharge),
            facebookUrl,
            instagramUrl,
            tiktokUrl,
            developerCredit: developerCreditInput.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save store contact & delivery')
          return
        }
        const nextWhatsappEnabled =
          typeof data.whatsappEnabled === 'boolean'
            ? data.whatsappEnabled
            : DEFAULT_WHATSAPP_ENABLED
        const nextWhatsapp = data.whatsappNumber || DEFAULT_WHATSAPP_NUMBER
        const nextIconId = (data.whatsappIconId || DEFAULT_WHATSAPP_ICON_ID) as WhatsAppIconId
        const nextIconUrl =
          typeof data.whatsappIconUrl === 'string' ? data.whatsappIconUrl : DEFAULT_WHATSAPP_ICON_URL
        const nextFreeMin =
          typeof data.freeDeliveryMin === 'number' ? data.freeDeliveryMin : DEFAULT_FREE_DELIVERY_MIN
        const nextCharge =
          typeof data.deliveryCharge === 'number' ? data.deliveryCharge : DEFAULT_DELIVERY_CHARGE
        const nextFacebook =
          typeof data.facebookUrl === 'string' ? data.facebookUrl : DEFAULT_FACEBOOK_URL
        const nextInstagram =
          typeof data.instagramUrl === 'string' ? data.instagramUrl : DEFAULT_INSTAGRAM_URL
        const nextTiktok =
          typeof data.tiktokUrl === 'string' ? data.tiktokUrl : DEFAULT_TIKTOK_URL
        setWhatsappEnabled(nextWhatsappEnabled)
        setWhatsappNumber(nextWhatsapp)
        setWhatsappIconId(nextIconId)
        setWhatsappIconUrl(nextIconUrl)
        setFreeDeliveryMin(String(nextFreeMin))
        setDeliveryCharge(String(nextCharge))
        setFacebookUrl(nextFacebook)
        setInstagramUrl(nextInstagram)
        setTiktokUrl(nextTiktok)
        broadcastStoreSettings({
          whatsappEnabled: nextWhatsappEnabled,
          whatsappNumber: nextWhatsapp,
          whatsappIconId: nextIconId,
          whatsappIconUrl: nextIconUrl,
          freeDeliveryMin: nextFreeMin,
          deliveryCharge: nextCharge,
          facebookUrl: nextFacebook,
          instagramUrl: nextInstagram,
          tiktokUrl: nextTiktok,
          developerCredit: developerCreditInput.trim(),
        })
        toast.success('Store contact, social & delivery settings saved')
      } catch {
        toast.error('Could not save store contact & delivery')
      } finally {
        setSavingCommerce(false)
      }
    }

    const handleSaveDeveloperCredit = async () => {
      setSavingDeveloperCredit(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            developerCredit: developerCreditInput.trim(),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save developer credit')
          return
        }
        const nextCredit =
          typeof data.developerCredit === 'string'
            ? data.developerCredit
            : developerCreditInput.trim()
        setDeveloperCreditInput(nextCredit)
        broadcastStoreSettings({ developerCredit: nextCredit })
        toast.success('Developer credit updated')
      } catch {
        toast.error('Could not save developer credit')
      } finally {
        setSavingDeveloperCredit(false)
      }
    }

    const handleSelectWhatsappIcon = async (id: WhatsAppIconId) => {
      if (id === 'custom' && !whatsappIconUrl) return
      setWhatsappIconId(id)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            whatsappIconId: id,
            ...(id === 'custom' ? { whatsappIconUrl } : {}),
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not update icon')
          return
        }
        const nextId = (data.whatsappIconId || id) as WhatsAppIconId
        const nextUrl =
          typeof data.whatsappIconUrl === 'string' ? data.whatsappIconUrl : whatsappIconUrl
        setWhatsappIconId(nextId)
        setWhatsappIconUrl(nextUrl)
        broadcastStoreSettings({
          whatsappIconId: nextId,
          whatsappIconUrl: nextUrl,
        })
      } catch {
        toast.error('Could not update icon')
      }
    }

    const handleWhatsappIconSelect = async (url: string) => {
      setUploadingWhatsappIcon(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            whatsappIconId: 'custom',
            whatsappIconUrl: url,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save icon')
          return
        }
        const nextId = (data.whatsappIconId || 'custom') as WhatsAppIconId
        const nextUrl = data.whatsappIconUrl || url
        setWhatsappIconId(nextId)
        setWhatsappIconUrl(nextUrl)
        broadcastStoreSettings({
          whatsappIconId: nextId,
          whatsappIconUrl: nextUrl,
        })
        toast.success('Custom WhatsApp icon saved')
      } catch {
        toast.error('Could not save icon')
      } finally {
        setUploadingWhatsappIcon(false)
      }
    }

    const handleResetWhatsappIcon = async () => {
      setUploadingWhatsappIcon(true)
      try {
        const res = await fetch('/api/settings/whatsapp-icon', { method: 'DELETE' })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not reset icon')
          return
        }
        setWhatsappIconId(DEFAULT_WHATSAPP_ICON_ID)
        setWhatsappIconUrl(DEFAULT_WHATSAPP_ICON_URL)
        broadcastStoreSettings({
          whatsappIconId: DEFAULT_WHATSAPP_ICON_ID,
          whatsappIconUrl: DEFAULT_WHATSAPP_ICON_URL,
        })
        toast.success('WhatsApp icon reset to classic')
      } catch {
        toast.error('Could not reset icon')
      } finally {
        setUploadingWhatsappIcon(false)
      }
    }

    const handleLogoSelect = async (url: string) => {
      setUploading(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logoUrl: url }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save logo')
          return
        }
        setLogoUrl(data.logoUrl || url)
        if (typeof data.logoWidth === 'number' && typeof data.logoHeight === 'number') {
          syncDims(data.logoWidth, data.logoHeight)
        }
        broadcastBranding({
          logoUrl: data.logoUrl || url,
          logoWidth: data.logoWidth ?? logoWidth,
          logoHeight: data.logoHeight ?? logoHeight,
        })
        toast.success('Logo updated — browser tab icon refreshed')
      } catch {
        toast.error('Could not save logo')
      } finally {
        setUploading(false)
      }
    }

    const handleReset = async () => {
      setUploading(true)
      try {
        const res = await fetch('/api/settings/logo', { method: 'DELETE' })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Reset failed')
          return
        }
        setLogoUrl(data.logoUrl)
        if (typeof data.logoWidth === 'number' && typeof data.logoHeight === 'number') {
          syncDims(data.logoWidth, data.logoHeight)
        }
        broadcastBranding({
          logoUrl: data.logoUrl,
          logoWidth: data.logoWidth ?? logoWidth,
          logoHeight: data.logoHeight ?? logoHeight,
        })
        toast.success('Logo cleared')
      } catch {
        toast.error('Clear failed')
      } finally {
        setUploading(false)
      }
    }

    const parseDim = (value: string, fallback: number) => {
      const parsed = Number(value.trim())
      if (!Number.isFinite(parsed) || value.trim() === '') return null
      return Math.min(200, Math.max(16, Math.round(parsed)))
    }

    const handleSaveSize = async () => {
      const nextWidth = parseDim(widthInput, logoWidth)
      const nextHeight = parseDim(heightInput, logoHeight)

      if (nextWidth === null || nextHeight === null) {
        toast.error('Enter valid width and height (16–200)')
        setWidthInput(String(logoWidth))
        setHeightInput(String(logoHeight))
        return
      }

      setSavingSize(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logoWidth: nextWidth,
            logoHeight: nextHeight,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Failed to save size')
          return
        }
        syncDims(data.logoWidth, data.logoHeight)
        broadcastBranding({
          logoUrl: data.logoUrl,
          logoWidth: data.logoWidth,
          logoHeight: data.logoHeight,
        })
        toast.success(`Logo size saved (${data.logoWidth}×${data.logoHeight}px)`)
      } catch {
        toast.error('Failed to save size')
      } finally {
        setSavingSize(false)
      }
    }

    const handleHeroSelect = async (url: string, item?: MediaItem) => {
      const nextType = item?.kind === 'video' ? 'video' : 'image'
      setUploadingHero(true)
      try {
        const res = await fetch('/api/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            heroMediaUrl: url,
            heroMediaType: nextType,
          }),
        })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Could not save hero media')
          return
        }
        const type =
          data.heroMediaType === 'video' || data.heroMediaType === 'image'
            ? data.heroMediaType
            : nextType
        const mediaUrl = typeof data.heroMediaUrl === 'string' ? data.heroMediaUrl : url
        setHeroMediaType(type)
        setHeroMediaUrl(mediaUrl)
        broadcastBranding({
          heroMediaType: type,
          heroMediaUrl: mediaUrl,
        })
        toast.success(`Hero ${type} saved`)
      } catch {
        toast.error('Could not save hero media')
      } finally {
        setUploadingHero(false)
      }
    }

    const handleHeroReset = async () => {
      setUploadingHero(true)
      try {
        const res = await fetch('/api/settings/hero', { method: 'DELETE' })
        const data = await res.json()
        if (!res.ok) {
          toast.error(data.error || 'Reset failed')
          return
        }
        setHeroMediaType(data.heroMediaType)
        setHeroMediaUrl(data.heroMediaUrl)
        broadcastBranding({
          heroMediaType: data.heroMediaType,
          heroMediaUrl: data.heroMediaUrl,
        })
        toast.success('Hero media cleared')
      } catch {
        toast.error('Clear failed')
      } finally {
        setUploadingHero(false)
      }
    }

    const displayLogo = logoUrl
    const displayHero = heroMediaUrl

    return (
      <div className="space-y-6 max-w-3xl">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Settings</h2>
          <p className="text-slate-500 text-sm mt-1">
            Manage maintenance mode, currency, invoice emails, WhatsApp, delivery, and branding
          </p>
        </div>

        <Card
          className={`rounded-xl border-slate-200 ${maintenance.enabled ? 'border-amber-300 bg-amber-50/40' : ''
            }`}
        >
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Construction className="h-5 w-5 text-amber-600" />
              Maintenance mode
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {maintenance.enabled ? 'Storefront is offline' : 'Storefront is live'}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  When on, visitors see the maintenance template. Staff can still sign in at{' '}
                  <span className="font-medium">/login</span>, then open{' '}
                  <span className="font-medium">/admin</span>.
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <Switch
                  checked={maintenance.enabled}
                  disabled={savingMaintenance}
                  onCheckedChange={(v) => {
                    const next = { ...maintenance, enabled: v }
                    setMaintenance(next)
                    void handleSaveMaintenance(next)
                  }}
                />
                <span
                  className={`text-sm font-semibold ${maintenance.enabled ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                >
                  {maintenance.enabled ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maint-title">Headline</Label>
              <Input
                id="maint-title"
                value={maintenance.title}
                onChange={(e) =>
                  setMaintenance((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="We'll be back soon"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="maint-message">Message</Label>
              <Textarea
                id="maint-message"
                rows={4}
                value={maintenance.message}
                onChange={(e) =>
                  setMaintenance((prev) => ({ ...prev, message: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="maint-eta">Expected return (optional)</Label>
              <Input
                id="maint-eta"
                value={maintenance.eta}
                onChange={(e) =>
                  setMaintenance((prev) => ({ ...prev, eta: e.target.value }))
                }
                placeholder="e.g. Tomorrow 10:00 AM"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => void handleSaveMaintenance()}
                disabled={savingMaintenance}
                className="bg-slate-900 hover:bg-slate-800 text-white"
              >
                {savingMaintenance ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save message
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={savingMaintenance}
                onClick={() =>
                  setMaintenance((prev) => ({
                    ...DEFAULT_MAINTENANCE,
                    enabled: prev.enabled,
                  }))
                }
              >
                Reset copy
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <DollarSign className="h-5 w-5 text-amber-600" />
              Store currency
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-500">
              Prices across the website, cart, checkout, invoices, and admin panels use this
              currency symbol.
            </p>
            <div className="space-y-2 max-w-md">
              <Label htmlFor="currency-select">Currency</Label>
              <Select
                value={selectedCurrency}
                onValueChange={(v) => void handleSaveCurrency(v)}
                disabled={savingCurrency}
              >
                <SelectTrigger id="currency-select" className="w-full">
                  <SelectValue placeholder="Select currency" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {CURRENCIES.map((c) => (
                    <SelectItem key={c.code} value={c.code}>
                      {currencyLabel(c)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700 flex items-center gap-3">
              <span className="text-2xl font-semibold tabular-nums">
                {formatCurrencyAmount(1250, selectedCurrency)}
              </span>
              <span className="text-slate-500">Preview · 1,250 displayed as store price</span>
              {savingCurrency && <Loader2 className="h-4 w-4 animate-spin text-slate-400 ml-auto" />}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Mail className="h-5 w-5 text-sky-600" />
              Order invoice emails
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-slate-500">
              Choose a layout, edit the copy, then save. Orders always complete even if email fails.
              Placeholders: {'{{orderId}}'}, {'{{customerName}}'}, {'{{total}}'},{' '}
              {'{{currencySymbol}}'}
            </p>

            <div className="space-y-2">
              <Label>Email template</Label>
              <Select
                value={invoiceEmail.templateId}
                onValueChange={(v) =>
                  setInvoiceEmail((prev) => ({
                    ...prev,
                    templateId: v as InvoiceEmailTemplateId,
                  }))
                }
              >
                <SelectTrigger className="w-full max-w-md">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INVOICE_EMAIL_TEMPLATES.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-slate-500">
                {
                  INVOICE_EMAIL_TEMPLATES.find((t) => t.id === invoiceEmail.templateId)
                    ?.description
                }
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-email-subject">Subject</Label>
              <Input
                id="invoice-email-subject"
                value={invoiceEmail.subject}
                onChange={(e) =>
                  setInvoiceEmail((prev) => ({ ...prev, subject: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-email-greeting">Greeting</Label>
              <Input
                id="invoice-email-greeting"
                value={invoiceEmail.greeting}
                onChange={(e) =>
                  setInvoiceEmail((prev) => ({ ...prev, greeting: e.target.value }))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-email-body">Body</Label>
              <Textarea
                id="invoice-email-body"
                rows={6}
                value={invoiceEmail.body}
                onChange={(e) =>
                  setInvoiceEmail((prev) => ({ ...prev, body: e.target.value }))
                }
                className="font-mono text-sm"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="invoice-email-footer">Footer</Label>
              <Input
                id="invoice-email-footer"
                value={invoiceEmail.footerText}
                onChange={(e) =>
                  setInvoiceEmail((prev) => ({ ...prev, footerText: e.target.value }))
                }
              />
            </div>

            <div className="flex items-center gap-3">
              <Switch
                checked={invoiceEmail.attachPdf}
                onCheckedChange={(v) =>
                  setInvoiceEmail((prev) => ({ ...prev, attachPdf: v }))
                }
              />
              <Label>Attach invoice PDF</Label>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                onClick={() => void handleSaveInvoiceEmail()}
                disabled={savingInvoiceEmail}
                className="bg-slate-900 hover:bg-slate-800 text-white"
              >
                {savingInvoiceEmail ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Save email settings
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInvoiceEmail(DEFAULT_INVOICE_EMAIL)}
                disabled={savingInvoiceEmail || sendingTestEmail}
              >
                Reset to defaults
              </Button>
            </div>

            <Separator />

            <div className="space-y-3">
              <Label htmlFor="invoice-test-to">Send test email</Label>
              <p className="text-xs text-slate-500">
                Uses the form above (even if not saved yet) and a sample order. Requires SMTP
                credentials in the server environment.
              </p>
              <div className="flex flex-col sm:flex-row gap-2 max-w-xl">
                <Input
                  id="invoice-test-to"
                  type="email"
                  placeholder="you@example.com"
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  disabled={sendingTestEmail}
                  onClick={() => void handleTestInvoiceEmail()}
                >
                  {sendingTestEmail ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4 mr-2" />
                  )}
                  Send test
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Checkout
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="space-y-1">
                <Label htmlFor="cod-terms-enabled" className="text-sm font-medium text-slate-800">
                  COD terms confirmation pop-up
                </Label>
                <p className="text-xs text-slate-500">
                  {codTermsEnabled
                    ? 'Customers must tick the Bangla return-policy agreement before a Cash on Delivery order is placed.'
                    : 'Off — Cash on Delivery orders are placed straight away, with no agreement step.'}
                </p>
              </div>
              <Switch
                id="cod-terms-enabled"
                checked={codTermsEnabled}
                onCheckedChange={setCodTermsEnabled}
              />
            </div>

            {codTermsEnabled && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                  Shown to the customer
                </p>
                <p className="text-sm leading-relaxed text-amber-950">
                  {COD_TERMS_MESSAGE}
                </p>
                <p className="text-sm font-medium leading-relaxed text-amber-950">
                  ☑ {COD_TERMS_CONSENT}
                </p>
              </div>
            )}

            <Button
              onClick={() => void handleSaveCodTerms()}
              disabled={savingCodTerms}
              className="bg-slate-900 hover:bg-slate-800 text-white rounded-lg"
            >
              {savingCodTerms ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save checkout settings
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              WhatsApp
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="space-y-1">
                <Label htmlFor="whatsapp-enabled" className="text-sm font-medium text-slate-800">
                  Show WhatsApp chat button
                </Label>
                <p className="text-xs text-slate-500">
                  {whatsappEnabled
                    ? 'Visible to customers on every storefront page.'
                    : 'Hidden from the storefront. Your number and icon stay saved.'}
                </p>
              </div>
              <Switch
                id="whatsapp-enabled"
                checked={whatsappEnabled}
                onCheckedChange={setWhatsappEnabled}
              />
            </div>

            <p className="text-sm text-slate-500">
              Number for the sticky chat button (bottom-right on the storefront). Use country code
              without + (e.g. 8801335107218).
            </p>
            <div className="space-y-2 max-w-md">
              <Label htmlFor="whatsapp-number">WhatsApp number</Label>
              <Input
                id="whatsapp-number"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="8801335107218"
                inputMode="tel"
              />
            </div>

            <div className="space-y-3">
              <Label>Chat button icon</Label>
              <p className="text-xs text-slate-500">
                Pick a style, or choose an image from the media library (PNG/JPG/WEBP/SVG · square recommended).
              </p>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {WHATSAPP_ICON_PRESETS.map((preset) => {
                  const selected = whatsappIconId === preset.id
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => void handleSelectWhatsappIcon(preset.id)}
                      className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${selected
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                        }`}
                    >
                      <WhatsAppIconButton iconId={preset.id} size="sm" />
                      <span className="text-xs font-medium text-slate-700">{preset.label}</span>
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (whatsappIconUrl) void handleSelectWhatsappIcon('custom')
                  }}
                  disabled={!whatsappIconUrl}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition ${whatsappIconId === 'custom'
                    ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-200'
                    : 'border-slate-200 hover:border-slate-300 bg-white disabled:opacity-50'
                    }`}
                >
                  {whatsappIconUrl ? (
                    <WhatsAppIconButton iconId="custom" iconUrl={whatsappIconUrl} size="sm" />
                  ) : (
                    <span className="flex h-10 w-10 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-400">
                      <Upload className="h-4 w-4" />
                    </span>
                  )}
                  <span className="text-xs font-medium text-slate-700">Custom</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <MediaPickerButton
                  label="Select / Upload icon"
                  title="WhatsApp chat icon"
                  folder="branding"
                  accept="image"
                  currentUrl={whatsappIconId === 'custom' ? whatsappIconUrl : ''}
                  loading={uploadingWhatsappIcon}
                  variant="outline"
                  onSelect={(url) => void handleWhatsappIconSelect(url)}
                />
                {whatsappIconUrl ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleResetWhatsappIcon()}
                    disabled={uploadingWhatsappIcon}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                    Reset custom
                  </Button>
                ) : null}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Truck className="h-5 w-5 text-amber-600" />
              Delivery
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-500">
              Free delivery kicks in when the cart subtotal reaches the minimum. Below that,
              the delivery charge is applied at cart and checkout.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="free-delivery-min">Free delivery from</Label>
                <Input
                  id="free-delivery-min"
                  type="number"
                  min={0}
                  step="1"
                  value={freeDeliveryMin}
                  onChange={(e) => setFreeDeliveryMin(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="delivery-charge">Delivery charge</Label>
                <Input
                  id="delivery-charge"
                  type="number"
                  min={0}
                  step="1"
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(e.target.value)}
                />
              </div>
            </div>
            <Button
              onClick={() => void handleSaveCommerce()}
              disabled={savingCommerce}
              className="bg-slate-900 hover:bg-slate-800 text-white"
            >
              {savingCommerce ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save WhatsApp, social & delivery
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Share2 className="h-5 w-5 text-sky-600" />
              Social links
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-500">
              These URLs power the Facebook, Instagram, and TikTok icons in the storefront footer.
              Leave a field empty to hide that icon.
            </p>
            <div className="space-y-3 max-w-xl">
              <div className="space-y-2">
                <Label htmlFor="facebook-url">Facebook</Label>
                <Input
                  id="facebook-url"
                  type="url"
                  value={facebookUrl}
                  onChange={(e) => setFacebookUrl(e.target.value)}
                  placeholder="https://www.facebook.com/GBBFashion"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="instagram-url">Instagram</Label>
                <Input
                  id="instagram-url"
                  type="url"
                  value={instagramUrl}
                  onChange={(e) => setInstagramUrl(e.target.value)}
                  placeholder="https://www.instagram.com/yourpage"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tiktok-url">TikTok</Label>
                <Input
                  id="tiktok-url"
                  type="url"
                  value={tiktokUrl}
                  onChange={(e) => setTiktokUrl(e.target.value)}
                  placeholder="https://www.tiktok.com/@yourpage"
                />
              </div>
            </div>
            <Button
              onClick={() => void handleSaveCommerce()}
              disabled={savingCommerce}
              className="bg-slate-900 hover:bg-slate-800 text-white"
            >
              {savingCommerce ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save social links
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Code className="h-5 w-5 text-indigo-600" />
              Footer Developer Credit
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-slate-500">
              Customize the &ldquo;Developed by&rdquo; credit shown at the bottom of both the storefront and admin panel.
            </p>
            <div className="space-y-2 max-w-xl">
              <Label htmlFor="developer-credit">Developed by</Label>
              <Input
                id="developer-credit"
                value={developerCreditInput}
                onChange={(e) => setDeveloperCreditInput(e.target.value)}
                placeholder="Ahanaf Adud & Rakibul Hassan"
              />
              <p className="text-xs text-slate-400">
                Preview: Developed by:{' '}
                <span className="font-medium text-slate-600">
                  {developerCreditInput.trim().replace(/^developed by:?\s*/i, '') || '...'}
                </span>
              </p>
            </div>
            <Button
              onClick={() => void handleSaveDeveloperCredit()}
              disabled={savingDeveloperCredit}
              className="bg-slate-900 hover:bg-slate-800 text-white"
            >
              {savingDeveloperCredit ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save developer credit
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-amber-600" />
              Site Logo & Browser Tab Icon
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Recommended logo size</p>
              <p>512 × 512 px (square) · PNG with transparent background preferred</p>
              <p>Formats: PNG, JPG, WEBP, SVG · Max 2MB · Also used as the browser tab favicon</p>
            </div>

            <div className="flex flex-col sm:flex-row items-start gap-6">
              <div
                className="relative rounded-xl border border-slate-200 bg-white overflow-hidden shrink-0"
                style={{ width: Math.max(logoWidth, 64), height: Math.max(logoHeight, 64) }}
              >
                {loadingLogo ? (
                  <div className="h-full w-full flex items-center justify-center">
                    <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                  </div>
                ) : displayLogo ? (
                  <img
                    src={displayLogo}
                    alt="Site logo preview"
                    className="absolute inset-0 h-full w-full object-contain object-center p-1"
                  />
                ) : (
                  <div className="h-full w-full flex items-center justify-center text-[10px] text-slate-400 px-2 text-center">
                    No logo
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-4 w-full">
                <div className="space-y-2">
                  <Label>Logo</Label>
                  <p className="text-xs text-slate-500">
                    Pick from the media library or upload a new image (PNG/JPG/WEBP/SVG).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <MediaPickerButton
                    label="Select / Upload logo"
                    title="Site logo"
                    folder="branding"
                    accept="image"
                    currentUrl={logoUrl}
                    loading={uploading}
                    className="bg-slate-900 hover:bg-slate-800 text-white"
                    onSelect={(url) => void handleLogoSelect(url)}
                  />
                  <Button
                    variant="outline"
                    onClick={handleReset}
                    disabled={uploading || !logoUrl}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Clear Logo
                  </Button>
                </div>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <Label>Logo size (px)</Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="logo-width" className="text-slate-600 font-normal">
                    Width
                  </Label>
                  <Input
                    id="logo-width"
                    type="text"
                    inputMode="numeric"
                    value={widthInput}
                    onChange={(e) => setWidthInput(e.target.value.replace(/[^\d]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSaveSize()
                      }
                    }}
                    placeholder="e.g. 48"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="logo-height" className="text-slate-600 font-normal">
                    Height
                  </Label>
                  <Input
                    id="logo-height"
                    type="text"
                    inputMode="numeric"
                    value={heightInput}
                    onChange={(e) => setHeightInput(e.target.value.replace(/[^\d]/g, ''))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSaveSize()
                      }
                    }}
                    placeholder="e.g. 48"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Enter width and height from 16 to 200, then click Save.
              </p>
              <Button
                onClick={handleSaveSize}
                disabled={savingSize || widthInput.trim() === '' || heightInput.trim() === ''}
                className="bg-slate-900 hover:bg-slate-800 text-white w-full sm:w-auto"
              >
                {savingSize ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                Save Logo Size
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-xl border-slate-200">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Video className="h-5 w-5 text-amber-600" />
              Homepage Hero (Image or Video)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-950 space-y-1">
              <p className="font-semibold">Recommended sizes</p>
              <p>
                <span className="font-medium">Image:</span> 1920 × 1080 px (16:9) · JPG/PNG/WEBP · Max 5MB
              </p>
              <p>
                <span className="font-medium">Video:</span> 1920 × 1080 px (16:9) · MP4/WEBM · No size limit · Plays automatically on loop
              </p>
              <p>Hero area is wide and tall — landscape media looks best.</p>
            </div>

            <div className="relative w-full aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-900">
              {displayHero ? (
                heroMediaType === 'video' ? (
                  <video
                    key={displayHero}
                    src={displayHero}
                    className="absolute inset-0 h-full w-full object-cover"
                    autoPlay
                    muted
                    loop
                    playsInline
                    preload="auto"
                  />
                ) : (
                  <img
                    key={displayHero}
                    src={displayHero}
                    alt="Hero preview"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                )
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-white/50">
                  No hero media
                </div>
              )}
              <div className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white">
                Current: {displayHero ? heroMediaType : 'empty'}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <MediaPickerButton
                label="Select / Upload hero"
                title="Homepage hero (image or video)"
                folder="branding"
                accept="media"
                currentUrl={heroMediaUrl}
                loading={uploadingHero}
                className="bg-slate-900 hover:bg-slate-800 text-white"
                onSelect={(url, item) => void handleHeroSelect(url, item)}
              />
              <Button
                variant="outline"
                onClick={handleHeroReset}
                disabled={uploadingHero || !heroMediaUrl}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Clear Hero
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card
          className={`rounded-xl border-slate-200 ${sms.enabled && sms.enforceOnCheckout
            ? 'border-emerald-300 bg-emerald-50/30'
            : ''
            }`}
        >
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-emerald-600" />
              SMS phone verification
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-slate-500">
              When enabled, a customer must enter a one-time code sent to their mobile
              before an order is really placed. Until then nothing is charged, no stock is
              reserved, and the attempt is recorded in Orders as{' '}
              <span className="font-medium text-slate-700">Not verified</span>.
            </p>

            {!loadingSms &&
            sms.enabled &&
            sms.enforceOnCheckout &&
            (!sms.gatewayUrl.trim() || !sms.apiKey.trim()) ? (
              <div className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-900">
                <p className="font-semibold">
                  Verification is ON, but the gateway is not configured.
                </p>
                <p className="mt-1 leading-relaxed">
                  Checkout will refuse new orders (rather than silently skip the code)
                  until both the gateway URL and API key are filled in below. Add them,
                  save, then use <span className="font-medium">Send a test SMS</span> to
                  confirm before going live.
                </p>
              </div>
            ) : null}

            {loadingSms ? (
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading gateway settings…
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">Enable SMS gateway</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Master switch. Nothing is ever sent while this is off.
                      </p>
                    </div>
                    <Switch
                      checked={sms.enabled}
                      onCheckedChange={(checked) =>
                        setSms((prev) => ({ ...prev, enabled: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Require OTP before checkout confirms
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Off means SMS stays available but checkout is untouched.
                      </p>
                    </div>
                    <Switch
                      checked={sms.enforceOnCheckout}
                      onCheckedChange={(checked) =>
                        setSms((prev) => ({ ...prev, enforceOnCheckout: checked }))
                      }
                    />
                  </div>

                  <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 bg-white p-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        If the gateway fails, still take the order
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        On: a provider outage never blocks a sale — the order is saved and
                        flagged unverified for you to check. Off: checkout is refused.
                        Customers who simply type the wrong code are always blocked either way.
                      </p>
                    </div>
                    <Switch
                      checked={sms.failOpen}
                      onCheckedChange={(checked) =>
                        setSms((prev) => ({ ...prev, failOpen: checked }))
                      }
                    />
                  </div>
                </div>

                <Separator />

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="sms-preset">Gateway</Label>
                    <Select
                      value={sms.preset}
                      onValueChange={(v) => applySmsPreset(v as SmsGatewayPreset)}
                    >
                      <SelectTrigger id="sms-preset">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(SMS_PRESET_DEFAULTS) as SmsGatewayPreset[]).map(
                          (key) => (
                            <SelectItem key={key} value={key}>
                              {SMS_PRESET_DEFAULTS[key].label}
                            </SelectItem>
                          )
                        )}
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-slate-400">
                      Picking one fills the field names below. Adjust anything your provider
                      documents differently.
                    </p>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sms-method">HTTP method</Label>
                    <Select
                      value={sms.httpMethod}
                      onValueChange={(v) =>
                        setSms((prev) => ({ ...prev, httpMethod: v as SmsHttpMethod }))
                      }
                    >
                      <SelectTrigger id="sms-method">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="GET">GET (query string)</SelectItem>
                        <SelectItem value="POST_JSON">POST (JSON body)</SelectItem>
                        <SelectItem value="POST_FORM">POST (form encoded)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="sms-url">Gateway URL</Label>
                    <Input
                      id="sms-url"
                      value={sms.gatewayUrl}
                      onChange={(e) =>
                        setSms((prev) => ({ ...prev, gatewayUrl: e.target.value }))
                      }
                      placeholder="https://provider.example/api/sendsms"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sms-key">API key / token</Label>
                    <div className="relative">
                      <Input
                        id="sms-key"
                        type={showApiKey ? 'text' : 'password'}
                        value={sms.apiKey}
                        onChange={(e) =>
                          setSms((prev) => ({ ...prev, apiKey: e.target.value }))
                        }
                        className="pr-10"
                        placeholder="Paste the key from your provider panel"
                        autoComplete="off"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                      >
                        {showApiKey ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sms-sender">Sender ID / mask</Label>
                    <Input
                      id="sms-sender"
                      value={sms.senderId}
                      onChange={(e) =>
                        setSms((prev) => ({ ...prev, senderId: e.target.value }))
                      }
                      placeholder="Leave blank if your provider assigns one"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="sms-phone-format">Mobile number format</Label>
                    <Select
                      value={sms.phoneFormat}
                      onValueChange={(v) =>
                        setSms((prev) => ({
                          ...prev,
                          phoneFormat: v as SmsPhoneFormat,
                        }))
                      }
                    >
                      <SelectTrigger id="sms-phone-format">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="international">8801XXXXXXXXX</SelectItem>
                        <SelectItem value="local">01XXXXXXXXX</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-xs text-slate-400">
                      How the number is sent <em>to your provider</em>. If the test
                      message never arrives, try the other format — this is the most
                      common mismatch.
                    </p>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Field names your provider expects
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Every gateway names these differently — this is what makes the panel
                      work with any provider without a code change.
                    </p>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="sms-param-key" className="text-xs">
                        API key field
                      </Label>
                      <Input
                        id="sms-param-key"
                        value={sms.apiKeyParam}
                        onChange={(e) =>
                          setSms((prev) => ({ ...prev, apiKeyParam: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sms-param-phone" className="text-xs">
                        Mobile field
                      </Label>
                      <Input
                        id="sms-param-phone"
                        value={sms.phoneParam}
                        onChange={(e) =>
                          setSms((prev) => ({ ...prev, phoneParam: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sms-param-message" className="text-xs">
                        Message field
                      </Label>
                      <Input
                        id="sms-param-message"
                        value={sms.messageParam}
                        onChange={(e) =>
                          setSms((prev) => ({ ...prev, messageParam: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="sms-param-sender" className="text-xs">
                        Sender field
                      </Label>
                      <Input
                        id="sms-param-sender"
                        value={sms.senderIdParam}
                        onChange={(e) =>
                          setSms((prev) => ({ ...prev, senderIdParam: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sms-extra" className="text-xs">
                      Extra parameters
                    </Label>
                    <Input
                      id="sms-extra"
                      value={sms.extraParams}
                      onChange={(e) =>
                        setSms((prev) => ({ ...prev, extraParams: e.target.value }))
                      }
                      placeholder="type=text&encoding=unicode"
                    />
                    <p className="text-xs text-slate-400">
                      Sent as-is on every request. One <code>key=value</code> per line, or
                      separated by <code>&amp;</code>.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="sms-otp-expiry">Code validity (minutes)</Label>
                    <Input
                      id="sms-otp-expiry"
                      type="number"
                      inputMode="numeric"
                      min={OTP_EXPIRY_MIN_MINUTES}
                      max={OTP_EXPIRY_MAX_MINUTES}
                      value={sms.otpExpiryMinutes}
                      onChange={(e) =>
                        setSms((prev) => ({
                          ...prev,
                          otpExpiryMinutes: Number(e.target.value),
                        }))
                      }
                      onBlur={(e) =>
                        setSms((prev) => ({
                          ...prev,
                          otpExpiryMinutes: clampOtpExpiryMinutes(e.target.value),
                        }))
                      }
                      className="sm:max-w-[160px]"
                    />
                    <p className="text-xs text-slate-400">
                      How long a code stays valid after it is sent,{' '}
                      {OTP_EXPIRY_MIN_MINUTES}–{OTP_EXPIRY_MAX_MINUTES} minutes. Uses{' '}
                      <code>{'{minutes}'}</code> in the template below.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sms-template">Message template</Label>
                  <Textarea
                    id="sms-template"
                    rows={3}
                    value={sms.messageTemplate}
                    onChange={(e) =>
                      setSms((prev) => ({ ...prev, messageTemplate: e.target.value }))
                    }
                  />
                  <p className="text-xs text-slate-400">
                    <code>{'{otp}'}</code> is replaced with the code and{' '}
                    <code>{'{minutes}'}</code> with the validity set above. Codes expire
                    after {clampOtpExpiryMinutes(sms.otpExpiryMinutes)} minutes; 5 wrong
                    tries lock the attempt.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    onClick={() => void handleSaveSms()}
                    disabled={savingSms}
                    className="bg-slate-900 hover:bg-slate-800 text-white"
                  >
                    {savingSms ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    Save SMS settings
                  </Button>
                  <span
                    className={`text-xs ${sms.enabled &&
                      sms.enforceOnCheckout &&
                      (!sms.gatewayUrl.trim() || !sms.apiKey.trim())
                      ? 'font-medium text-rose-600'
                      : 'text-slate-500'
                      }`}
                  >
                    {sms.enabled && sms.enforceOnCheckout
                      ? !sms.gatewayUrl.trim() || !sms.apiKey.trim()
                        ? 'Enforced, but orders are being refused until the gateway is configured.'
                        : 'Checkout currently requires a verified code.'
                      : 'Checkout currently completes without a code.'}
                  </span>
                </div>

                <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-4 space-y-3">
                  <div>
                    <p className="text-sm font-medium text-sky-950">Send a test message</p>
                    <p className="text-xs text-sky-800 mt-0.5">
                      Uses the values above without saving them first, and shows exactly what
                      your provider replied — the fastest way to spot a wrong key or field name.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <Input
                      value={testSmsPhone}
                      onChange={(e) => setTestSmsPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      inputMode="tel"
                      className="sm:max-w-xs"
                    />
                    <Button
                      variant="outline"
                      onClick={() => void handleTestSms()}
                      disabled={sendingTestSms}
                    >
                      {sendingTestSms ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4 mr-2" />
                      )}
                      Send test SMS
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }
}
