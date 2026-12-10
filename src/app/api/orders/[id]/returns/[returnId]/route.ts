import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { db } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { parseOrderItemFields } from '@/lib/order-items'
import { toClientError } from '@/lib/api-error'
import {
  isProductSwap,
  remainingReturnableQty,
  resolveExchangeProductName,
  resolveExchangeUnitPrice,
  RETURN_RECORD_STATUS,
  RETURN_TYPES,
} from '@/lib/order-returns'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * Replace the lines of a *pending* return/exchange.
 *
 * Nothing has been applied to stock or totals while a record is pending, so the
 * whole line set is swapped rather than diffed. Confirming afterwards applies
 * the edited version.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; returnId: string }> }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id, returnId } = await params
    const body = await request.json()

    const order = await db.order.findUnique({
      where: { id },
      include: { items: true, returns: { include: { items: true } } },
    })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const record = order.returns.find((r) => r.id === returnId)
    if (!record) {
      return NextResponse.json({ error: 'Return record not found' }, { status: 404 })
    }
    if (record.status !== RETURN_RECORD_STATUS.PENDING) {
      return NextResponse.json(
        { error: 'Only a pending return/exchange can be edited' },
        { status: 400 }
      )
    }

    const type = record.type === RETURN_TYPES.EXCHANGE
      ? RETURN_TYPES.EXCHANGE
      : RETURN_TYPES.RETURN

    const rawItems = Array.isArray(body.items) ? body.items : []
    if (rawItems.length === 0) {
      return NextResponse.json({ error: 'Select at least one item' }, { status: 400 })
    }

    // This record's own lines must not count against what is still returnable.
    const priorItems = order.returns
      .filter((r) => r.id !== record.id)
      .flatMap((r) =>
        r.items.map((item) => ({
          orderItemId: item.orderItemId,
          quantity: item.quantity,
          returnRecord: { status: r.status },
        }))
      )
    const remaining = remainingReturnableQty(order.items, priorItems)

    const productIds = [
      ...new Set(
        [
          ...order.items.map((i) => i.productId),
          ...rawItems.map((raw) =>
            raw && typeof raw === 'object'
              ? (raw as Record<string, unknown>).exchangeProductId
              : null
          ),
        ]
          .map((pid) => (typeof pid === 'string' && pid.trim() ? pid.trim() : null))
          .filter((pid): pid is string => Boolean(pid))
      ),
    ]
    const products = productIds.length
      ? await db.product.findMany({
          where: { id: { in: productIds } },
          select: {
            id: true,
            name: true,
            price: true,
            originalPrice: true,
            galleryImages: true,
            colors: true,
            image: true,
            secondaryImage: true,
          },
        })
      : []
    const productById = new Map(products.map((p) => [p.id, p]))

    const built: {
      orderItemId: string
      productId: string | null
      productName: string
      quantity: number
      unitPrice: number
      exchangeColor: string | null
      exchangeSize: string | null
      exchangeProductName: string | null
      exchangeUnitPrice: number | null
      exchangeProductId: string | null
    }[] = []

    for (const raw of rawItems) {
      if (!raw || typeof raw !== 'object') continue
      const row = raw as Record<string, unknown>
      const orderItemId = String(row.orderItemId || '')
      const quantity = Math.floor(Number(row.quantity))

      const orderItem = order.items.find((i) => i.id === orderItemId)
      if (!orderItem) {
        return NextResponse.json(
          { error: `Order item not found: ${orderItemId}` },
          { status: 400 }
        )
      }
      if (!Number.isFinite(quantity) || quantity < 1) {
        return NextResponse.json(
          { error: `Invalid quantity for ${orderItem.productName}` },
          { status: 400 }
        )
      }
      const maxQty = remaining[orderItemId] ?? 0
      if (quantity > maxQty) {
        return NextResponse.json(
          {
            error: `Only ${maxQty} unit(s) left to exchange for “${orderItem.productName}”`,
          },
          { status: 400 }
        )
      }

      const parsed = parseOrderItemFields(orderItem)
      const exchangeColor =
        typeof row.exchangeColor === 'string' && row.exchangeColor.trim()
          ? row.exchangeColor.trim()
          : null
      const exchangeSize =
        typeof row.exchangeSize === 'string' && row.exchangeSize.trim()
          ? row.exchangeSize.trim()
          : null
      const nextColor =
        exchangeColor ?? (type === RETURN_TYPES.EXCHANGE ? parsed.color || null : null)
      const nextSize =
        exchangeSize ?? (type === RETURN_TYPES.EXCHANGE ? parsed.size || null : null)

      const rawSwapId =
        typeof row.exchangeProductId === 'string' && row.exchangeProductId.trim()
          ? row.exchangeProductId.trim()
          : null
      const swapId =
        type === RETURN_TYPES.EXCHANGE &&
        isProductSwap(orderItem.productId, rawSwapId)
          ? rawSwapId
          : null
      if (swapId && !productById.has(swapId)) {
        return NextResponse.json(
          { error: `Replacement product not found: ${swapId}` },
          { status: 400 }
        )
      }

      const replacement = swapId ? productById.get(swapId) : null
      const product = replacement
        ? replacement
        : orderItem.productId
          ? productById.get(orderItem.productId)
          : null

      built.push({
        orderItemId: orderItem.id,
        productId: orderItem.productId,
        productName: orderItem.productName,
        quantity,
        unitPrice: orderItem.price,
        exchangeColor: type === RETURN_TYPES.EXCHANGE ? nextColor : null,
        exchangeSize: type === RETURN_TYPES.EXCHANGE ? nextSize : null,
        exchangeProductId: swapId,
        exchangeUnitPrice:
          type === RETURN_TYPES.EXCHANGE
            ? resolveExchangeUnitPrice(product, nextColor, nextSize, orderItem.price)
            : null,
        exchangeProductName:
          type === RETURN_TYPES.EXCHANGE
            ? resolveExchangeProductName({
                originalProductName: orderItem.productName,
                replacementProductName: replacement?.name ?? null,
                color: nextColor,
                size: nextSize,
              })
            : null,
      })
    }

    if (built.length === 0) {
      return NextResponse.json({ error: 'Select at least one item' }, { status: 400 })
    }

    const reason =
      typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim() : null
    const notes =
      typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : null
    const restocked = body.restocked !== false

    /** Return: refund. Exchange: net price difference (new − old). */
    const refundAmountRaw = Number(body.refundAmount)
    const refundAmount =
      type === RETURN_TYPES.RETURN
        ? Number.isFinite(refundAmountRaw) && refundAmountRaw >= 0
          ? Math.round(refundAmountRaw * 100) / 100
          : Math.round(
              built.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0) * 100
            ) / 100
        : Math.round(
            built.reduce(
              (sum, l) =>
                sum + ((l.exchangeUnitPrice ?? l.unitPrice) - l.unitPrice) * l.quantity,
              0
            ) * 100
          ) / 100

    const result = await db.$transaction(async (tx) => {
      await tx.orderReturnItem.deleteMany({ where: { returnId: record.id } })
      const updated = await tx.orderReturn.update({
        where: { id: record.id },
        data: {
          reason,
          notes,
          restocked,
          refundAmount,
          items: { create: built },
        },
        include: { items: true },
      })
      const freshOrder = await tx.order.findUnique({
        where: { id: order.id },
        include: {
          items: true,
          returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        },
      })
      return { returnRecord: updated, order: freshOrder }
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Order return PUT error:', error)
    const { message, status } = toClientError(error, 'Failed to update return')
    return NextResponse.json({ error: message }, { status })
  }
}
