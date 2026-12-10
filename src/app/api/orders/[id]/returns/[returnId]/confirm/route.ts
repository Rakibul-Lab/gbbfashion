import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  buildOrderItemProductName,
  parseOrderItemFields,
} from '@/lib/order-items'
import {
  deductStockForOrderItems,
  restoreStockForOrderItems,
} from '@/lib/order-stock'
import {
  RETURN_RECORD_STATUS,
  RETURN_TYPES,
  resolveStatusAfterReturn,
  isReturnType,
} from '@/lib/order-returns'
import { orderTotals, totalForItems } from '@/lib/order-money'
import { PAYMENT_STATUS } from '@/lib/payment'
import { toClientError } from '@/lib/api-error'

/** Confirm a pending return/exchange and apply stock + prices + final status. */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; returnId: string }> }
) {
  try {
    const { id, returnId } = await params

    const order = await db.order.findUnique({
      where: { id },
      include: {
        items: true,
        returns: { include: { items: true } },
      },
    })

    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const returnRecord = order.returns.find((r) => r.id === returnId)
    if (!returnRecord) {
      return NextResponse.json({ error: 'Return record not found' }, { status: 404 })
    }

    if (returnRecord.status !== RETURN_RECORD_STATUS.PENDING) {
      return NextResponse.json(
        { error: 'Only pending returns/exchanges can be confirmed' },
        { status: 400 }
      )
    }

    if (!isReturnType(returnRecord.type)) {
      return NextResponse.json({ error: 'Invalid return type' }, { status: 400 })
    }

    const type = returnRecord.type
    const previousTotal = order.totalAmount
    // Shipping must be read from the pre-exchange order, because the line
    // mutations below change the subtotal it is derived from. Going through
    // orderTotals keeps per-item and order-level discounts in the picture —
    // inferring it as (total − subtotal) silently swallows them.
    const { shipping: previousShipping } = orderTotals(order)

    const result = await db.$transaction(async (tx) => {
      if (returnRecord.restocked) {
        await restoreStockForOrderItems(
          tx,
          returnRecord.items.map((line) => ({
            productId: line.productId,
            productName: line.productName,
            quantity: line.quantity,
          }))
        )
      }

      if (type === RETURN_TYPES.EXCHANGE) {
        // Stock leaves the replacement product, which may differ from the
        // returned one when the exchange swaps products.
        await deductStockForOrderItems(
          tx,
          returnRecord.items.map((line) => {
            const parsed = parseOrderItemFields({
              productName: line.productName,
              quantity: line.quantity,
              price: line.unitPrice,
            })
            return {
              productId: line.exchangeProductId || line.productId,
              productName:
                line.exchangeProductName ||
                buildOrderItemProductName(
                  parsed.baseName,
                  line.exchangeColor,
                  line.exchangeSize
                ),
              quantity: line.quantity,
              color: line.exchangeColor,
              size: line.exchangeSize,
            }
          })
        )

        // Apply new color/size labels + catalog prices onto order lines
        for (const line of returnRecord.items) {
          const orderItem = order.items.find((i) => i.id === line.orderItemId)
          if (!orderItem) continue

          const parsed = parseOrderItemFields(orderItem)
          const nextName =
            line.exchangeProductName ||
            buildOrderItemProductName(
              parsed.baseName,
              line.exchangeColor,
              line.exchangeSize
            )
          const nextPrice =
            typeof line.exchangeUnitPrice === 'number' &&
            Number.isFinite(line.exchangeUnitPrice)
              ? Math.round(line.exchangeUnitPrice * 100) / 100
              : orderItem.price

          const nextProductId = line.exchangeProductId || orderItem.productId

          if (line.quantity >= orderItem.quantity) {
            await tx.orderItem.update({
              where: { id: orderItem.id },
              data: {
                productId: nextProductId,
                productName: nextName,
                price: nextPrice,
              },
            })
            orderItem.productId = nextProductId
            orderItem.productName = nextName
            orderItem.price = nextPrice

            // Remember what carried the replacement so a reopen can undo it.
            await tx.orderReturnItem.update({
              where: { id: line.id },
              data: { exchangeOrderItemId: orderItem.id, exchangeSplit: false },
            })
          } else {
            // Partial exchange splits the line. Split the line discount by
            // quantity too, otherwise it would all stay on the remainder and
            // get clamped away when that remainder is worth less than it.
            const priorDiscount = orderItem.discount ?? 0
            const movedDiscount =
              priorDiscount > 0 && orderItem.quantity > 0
                ? Math.round(
                    ((priorDiscount * line.quantity) / orderItem.quantity) * 100
                  ) / 100
                : 0
            const keptDiscount = Math.round((priorDiscount - movedDiscount) * 100) / 100

            await tx.orderItem.update({
              where: { id: orderItem.id },
              data: {
                quantity: orderItem.quantity - line.quantity,
                discount: keptDiscount,
              },
            })
            orderItem.quantity -= line.quantity
            orderItem.discount = keptDiscount

            const created = await tx.orderItem.create({
              data: {
                orderId: order.id,
                productId: nextProductId,
                productName: nextName,
                quantity: line.quantity,
                price: nextPrice,
                discount: movedDiscount,
              },
            })
            order.items.push(created)

            await tx.orderReturnItem.update({
              where: { id: line.id },
              data: { exchangeOrderItemId: created.id, exchangeSplit: true },
            })
          }
        }
      }

      const completed = await tx.orderReturn.update({
        where: { id: returnRecord.id },
        data: {
          status: RETURN_RECORD_STATUS.COMPLETED,
          // Captured so a reopen restores the exact prior total instead of
          // recomputing it and drifting on shipping/discounts.
          previousTotalAmount: previousTotal,
        },
        include: { items: true },
      })

      const allReturnItems = await tx.orderReturnItem.findMany({
        where: {
          returnRecord: {
            orderId: order.id,
            status: RETURN_RECORD_STATUS.COMPLETED,
          },
        },
      })
      const totalOrderQty = order.items.reduce((s, i) => s + i.quantity, 0)
      const totalReturnedQty = allReturnItems.reduce((s, i) => s + i.quantity, 0)

      const nextStatus = resolveStatusAfterReturn({
        type,
        orderItemQty: totalOrderQty,
        totalReturnedQty,
      })

      const freshItems = await tx.orderItem.findMany({
        where: { orderId: order.id },
      })
      const nextTotal =
        type === RETURN_TYPES.EXCHANGE
          ? totalForItems({
              items: freshItems,
              orderDiscount: order.discount ?? 0,
              shipping: previousShipping,
            })
          : previousTotal

      const paymentPatch: { paymentStatus?: string } = {}
      if (type === RETURN_TYPES.RETURN && returnRecord.refundAmount > 0) {
        if (returnRecord.refundAmount >= previousTotal - 0.01) {
          paymentPatch.paymentStatus = 'refunded'
        } else if (order.paymentStatus === PAYMENT_STATUS.PAID) {
          paymentPatch.paymentStatus = 'partial_refund'
        }
      }

      // If exchange increased the unpaid COD total, keep unpaid so staff can collect later if needed
      if (
        type === RETURN_TYPES.EXCHANGE &&
        nextTotal > previousTotal + 0.01 &&
        order.paymentStatus === PAYMENT_STATUS.PAID
      ) {
        // Paid already — total still updates for dashboard; no payment status change
      }

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: nextStatus,
          totalAmount: nextTotal,
          ...paymentPatch,
        },
        include: {
          items: true,
          returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        },
      })

      return { returnRecord: completed, order: updatedOrder }
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Order return confirm error:', error)
    const { message, status } = toClientError(error, 'Failed to confirm return')
    return NextResponse.json({ error: message }, { status })
  }
}
