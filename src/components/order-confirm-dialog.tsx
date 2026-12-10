'use client'

import { useCallback, useEffect, useMemo, useState, type FocusEvent, type MouseEvent } from 'react'
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Save,
  Tag,
  Trash2,
  Truck,
  User,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { InvoiceOrder } from '@/components/order-invoice'
import { ProductCombobox } from '@/components/product-combobox'
import {
  orderItemBaseName,
  parseOrderItemFields,
  resolveOrderItemArticleNumber,
} from '@/lib/order-items'
import {
  parseGalleryImages,
  type ProductColorVariant,
} from '@/lib/product-colors'
import {
  paymentBalance,
  paymentMethodLabel,
  paymentStatusLabel,
} from '@/lib/payment'
import {
  lineDiscount,
  orderTotals,
  resolveDiscountInput,
} from '@/lib/order-money'
import { toast } from 'sonner'

type ProductVariantSource = {
  id: string
  name?: string
  price?: number
  image?: string
  category?: string
  stock?: number
  galleryImages: string | null
}

type AddItemDraft = {
  productId: string
  color: string
  size: string
  quantity: string
  price: string
  discount: string
  discountMode: DiscountMode
}

const EMPTY_ADD_DRAFT: AddItemDraft = {
  productId: '',
  color: '',
  size: '',
  quantity: '1',
  price: '',
  discount: '',
  discountMode: 'amount',
}

type DiscountMode = 'amount' | 'percent'

type ItemDraft = {
  productId: string
  color: string
  size: string
  quantity: string
  price: string
  /** Raw entry; interpreted per discountMode and resolved to money on save. */
  discount: string
  discountMode: DiscountMode
}

/**
 * The colour variant whose sizes should be offered.
 *
 * Falls back to the sole variant when a product has exactly one colour, so
 * single-colour products still expose their sizes before a colour is picked.
 */
function variantForColor(
  variants: ProductColorVariant[],
  color: string,
): ProductColorVariant | undefined {
  const key = color.trim().toLowerCase()
  if (key) {
    const exact = variants.find((v) => v.name.trim().toLowerCase() === key)
    if (exact) return exact
  }
  return variants.length === 1 ? variants[0] : undefined
}

function sizeLabelsForColor(variants: ProductColorVariant[], color: string): string[] {
  return (variantForColor(variants, color)?.sizes || []).map((s) => s.label)
}

/** True when any colour of this product defines sizes. */
function productDefinesSizes(variants: ProductColorVariant[]): boolean {
  return variants.some((v) => (v.sizes?.length ?? 0) > 0)
}

/** Colour to preselect when a product is chosen — only when it is unambiguous. */
function defaultColorForProduct(variants: ProductColorVariant[]): string {
  return variants.length === 1 ? variants[0].name : ''
}

function formatAddress(order: InvoiceOrder) {
  const parts = [
    order.shippingAddress,
    [order.city, order.state].filter(Boolean).join(', '),
    order.zipCode,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : '—'
}

function formatMoney(amount: number, symbol = '৳') {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

function draftFromItem(item: InvoiceOrder['items'][number]): ItemDraft {
  const parsed = parseOrderItemFields(item)
  return {
    productId: item.productId ?? '',
    color: parsed.color,
    size: parsed.size,
    quantity: String(parsed.quantity),
    price: String(Math.round(parsed.price)),
    discount: item.discount ? String(Math.round(item.discount)) : '',
    discountMode: 'amount',
  }
}

function draftsEqual(a: ItemDraft, b: ItemDraft) {
  return (
    a.productId === b.productId &&
    a.discount === b.discount &&
    a.discountMode === b.discountMode &&
    a.color === b.color &&
    a.size === b.size &&
    a.quantity === b.quantity &&
    a.price === b.price
  )
}

function sanitizeIntegerInput(raw: string): string {
  if (raw === '') return ''
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  return String(parseInt(digits, 10))
}

function parseIntegerField(value: string, fallback = 0): number {
  const parsed = parseInt(value, 10)
  return Number.isFinite(parsed) ? parsed : fallback
}

function focusNumericInputEnd(e: FocusEvent<HTMLInputElement> | MouseEvent<HTMLInputElement>) {
  const el = e.currentTarget
  // number inputs throw if setSelectionRange is used
  if (el.type === 'number') return
  requestAnimationFrame(() => {
    try {
      const len = el.value.length
      el.setSelectionRange(len, len)
    } catch {
      // ignore unsupported selection types
    }
  })
}

interface OrderConfirmDialogProps {
  open: boolean
  /** In page mode this is the "go back" signal — the parent handles navigation. */
  onOpenChange: (open: boolean) => void
  order: InvoiceOrder | null
  products?: ProductVariantSource[]
  currencySymbol?: string
  confirming?: boolean
  onConfirm: () => void
  onOrderUpdated?: (order: InvoiceOrder) => void
  onCancelOrder?: (orderId: string) => Promise<void> | void
  /**
   * 'dialog' renders inside a Radix modal; 'page' renders the same body as a
   * plain full-width card for the admin's order-confirm page. Radix's Title and
   * Description need dialog context, so page mode swaps them for headings.
   */
  variant?: 'dialog' | 'page'
}

export function OrderConfirmDialog({
  open,
  onOpenChange,
  order,
  products = [],
  currencySymbol = '৳',
  confirming = false,
  onConfirm,
  onOrderUpdated,
  onCancelOrder,
  variant = 'dialog',
}: OrderConfirmDialogProps) {
  const isPage = variant === 'page'
  const [localOrder, setLocalOrder] = useState<InvoiceOrder | null>(order)
  const [editingRows, setEditingRows] = useState<Record<string, boolean>>({})
  const [drafts, setDrafts] = useState<Record<string, ItemDraft>>({})
  const [savedDrafts, setSavedDrafts] = useState<Record<string, ItemDraft>>({})
  const [savingItemId, setSavingItemId] = useState<string | null>(null)
  const [deletingItemId, setDeletingItemId] = useState<string | null>(null)
  const [cancellingOrder, setCancellingOrder] = useState(false)

  // Customer info & address editing state
  const [isEditingCustomer, setIsEditingCustomer] = useState(false)
  const [customerDraft, setCustomerDraft] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
  })
  const [savingCustomer, setSavingCustomer] = useState(false)

  // Add-product state
  const [isAddingProduct, setIsAddingProduct] = useState(false)
  const [addDraft, setAddDraft] = useState<AddItemDraft>(EMPTY_ADD_DRAFT)
  const [addingProduct, setAddingProduct] = useState(false)

  // Shipping & Discount editing state
  const [isEditingFinancials, setIsEditingFinancials] = useState(false)
  const [shippingDraft, setShippingDraft] = useState('0')
  const [discountDraft, setDiscountDraft] = useState('0')
  const [discountMode, setDiscountMode] = useState<DiscountMode>('amount')
  const [savingFinancials, setSavingFinancials] = useState(false)

  useEffect(() => {
    if (!order) {
      setLocalOrder(null)
      setEditingRows({})
      setDrafts({})
      setSavedDrafts({})
      setIsEditingCustomer(false)
      setIsEditingFinancials(false)
      setIsAddingProduct(false)
      setAddDraft(EMPTY_ADD_DRAFT)
      return
    }
    setLocalOrder(order)
    const next: Record<string, ItemDraft> = {}
    for (const item of order.items) {
      next[item.id] = draftFromItem(item)
    }
    setDrafts(next)
    setSavedDrafts(next)
    setEditingRows({})
    setIsEditingCustomer(false)
    setIsEditingFinancials(false)
    setIsAddingProduct(false)
    setAddDraft(EMPTY_ADD_DRAFT)

    setCustomerDraft({
      name: order.customerName || '',
      email: order.customerEmail || '',
      phone: order.customerPhone || '',
      address: order.shippingAddress || '',
      city: order.city || '',
      state: order.state || '',
      zipCode: order.zipCode || '',
    })

    const initial = orderTotals(order)
    setShippingDraft(String(initial.shipping))
    setDiscountDraft(
      initial.orderDiscount ? String(Math.round(initial.orderDiscount)) : '0',
    )
    setDiscountMode('amount')
  }, [order])

  const productMap = useMemo(() => {
    const map = new Map<string, ProductVariantSource>()
    for (const p of products) map.set(p.id, p)
    return map
  }, [products])

  const hasUnsavedChanges = useMemo(() => {
    return Object.keys(editingRows).some((id) => {
      if (!editingRows[id]) return false
      return savedDrafts[id] && drafts[id] && !draftsEqual(drafts[id], savedDrafts[id])
    })
  }, [drafts, savedDrafts, editingRows])

  const updateDraft = useCallback((itemId: string, patch: Partial<ItemDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [itemId]: { ...prev[itemId], ...patch },
    }))
  }, [])

  const startEditRow = (itemId: string) => {
    const item = localOrder?.items.find((row) => row.id === itemId)
    if (!item) return
    const draft = draftFromItem(item)
    setDrafts((prev) => ({ ...prev, [itemId]: draft }))
    setSavedDrafts((prev) => ({ ...prev, [itemId]: draft }))
    setEditingRows((prev) => ({ ...prev, [itemId]: true }))
  }

  const cancelEditRow = (itemId: string) => {
    const saved = savedDrafts[itemId]
    if (saved) {
      setDrafts((prev) => ({ ...prev, [itemId]: { ...saved } }))
    }
    setEditingRows((prev) => ({ ...prev, [itemId]: false }))
  }

  const handleSaveItem = async (itemId: string) => {
    if (!localOrder) return
    const draft = drafts[itemId]
    if (!draft) return

    const quantity = parseIntegerField(draft.quantity)
    const price = parseIntegerField(draft.price)
    if (!draft.quantity.trim() || quantity < 1) {
      toast.error('Quantity must be a whole number of at least 1')
      return
    }
    if (!draft.price.trim() || price < 0) {
      toast.error('Enter a valid whole-number price')
      return
    }

    // Percentages resolve against this line's gross so the stored value — and
    // therefore the invoice — is always a concrete amount.
    const discount = resolveDiscountInput(
      parseIntegerField(draft.discount, 0),
      draft.discountMode,
      price * quantity,
    )
    if (draft.discountMode === 'percent' && parseIntegerField(draft.discount, 0) > 100) {
      toast.error('Percentage discount cannot exceed 100%')
      return
    }

    setSavingItemId(itemId)
    try {
      const res = await fetch(`/api/orders/${localOrder.id}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: draft.productId || undefined,
          color: draft.color,
          size: draft.size,
          quantity,
          price,
          discount,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Failed to save item')
      }

      setLocalOrder(data)
      const refreshed: Record<string, ItemDraft> = {}
      for (const item of data.items) {
        refreshed[item.id] = draftFromItem(item)
      }
      setDrafts((prev) => ({ ...prev, ...refreshed }))
      setSavedDrafts((prev) => ({ ...prev, ...refreshed }))
      setEditingRows((prev) => ({ ...prev, [itemId]: false }))
      onOrderUpdated?.(data)
      toast.success('Item saved — product stock updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save item')
    } finally {
      setSavingItemId(null)
    }
  }

  const handleDeleteItem = async (itemId: string) => {
    if (!localOrder) return
    const item = localOrder.items.find((i) => i.id === itemId)
    const name = item ? orderItemBaseName(item.productName) : 'this product'
    if (
      !window.confirm(
        `Are you sure you want to remove ${name} from this order? Stock will be restored and order total updated.`
      )
    ) {
      return
    }

    setDeletingItemId(itemId)
    try {
      const res = await fetch(`/api/orders/${localOrder.id}/items/${itemId}`, {
        method: 'DELETE',
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to remove product'
        )
      }

      if (data.status === 'cancelled') {
        toast.success('Order cancelled as all products were removed')
        onOrderUpdated?.(data)
        onOpenChange(false)
        return
      }

      toast.success('Product removed — stock & order total updated')
      setLocalOrder(data)
      const refreshed: Record<string, ItemDraft> = {}
      for (const it of data.items) {
        refreshed[it.id] = draftFromItem(it)
      }
      setDrafts(refreshed)
      setSavedDrafts(refreshed)
      onOrderUpdated?.(data)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove product')
    } finally {
      setDeletingItemId(null)
    }
  }

  const handleAddProduct = async () => {
    if (!localOrder) return
    if (!addDraft.productId) {
      toast.error('Select a product to add')
      return
    }
    const quantity = parseIntegerField(addDraft.quantity)
    if (!addDraft.quantity.trim() || quantity < 1) {
      toast.error('Quantity must be a whole number of at least 1')
      return
    }
    if (addDraft.price.trim() && parseIntegerField(addDraft.price) < 0) {
      toast.error('Enter a valid whole-number price')
      return
    }

    setAddingProduct(true)
    try {
      const res = await fetch(`/api/orders/${localOrder.id}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: addDraft.productId,
          color: addDraft.color,
          size: addDraft.size,
          quantity,
          // Blank price means "use the product's current price" (server-side).
          price: addDraft.price.trim() ? parseIntegerField(addDraft.price) : undefined,
          discount: resolveDiscountInput(
            parseIntegerField(addDraft.discount, 0),
            addDraft.discountMode,
            parseIntegerField(addDraft.price, Math.round(addProduct?.price ?? 0)) *
              quantity,
          ),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to add product',
        )
      }

      setLocalOrder(data)
      const refreshed: Record<string, ItemDraft> = {}
      for (const item of data.items) {
        refreshed[item.id] = draftFromItem(item)
      }
      setDrafts(refreshed)
      setSavedDrafts(refreshed)
      setIsAddingProduct(false)
      setAddDraft(EMPTY_ADD_DRAFT)
      onOrderUpdated?.(data)
      toast.success('Product added — stock & order total updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add product')
    } finally {
      setAddingProduct(false)
    }
  }

  const handleSaveCustomer = async () => {
    if (!localOrder) return
    if (!customerDraft.name.trim()) {
      toast.error('Customer name is required')
      return
    }
    if (!customerDraft.phone.trim()) {
      toast.error('Customer phone is required')
      return
    }
    if (!customerDraft.address.trim()) {
      toast.error('Shipping address is required')
      return
    }

    setSavingCustomer(true)
    try {
      const res = await fetch(`/api/orders/${localOrder.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerDraft.name.trim(),
          customerEmail: customerDraft.email.trim(),
          customerPhone: customerDraft.phone.trim(),
          shippingAddress: customerDraft.address.trim(),
          city: customerDraft.city.trim(),
          state: customerDraft.state.trim(),
          zipCode: customerDraft.zipCode.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Failed to save customer details')
      }
      setLocalOrder(data)
      onOrderUpdated?.(data)
      setIsEditingCustomer(false)
      toast.success('Customer & shipping address updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save customer details')
    } finally {
      setSavingCustomer(false)
    }
  }

  const handleSaveFinancials = async () => {
    if (!localOrder) return
    const current = orderTotals(localOrder)
    const newShipping = Math.max(0, parseIntegerField(shippingDraft, 0))
    const entered = Math.max(0, parseIntegerField(discountDraft, 0))
    if (discountMode === 'percent' && entered > 100) {
      toast.error('Percentage discount cannot exceed 100%')
      return
    }
    // Percent resolves against the goods value left after per-item discounts.
    const discount = resolveDiscountInput(
      entered,
      discountMode,
      Math.max(0, current.subtotal - current.itemsDiscount),
    )

    setSavingFinancials(true)
    try {
      const res = await fetch(`/api/orders/${localOrder.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // The server recomputes totalAmount from these so the stored
          // discount and the total can never disagree.
          discount,
          shipping: newShipping,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : 'Failed to update order total')
      }
      setLocalOrder(data)
      onOrderUpdated?.(data)
      setIsEditingFinancials(false)
      toast.success('Shipping & discount updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update order total')
    } finally {
      setSavingFinancials(false)
    }
  }

  const handleCancelOrderClick = async () => {
    if (!localOrder) return
    if (
      !window.confirm(
        `Are you sure you want to cancel order ${localOrder.id}? Stock will be restored and its price will be deducted from dashboard revenue.`
      )
    ) {
      return
    }
    setCancellingOrder(true)
    try {
      if (onCancelOrder) {
        await onCancelOrder(localOrder.id)
      } else {
        const res = await fetch(`/api/orders/${localOrder.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'cancelled' }),
        })
        if (!res.ok) throw new Error('Failed to cancel order')
        const updated = await res.json()
        onOrderUpdated?.(updated)
        toast.success('Order cancelled')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel order')
    } finally {
      setCancellingOrder(false)
    }
  }

  if (!localOrder) return null

  const totals = orderTotals(localOrder)
  const { subtotal, itemsDiscount, orderDiscount, shipping } = totals
  const { amountDue } = paymentBalance({
    totalAmount: localOrder.totalAmount,
    paymentStatus: localOrder.paymentStatus,
  })
  const orderDate = new Date(localOrder.createdAt).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
  const anyRowEditing = Object.values(editingRows).some(Boolean)

  // Variant options for the add-product form, resolved the same way as a row's.
  const addProduct = addDraft.productId ? productMap.get(addDraft.productId) : undefined
  const addVariants = addProduct ? parseGalleryImages(addProduct.galleryImages) : []
  const addColorOptions = addVariants.map((v) => v.name)
  const addSizeOptions = sizeLabelsForColor(addVariants, addDraft.color)
  const addAwaitingColorForSizes =
    addSizeOptions.length === 0 &&
    productDefinesSizes(addVariants) &&
    !addDraft.color.trim()
  const addLineGross =
    parseIntegerField(addDraft.quantity) *
    parseIntegerField(addDraft.price, Math.round(addProduct?.price ?? 0))
  const addLineTotal = Math.max(
    0,
    addLineGross -
      resolveDiscountInput(
        parseIntegerField(addDraft.discount, 0),
        addDraft.discountMode,
        addLineGross,
      ),
  )
  const busy =
    confirming ||
    savingItemId !== null ||
    deletingItemId !== null ||
    addingProduct ||
    cancellingOrder

  const content = (
    <>
        {!isPage && (
          <div className="h-1 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-500 shrink-0" />
        )}

        {isPage ? (
          <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-sm">
            {/* Soft brand wash so the header reads as a hero, not a plain bar. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_circle_at_0%_0%,rgba(16,185,129,0.30),transparent_55%),radial-gradient(700px_circle_at_100%_100%,rgba(20,184,166,0.22),transparent_55%)]"
            />
            <div className="relative px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/90">
                    Review order
                  </p>
                  <h1 className="mt-1 font-mono text-xl font-bold tracking-tight text-white sm:text-2xl">
                    {localOrder.id}
                  </h1>
                  <p className="mt-1 text-sm text-slate-300">Placed {orderDate}</p>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                  <Badge className="border-amber-400/30 bg-amber-400/15 text-xs font-semibold uppercase tracking-wider text-amber-200">
                    Pending
                  </Badge>
                  <div className="sm:text-right">
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      Order total
                    </p>
                    <p className="font-mono text-xl font-bold tabular-nums text-white">
                      {formatMoney(localOrder.totalAmount, currencySymbol)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  {
                    label: 'Items',
                    value: String(localOrder.items.length),
                  },
                  {
                    label: 'Payment',
                    value: paymentMethodLabel(localOrder.paymentMethod),
                  },
                  {
                    label: 'Status',
                    value: paymentStatusLabel(localOrder.paymentStatus),
                  },
                  {
                    label: 'Amount due',
                    value:
                      amountDue > 0 && localOrder.paymentStatus !== 'paid'
                        ? formatMoney(amountDue, currencySymbol)
                        : '—',
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 backdrop-blur-sm"
                  >
                    <p className="text-xs uppercase tracking-wider text-slate-400">
                      {stat.label}
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-white">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </header>
        ) : (
          <div className="px-5 pt-4 pb-2 shrink-0">
            <DialogHeader className="text-left space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-[0.18em] text-slate-400 font-medium">
                    Review order
                  </p>
                  <DialogTitle className="text-lg font-bold text-slate-900 font-mono tracking-tight">
                    {localOrder.id}
                  </DialogTitle>
                  <DialogDescription className="text-sm text-slate-500">
                    Turn on Edit for only the products you need to change, then Save each row.
                  </DialogDescription>
                </div>
                <Badge className="bg-amber-100 text-amber-800 border-amber-200 shrink-0 text-xs">
                  Pending
                </Badge>
              </div>
            </DialogHeader>
          </div>
        )}

        {/* The modal clamps its body height; the page lets content flow instead. */}
        <div
          className={
            isPage
              ? 'mt-4 space-y-4'
              : 'px-5 pb-2 space-y-2.5 flex-1 min-h-0 overflow-y-auto max-h-[min(42vh,340px)]'
          }
        >
          <div className={isPage ? 'grid gap-4 lg:grid-cols-2' : 'grid sm:grid-cols-2 gap-2'}>
            <section
              className={
                isPage
                  ? 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2'
                  : 'rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-1.5'
              }
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <User className="h-3.5 w-3.5 text-emerald-700" />
                  <h3 className="text-sm font-semibold">Customer</h3>
                </div>
                {!isEditingCustomer ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-1.5 text-xs text-slate-600 hover:text-slate-900"
                    onClick={() => {
                      setCustomerDraft({
                        name: localOrder.customerName || '',
                        email: localOrder.customerEmail || '',
                        phone: localOrder.customerPhone || '',
                        address: localOrder.shippingAddress || '',
                        city: localOrder.city || '',
                        state: localOrder.state || '',
                        zipCode: localOrder.zipCode || '',
                      })
                      setIsEditingCustomer(true)
                    }}
                  >
                    <Pencil className="h-3 w-3 mr-1" />
                    Edit
                  </Button>
                ) : (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-1.5 text-xs text-slate-500 hover:text-slate-700"
                      disabled={savingCustomer}
                      onClick={() => setIsEditingCustomer(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 px-2 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                      disabled={savingCustomer}
                      onClick={() => void handleSaveCustomer()}
                    >
                      {savingCustomer ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3 mr-1" />
                      )}
                      Save
                    </Button>
                  </div>
                )}
              </div>

              {!isEditingCustomer ? (
                <div className="text-sm leading-snug">
                  <p className="font-medium text-slate-900">{localOrder.customerName}</p>
                  <p className="text-slate-600">{localOrder.customerEmail || '—'}</p>
                  <p className="text-slate-600">{localOrder.customerPhone}</p>
                </div>
              ) : (
                <div className="space-y-1.5 pt-0.5">
                  <div>
                    <label className="text-xs text-slate-500 font-medium block">Name</label>
                    <Input
                      value={customerDraft.name}
                      onChange={(e) => setCustomerDraft((p) => ({ ...p, name: e.target.value }))}
                      className="h-9 text-sm bg-white"
                      placeholder="Customer Name"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-xs text-slate-500 font-medium block">Phone</label>
                      <Input
                        value={customerDraft.phone}
                        onChange={(e) => setCustomerDraft((p) => ({ ...p, phone: e.target.value }))}
                        className="h-9 text-sm bg-white"
                        placeholder="Phone"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 font-medium block">Email</label>
                      <Input
                        value={customerDraft.email}
                        onChange={(e) => setCustomerDraft((p) => ({ ...p, email: e.target.value }))}
                        className="h-9 text-sm bg-white"
                        placeholder="Email"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section
              className={
                isPage
                  ? 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2'
                  : 'rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 space-y-1.5'
              }
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                  <h3 className="text-sm font-semibold">Shipping Address</h3>
                </div>
                {!isEditingCustomer && (
                  <span className="text-xs text-slate-400">Synced with customer</span>
                )}
              </div>

              {!isEditingCustomer ? (
                <p className="text-sm text-slate-600 leading-snug line-clamp-3">
                  {formatAddress(localOrder)}
                </p>
              ) : (
                <div className="space-y-1.5 pt-0.5">
                  <div>
                    <label className="text-xs text-slate-500 font-medium block">Address / Street</label>
                    <Input
                      value={customerDraft.address}
                      onChange={(e) => setCustomerDraft((p) => ({ ...p, address: e.target.value }))}
                      className="h-9 text-sm bg-white"
                      placeholder="House, Street, Area"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <div>
                      <label className="text-xs text-slate-500 font-medium block">City</label>
                      <Input
                        value={customerDraft.city}
                        onChange={(e) => setCustomerDraft((p) => ({ ...p, city: e.target.value }))}
                        className="h-9 text-sm bg-white px-1.5"
                        placeholder="City"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 font-medium block">State/Zone</label>
                      <Input
                        value={customerDraft.state}
                        onChange={(e) => setCustomerDraft((p) => ({ ...p, state: e.target.value }))}
                        className="h-9 text-sm bg-white px-1.5"
                        placeholder="Zone"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-500 font-medium block">Zip</label>
                      <Input
                        value={customerDraft.zipCode}
                        onChange={(e) => setCustomerDraft((p) => ({ ...p, zipCode: e.target.value }))}
                        className="h-9 text-sm bg-white px-1.5"
                        placeholder="Postal"
                      />
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          <section
            className={
              isPage
                ? 'rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden'
                : 'rounded-lg border border-slate-200 overflow-hidden'
            }
          >
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-slate-50 border-b border-slate-200">
              <div className="flex items-center gap-1.5">
                <Package className="h-3.5 w-3.5 text-emerald-700" />
                <h3 className="text-sm font-semibold text-slate-800">
                  Items ({localOrder.items.length})
                </h3>
              </div>
              {!isAddingProduct && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-2 text-xs rounded-md border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                  disabled={busy || products.length === 0}
                  title={
                    products.length === 0
                      ? 'No products available to add'
                      : 'Add another product to this order'
                  }
                  onClick={() => {
                    setAddDraft(EMPTY_ADD_DRAFT)
                    setIsAddingProduct(true)
                  }}
                >
                  <Plus className="h-3 w-3 mr-0.5" />
                  Add product
                </Button>
              )}
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80 hover:bg-slate-50/80">
                    <TableHead className="h-10 min-w-[240px] text-sm">Product</TableHead>
                    <TableHead className="h-10 min-w-[120px] text-sm">Color</TableHead>
                    <TableHead className="h-10 w-28 text-sm">Size</TableHead>
                    <TableHead className="h-10 w-20 text-sm text-right">Qty</TableHead>
                    <TableHead className="h-10 min-w-[110px] text-sm text-right">Price</TableHead>
                    <TableHead className="h-10 w-[150px] text-sm text-right">Discount</TableHead>
                    <TableHead className="h-10 w-[96px] text-sm text-right">Total</TableHead>
                    <TableHead className="h-10 w-[140px] text-sm text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {localOrder.items.map((item) => {
                    const isEditing = !!editingRows[item.id]
                    const draft = drafts[item.id] ?? draftFromItem(item)
                    const saved = savedDrafts[item.id] ?? draftFromItem(item)
                    const isDirty = isEditing && !draftsEqual(draft, saved)
                    const parsed = parseOrderItemFields(item)
                    // While editing, options follow the drafted product so that
                    // swapping the product immediately re-lists its own variants.
                    const activeProductId = isEditing
                      ? draft.productId
                      : item.productId ?? ''
                    const product = activeProductId
                      ? productMap.get(activeProductId)
                      : undefined
                    const variants = product
                      ? parseGalleryImages(product.galleryImages)
                      : []
                    const colorOptions = variants.map((v) => v.name)
                    const sizeOptions = sizeLabelsForColor(variants, draft.color)
                    // Sizes are defined per colour, so a multi-colour product
                    // cannot list them until a colour is chosen.
                    const awaitingColorForSizes =
                      isEditing &&
                      sizeOptions.length === 0 &&
                      productDefinesSizes(variants) &&
                      !draft.color.trim()
                    const colorInOptions =
                      colorOptions.length > 0 &&
                      colorOptions.some(
                        (name) =>
                          name.toLowerCase() === draft.color.trim().toLowerCase(),
                      )
                    const sizeInOptions =
                      sizeOptions.length > 0 &&
                      sizeOptions.some(
                        (label) =>
                          label.toLowerCase() === draft.size.trim().toLowerCase(),
                      )
                    const useColorSelect =
                      colorOptions.length > 0 &&
                      (colorInOptions || !draft.color.trim())
                    const useSizeSelect =
                      sizeOptions.length > 0 &&
                      (sizeInOptions || !draft.size.trim())
                    const qty = isEditing ? parseIntegerField(draft.quantity) : item.quantity
                    const unitPrice = isEditing ? parseIntegerField(draft.price) : Math.round(item.price)
                    // While editing, preview the discount live from the draft.
                    const draftLineDiscount = isEditing
                      ? resolveDiscountInput(
                          parseIntegerField(draft.discount, 0),
                          draft.discountMode,
                          qty * unitPrice,
                        )
                      : lineDiscount(item)
                    const lineTotal = Math.max(0, qty * unitPrice - draftLineDiscount)
                    const currentArticle = resolveOrderItemArticleNumber(
                      {
                        productId: activeProductId || item.productId,
                        productName: product?.name || item.productName,
                        color: draft.color || parsed.color,
                        size: draft.size || parsed.size,
                      },
                      products
                    )

                    return (
                      <TableRow key={item.id} className="hover:bg-transparent">
                        <TableCell className="py-2 text-sm font-medium text-slate-900 align-middle">
                          {/* flex-col + whitespace-normal: the cell inherits
                              whitespace-nowrap, which otherwise keeps the inline-flex
                              combobox and the article badge on one line so the badge
                              overflows into the Color column. */}
                          <div className="flex w-full flex-col items-start gap-1 whitespace-normal">
                            {isEditing && products.length > 0 ? (
                              <ProductCombobox
                                products={products}
                                value={draft.productId}
                                currencySymbol={currencySymbol}
                                onChange={(value) => {
                                  const picked = productMap.get(value)
                                  // Colour/size belong to the old product, so clear
                                  // them and re-price from the new product. A
                                  // single-colour product preselects its colour so
                                  // its sizes are immediately listed.
                                  const pickedVariants = picked
                                    ? parseGalleryImages(picked.galleryImages)
                                    : []
                                  updateDraft(item.id, {
                                    productId: value,
                                    color: defaultColorForProduct(pickedVariants),
                                    size: '',
                                    price:
                                      picked?.price !== undefined
                                        ? String(Math.round(picked.price))
                                        : draft.price,
                                  })
                                }}
                              />
                            ) : (
                              <span
                                className="line-clamp-2"
                                title={orderItemBaseName(item.productName)}
                              >
                                {orderItemBaseName(item.productName)}
                              </span>
                            )}
                            {currentArticle ? (
                              <span
                                className="w-fit shrink-0 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600"
                                title={`Article Number: ${currentArticle}`}
                              >
                                Art: {currentArticle}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                No article no.
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="py-1.5 align-middle">
                          {isEditing ? (
                            colorOptions.length > 0 && useColorSelect ? (
                              <Select
                                value={draft.color || undefined}
                                onValueChange={(value) =>
                                  updateDraft(item.id, { color: value, size: '' })
                                }
                              >
                                <SelectTrigger className="h-9 text-sm min-w-[84px]">
                                  <SelectValue placeholder="Color" />
                                </SelectTrigger>
                                <SelectContent>
                                  {colorOptions.map((name) => (
                                    <SelectItem key={name} value={name} className="text-sm">
                                      {name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Input
                                value={draft.color}
                                onChange={(e) =>
                                  updateDraft(item.id, { color: e.target.value })
                                }
                                className="h-9 text-sm min-w-[84px]"
                                placeholder="Color"
                              />
                            )
                          ) : (
                            <span className="text-sm text-slate-600">
                              {parsed.color || '—'}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 align-middle w-28">
                          {isEditing ? (
                            awaitingColorForSizes ? (
                              <span
                                className="text-xs text-slate-400"
                                title="This product defines sizes per colour — pick a colour first"
                              >
                                Pick colour
                              </span>
                            ) : sizeOptions.length > 0 && useSizeSelect ? (
                              <Select
                                value={draft.size || undefined}
                                onValueChange={(value) =>
                                  updateDraft(item.id, { size: value })
                                }
                              >
                                <SelectTrigger className="h-9 w-24 px-2.5 text-sm">
                                  <SelectValue placeholder="Size" />
                                </SelectTrigger>
                                <SelectContent>
                                  {sizeOptions.map((label) => (
                                    <SelectItem key={label} value={label} className="text-sm">
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Input
                                value={draft.size}
                                onChange={(e) =>
                                  updateDraft(item.id, { size: e.target.value })
                                }
                                className="h-9 w-24 min-w-24 px-2.5 text-sm"
                                placeholder="Size"
                              />
                            )
                          ) : (
                            <span className="text-sm text-slate-600">{parsed.size || '—'}</span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 align-middle text-right w-20">
                          {isEditing ? (
                            <div className="flex justify-end">
                              <Input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={draft.quantity}
                                onChange={(e) =>
                                  updateDraft(item.id, {
                                    quantity: sanitizeIntegerInput(e.target.value),
                                  })
                                }
                                onFocus={focusNumericInputEnd}
                                onClick={focusNumericInputEnd}
                                className="h-9 w-16 min-w-16 px-2 text-sm text-right text-end tabular-nums"
                              />
                            </div>
                          ) : (
                            <span className="text-sm text-slate-700 tabular-nums">
                              {item.quantity}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-1.5 align-middle text-right min-w-[96px]">
                          {isEditing ? (
                            <div className="flex justify-end">
                              <Input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={draft.price}
                                onChange={(e) =>
                                  updateDraft(item.id, {
                                    price: sanitizeIntegerInput(e.target.value),
                                  })
                                }
                                onFocus={focusNumericInputEnd}
                                onClick={focusNumericInputEnd}
                                className="h-9 w-full min-w-[96px] max-w-[140px] px-2 text-right text-end tabular-nums"
                              />
                            </div>
                          ) : (
                            <span className="text-sm text-slate-600 tabular-nums">
                              {formatMoney(Math.round(item.price), currencySymbol)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 align-middle text-right w-[150px]">
                          {isEditing ? (
                            <div className="flex items-center justify-end gap-1">
                              <Input
                                type="text"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={draft.discount}
                                onChange={(e) =>
                                  updateDraft(item.id, {
                                    discount: sanitizeIntegerInput(e.target.value),
                                  })
                                }
                                onFocus={focusNumericInputEnd}
                                onClick={focusNumericInputEnd}
                                placeholder="0"
                                className="h-9 w-full min-w-[60px] px-2 text-right text-end tabular-nums"
                              />
                              <div className="flex shrink-0 overflow-hidden rounded-md border border-slate-200">
                                {(['amount', 'percent'] as const).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() =>
                                      updateDraft(item.id, { discountMode: mode })
                                    }
                                    className={`h-9 px-1.5 text-xs font-semibold transition ${
                                      draft.discountMode === mode
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-white text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    {mode === 'amount' ? currencySymbol : '%'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : lineDiscount(item) > 0 ? (
                            <span className="text-sm font-medium text-emerald-700 tabular-nums">
                              −{formatMoney(lineDiscount(item), currencySymbol)}
                            </span>
                          ) : (
                            <span className="text-sm text-slate-400">—</span>
                          )}
                        </TableCell>
                        <TableCell className="py-2 text-sm font-semibold text-slate-900 text-right tabular-nums align-middle">
                          {formatMoney(lineTotal, currencySymbol)}
                        </TableCell>
                        <TableCell className="py-1.5 text-right align-middle">
                          {isEditing ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-9 px-1.5 text-xs rounded-md"
                                disabled={savingItemId === item.id || confirming}
                                onClick={() => cancelEditRow(item.id)}
                                title="Cancel edit"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant={isDirty ? 'default' : 'outline'}
                                className={`h-9 px-2 text-xs rounded-md ${
                                  isDirty
                                    ? 'bg-slate-900 hover:bg-slate-800 text-white'
                                    : ''
                                }`}
                                disabled={!isDirty || savingItemId === item.id || confirming}
                                onClick={() => void handleSaveItem(item.id)}
                              >
                                {savingItemId === item.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <>
                                    <Save className="h-3 w-3 mr-0.5" />
                                    Save
                                  </>
                                )}
                              </Button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-9 px-2 text-xs rounded-md"
                                disabled={busy}
                                onClick={() => startEditRow(item.id)}
                              >
                                <Pencil className="h-3 w-3 mr-0.5" />
                                Edit
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-9 px-1.5 text-xs rounded-md text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
                                disabled={busy}
                                onClick={() => void handleDeleteItem(item.id)}
                                title="Remove product from order"
                              >
                                {deletingItemId === item.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                              </Button>
                            </div>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            {isAddingProduct && (
              <div className="border-t border-emerald-100 bg-emerald-50/40 px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-emerald-900">
                    Add a product to this order
                  </p>
                  <p className="text-xs text-slate-500">
                    Stock is deducted when you add.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 items-end">
                  <div className="col-span-2 sm:col-span-4">
                    <label className="text-xs text-slate-500 font-medium block">
                      Product
                    </label>
                    <div className="mt-0.5">
                      <ProductCombobox
                        products={products}
                        value={addDraft.productId}
                        currencySymbol={currencySymbol}
                        onChange={(value) => {
                          const picked = productMap.get(value)
                          // Reset variant choices; they belong to the previous
                          // product. Preselect the colour when there is only one
                          // so its sizes list right away.
                          const pickedVariants = picked
                            ? parseGalleryImages(picked.galleryImages)
                            : []
                          setAddDraft((p) => ({
                            ...p,
                            productId: value,
                            color: defaultColorForProduct(pickedVariants),
                            size: '',
                            price:
                              picked?.price !== undefined
                                ? String(Math.round(picked.price))
                                : p.price,
                          }))
                        }}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-500 font-medium block">
                      Color
                    </label>
                    {addColorOptions.length > 0 ? (
                      <Select
                        value={addDraft.color || undefined}
                        onValueChange={(value) =>
                          setAddDraft((p) => ({ ...p, color: value, size: '' }))
                        }
                      >
                        <SelectTrigger className="h-9 text-sm bg-white mt-0.5">
                          <SelectValue placeholder="Color" />
                        </SelectTrigger>
                        <SelectContent>
                          {addColorOptions.map((name) => (
                            <SelectItem key={name} value={name} className="text-sm">
                              {name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={addDraft.color}
                        onChange={(e) =>
                          setAddDraft((p) => ({ ...p, color: e.target.value }))
                        }
                        className="h-9 text-sm bg-white mt-0.5"
                        placeholder="Color"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-500 font-medium block">
                      Size
                    </label>
                    {addAwaitingColorForSizes ? (
                      <div className="mt-0.5 flex h-9 items-center rounded-md border border-dashed border-slate-300 bg-white px-2 text-xs text-slate-400">
                        Pick a colour first
                      </div>
                    ) : addSizeOptions.length > 0 ? (
                      <Select
                        value={addDraft.size || undefined}
                        onValueChange={(value) =>
                          setAddDraft((p) => ({ ...p, size: value }))
                        }
                      >
                        <SelectTrigger className="h-9 text-sm bg-white mt-0.5">
                          <SelectValue placeholder="Size" />
                        </SelectTrigger>
                        <SelectContent>
                          {addSizeOptions.map((label) => (
                            <SelectItem key={label} value={label} className="text-sm">
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={addDraft.size}
                        onChange={(e) =>
                          setAddDraft((p) => ({ ...p, size: e.target.value }))
                        }
                        className="h-9 text-sm bg-white mt-0.5"
                        placeholder="Size"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-1">
                    <label className="text-xs text-slate-500 font-medium block">
                      Qty
                    </label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={addDraft.quantity}
                      onChange={(e) =>
                        setAddDraft((p) => ({
                          ...p,
                          quantity: sanitizeIntegerInput(e.target.value),
                        }))
                      }
                      onFocus={focusNumericInputEnd}
                      onClick={focusNumericInputEnd}
                      className="h-9 text-sm bg-white mt-0.5 px-1.5 text-right text-end tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs text-slate-500 font-medium block">
                      Price ({currencySymbol})
                    </label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={addDraft.price}
                      onChange={(e) =>
                        setAddDraft((p) => ({
                          ...p,
                          price: sanitizeIntegerInput(e.target.value),
                        }))
                      }
                      onFocus={focusNumericInputEnd}
                      onClick={focusNumericInputEnd}
                      className="h-9 text-sm bg-white mt-0.5 px-2 text-right text-end tabular-nums"
                      placeholder="Product price"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="text-xs text-emerald-700 font-medium block">
                      Discount
                    </label>
                    <div className="mt-0.5 flex items-center gap-1">
                      <Input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        value={addDraft.discount}
                        onChange={(e) =>
                          setAddDraft((p) => ({
                            ...p,
                            discount: sanitizeIntegerInput(e.target.value),
                          }))
                        }
                        onFocus={focusNumericInputEnd}
                        onClick={focusNumericInputEnd}
                        placeholder="0"
                        className="h-9 bg-white px-2 text-right text-end text-sm tabular-nums"
                      />
                      <div className="flex shrink-0 overflow-hidden rounded-md border border-slate-200">
                        {(['amount', 'percent'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() =>
                              setAddDraft((p) => ({ ...p, discountMode: mode }))
                            }
                            className={`h-9 px-1.5 text-xs font-semibold transition ${
                              addDraft.discountMode === mode
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {mode === 'amount' ? currencySymbol : '%'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-600">
                    Line total:{' '}
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatMoney(Math.max(0, addLineTotal), currencySymbol)}
                    </span>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-9 px-2 text-xs rounded-md"
                      disabled={addingProduct}
                      onClick={() => {
                        setIsAddingProduct(false)
                        setAddDraft(EMPTY_ADD_DRAFT)
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-9 px-2.5 text-xs rounded-md bg-emerald-700 hover:bg-emerald-800 text-white"
                      disabled={addingProduct || !addDraft.productId}
                      onClick={() => void handleAddProduct()}
                    >
                      {addingProduct ? (
                        <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      ) : (
                        <Plus className="h-3 w-3 mr-0.5" />
                      )}
                      Add to order
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {anyRowEditing && hasUnsavedChanges ? (
              <p className="text-xs text-amber-700 bg-amber-50 px-3 py-1.5 border-t border-amber-100">
                Save each edited product before confirming the order.
              </p>
            ) : null}
          </section>

          <div className={isPage ? 'grid gap-4 lg:grid-cols-2' : 'grid sm:grid-cols-2 gap-2'}>
            <section
              className={
                isPage
                  ? 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-1.5 text-sm'
                  : 'rounded-lg border border-slate-200 bg-white p-2.5 space-y-1 text-sm'
              }
            >
              <div className="flex items-center gap-1.5 text-slate-700">
                <CreditCard className="h-3.5 w-3.5 text-emerald-700" />
                <h3 className="font-semibold">Payment</h3>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Method</span>
                <span className="font-medium text-slate-900">
                  {paymentMethodLabel(localOrder.paymentMethod)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Status</span>
                <span className="font-medium text-slate-900">
                  {paymentStatusLabel(localOrder.paymentStatus)}
                </span>
              </div>
              {amountDue > 0 && localOrder.paymentStatus !== 'paid' ? (
                <div className="flex justify-between">
                  <span className="text-slate-500">Due</span>
                  <span className="font-semibold text-orange-600 tabular-nums">
                    {formatMoney(amountDue, currencySymbol)}
                  </span>
                </div>
              ) : null}
            </section>

            <section
              className={
                isPage
                  ? 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2 text-sm'
                  : 'rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5 text-sm'
              }
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-slate-700">
                  <Calendar className="h-3.5 w-3.5 text-emerald-700" />
                  <h3 className="font-semibold">Summary & Adjustments</h3>
                </div>
                {!isEditingFinancials ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 px-1.5 text-xs text-slate-600 hover:text-slate-900"
                    onClick={() => {
                      setShippingDraft(String(shipping))
                      setDiscountDraft('0')
                      setIsEditingFinancials(true)
                    }}
                  >
                    <Pencil className="h-3 w-3 mr-1" />
                    Edit Discount / Shipping
                  </Button>
                ) : (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 px-1.5 text-xs text-slate-500 hover:text-slate-700"
                      disabled={savingFinancials}
                      onClick={() => setIsEditingFinancials(false)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 px-2 text-xs bg-slate-900 hover:bg-slate-800 text-white"
                      disabled={savingFinancials}
                      onClick={() => void handleSaveFinancials()}
                    >
                      {savingFinancials ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3 mr-1" />
                      )}
                      Apply
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex justify-between items-center">
                <span className="text-slate-500">Subtotal</span>
                <span className="tabular-nums font-medium text-slate-900">
                  {formatMoney(subtotal, currencySymbol)}
                </span>
              </div>

              {itemsDiscount > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-emerald-700">Product discount</span>
                  <span className="tabular-nums font-medium text-emerald-700">
                    −{formatMoney(itemsDiscount, currencySymbol)}
                  </span>
                </div>
              )}
              {!isEditingFinancials && orderDiscount > 0 && (
                <div className="flex justify-between items-center">
                  <span className="text-emerald-700">Order discount</span>
                  <span className="tabular-nums font-medium text-emerald-700">
                    −{formatMoney(orderDiscount, currencySymbol)}
                  </span>
                </div>
              )}

              {!isEditingFinancials ? (
                <>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Shipping</span>
                    <span className="tabular-nums font-medium text-slate-900">
                      {shipping === 0 ? 'Free' : formatMoney(shipping, currencySymbol)}
                    </span>
                  </div>
                  <Separator className="my-0.5" />
                  <div className="flex justify-between font-semibold items-center">
                    <span className="text-slate-900">Total</span>
                    <span className="text-slate-900 text-sm tabular-nums">
                      {formatMoney(localOrder.totalAmount, currencySymbol)}
                    </span>
                  </div>
                </>
              ) : (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-slate-500 font-medium flex items-center gap-1">
                        <Truck className="h-3 w-3 text-slate-400" />
                        Shipping ({currencySymbol})
                      </label>
                      <Input
                        type="number"
                        min={0}
                        value={shippingDraft}
                        onChange={(e) => setShippingDraft(e.target.value)}
                        className="h-9 text-sm bg-white mt-0.5"
                        placeholder="0"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                        <Tag className="h-3 w-3 text-emerald-600" />
                        Order discount
                      </label>
                      <div className="mt-0.5 flex items-center gap-1">
                        <Input
                          type="number"
                          min={0}
                          max={discountMode === 'percent' ? 100 : undefined}
                          value={discountDraft}
                          onChange={(e) => setDiscountDraft(e.target.value)}
                          className="h-9 text-sm bg-emerald-50/50 border-emerald-200 text-emerald-900 font-medium"
                          placeholder="0"
                        />
                        <div className="flex shrink-0 overflow-hidden rounded-md border border-emerald-200">
                          {(['amount', 'percent'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setDiscountMode(mode)}
                              className={`h-9 px-2 text-xs font-semibold transition ${
                                discountMode === mode
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white text-emerald-700 hover:bg-emerald-50'
                              }`}
                            >
                              {mode === 'amount' ? currencySymbol : '%'}
                            </button>
                          ))}
                        </div>
                      </div>
                      {discountMode === 'percent' && (
                        <p className="mt-0.5 text-xs text-slate-500">
                          ={' '}
                          {formatMoney(
                            resolveDiscountInput(
                              Math.max(0, parseIntegerField(discountDraft, 0)),
                              'percent',
                              Math.max(0, subtotal - itemsDiscount),
                            ),
                            currencySymbol,
                          )}{' '}
                          off
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="rounded-md bg-slate-50 p-2 border border-slate-100 flex justify-between items-center text-sm font-semibold">
                    <span className="text-slate-700">Projected Total:</span>
                    <span className="text-emerald-700 text-sm tabular-nums">
                      {formatMoney(
                        Math.max(
                          0,
                          subtotal -
                            itemsDiscount -
                            resolveDiscountInput(
                              Math.max(0, parseIntegerField(discountDraft, 0)),
                              discountMode,
                              Math.max(0, subtotal - itemsDiscount),
                            ) +
                            Math.max(0, parseIntegerField(shippingDraft, 0))
                        ),
                        currencySymbol
                      )}
                    </span>
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-400 pt-0.5">Placed {orderDate}</p>
            </section>
          </div>
        </div>

        <DialogFooter
          className={
            isPage
              ? 'sticky bottom-0 z-10 mt-4 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-lg backdrop-blur sm:justify-between'
              : 'px-5 py-3 border-t border-slate-200 bg-slate-50/80 sm:justify-between shrink-0'
          }
        >
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg h-8"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {isPage ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
                  Back to orders
                </>
              ) : (
                'Close'
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-lg h-8 text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
              disabled={busy}
              onClick={() => void handleCancelOrderClick()}
            >
              {cancellingOrder ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <X className="h-3.5 w-3.5 mr-1.5" />
              )}
              Cancel Order
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            className={`rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white ${
              isPage
                ? 'h-10 min-w-[190px] px-6 text-sm shadow-sm shadow-emerald-700/20'
                : 'h-8 min-w-[140px]'
            }`}
            // Confirming while the add form is open would silently drop the line
            // the admin is part-way through entering.
            disabled={busy || hasUnsavedChanges || isAddingProduct}
            onClick={onConfirm}
          >
            {confirming ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Confirming…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 mr-2" />
                Confirm order
              </>
            )}
          </Button>
        </DialogFooter>
    </>
  )

  if (isPage) {
    return <div className="mx-auto w-full max-w-6xl pb-24">{content}</div>
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl gap-0 p-0 overflow-hidden border-slate-200 max-h-[90vh] flex flex-col">
        {content}
      </DialogContent>
    </Dialog>
  )
}
