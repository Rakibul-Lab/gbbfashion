import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { db } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import {
  buildOrderItemProductName,
  orderItemBaseName,
  orderStockLinesEqual,
  parseOrderItemFields,
  toOrderStockLine,
} from '@/lib/order-items'
import { orderTotals, totalForItems } from '@/lib/order-money'
import {
  deductStockForOrderItems,
  restoreStockForOrderItems,
} from '@/lib/order-stock'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * Editing or removing a line on someone's order is admin-only, matching the
 * POST sibling in ../route.ts. Returns the refusal response, or null to proceed.
 */
async function requireAdmin(): Promise<NextResponse | null> {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'admin') {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return null
}

type ItemPatchBody = {
  productId?: unknown
  color?: unknown
  size?: unknown
  quantity?: unknown
  price?: unknown
  discount?: unknown
}

function parsePatch(body: ItemPatchBody) {
  const productId =
    typeof body.productId === 'string' && body.productId.trim()
      ? body.productId.trim()
      : undefined
  const color = typeof body.color === 'string' ? body.color.trim() : undefined
  const size = typeof body.size === 'string' ? body.size.trim() : undefined
  const quantity = Number(body.quantity)
  const price = Number(body.price)
  const discount = Number(body.discount)

  if (body.discount !== undefined) {
    if (!Number.isFinite(discount) || discount < 0) {
      return { error: 'Discount must be zero or greater' as const }
    }
  }

  if (body.quantity !== undefined) {
    if (!Number.isFinite(quantity) || quantity < 1 || !Number.isInteger(quantity)) {
      return { error: 'Quantity must be a whole number of at least 1' as const }
    }
  }
  if (body.price !== undefined) {
    if (!Number.isFinite(price) || price < 0) {
      return { error: 'Price must be zero or greater' as const }
    }
  }

  return {
    productId,
    color,
    size,
    quantity: body.quantity !== undefined ? Math.floor(quantity) : undefined,
    price: body.price !== undefined ? Math.round(price * 100) / 100 : undefined,
    discount:
      body.discount !== undefined ? Math.round(discount * 100) / 100 : undefined,
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const denied = await requireAdmin()
    if (denied) return denied

    const { id: orderId, itemId } = await params
    const body = (await request.json()) as ItemPatchBody
    const patch = parsePatch(body)

    if ('error' in patch) {
      return NextResponse.json({ error: patch.error }, { status: 400 })
    }

    if (
      patch.productId === undefined &&
      patch.color === undefined &&
      patch.size === undefined &&
      patch.quantity === undefined &&
      patch.price === undefined &&
      patch.discount === undefined
    ) {
      return NextResponse.json({ error: 'No fields to update' }, { status: 400 })
    }

    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    if (order.status !== 'pending') {
      return NextResponse.json(
        { error: 'Only pending orders can be edited' },
        { status: 400 },
      )
    }

    const itemIndex = order.items.findIndex((row) => row.id === itemId)
    if (itemIndex < 0) {
      return NextResponse.json({ error: 'Order item not found' }, { status: 404 })
    }

    const existing = order.items[itemIndex]
    const parsed = parseOrderItemFields(existing)

    // Swapping the line to a different product rebases the stored name on that
    // product's name; otherwise the existing base name is kept.
    const productChanged =
      patch.productId !== undefined && patch.productId !== existing.productId
    let nextProductId = existing.productId
    let baseName = orderItemBaseName(existing.productName)
    let replacementPrice: number | undefined

    if (productChanged) {
      const replacement = await db.product.findUnique({
        where: { id: patch.productId as string },
      })
      if (!replacement) {
        return NextResponse.json({ error: 'Product not found' }, { status: 404 })
      }
      nextProductId = replacement.id
      baseName = replacement.name
      replacementPrice = replacement.price
    }

    const nextColor = patch.color !== undefined ? patch.color : parsed.color
    const nextSize = patch.size !== undefined ? patch.size : parsed.size
    const nextQuantity = patch.quantity ?? parsed.quantity
    // On a product swap with no explicit price, fall back to the new product's
    // price rather than silently carrying over the old product's.
    const nextPrice = patch.price ?? replacementPrice ?? parsed.price
    // A product swap invalidates a discount that was sized against the old price.
    const nextDiscount =
      patch.discount ?? (productChanged ? 0 : existing.discount ?? 0)
    const nextProductName = buildOrderItemProductName(baseName, nextColor, nextSize)

    const oldStockLine = toOrderStockLine({
      productId: existing.productId,
      productName: existing.productName,
      quantity: existing.quantity,
    })
    const newStockLine = toOrderStockLine({
      productId: nextProductId,
      productName: nextProductName,
      quantity: nextQuantity,
      color: nextColor || null,
      size: nextSize || null,
    })

    // Compared independently: a line whose product was deleted has no old line
    // to restore, but the replacement must still be deducted.
    const stockChanged =
      !oldStockLine ||
      !newStockLine ||
      !orderStockLinesEqual(oldStockLine, newStockLine)

    // Shipping is held constant across the edit; it is whatever the stored
    // total implied before the change.
    const { shipping } = orderTotals(order)
    const nextTotal = totalForItems({
      items: order.items.map((row, i) =>
        i === itemIndex
          ? { price: nextPrice, quantity: nextQuantity, discount: nextDiscount }
          : row,
      ),
      orderDiscount: order.discount ?? 0,
      shipping,
    })

    const updated = await db.$transaction(async (tx) => {
      if (stockChanged) {
        if (oldStockLine) {
          await restoreStockForOrderItems(tx, [oldStockLine])
        }
        if (newStockLine) {
          await deductStockForOrderItems(tx, [newStockLine])
        }
      }

      await tx.orderItem.update({
        where: { id: itemId },
        data: {
          productId: nextProductId,
          productName: nextProductName,
          quantity: nextQuantity,
          price: nextPrice,
          discount: nextDiscount,
        },
      })

      return tx.order.update({
        where: { id: orderId },
        data: { totalAmount: nextTotal },
        include: { items: true },
      })
    })

    return NextResponse.json(updated)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to update order item'
    if (
      message.toLowerCase().includes('stock') ||
      message.toLowerCase().includes('left') ||
      message.toLowerCase().includes('not found')
    ) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    console.error('Order item PATCH error:', error)
    return NextResponse.json({ error: 'Failed to update order item' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const denied = await requireAdmin()
    if (denied) return denied

    const { id: orderId, itemId } = await params
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }
    if (order.status !== 'pending' && order.status !== 'processing') {
      return NextResponse.json(
        { error: 'Only pending or processing orders can be modified' },
        { status: 400 },
      )
    }

    const itemIndex = order.items.findIndex((row) => row.id === itemId)
    if (itemIndex < 0) {
      return NextResponse.json({ error: 'Order item not found' }, { status: 404 })
    }

    const existingItem = order.items[itemIndex]
    const stockLine = toOrderStockLine({
      productId: existingItem.productId,
      productName: existingItem.productName,
      quantity: existingItem.quantity,
    })

    // If this is the only item in the order, cancelling the item cancels the whole order
    if (order.items.length === 1) {
      const updated = await db.$transaction(async (tx) => {
        if (stockLine) {
          await restoreStockForOrderItems(tx, [stockLine])
        }
        await tx.orderItem.delete({ where: { id: itemId } })
        return tx.order.update({
          where: { id: orderId },
          data: { status: 'cancelled', totalAmount: 0 },
          include: { items: true },
        })
      })
      return NextResponse.json(updated)
    }

    // Multiple items: restore stock for this item, delete it, and recalculate
    // the total while holding shipping and the order-level discount steady.
    const remainingItems = order.items.filter((i) => i.id !== itemId)
    const { shipping } = orderTotals(order)
    const nextTotal = totalForItems({
      items: remainingItems,
      orderDiscount: order.discount ?? 0,
      shipping,
    })

    const updated = await db.$transaction(async (tx) => {
      if (stockLine) {
        await restoreStockForOrderItems(tx, [stockLine])
      }
      await tx.orderItem.delete({ where: { id: itemId } })
      return tx.order.update({
        where: { id: orderId },
        data: { totalAmount: nextTotal },
        include: { items: true },
      })
    })

    return NextResponse.json(updated)
  } catch (error) {
    console.error('Order item DELETE error:', error)
    return NextResponse.json({ error: 'Failed to delete order item' }, { status: 500 })
  }
}
