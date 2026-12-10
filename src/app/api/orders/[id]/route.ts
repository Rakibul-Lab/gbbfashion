import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { PAYMENT_METHODS, PAYMENT_STATUS } from '@/lib/payment'
import {
  deductStockForOrderItems,
  restoreStockForOrderItems,
} from '@/lib/order-stock'
import { SMS_PENDING_STATUS } from '@/lib/checkout-sms'
import { composeTotal, orderTotals, totalForItems } from '@/lib/order-money'
import { orderGoodsReturned } from '@/lib/order-status'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * An order awaiting OTP never had stock deducted, so restoring it would
 * invent inventory. Both the cancel path and the delete path must skip it.
 *
 * Partial delivery sits with cancelled: the parcel came back, so the units
 * belong in inventory again even though the delivery charge was collected.
 */
function holdsNoStock(status: string) {
  return (
    status === 'cancelled' ||
    status === SMS_PENDING_STATUS ||
    orderGoodsReturned(status)
  )
}

async function requireAdmin() {
  const session = await getServerSession(authOptions)
  return Boolean(session?.user && session.user.role === 'admin')
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const order = await db.order.findUnique({
      where: { id },
      include: {
        items: true,
        returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    return NextResponse.json(order)
  } catch (error) {
    console.error('Order GET error:', error)
    return NextResponse.json({ error: 'Failed to fetch order' }, { status: 500 })
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const { id } = await params
    const body = await request.json()
    const existing = await db.order.findUnique({
      where: { id },
      include: {
        items: true,
        returns: { select: { status: true, restocked: true } },
      },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const data: {
      status?: string
      paymentStatus?: string
      paidAt?: Date | null
      customerName?: string
      customerEmail?: string
      customerPhone?: string
      shippingAddress?: string
      city?: string
      state?: string
      zipCode?: string
      totalAmount?: number
      discount?: number
    } = {}

    if (typeof body.customerName === 'string' && body.customerName.trim()) {
      data.customerName = body.customerName.trim()
    }
    if (typeof body.customerEmail === 'string' && body.customerEmail.trim()) {
      data.customerEmail = body.customerEmail.trim().toLowerCase()
    }
    if (typeof body.customerPhone === 'string' && body.customerPhone.trim()) {
      data.customerPhone = body.customerPhone.trim()
    }
    if (typeof body.shippingAddress === 'string') {
      data.shippingAddress = body.shippingAddress.trim()
    }
    if (typeof body.city === 'string') {
      data.city = body.city.trim()
    }
    if (typeof body.state === 'string') {
      data.state = body.state.trim()
    }
    if (typeof body.zipCode === 'string') {
      data.zipCode = body.zipCode.trim()
    }
    if (typeof body.totalAmount === 'number' && Number.isFinite(body.totalAmount) && body.totalAmount >= 0) {
      data.totalAmount = Math.round(body.totalAmount * 100) / 100
    }

    // Order-level discount. Stored in its own column so the invoice can show a
    // real Discount row; the total is then recomputed from subtotal, the
    // per-item discounts, this discount and the shipping that was in force.
    if (
      typeof body.discount === 'number' &&
      Number.isFinite(body.discount) &&
      body.discount >= 0
    ) {
      const nextOrderDiscount = Math.round(body.discount * 100) / 100
      data.discount = nextOrderDiscount
      const shipping =
        typeof body.shipping === 'number' && Number.isFinite(body.shipping) && body.shipping >= 0
          ? Math.round(body.shipping * 100) / 100
          : orderTotals(existing).shipping
      data.totalAmount = totalForItems({
        items: existing.items,
        orderDiscount: nextOrderDiscount,
        shipping,
      })
    }

    const nextStatus =
      typeof body.status === 'string' && body.status !== existing.status
        ? body.status
        : null
    if (nextStatus) {
      data.status = nextStatus

      // Partial delivery bills the courier fee only, so the stored total
      // becomes that fee. Moving back out rebuilds the full total from the
      // untouched lines — while partial, the total *is* the shipping, which is
      // what orderTotals returns for that status.
      const wasPartial = orderGoodsReturned(existing.status)
      const willBePartial = orderGoodsReturned(nextStatus)
      if (!wasPartial && willBePartial) {
        data.totalAmount = orderTotals(existing).shipping
      } else if (wasPartial && !willBePartial) {
        const t = orderTotals(existing)
        data.totalAmount = composeTotal({
          subtotal: t.subtotal,
          totalDiscount: t.totalDiscount,
          shipping: t.shipping,
        })
      }
    }

    // Explicit admin action: Cash received (COD)
    if (body.paymentStatus === PAYMENT_STATUS.PAID) {
      if (existing.paymentMethod !== PAYMENT_METHODS.COD) {
        return NextResponse.json(
          { error: 'Cash received applies only to Cash on Delivery orders' },
          { status: 400 }
        )
      }
      if (existing.paymentStatus === PAYMENT_STATUS.PAID) {
        return NextResponse.json(
          { error: 'Payment is already marked as paid' },
          { status: 400 }
        )
      }
      data.paymentStatus = PAYMENT_STATUS.PAID
      data.paidAt = new Date()
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(existing)
    }

    const alreadyRestockedByReturn =
      existing.status === 'returned' ||
      existing.returns.some((r) => r.status === 'completed' && r.restocked)
    const wasHoldingStock =
      !holdsNoStock(existing.status) && !alreadyRestockedByReturn
    const willHoldStock = nextStatus
      ? !holdsNoStock(nextStatus) && nextStatus !== 'returned'
      : wasHoldingStock

    const shouldRestore = wasHoldingStock && !willHoldStock
    const shouldDeduct = !wasHoldingStock && willHoldStock

    let order
    try {
      order = await db.$transaction(async (tx) => {
        if (shouldRestore) {
          await restoreStockForOrderItems(
            tx,
            existing.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
            }))
          )
        } else if (shouldDeduct) {
          await deductStockForOrderItems(
            tx,
            existing.items.map((item) => ({
              productId: item.productId,
              productName: item.productName,
              quantity: item.quantity,
            }))
          )
        }
        return tx.order.update({
          where: { id },
          data,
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

    return NextResponse.json({
      ...order,
      stockRestored: shouldRestore,
      stockDeducted: shouldDeduct,
    })
  } catch (error) {
    console.error('Order PUT error:', error)
    return NextResponse.json({ error: 'Failed to update order' }, { status: 500 })
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    if (!(await requireAdmin())) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    const { id } = await params
    const existing = await db.order.findUnique({
      where: { id },
      include: {
        items: true,
        returns: { select: { status: true, restocked: true } },
      },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const alreadyRestockedByReturn =
      existing.status === 'returned' ||
      existing.returns.some((r) => r.status === 'completed' && r.restocked)
    const shouldRestore =
      !holdsNoStock(existing.status) && !alreadyRestockedByReturn

    await db.$transaction(async (tx) => {
      // Cancelled / already-returned orders already restored stock; sms_pending
      // orders never deducted stock in the first place.
      if (shouldRestore) {
        await restoreStockForOrderItems(
          tx,
          existing.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
          }))
        )
      }
      await tx.order.delete({ where: { id } })
    })
    return NextResponse.json({
      success: true,
      message: 'Order deleted',
      stockRestored: shouldRestore,
    })
  } catch (error) {
    console.error('Order DELETE error:', error)
    return NextResponse.json({ error: 'Failed to delete order' }, { status: 500 })
  }
}
