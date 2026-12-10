/**
 * Single source of truth for order money maths.
 *
 * Every surface (admin editor, invoice, API) must compute totals the same way
 * or the figures drift. The stored contract is:
 *
 *   totalAmount = subtotal - itemsDiscount - orderDiscount + shipping
 *
 * `shipping` is not a column; it is whatever remains once the discounted goods
 * are subtracted from the stored total. Keeping it derived means existing
 * orders (discount = 0) read back exactly as before this feature landed.
 */

export type MoneyLine = {
  price: number
  quantity: number
  discount?: number | null
}

export type MoneyOrder = {
  totalAmount: number
  discount?: number | null
  items: MoneyLine[]
  /**
   * Needed for partial delivery, where the stored total is the courier fee
   * alone and shipping therefore cannot be inferred from the goods.
   */
  status?: string | null
}

import { orderGoodsReturned } from '@/lib/order-status'

export function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100
}

/** Line value before its discount. */
export function lineGross(item: MoneyLine): number {
  return round2((Number(item.price) || 0) * (Number(item.quantity) || 0))
}

/** Line discount, clamped so a line can never go negative. */
export function lineDiscount(item: MoneyLine): number {
  const raw = Math.max(0, Number(item.discount) || 0)
  return round2(Math.min(raw, lineGross(item)))
}

/** Line value after its discount. */
export function lineNet(item: MoneyLine): number {
  return round2(lineGross(item) - lineDiscount(item))
}

export type OrderTotals = {
  /** Sum of line values before any discount. */
  subtotal: number
  /** Sum of per-line discounts. */
  itemsDiscount: number
  /** Order-level discount on top of the line discounts. */
  orderDiscount: number
  /** itemsDiscount + orderDiscount. */
  totalDiscount: number
  /** Derived delivery charge. */
  shipping: number
  /**
   * Net goods value the customer is not being charged for — non-zero only on
   * a partial delivery, where the parcel came back but the courier fee stood.
   */
  goodsWaived: number
  /** subtotal - totalDiscount - goodsWaived + shipping. */
  total: number
}

export function orderTotals(order: MoneyOrder): OrderTotals {
  const subtotal = round2(
    order.items.reduce((sum, item) => sum + lineGross(item), 0),
  )
  const itemsDiscount = round2(
    order.items.reduce((sum, item) => sum + lineDiscount(item), 0),
  )
  // Never discount more than the goods are worth.
  const orderDiscount = round2(
    Math.min(Math.max(0, Number(order.discount) || 0), Math.max(0, subtotal - itemsDiscount)),
  )
  const totalDiscount = round2(itemsDiscount + orderDiscount)

  // Partial delivery stores the courier fee as the whole total, so shipping is
  // the total itself and the net goods value is waived. Deriving shipping as
  // (total − goods) here would go negative and clamp to zero.
  if (orderGoodsReturned(order.status)) {
    const shipping = Math.max(0, round2(Number(order.totalAmount) || 0))
    return {
      subtotal,
      itemsDiscount,
      orderDiscount,
      totalDiscount,
      shipping,
      goodsWaived: Math.max(0, round2(subtotal - totalDiscount)),
      total: shipping,
    }
  }

  const shipping = Math.max(
    0,
    round2((Number(order.totalAmount) || 0) - subtotal + totalDiscount),
  )
  return {
    subtotal,
    itemsDiscount,
    orderDiscount,
    totalDiscount,
    shipping,
    goodsWaived: 0,
    total: round2(subtotal - totalDiscount + shipping),
  }
}

/** Recompute the stored total from its parts. */
export function composeTotal(opts: {
  subtotal: number
  totalDiscount: number
  shipping: number
}): number {
  return Math.max(
    0,
    round2(opts.subtotal - opts.totalDiscount + opts.shipping),
  )
}

/**
 * Stored total for a given set of lines, keeping shipping and the order-level
 * discount fixed. Used by the item routes after an add / edit / remove.
 */
export function totalForItems(opts: {
  items: MoneyLine[]
  orderDiscount: number
  shipping: number
}): number {
  const subtotal = round2(
    opts.items.reduce((sum, item) => sum + lineGross(item), 0),
  )
  const itemsDiscount = round2(
    opts.items.reduce((sum, item) => sum + lineDiscount(item), 0),
  )
  const orderDiscount = Math.min(
    Math.max(0, Number(opts.orderDiscount) || 0),
    Math.max(0, subtotal - itemsDiscount),
  )
  return composeTotal({
    subtotal,
    totalDiscount: round2(itemsDiscount + orderDiscount),
    shipping: opts.shipping,
  })
}

/**
 * Resolve a percentage or fixed-amount entry to a concrete money value.
 * Percentages are stored resolved so an invoice always shows a real figure.
 */
export function resolveDiscountInput(
  value: number,
  mode: 'amount' | 'percent',
  base: number,
): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  if (mode === 'percent') {
    const pct = Math.min(100, Math.max(0, value))
    return round2((base * pct) / 100)
  }
  return round2(Math.min(Math.max(0, value), Math.max(0, base)))
}
