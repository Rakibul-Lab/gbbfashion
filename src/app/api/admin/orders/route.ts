import { getServerSession } from 'next-auth'
import { NextRequest, NextResponse } from 'next/server'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { createUniqueOrderId } from '@/lib/order-id'
import { buildOrderItemProductName } from '@/lib/order-items'
import { deductStockForOrderItems } from '@/lib/order-stock'
import { composeTotal, round2 } from '@/lib/order-money'
import { PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/payment'
import { getSiteSettings } from '@/lib/site-settings'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/** Statuses an admin may pick when entering an order by hand. */
const INITIAL_STATUSES = new Set(['pending', 'processing', 'shipped', 'delivered'])

type ManualItemInput = {
  productId: string
  productName: string
  color: string | null
  size: string | null
  quantity: number
  price: number
  discount: number
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

function parseOptionalMoney(value: unknown): number | null | 'invalid' {
  if (value === undefined || value === null || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0) return 'invalid'
  return round2(num)
}

/**
 * Create an order manually from the admin Orders page.
 *
 * Unlike the public checkout endpoint this path is admin-only and never goes
 * through the SMS verification gate, payment gateway, or invoice email. Stock
 * is deducted in the same transaction as the order write, and totals follow
 * the shared order-money contract so the dashboard, invoice and editor agree.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>

    const customerName = String(body.customerName || '').trim()
    const customerEmailRaw = String(body.customerEmail || '').trim()
    const customerPhone = String(body.customerPhone || '').trim()
    const shippingAddress = String(body.shippingAddress || '').trim()
    const city = String(body.city || '').trim()
    const state = String(body.state || '').trim()
    const zipCode = String(body.zipCode || '').trim()

    if (!customerName || !customerPhone || !shippingAddress || !city || !state) {
      return NextResponse.json(
        { error: 'Customer name, phone, address, city and state are required' },
        { status: 400 },
      )
    }

    if (customerEmailRaw && !isValidEmail(customerEmailRaw)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }
    const customerEmail = customerEmailRaw.toLowerCase()

    const rawItems = body.items
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return NextResponse.json(
        { error: 'Add at least one product to the order' },
        { status: 400 },
      )
    }

    if (rawItems.length > 100) {
      return NextResponse.json(
        { error: 'Too many products on one order' },
        { status: 400 },
      )
    }

    type ParsedLine = {
      productId: string
      color: string | null
      size: string | null
      quantity: number
      /** null means "use the product's current price" */
      price: number | null
      discount: number
    }

    const parsedLines: ParsedLine[] = []
    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') {
        return NextResponse.json({ error: 'Invalid product line' }, { status: 400 })
      }
      const row = raw as Record<string, unknown>
      const productId = typeof row.productId === 'string' ? row.productId.trim() : ''
      if (!productId) {
        return NextResponse.json(
          { error: 'Each line needs a product' },
          { status: 400 },
        )
      }

      const quantityRaw = Number(row.quantity)
      if (!Number.isFinite(quantityRaw) || !Number.isInteger(quantityRaw) || quantityRaw < 1) {
        return NextResponse.json(
          { error: 'Quantity must be a whole number of at least 1' },
          { status: 400 },
        )
      }

      const price = parseOptionalMoney(row.price)
      if (price === 'invalid') {
        return NextResponse.json(
          { error: 'Price must be zero or greater' },
          { status: 400 },
        )
      }

      const discountRaw = parseOptionalMoney(row.discount)
      if (discountRaw === 'invalid') {
        return NextResponse.json(
          { error: 'Discount must be zero or greater' },
          { status: 400 },
        )
      }

      const color =
        typeof row.color === 'string' && row.color.trim() ? row.color.trim() : null
      const size =
        typeof row.size === 'string' && row.size.trim() ? row.size.trim() : null

      parsedLines.push({
        productId,
        color,
        size,
        quantity: quantityRaw,
        price,
        discount: discountRaw ?? 0,
      })
    }

    const productIds = Array.from(new Set(parsedLines.map((l) => l.productId)))
    const productRows = await db.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, price: true },
    })
    const productMap = new Map(productRows.map((p) => [p.id, p]))

    const missing = productIds.find((id) => !productMap.has(id))
    if (missing) {
      return NextResponse.json(
        { error: 'One of the selected products no longer exists' },
        { status: 404 },
      )
    }

    const items: ManualItemInput[] = []
    const seenVariants = new Set<string>()
    for (const line of parsedLines) {
      const product = productMap.get(line.productId)!
      const price = round2(line.price ?? product.price)
      const productName = buildOrderItemProductName(product.name, line.color, line.size)
      const variantKey = `${line.productId}::${productName.trim().toLowerCase()}`
      if (seenVariants.has(variantKey)) {
        return NextResponse.json(
          {
            error: `“${productName}” is listed twice — combine it into one line.`,
          },
          { status: 400 },
        )
      }
      seenVariants.add(variantKey)

      const lineGross = round2(price * line.quantity)
      const lineDiscount = round2(Math.min(Math.max(0, line.discount), lineGross))
      items.push({
        productId: line.productId,
        productName,
        color: line.color,
        size: line.size,
        quantity: line.quantity,
        price,
        discount: lineDiscount,
      })
    }

    const subtotal = round2(
      items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    )
    const itemsDiscount = round2(
      items.reduce((sum, item) => sum + item.discount, 0),
    )

    const orderDiscountRaw = parseOptionalMoney(body.discount)
    if (orderDiscountRaw === 'invalid') {
      return NextResponse.json(
        { error: 'Order discount must be zero or greater' },
        { status: 400 },
      )
    }
    const orderDiscount = round2(
      Math.min(
        orderDiscountRaw ?? 0,
        Math.max(0, subtotal - itemsDiscount),
      ),
    )

    let shipping: number
    const shippingInput = parseOptionalMoney(body.shipping)
    if (shippingInput === 'invalid') {
      return NextResponse.json(
        { error: 'Delivery charge must be zero or greater' },
        { status: 400 },
      )
    }
    if (shippingInput === null) {
      // Match checkout: free delivery once the goods subtotal clears the
      // configured threshold, otherwise the configured delivery charge.
      const settings = await getSiteSettings()
      shipping = subtotal >= settings.freeDeliveryMin ? 0 : settings.deliveryCharge
    } else {
      shipping = shippingInput
    }

    const totalAmount = composeTotal({
      subtotal,
      totalDiscount: round2(itemsDiscount + orderDiscount),
      shipping,
    })

    const status =
      typeof body.status === 'string' && INITIAL_STATUSES.has(body.status)
        ? body.status
        : 'pending'

    const markPaid = body.paymentStatus === PAYMENT_STATUS.PAID
    const paymentStatus = markPaid ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.UNPAID
    const paidAt = markPaid ? new Date() : null

    const orderId = await createUniqueOrderId()

    let order
    try {
      order = await db.$transaction(async (tx) => {
        await deductStockForOrderItems(
          tx,
          items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
            color: item.color,
            size: item.size,
          })),
        )

        return tx.order.create({
          data: {
            id: orderId,
            userId: null,
            customerName,
            customerEmail,
            customerPhone,
            shippingAddress,
            city,
            state,
            zipCode,
            totalAmount,
            discount: orderDiscount,
            status,
            paymentMethod: PAYMENT_METHODS.COD,
            paymentStatus,
            paidAt,
            transactionId: null,
            items: {
              create: items.map((item) => ({
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                price: item.price,
                discount: item.discount,
              })),
            },
          },
          include: { items: true },
        })
      })
    } catch (stockError) {
      const message =
        stockError instanceof Error ? stockError.message : 'Insufficient stock'
      if (
        message.toLowerCase().includes('stock') ||
        message.toLowerCase().includes('left') ||
        message.toLowerCase().includes('not found')
      ) {
        return NextResponse.json({ error: message }, { status: 409 })
      }
      throw stockError
    }

    return NextResponse.json(order, { status: 201 })
  } catch (error) {
    console.error('Admin order POST error:', error)
    return NextResponse.json(
      { error: 'Failed to create order' },
      { status: 500 },
    )
  }
}
