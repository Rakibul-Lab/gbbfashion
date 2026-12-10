import {
  buildOrderItemProductName,
  parseOrderItemFields,
} from '@/lib/order-items'
import { resolveProductColorVariants } from '@/lib/product-colors'
import { resolveVariantPricing } from '@/lib/product-pricing'

export const RETURN_TYPES = {
  RETURN: 'return',
  EXCHANGE: 'exchange',
} as const

export type ReturnType = (typeof RETURN_TYPES)[keyof typeof RETURN_TYPES]

export const RETURN_RECORD_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
} as const

export type ReturnRecordStatus =
  (typeof RETURN_RECORD_STATUS)[keyof typeof RETURN_RECORD_STATUS]

export const ORDER_RETURN_PHASE = {
  RETURNING: 'returning',
  EXCHANGING: 'exchanging',
  RETURNED: 'returned',
  EXCHANGED: 'exchanged',
} as const

export const RETURN_REASONS = [
  'Wrong size',
  'Wrong color',
  'Damaged / defective',
  'Not as described',
  'Changed mind',
  'Other',
] as const

export type ReturnLineInput = {
  orderItemId: string
  quantity: number
  exchangeColor?: string | null
  exchangeSize?: string | null
}

export function isReturnType(value: unknown): value is ReturnType {
  return value === RETURN_TYPES.RETURN || value === RETURN_TYPES.EXCHANGE
}

/** How many units of each order line are still eligible for return/exchange. */
export function remainingReturnableQty(
  orderItems: { id: string; quantity: number }[],
  priorReturnItems: {
    orderItemId: string
    quantity: number
    returnRecord?: { status?: string }
  }[]
): Record<string, number> {
  const remaining: Record<string, number> = {}
  for (const item of orderItems) {
    remaining[item.id] = item.quantity
  }
  for (const ri of priorReturnItems) {
    if (ri.returnRecord?.status === RETURN_RECORD_STATUS.CANCELLED) continue
    remaining[ri.orderItemId] = Math.max(
      0,
      (remaining[ri.orderItemId] ?? 0) - ri.quantity
    )
  }
  return remaining
}

export function buildExchangeProductName(
  originalProductName: string,
  color?: string | null,
  size?: string | null
) {
  const parsed = parseOrderItemFields({
    productName: originalProductName,
    quantity: 1,
    price: 0,
  })
  return buildOrderItemProductName(parsed.baseName, color, size)
}

/**
 * Name for the replacement line.
 *
 * When the exchange swaps to a different product, that product's own name is
 * the base; otherwise the original line's base name is kept so an unrelated
 * suffix is never invented.
 */
export function resolveExchangeProductName(opts: {
  originalProductName: string
  replacementProductName?: string | null
  color?: string | null
  size?: string | null
}): string {
  const replacement = opts.replacementProductName?.trim()
  if (replacement) {
    return buildOrderItemProductName(replacement, opts.color, opts.size)
  }
  return buildExchangeProductName(
    opts.originalProductName,
    opts.color,
    opts.size
  )
}

/** True when this exchange line moves to a different product entirely. */
export function isProductSwap(
  originalProductId: string | null | undefined,
  exchangeProductId: string | null | undefined
): boolean {
  return Boolean(exchangeProductId) && exchangeProductId !== originalProductId
}

/** Unit price for a product color/size from catalog (falls back to product / line price). */
export function resolveExchangeUnitPrice(
  product: {
    price: number
    originalPrice?: number | null
    galleryImages?: string | null
    colors?: string | null
    image?: string
    secondaryImage?: string | null
  } | null | undefined,
  color?: string | null,
  size?: string | null,
  fallbackPrice = 0
): number {
  if (!product) {
    return Math.round((Number(fallbackPrice) || 0) * 100) / 100
  }
  const variants = resolveProductColorVariants({
    ...product,
    image: product.image || '',
  })
  const colorKey = (color || '').trim().toLowerCase()
  const variant =
    (colorKey
      ? variants.find((v) => v.name.trim().toLowerCase() === colorKey)
      : null) ||
    variants[0] ||
    null
  const pricing = resolveVariantPricing(
    variant,
    size,
    product.price,
    product.originalPrice ?? null
  )
  return Math.round(pricing.price * 100) / 100
}

// orderTotalFromItems was removed: it inferred shipping as
// (previousTotal − oldSubtotal), which is only correct on an order with no
// discounts. Use orderTotals / totalForItems from lib/order-money instead —
// they are the single source of truth for subtotal, discounts and shipping.

/** Pending RMA moves the order into a confirmation phase. */
export function resolveStatusAfterPendingReturn(type: ReturnType): 'returning' | 'exchanging' {
  return type === RETURN_TYPES.EXCHANGE
    ? ORDER_RETURN_PHASE.EXCHANGING
    : ORDER_RETURN_PHASE.RETURNING
}

/** After a return/exchange is confirmed, decide fulfillment status. */
export function resolveStatusAfterReturn(args: {
  type: ReturnType
  orderItemQty: number
  totalReturnedQty: number
}): 'delivered' | 'returned' | 'exchanged' {
  const fullyHandled = args.totalReturnedQty >= args.orderItemQty
  if (!fullyHandled) return 'delivered'
  return args.type === RETURN_TYPES.EXCHANGE
    ? ORDER_RETURN_PHASE.EXCHANGED
    : ORDER_RETURN_PHASE.RETURNED
}

export function isReturnPendingStatus(status: string) {
  return (
    status === ORDER_RETURN_PHASE.RETURNING ||
    status === ORDER_RETURN_PHASE.EXCHANGING
  )
}

export function isReturnFinalStatus(status: string) {
  return (
    status === ORDER_RETURN_PHASE.RETURNED ||
    status === ORDER_RETURN_PHASE.EXCHANGED
  )
}
