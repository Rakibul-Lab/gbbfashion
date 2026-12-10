import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { db } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import {
  buildOrderItemProductName,
  toOrderStockLine,
} from '@/lib/order-items'
import { deductStockForOrderItems } from '@/lib/order-stock'
import { orderTotals, totalForItems } from '@/lib/order-money'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type AddItemBody = {
  productId?: unknown
  color?: unknown
  size?: unknown
  quantity?: unknown
  price?: unknown
  discount?: unknown
}

/**
 * Add a product line to an existing pending order.
 *
 * Mirrors the PATCH sibling: variant is encoded into productName via
 * buildOrderItemProductName, stock is deducted inside the same transaction as
 * the write, and the order total is recalculated so the shipping component
 * (total - subtotal) is preserved rather than silently dropped.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id: orderId } = await params
    const body = (await request.json()) as AddItemBody

    const productId = typeof body.productId === 'string' ? body.productId.trim() : ''
    if (!productId) {
      return NextResponse.json({ error: 'Select a product to add' }, { status: 400 })
    }

    const color = typeof body.color === 'string' ? body.color.trim() : ''
    const size = typeof body.size === 'string' ? body.size.trim() : ''

    const quantity = Number(body.quantity)
    if (!Number.isFinite(quantity) || !Number.isInteger(quantity) || quantity < 1) {
      return NextResponse.json(
        { error: 'Quantity must be a whole number of at least 1' },
        { status: 400 },
      )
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

    const product = await db.product.findUnique({ where: { id: productId } })
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 })
    }

    // Price falls back to the product's current price when the admin leaves it blank.
    const price =
      body.price === undefined || body.price === null || body.price === ''
        ? product.price
        : Number(body.price)
    if (!Number.isFinite(price) || price < 0) {
      return NextResponse.json(
        { error: 'Price must be zero or greater' },
        { status: 400 },
      )
    }
    const normalizedPrice = Math.round(price * 100) / 100

    const discountRaw =
      body.discount === undefined || body.discount === null || body.discount === ''
        ? 0
        : Number(body.discount)
    if (!Number.isFinite(discountRaw) || discountRaw < 0) {
      return NextResponse.json(
        { error: 'Discount must be zero or greater' },
        { status: 400 },
      )
    }
    const normalizedDiscount = Math.min(
      Math.round(discountRaw * 100) / 100,
      Math.round(normalizedPrice * quantity * 100) / 100,
    )

    const productName = buildOrderItemProductName(product.name, color, size)

    // Adding to a line that already exists for the same variant would leave two
    // rows for one variant, which makes later stock maths ambiguous.
    const duplicate = order.items.find(
      (item) =>
        item.productId === productId &&
        item.productName.trim().toLowerCase() === productName.trim().toLowerCase(),
    )
    if (duplicate) {
      return NextResponse.json(
        {
          error:
            'That product and variant is already on this order — edit the existing line instead.',
        },
        { status: 409 },
      )
    }

    const stockLine = toOrderStockLine({
      productId,
      productName,
      quantity,
      color: color || null,
      size: size || null,
    })

    // Preserve the existing shipping and order-level discount across the add.
    const { shipping } = orderTotals(order)
    const nextTotal = totalForItems({
      items: [
        ...order.items,
        {
          price: normalizedPrice,
          quantity,
          discount: normalizedDiscount,
        },
      ],
      orderDiscount: order.discount ?? 0,
      shipping,
    })

    const updated = await db.$transaction(async (tx) => {
      if (stockLine) {
        await deductStockForOrderItems(tx, [stockLine])
      }
      await tx.orderItem.create({
        data: {
          orderId,
          productId,
          productName,
          quantity,
          price: normalizedPrice,
          discount: normalizedDiscount,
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
      error instanceof Error ? error.message : 'Failed to add product to order'
    if (
      message.toLowerCase().includes('stock') ||
      message.toLowerCase().includes('left') ||
      message.toLowerCase().includes('not found')
    ) {
      return NextResponse.json({ error: message }, { status: 409 })
    }
    console.error('Order item POST error:', error)
    return NextResponse.json(
      { error: 'Failed to add product to order' },
      { status: 500 },
    )
  }
}
