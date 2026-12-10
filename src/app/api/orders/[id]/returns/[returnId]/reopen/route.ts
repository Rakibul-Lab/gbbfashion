import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { db } from '@/lib/db'
import { authOptions } from '@/lib/auth'
import { buildOrderItemProductName, parseOrderItemFields } from '@/lib/order-items'
import {
  deductStockForOrderItems,
  restoreStockForOrderItems,
} from '@/lib/order-stock'
import {
  ORDER_RETURN_PHASE,
  RETURN_RECORD_STATUS,
  RETURN_TYPES,
} from '@/lib/order-returns'
import { toClientError } from '@/lib/api-error'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/**
 * Reopen a completed exchange for editing.
 *
 * This is the exact inverse of the confirm route, so inventory and totals stay
 * truthful rather than being recomputed from the post-exchange state:
 *
 *   confirm  : restore(returned variant) -> deduct(replacement variant)
 *   reopen   : restore(replacement variant) -> deduct(returned variant)
 *
 * Order lines are undone using the bookkeeping confirm wrote down — a split
 * line is deleted and its quantity folded back, an in-place swap is reverted to
 * the snapshot stored on the return item.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; returnId: string }> }
) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { id, returnId } = await params

    const order = await db.order.findUnique({
      where: { id },
      include: { items: true, returns: { include: { items: true } } },
    })
    if (!order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 })
    }

    const record = order.returns.find((r) => r.id === returnId)
    if (!record) {
      return NextResponse.json({ error: 'Exchange record not found' }, { status: 404 })
    }
    if (record.type !== RETURN_TYPES.EXCHANGE) {
      return NextResponse.json(
        { error: 'Only exchanges can be reopened' },
        { status: 400 }
      )
    }
    if (record.status !== RETURN_RECORD_STATUS.COMPLETED) {
      return NextResponse.json(
        { error: 'Only a completed exchange can be reopened' },
        { status: 400 }
      )
    }
    // A second pending record would make "remaining returnable" ambiguous.
    const otherPending = order.returns.some(
      (r) => r.id !== record.id && r.status === RETURN_RECORD_STATUS.PENDING
    )
    if (otherPending) {
      return NextResponse.json(
        { error: 'Resolve the other pending return/exchange first' },
        { status: 400 }
      )
    }

    // Records confirmed before exchangeOrderItemId/exchangeSplit existed carry
    // no bookkeeping. A full-line exchange is still safely reversible (the
    // original line was mutated in place, so its quantity is unchanged), but a
    // partial one split into a second line we can no longer identify — reversing
    // that blind would corrupt quantities, so refuse instead.
    const unreversible = record.items.find((line) => {
      if (line.exchangeOrderItemId) return false
      const original = order.items.find((i) => i.id === line.orderItemId)
      return !original || original.quantity !== line.quantity
    })
    if (unreversible) {
      return NextResponse.json(
        {
          error:
            'This exchange was confirmed before reopening was supported and cannot be rolled back automatically. Adjust the order lines and stock manually.',
        },
        { status: 409 }
      )
    }

    const replacementLines = record.items.map((line) => {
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

    const returnedLines = record.items.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      quantity: line.quantity,
    }))

    const result = await db.$transaction(async (tx) => {
      // Give the replacement units back first so the re-deduct below has room.
      await restoreStockForOrderItems(tx, replacementLines)
      if (record.restocked) {
        await deductStockForOrderItems(tx, returnedLines)
      }

      for (const line of record.items) {
        if (line.exchangeSplit && line.exchangeOrderItemId) {
          // Confirm created a separate line for the exchanged units: remove it
          // and fold its quantity — and the share of the line discount that
          // moved with it — back into the original line.
          const created = await tx.orderItem.findUnique({
            where: { id: line.exchangeOrderItemId },
          })
          await tx.orderItem
            .delete({ where: { id: line.exchangeOrderItemId } })
            .catch(() => undefined)
          const original = order.items.find((i) => i.id === line.orderItemId)
          if (original) {
            await tx.orderItem.update({
              where: { id: original.id },
              data: {
                quantity: original.quantity + line.quantity,
                discount:
                  Math.round(
                    ((original.discount ?? 0) + (created?.discount ?? 0)) * 100
                  ) / 100,
              },
            })
          }
          continue
        }

        // Otherwise the original line was mutated in place — restore the
        // snapshot the return item captured before the exchange.
        const targetId = line.exchangeOrderItemId || line.orderItemId
        await tx.orderItem
          .update({
            where: { id: targetId },
            data: {
              productId: line.productId,
              productName: line.productName,
              price: line.unitPrice,
            },
          })
          .catch(() => undefined)
      }

      const reopened = await tx.orderReturn.update({
        where: { id: record.id },
        data: { status: RETURN_RECORD_STATUS.PENDING },
        include: { items: true },
      })

      const updatedOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          status: ORDER_RETURN_PHASE.EXCHANGING,
          ...(typeof record.previousTotalAmount === 'number'
            ? { totalAmount: record.previousTotalAmount }
            : {}),
        },
        include: {
          items: true,
          returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        },
      })

      return { returnRecord: reopened, order: updatedOrder }
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error('Order exchange reopen error:', error)
    const { message, status } = toClientError(error, 'Failed to reopen exchange')
    return NextResponse.json({ error: message }, { status })
  }
}
