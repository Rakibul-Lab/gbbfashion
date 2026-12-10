'use client'

import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowLeftRight,
  Loader2,
  MapPin,
  Package,
  Pencil,
  RotateCcw,
  Save,
  User,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { ProductCombobox } from '@/components/product-combobox'
import { orderItemBaseName, parseOrderItemFields } from '@/lib/order-items'
import {
  parseGalleryImages,
  type ProductColorVariant,
} from '@/lib/product-colors'
import {
  remainingReturnableQty,
  RETURN_REASONS,
  RETURN_RECORD_STATUS,
  RETURN_TYPES,
} from '@/lib/order-returns'

export type ExchangeProduct = {
  id: string
  name?: string
  price?: number
  image?: string
  category?: string
  stock?: number
  galleryImages?: string | null
}

type ExchangeOrderItem = {
  id: string
  productId?: string | null
  productName: string
  quantity: number
  price: number
}

type ExchangeReturnItem = {
  id: string
  orderItemId: string
  quantity: number
  exchangeColor?: string | null
  exchangeSize?: string | null
  exchangeProductId?: string | null
}

type ExchangeReturnRecord = {
  id: string
  type: string
  status: string
  reason?: string | null
  notes?: string | null
  restocked?: boolean
  refundAmount: number
  items: ExchangeReturnItem[]
}

export type ExchangeOrder = {
  id: string
  customerName: string
  customerEmail?: string
  customerPhone?: string
  shippingAddress?: string
  city?: string
  state?: string
  zipCode?: string
  status: string
  totalAmount: number
  items: ExchangeOrderItem[]
  returns?: ExchangeReturnRecord[]
}

type LineDraft = {
  selected: boolean
  quantity: string
  productId: string
  color: string
  size: string
}

interface OrderExchangeViewProps {
  order: ExchangeOrder
  products: ExchangeProduct[]
  currencySymbol?: string
  onBack: () => void
  onUpdated: () => void
}

function money(amount: number, symbol = '৳') {
  const sign = amount < 0 ? '−' : ''
  return `${sign}${symbol}${Math.abs(Math.round(amount)).toLocaleString('en-US')}`
}

function variantForColor(
  variants: ProductColorVariant[],
  color: string
): ProductColorVariant | undefined {
  const key = color.trim().toLowerCase()
  if (key) {
    const exact = variants.find((v) => v.name.trim().toLowerCase() === key)
    if (exact) return exact
  }
  return variants.length === 1 ? variants[0] : undefined
}

function toInt(value: string, fallback = 0) {
  const n = parseInt(value, 10)
  return Number.isFinite(n) ? n : fallback
}

export function OrderExchangeView({
  order,
  products,
  currencySymbol = '৳',
  onBack,
  onUpdated,
}: OrderExchangeViewProps) {
  const pending = useMemo(
    () =>
      (order.returns || []).find(
        (r) =>
          r.type === RETURN_TYPES.EXCHANGE &&
          r.status === RETURN_RECORD_STATUS.PENDING
      ) || null,
    [order.returns]
  )
  const completedExchange = useMemo(
    () =>
      (order.returns || []).find(
        (r) =>
          r.type === RETURN_TYPES.EXCHANGE &&
          r.status === RETURN_RECORD_STATUS.COMPLETED
      ) || null,
    [order.returns]
  )
  const isExchanged = order.status === 'exchanged'

  const remaining = useMemo(() => {
    // The record being edited must not count against its own allowance.
    const prior = (order.returns || [])
      .filter((r) => r.id !== pending?.id)
      .flatMap((r) =>
        r.items.map((item) => ({
          orderItemId: item.orderItemId,
          quantity: item.quantity,
          returnRecord: { status: r.status },
        }))
      )
    return remainingReturnableQty(order.items, prior)
  }, [order.items, order.returns, pending?.id])

  const productMap = useMemo(() => {
    const map = new Map<string, ExchangeProduct>()
    for (const p of products) map.set(p.id, p)
    return map
  }, [products])

  // Initialised from props rather than synced in an effect; the parent remounts
  // this view (via key) whenever the order's exchange state actually changes,
  // so in-progress edits are never clobbered by a background refetch.
  const [drafts, setDrafts] = useState<Record<string, LineDraft>>(() => {
    const next: Record<string, LineDraft> = {}
    for (const item of order.items) {
      const parsed = parseOrderItemFields(item)
      const line = pending?.items.find((l) => l.orderItemId === item.id)
      const left = remaining[item.id] ?? 0
      next[item.id] = {
        selected:
          Boolean(line) || (!pending && left > 0 && order.items.length === 1),
        quantity: String(line?.quantity ?? Math.min(1, Math.max(left, 1))),
        productId: line?.exchangeProductId || item.productId || '',
        color: line?.exchangeColor ?? parsed.color ?? '',
        size: line?.exchangeSize ?? parsed.size ?? '',
      }
    }
    return next
  })
  const [reason, setReason] = useState<string>(pending?.reason || RETURN_REASONS[0])
  const [notes, setNotes] = useState(pending?.notes || '')
  const [restocked, setRestocked] = useState(pending?.restocked !== false)
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [reopening, setReopening] = useState(false)
  const [confirmReopen, setConfirmReopen] = useState(false)

  const [editingCustomer, setEditingCustomer] = useState(false)
  const [savingCustomer, setSavingCustomer] = useState(false)
  const [customer, setCustomer] = useState(() => ({
    name: order.customerName || '',
    email: order.customerEmail || '',
    phone: order.customerPhone || '',
    address: order.shippingAddress || '',
    city: order.city || '',
    state: order.state || '',
    zipCode: order.zipCode || '',
  }))

  const update = (itemId: string, patch: Partial<LineDraft>) =>
    setDrafts((prev) => ({ ...prev, [itemId]: { ...prev[itemId], ...patch } }))

  const selectedLines = useMemo(
    () => order.items.filter((i) => drafts[i.id]?.selected),
    [order.items, drafts]
  )

  /** Net price difference: replacement value minus what was originally paid. */
  const priceDifference = useMemo(() => {
    let diff = 0
    for (const item of selectedLines) {
      const draft = drafts[item.id]
      if (!draft) continue
      const qty = toInt(draft.quantity, 0)
      const product = draft.productId ? productMap.get(draft.productId) : undefined
      const variants = product ? parseGalleryImages(product.galleryImages ?? null) : []
      const variant = variantForColor(variants, draft.color)
      const sizeRow = (variant?.sizes || []).find(
        (s) => s.label.trim().toLowerCase() === draft.size.trim().toLowerCase()
      )
      const next =
        (sizeRow?.pricingMode === 'custom' ? sizeRow.price : undefined) ??
        (variant?.pricingMode === 'custom' ? variant.price : undefined) ??
        product?.price ??
        item.price
      diff += (next - item.price) * qty
    }
    return Math.round(diff)
  }, [selectedLines, drafts, productMap])

  const buildPayloadItems = () =>
    selectedLines.map((item) => {
      const draft = drafts[item.id]
      return {
        orderItemId: item.id,
        quantity: toInt(draft.quantity, 1),
        exchangeColor: draft.color || null,
        exchangeSize: draft.size || null,
        exchangeProductId: draft.productId || null,
      }
    })

  const validate = () => {
    if (selectedLines.length === 0) {
      toast.error('Select at least one product to exchange')
      return false
    }
    for (const item of selectedLines) {
      const draft = drafts[item.id]
      const qty = toInt(draft.quantity, 0)
      const left = remaining[item.id] ?? 0
      if (qty < 1) {
        toast.error(`Quantity must be at least 1 for ${orderItemBaseName(item.productName)}`)
        return false
      }
      if (qty > left) {
        toast.error(
          `Only ${left} unit(s) left to exchange for ${orderItemBaseName(item.productName)}`
        )
        return false
      }
    }
    return true
  }

  /** Creates the pending record, or replaces the lines of the existing one. */
  const persistDraft = async (): Promise<string | null> => {
    const payload = {
      type: RETURN_TYPES.EXCHANGE,
      items: buildPayloadItems(),
      reason,
      notes,
      restocked,
    }
    const url = pending
      ? `/api/orders/${order.id}/returns/${pending.id}`
      : `/api/orders/${order.id}/returns`
    const res = await fetch(url, {
      method: pending ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      throw new Error(
        typeof data.error === 'string' ? data.error : 'Failed to save exchange'
      )
    }
    return data?.returnRecord?.id ?? pending?.id ?? null
  }

  const handleSaveDraft = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      await persistDraft()
      toast.success('Exchange saved — confirm when the goods are in hand')
      onUpdated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save exchange')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirm = async () => {
    if (!validate()) return
    setConfirming(true)
    try {
      const recordId = await persistDraft()
      if (!recordId) throw new Error('Could not resolve the exchange record')
      const res = await fetch(
        `/api/orders/${order.id}/returns/${recordId}/confirm`,
        { method: 'POST' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to confirm exchange'
        )
      }
      toast.success('Exchange confirmed — stock and totals updated')
      onUpdated()
      onBack()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to confirm exchange')
    } finally {
      setConfirming(false)
    }
  }

  const handleReopen = async () => {
    if (!completedExchange) return
    setConfirmReopen(false)
    setReopening(true)
    try {
      const res = await fetch(
        `/api/orders/${order.id}/returns/${completedExchange.id}/reopen`,
        { method: 'POST' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to reopen exchange'
        )
      }
      toast.success('Exchange reopened — you can edit and confirm it again')
      onUpdated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reopen exchange')
    } finally {
      setReopening(false)
    }
  }

  const handleSaveCustomer = async () => {
    if (!customer.name.trim()) {
      toast.error('Customer name is required')
      return
    }
    setSavingCustomer(true)
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customer.name.trim(),
          customerEmail: customer.email.trim(),
          customerPhone: customer.phone.trim(),
          shippingAddress: customer.address.trim(),
          city: customer.city.trim(),
          state: customer.state.trim(),
          zipCode: customer.zipCode.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to save customer'
        )
      }
      toast.success('Customer & address updated')
      setEditingCustomer(false)
      onUpdated()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save customer')
    } finally {
      setSavingCustomer(false)
    }
  }

  const busy = saving || confirming || reopening || savingCustomer

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4 pb-24">
      <Button
        size="sm"
        variant="outline"
        className="h-9 rounded-lg"
        onClick={onBack}
        disabled={busy}
      >
        <ArrowLeft className="mr-1.5 h-4 w-4" />
        Back to orders
      </Button>

      {/* Header */}
      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-sm">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_circle_at_0%_0%,rgba(245,158,11,0.30),transparent_55%),radial-gradient(700px_circle_at_100%_100%,rgba(16,185,129,0.20),transparent_55%)]"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4 px-6 py-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-300/90">
              Exchange
            </p>
            <h1 className="mt-1 font-mono text-xl font-bold tracking-tight sm:text-2xl">
              {order.id}
            </h1>
            <p className="mt-1 text-sm text-slate-300">{order.customerName}</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <Badge className="border-amber-400/30 bg-amber-400/15 text-xs font-semibold uppercase tracking-wider text-amber-200">
              {order.status}
            </Badge>
            <div className="sm:text-right">
              <p className="text-xs uppercase tracking-wider text-slate-400">
                Price difference
              </p>
              <p
                className={`font-mono text-xl font-bold tabular-nums ${
                  priceDifference > 0
                    ? 'text-amber-300'
                    : priceDifference < 0
                      ? 'text-emerald-300'
                      : 'text-white'
                }`}
              >
                {money(priceDifference, currencySymbol)}
              </p>
            </div>
          </div>
        </div>
      </header>

      {isExchanged && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4">
          <div>
            <p className="text-sm font-semibold text-violet-900">
              This exchange is already completed
            </p>
            <p className="text-xs text-violet-700">
              Reopening rolls stock and the order total back to how they were
              before confirmation, then lets you edit and confirm again.
            </p>
          </div>
          <Button
            size="sm"
            className="h-9 rounded-lg bg-violet-700 text-white hover:bg-violet-800"
            disabled={busy || !completedExchange}
            onClick={() => setConfirmReopen(true)}
          >
            {reopening ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="mr-1.5 h-4 w-4" />
            )}
            Reopen for editing
          </Button>
        </section>
      )}

      {/* Customer & address */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-slate-700">
            <User className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-semibold">Customer &amp; delivery address</h2>
          </div>
          {!editingCustomer ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-8 px-2 text-xs"
              disabled={busy}
              onClick={() => setEditingCustomer(true)}
            >
              <Pencil className="mr-1 h-3 w-3" />
              Edit
            </Button>
          ) : (
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-8 px-2 text-xs"
                disabled={savingCustomer}
                onClick={() => setEditingCustomer(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                className="h-8 bg-slate-900 px-2.5 text-xs text-white hover:bg-slate-800"
                disabled={savingCustomer}
                onClick={() => void handleSaveCustomer()}
              >
                {savingCustomer ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Save className="mr-1 h-3 w-3" />
                )}
                Save
              </Button>
            </div>
          )}
        </div>

        {!editingCustomer ? (
          <div className="mt-2 space-y-0.5 text-sm text-slate-600">
            <p>
              <span className="text-slate-500">Customer name: </span>
              <span className="font-medium text-slate-900">
                {order.customerName || '—'}
              </span>
            </p>
            <p>
              <span className="text-slate-500">Phone no: </span>
              <span className="font-medium text-slate-900">
                {order.customerPhone || '—'}
              </span>
            </p>
            <p>
              <span className="text-slate-500">Email: </span>
              <span className="font-medium text-slate-900">
                {order.customerEmail || '—'}
              </span>
            </p>
            <p className="flex items-start gap-1.5 pt-1">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                {[
                  order.shippingAddress,
                  [order.city, order.state].filter(Boolean).join(', '),
                  order.zipCode,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </span>
            </p>
          </div>
        ) : (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-xs text-slate-500">Name</Label>
              <Input
                value={customer.name}
                onChange={(e) => setCustomer((p) => ({ ...p, name: e.target.value }))}
                className="mt-0.5 h-9 text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-slate-500">Phone</Label>
              <Input
                value={customer.phone}
                onChange={(e) => setCustomer((p) => ({ ...p, phone: e.target.value }))}
                className="mt-0.5 h-9 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs text-slate-500">Email</Label>
              <Input
                value={customer.email}
                onChange={(e) => setCustomer((p) => ({ ...p, email: e.target.value }))}
                className="mt-0.5 h-9 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-xs text-slate-500">Address / street</Label>
              <Input
                value={customer.address}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, address: e.target.value }))
                }
                className="mt-0.5 h-9 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 sm:col-span-2">
              <div>
                <Label className="text-xs text-slate-500">City</Label>
                <Input
                  value={customer.city}
                  onChange={(e) => setCustomer((p) => ({ ...p, city: e.target.value }))}
                  className="mt-0.5 h-9 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs text-slate-500">State / zone</Label>
                <Input
                  value={customer.state}
                  onChange={(e) => setCustomer((p) => ({ ...p, state: e.target.value }))}
                  className="mt-0.5 h-9 text-sm"
                />
              </div>
              <div>
                <Label className="text-xs text-slate-500">Zip</Label>
                <Input
                  value={customer.zipCode}
                  onChange={(e) =>
                    setCustomer((p) => ({ ...p, zipCode: e.target.value }))
                  }
                  className="mt-0.5 h-9 text-sm"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Items */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-1.5 border-b border-slate-200 px-4 py-2.5">
          <Package className="h-4 w-4 text-emerald-700" />
          <h2 className="text-sm font-semibold text-slate-800">
            Products to exchange
          </h2>
        </div>

        <div className="divide-y divide-slate-100">
          {order.items.map((item) => {
            const draft = drafts[item.id]
            if (!draft) return null
            const left = remaining[item.id] ?? 0
            const parsed = parseOrderItemFields(item)
            const product = draft.productId
              ? productMap.get(draft.productId)
              : undefined
            const variants = product
              ? parseGalleryImages(product.galleryImages ?? null)
              : []
            const colorOptions = variants.map((v) => v.name)
            const sizeOptions = (
              variantForColor(variants, draft.color)?.sizes || []
            ).map((s) => s.label)
            const swapped =
              Boolean(draft.productId) && draft.productId !== item.productId

            return (
              <div key={item.id} className="p-4">
                <div className="flex flex-wrap items-start gap-3">
                  <Checkbox
                    checked={draft.selected}
                    disabled={left <= 0 || busy}
                    onCheckedChange={(v) =>
                      update(item.id, { selected: v === true })
                    }
                    className="mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">
                      {orderItemBaseName(item.productName)}
                    </p>
                    <p className="text-xs text-slate-500">
                      Originally {parsed.color || '—'}
                      {parsed.size ? ` · ${parsed.size}` : ''} · {item.quantity} ×{' '}
                      {money(item.price, currencySymbol)}
                      {left <= 0 ? ' · nothing left to exchange' : ` · ${left} available`}
                    </p>
                  </div>
                </div>

                {draft.selected && (
                  <div className="mt-3 grid gap-3 pl-7 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <Label className="text-xs text-slate-500">
                        Replacement product
                      </Label>
                      <div className="mt-0.5">
                        <ProductCombobox
                          products={products}
                          value={draft.productId}
                          currencySymbol={currencySymbol}
                          disabled={busy}
                          onChange={(value) => {
                            // Variant choices belong to the previous product.
                            update(item.id, {
                              productId: value,
                              color: '',
                              size: '',
                            })
                          }}
                        />
                      </div>
                      {swapped && (
                        <p className="mt-1 text-xs text-amber-700">
                          Swapping to a different product
                        </p>
                      )}
                    </div>

                    <div className="sm:col-span-3">
                      <Label className="text-xs text-slate-500">Color</Label>
                      {colorOptions.length > 0 ? (
                        <Select
                          value={draft.color || undefined}
                          onValueChange={(v) => update(item.id, { color: v, size: '' })}
                        >
                          <SelectTrigger className="mt-0.5 h-9 text-sm">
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
                          onChange={(e) => update(item.id, { color: e.target.value })}
                          className="mt-0.5 h-9 text-sm"
                          placeholder="Color"
                        />
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <Label className="text-xs text-slate-500">Size</Label>
                      {sizeOptions.length > 0 ? (
                        <Select
                          value={draft.size || undefined}
                          onValueChange={(v) => update(item.id, { size: v })}
                        >
                          <SelectTrigger className="mt-0.5 h-9 text-sm">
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
                          onChange={(e) => update(item.id, { size: e.target.value })}
                          className="mt-0.5 h-9 text-sm"
                          placeholder="Size"
                        />
                      )}
                    </div>

                    <div className="sm:col-span-2">
                      <Label className="text-xs text-slate-500">Qty</Label>
                      <Input
                        type="number"
                        min={1}
                        max={Math.max(1, left)}
                        value={draft.quantity}
                        onChange={(e) =>
                          update(item.id, { quantity: e.target.value })
                        }
                        className="mt-0.5 h-9 text-right text-sm tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Reason & notes */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <Label className="text-xs text-slate-500">Reason</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger className="mt-0.5 h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RETURN_REASONS.map((r) => (
                <SelectItem key={r} value={r} className="text-sm">
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
            <div>
              <Label htmlFor="restock" className="text-sm font-medium text-slate-800">
                Restock returned units
              </Label>
              <p className="text-xs text-slate-500">
                Adds the returned goods back to inventory on confirm.
              </p>
            </div>
            <Switch id="restock" checked={restocked} onCheckedChange={setRestocked} />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <Label className="text-xs text-slate-500">Notes</Label>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            className="mt-0.5 text-sm"
            placeholder="Anything worth recording about this exchange…"
          />
        </div>
      </section>

      {/* Actions */}
      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-lg backdrop-blur">
        <div className="text-sm text-slate-600">
          {selectedLines.length} product{selectedLines.length === 1 ? '' : 's'} selected
          <Separator orientation="vertical" className="mx-2 inline-block h-4" />
          <span className="font-semibold text-slate-900">
            Difference {money(priceDifference, currencySymbol)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            className="h-10 rounded-lg"
            disabled={busy || isExchanged}
            onClick={() => void handleSaveDraft()}
          >
            {saving ? (
              <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-1.5 h-4 w-4" />
            )}
            Save draft
          </Button>
          <Button
            size="sm"
            className="h-10 min-w-[190px] rounded-lg bg-amber-700 px-6 text-sm text-white hover:bg-amber-800"
            disabled={busy || isExchanged}
            onClick={() => void handleConfirm()}
          >
            {confirming ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Confirming…
              </>
            ) : (
              <>
                <ArrowLeftRight className="mr-2 h-4 w-4" />
                Confirm exchange
              </>
            )}
          </Button>
        </div>
      </div>

      <Dialog open={confirmReopen} onOpenChange={setConfirmReopen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-violet-600" />
              Reopen this exchange?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              The order returns to the Exchanging tab so you can edit and confirm
              it again.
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
              disabled={reopening}
              onClick={() => setConfirmReopen(false)}
            >
              Cancel
            </Button>
            <Button
              className="bg-violet-700 text-white hover:bg-violet-800"
              disabled={reopening}
              onClick={() => void handleReopen()}
            >
              {reopening ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="mr-1.5 h-4 w-4" />
              )}
              Reopen exchange
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
