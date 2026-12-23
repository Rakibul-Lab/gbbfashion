'use client'

import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Loader2,
  MapPin,
  Package,
  Plus,
  Tag,
  Trash2,
  Truck,
  User,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { ProductCombobox } from '@/components/product-combobox'
import {
  parseGalleryImages,
  type ProductColorVariant,
} from '@/lib/product-colors'
import { toast } from 'sonner'

export type AddOrderProduct = {
  id: string
  name: string
  price: number
  image?: string
  category?: string
  stock?: number
  galleryImages?: string | null
}

type LineDraft = {
  key: string
  productId: string
  color: string
  size: string
  quantity: string
  price: string
}

type CustomerDraft = {
  name: string
  phone: string
  email: string
  address: string
  city: string
  state: string
  zipCode: string
}

const EMPTY_CUSTOMER: CustomerDraft = {
  name: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  state: '',
  zipCode: '',
}

let lineCounter = 0
function newLine(): LineDraft {
  lineCounter += 1
  return {
    key: `line-${Date.now()}-${lineCounter}`,
    productId: '',
    color: '',
    size: '',
    quantity: '1',
    price: '',
  }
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

function formatMoney(amount: number, symbol: string) {
  return `${symbol}${amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`
}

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

function productDefinesSizes(variants: ProductColorVariant[]): boolean {
  return variants.some((v) => (v.sizes?.length ?? 0) > 0)
}

function defaultColorForProduct(variants: ProductColorVariant[]): string {
  return variants.length === 1 ? variants[0].name : ''
}

interface AddOrderPageProps {
  products: AddOrderProduct[]
  currencySymbol?: string
  deliveryCharge?: number
  freeDeliveryMin?: number
  onBack: () => void
  onCreated?: (order: { id: string }) => void
}

export function AddOrderPage({
  products,
  currencySymbol = '৳',
  deliveryCharge = 0,
  freeDeliveryMin = 0,
  onBack,
  onCreated,
}: AddOrderPageProps) {
  const [customer, setCustomer] = useState<CustomerDraft>(EMPTY_CUSTOMER)
  const [lines, setLines] = useState<LineDraft[]>(() => [newLine()])
  const [status, setStatus] = useState<'pending' | 'processing' | 'shipped' | 'delivered'>(
    'pending',
  )
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'paid'>('unpaid')
  const [shipping, setShipping] = useState('')
  const [shippingTouched, setShippingTouched] = useState(false)
  const [discount, setDiscount] = useState('')
  const [saving, setSaving] = useState(false)

  const productMap = useMemo(() => {
    const map = new Map<string, AddOrderProduct>()
    for (const p of products) map.set(p.id, p)
    return map
  }, [products])

  const updateLine = (key: string, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    )
  }

  const addLine = () => setLines((prev) => [...prev, newLine()])

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length <= 1 ? prev : prev.filter((l) => l.key !== key)))
  }

  const subtotal = useMemo(
    () =>
      lines.reduce((sum, line) => {
        const product = line.productId ? productMap.get(line.productId) : undefined
        const quantity = Math.max(0, parseIntegerField(line.quantity, 0))
        const price = line.price.trim()
          ? Math.max(0, parseIntegerField(line.price, 0))
          : Math.round(product?.price ?? 0)
        return sum + price * quantity
      }, 0),
    [lines, productMap],
  )

  const autoShipping = subtotal >= freeDeliveryMin ? 0 : deliveryCharge
  const shippingValue = shippingTouched
    ? Math.max(0, parseIntegerField(shipping, 0))
    : autoShipping
  const discountValue = Math.min(
    Math.max(0, parseIntegerField(discount, 0)),
    Math.max(0, subtotal),
  )
  const total = Math.max(0, subtotal - discountValue + shippingValue)

  const handleSubmit = async () => {
    if (!customer.name.trim()) {
      toast.error('Customer name is required')
      return
    }
    if (!customer.phone.trim()) {
      toast.error('Customer phone is required')
      return
    }
    if (!customer.address.trim()) {
      toast.error('Shipping address is required')
      return
    }
    if (!customer.city.trim()) {
      toast.error('City is required')
      return
    }
    if (!customer.state.trim()) {
      toast.error('State / zone is required')
      return
    }

    const seen = new Set<string>()
    const items: Array<{
      productId: string
      color: string
      size: string
      quantity: number
      price?: number
    }> = []

    for (const line of lines) {
      if (!line.productId) {
        toast.error('Select a product for every line, or remove the empty line')
        return
      }
      const quantity = parseIntegerField(line.quantity, 0)
      if (!line.quantity.trim() || quantity < 1) {
        toast.error('Quantity must be a whole number of at least 1')
        return
      }
      if (line.price.trim() && parseIntegerField(line.price, 0) < 0) {
        toast.error('Price must be zero or greater')
        return
      }

      const variantKey = `${line.productId}::${line.color.trim().toLowerCase()}::${line.size.trim().toLowerCase()}`
      if (seen.has(variantKey)) {
        toast.error('The same product and variant is listed twice — combine the lines')
        return
      }
      seen.add(variantKey)

      items.push({
        productId: line.productId,
        color: line.color.trim(),
        size: line.size.trim(),
        quantity,
        price: line.price.trim() ? parseIntegerField(line.price, 0) : undefined,
      })
    }

    setSaving(true)
    try {
      const res = await fetch('/api/admin/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customer.name.trim(),
          customerPhone: customer.phone.trim(),
          customerEmail: customer.email.trim(),
          shippingAddress: customer.address.trim(),
          city: customer.city.trim(),
          state: customer.state.trim(),
          zipCode: customer.zipCode.trim(),
          status,
          paymentStatus,
          shipping: shippingValue,
          discount: discountValue,
          items,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Failed to create order',
        )
      }
      toast.success(`Order ${data.id} created`)
      onCreated?.(data)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to create order')
    } finally {
      setSaving(false)
    }
  }

  const cardClass = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3'

  return (
    <div className="mx-auto w-full max-w-6xl pb-28 space-y-4">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-lg h-8"
        disabled={saving}
        onClick={onBack}
      >
        <ArrowLeft className="h-3.5 w-3.5 mr-1.5" />
        Back to orders
      </Button>

      <header className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-sm">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(900px_circle_at_0%_0%,rgba(16,185,129,0.30),transparent_55%),radial-gradient(700px_circle_at_100%_100%,rgba(20,184,166,0.22),transparent_55%)]"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/90">
              Manual entry
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              Add order
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Enter a customer order by hand. Stock is deducted when the order is created.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 backdrop-blur-sm sm:text-right">
            <p className="text-xs uppercase tracking-wider text-slate-400">Order total</p>
            <p className="font-mono text-xl font-bold tabular-nums text-white">
              {formatMoney(total, currencySymbol)}
            </p>
          </div>
        </div>
      </header>

      {/* Customer + Address */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <div className="flex items-center gap-1.5 text-slate-700">
            <User className="h-3.5 w-3.5 text-emerald-700" />
            <h2 className="text-sm font-semibold">Customer</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="add-order-name">Name *</Label>
              <Input
                id="add-order-name"
                value={customer.name}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Customer name"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-order-phone">Phone *</Label>
              <Input
                id="add-order-phone"
                value={customer.phone}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="01XXXXXXXXX"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-order-email">Email</Label>
              <Input
                id="add-order-email"
                type="email"
                value={customer.email}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, email: e.target.value }))
                }
                placeholder="Optional"
              />
            </div>
          </div>
        </section>

        <section className={cardClass}>
          <div className="flex items-center gap-1.5 text-slate-700">
            <MapPin className="h-3.5 w-3.5 text-emerald-700" />
            <h2 className="text-sm font-semibold">Shipping Address</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
            <div className="space-y-1.5 sm:col-span-6">
              <Label htmlFor="add-order-address">Address / Street *</Label>
              <Input
                id="add-order-address"
                value={customer.address}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, address: e.target.value }))
                }
                placeholder="House, street, area"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="add-order-city">City *</Label>
              <Input
                id="add-order-city"
                value={customer.city}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, city: e.target.value }))
                }
                placeholder="City"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="add-order-state">State / Zone *</Label>
              <Input
                id="add-order-state"
                value={customer.state}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, state: e.target.value }))
                }
                placeholder="District / zone"
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="add-order-zip">ZIP / Postal code</Label>
              <Input
                id="add-order-zip"
                value={customer.zipCode}
                disabled={saving}
                onChange={(e) =>
                  setCustomer((p) => ({ ...p, zipCode: e.target.value }))
                }
                placeholder="Optional"
              />
            </div>
          </div>
        </section>
      </div>

      {/* Items */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-1.5">
            <Package className="h-3.5 w-3.5 text-emerald-700" />
            <h2 className="text-sm font-semibold text-slate-800">
              Items ({lines.length})
            </h2>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 rounded-lg border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            disabled={saving}
            onClick={addLine}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Add item
          </Button>
        </div>

        <div className="p-4 space-y-3">
          {lines.map((line, index) => {
            const product = line.productId ? productMap.get(line.productId) : undefined
            const variants = product
              ? parseGalleryImages(product.galleryImages ?? null)
              : []
            const colorOptions = variants.map((v) => v.name)
            const sizeOptions = sizeLabelsForColor(variants, line.color)
            const awaitingColorForSizes =
              sizeOptions.length === 0 &&
              productDefinesSizes(variants) &&
              !line.color.trim()
            const quantity = Math.max(0, parseIntegerField(line.quantity, 0))
            const unitPrice = line.price.trim()
              ? Math.max(0, parseIntegerField(line.price, 0))
              : Math.round(product?.price ?? 0)
            const lineTotal = unitPrice * quantity

            return (
              <div
                key={line.key}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-3"
              >
                <div className="flex items-end gap-2">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <Label className="text-xs text-slate-500 font-medium">
                      Product *
                    </Label>
                    <ProductCombobox
                      products={products}
                      value={line.productId}
                      currencySymbol={currencySymbol}
                      disabled={saving}
                      onChange={(value) => {
                        const picked = productMap.get(value)
                        const pickedVariants = picked
                          ? parseGalleryImages(picked.galleryImages ?? null)
                          : []
                        updateLine(line.key, {
                          productId: value,
                          color: defaultColorForProduct(pickedVariants),
                          size: '',
                          price:
                            picked !== undefined
                              ? String(Math.round(picked.price))
                              : line.price,
                        })
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-9 w-9 p-0 rounded-lg text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200 shrink-0"
                    disabled={saving || lines.length <= 1}
                    title={
                      lines.length <= 1
                        ? 'An order needs at least one product'
                        : `Remove item ${index + 1}`
                    }
                    aria-label={`Remove item ${index + 1}`}
                    onClick={() => removeLine(line.key)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 font-medium">Color</Label>
                    {colorOptions.length > 0 ? (
                      <Select
                        value={line.color || undefined}
                        disabled={saving}
                        onValueChange={(value) =>
                          updateLine(line.key, { color: value, size: '' })
                        }
                      >
                        <SelectTrigger className="h-9 text-sm bg-white">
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
                        value={line.color}
                        disabled={saving}
                        onChange={(e) =>
                          updateLine(line.key, { color: e.target.value })
                        }
                        className="h-9 text-sm bg-white"
                        placeholder="Color"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 font-medium">Size</Label>
                    {awaitingColorForSizes ? (
                      <div
                        className="flex h-9 items-center rounded-md border border-dashed border-slate-300 bg-white px-2 text-xs text-slate-400"
                        title="This product defines sizes per colour — pick a colour first"
                      >
                        Pick colour first
                      </div>
                    ) : sizeOptions.length > 0 ? (
                      <Select
                        value={line.size || undefined}
                        disabled={saving}
                        onValueChange={(value) =>
                          updateLine(line.key, { size: value })
                        }
                      >
                        <SelectTrigger className="h-9 text-sm bg-white">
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
                        value={line.size}
                        disabled={saving}
                        onChange={(e) =>
                          updateLine(line.key, { size: e.target.value })
                        }
                        className="h-9 text-sm bg-white"
                        placeholder="Size"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 font-medium">Qty</Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={line.quantity}
                      disabled={saving}
                      onChange={(e) =>
                        updateLine(line.key, {
                          quantity: sanitizeIntegerInput(e.target.value),
                        })
                      }
                      className="h-9 text-sm bg-white px-2 text-right tabular-nums"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-500 font-medium">
                      Price ({currencySymbol})
                    </Label>
                    <Input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={line.price}
                      disabled={saving}
                      onChange={(e) =>
                        updateLine(line.key, {
                          price: sanitizeIntegerInput(e.target.value),
                        })
                      }
                      className="h-9 text-sm bg-white px-2 text-right tabular-nums"
                      placeholder="Product price"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="truncate">
                    {product ? (
                      <>
                        {product.name}
                        {line.color.trim() ? ` · ${line.color.trim()}` : ''}
                        {line.size.trim() ? ` · ${line.size.trim()}` : ''}
                      </>
                    ) : (
                      'No product selected yet'
                    )}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatMoney(lineTotal, currencySymbol)}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Order details + Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cardClass}>
          <h2 className="text-sm font-semibold text-slate-900">Order details</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Order status</Label>
              <Select
                value={status}
                disabled={saving}
                onValueChange={(value) =>
                  setStatus(
                    value === 'processing' ||
                      value === 'shipped' ||
                      value === 'delivered'
                      ? value
                      : 'pending',
                  )
                }
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="processing">Processing</SelectItem>
                  <SelectItem value="shipped">Shipped</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Payment status</Label>
              <Select
                value={paymentStatus}
                disabled={saving}
                onValueChange={(value) =>
                  setPaymentStatus(value === 'paid' ? 'paid' : 'unpaid')
                }
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unpaid">Unpaid (COD)</SelectItem>
                  <SelectItem value="paid">Paid (cash received)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="add-order-shipping" className="flex items-center gap-1">
                <Truck className="h-3 w-3 text-slate-400" />
                Delivery charge ({currencySymbol})
              </Label>
              <Input
                id="add-order-shipping"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={shippingTouched ? shipping : String(autoShipping)}
                disabled={saving}
                onChange={(e) => {
                  setShippingTouched(true)
                  setShipping(sanitizeIntegerInput(e.target.value))
                }}
                className="h-9 text-sm text-right tabular-nums"
              />
              {!shippingTouched && freeDeliveryMin > 0 ? (
                <p className="text-[11px] text-slate-400">
                  Auto: free from {formatMoney(freeDeliveryMin, currencySymbol)}
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="add-order-discount" className="flex items-center gap-1">
                <Tag className="h-3 w-3 text-emerald-600" />
                Order discount ({currencySymbol})
              </Label>
              <Input
                id="add-order-discount"
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={discount}
                disabled={saving}
                onChange={(e) => setDiscount(sanitizeIntegerInput(e.target.value))}
                className="h-9 text-sm text-right tabular-nums"
                placeholder="0"
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Payment method is Cash on Delivery. You can change status, mark cash
            received, or edit the order afterwards from the Orders list.
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 shadow-sm space-y-2 text-sm h-fit">
          <h2 className="text-sm font-semibold text-slate-900">Summary</h2>
          <div className="flex justify-between">
            <span className="text-slate-500">Subtotal</span>
            <span className="tabular-nums font-medium text-slate-900">
              {formatMoney(subtotal, currencySymbol)}
            </span>
          </div>
          {discountValue > 0 ? (
            <div className="flex justify-between">
              <span className="text-emerald-700">Discount</span>
              <span className="tabular-nums font-medium text-emerald-700">
                −{formatMoney(discountValue, currencySymbol)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between">
            <span className="text-slate-500">Delivery</span>
            <span className="tabular-nums font-medium text-slate-900">
              {shippingValue === 0
                ? 'Free'
                : formatMoney(shippingValue, currencySymbol)}
            </span>
          </div>
          <Separator className="my-1" />
          <div className="flex justify-between items-center">
            <span className="font-semibold text-slate-900">Total</span>
            <span className="font-bold text-slate-900 tabular-nums">
              {formatMoney(total, currencySymbol)}
            </span>
          </div>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-lg backdrop-blur flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="outline"
          className="rounded-lg"
          disabled={saving}
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Cancel
        </Button>
        <Button
          type="button"
          className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white min-w-[160px]"
          disabled={saving}
          onClick={() => void handleSubmit()}
        >
          {saving ? (
            <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
          ) : (
            <Plus className="h-4 w-4 mr-1.5" />
          )}
          Create order
        </Button>
      </div>
    </div>
  )
}
