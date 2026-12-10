import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  isPaymentMethod,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  type PaymentMethod,
} from '@/lib/payment'
import { deductStockForOrderItems } from '@/lib/order-stock'
import { finalizeOrder, syncCustomerProfile } from '@/lib/order-finalize'
import { SMS_PENDING_STATUS } from '@/lib/checkout-sms'
import {
  SMS_OTP_MAX_ATTEMPTS,
  verifySmsOtpHash,
} from '@/lib/sms'
import { checkRateLimit, clientIpFrom } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const revalidate = 0

/** Pull the hosted gateway URL back out of an order that already passed. */
function gatewayUrlFromMeta(paymentMeta: string | null): string | undefined {
  if (!paymentMeta) return undefined
  try {
    const parsed = JSON.parse(paymentMeta) as { GatewayPageURL?: unknown }
    return typeof parsed.GatewayPageURL === 'string'
      ? parsed.GatewayPageURL
      : undefined
  } catch {
    return undefined
  }
}

export async function POST(request: NextRequest) {
  try {
    // Codes are only 6 digits — without this, the endpoint is a free oracle.
    const ipLimit = checkRateLimit(
      `verify-sms:ip:${clientIpFrom(request)}`,
      30,
      15 * 60
    )
    if (!ipLimit.ok) {
      return NextResponse.json(
        { error: 'Too many attempts. Please wait a few minutes.' },
        { status: 429 }
      )
    }

    const session = await getServerSession(authOptions)
    const body = await request.json().catch(() => ({}))
    const orderId = String(body.orderId || '').trim()
    const code = String(body.code || '').replace(/\D/g, '')

    if (!orderId || code.length !== 6) {
      return NextResponse.json(
        { error: 'Enter the 6-digit code we sent you' },
        { status: 400 }
      )
    }

    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    })

    // Same response whether the order is missing or already resolved —
    // don't let this endpoint confirm which order ids exist.
    if (!order) {
      return NextResponse.json(
        { error: 'This verification is no longer available' },
        { status: 404 }
      )
    }

    // Already verified: hand back the same success payload so a double-tap or
    // a refresh doesn't create a second order or a second gateway session.
    if (order.smsVerified) {
      const gatewayUrl = gatewayUrlFromMeta(order.paymentMeta)
      return NextResponse.json({
        order,
        alreadyVerified: true,
        payment: gatewayUrl
          ? {
              method: PAYMENT_METHODS.SSLCOMMERZ,
              status: order.paymentStatus,
              gatewayUrl,
            }
          : { method: PAYMENT_METHODS.COD, status: order.paymentStatus },
        invoiceEmailQueued: false,
      })
    }

    if (order.status !== SMS_PENDING_STATUS) {
      return NextResponse.json(
        { error: 'This order can no longer be verified' },
        { status: 409 }
      )
    }

    if (!order.smsOtpHash || !order.smsOtpExpiresAt) {
      return NextResponse.json(
        { error: 'No verification code is active. Please request a new one.' },
        { status: 409 }
      )
    }

    if (order.smsOtpAttempts >= SMS_OTP_MAX_ATTEMPTS) {
      await db.order.update({
        where: { id: order.id },
        data: { smsFailReason: 'blocked' },
      })
      return NextResponse.json(
        { error: 'Too many incorrect codes. Please request a new one.' },
        { status: 429 }
      )
    }

    if (order.smsOtpExpiresAt.getTime() < Date.now()) {
      await db.order.update({
        where: { id: order.id },
        data: { smsFailReason: 'expired' },
      })
      return NextResponse.json(
        {
          error: 'That code has expired. Request a new one.',
          expired: true,
        },
        { status: 410 }
      )
    }

    if (!verifySmsOtpHash(order.id, code, order.smsOtpHash)) {
      const attempts = order.smsOtpAttempts + 1
      const remaining = Math.max(0, SMS_OTP_MAX_ATTEMPTS - attempts)
      await db.order.update({
        where: { id: order.id },
        data: {
          smsOtpAttempts: attempts,
          ...(remaining === 0 ? { smsFailReason: 'wrong_code' } : {}),
        },
      })
      return NextResponse.json(
        {
          error:
            remaining > 0
              ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} left.`
              : 'Too many incorrect codes. Please request a new one.',
          attemptsRemaining: remaining,
        },
        { status: 400 }
      )
    }

    // ── Verified ──────────────────────────────────────────────────────────
    const paymentMethod: PaymentMethod = isPaymentMethod(order.paymentMethod)
      ? order.paymentMethod
      : PAYMENT_METHODS.COD
    const isOnline = paymentMethod === PAYMENT_METHODS.SSLCOMMERZ

    // Inventory is only claimed now, so abandoned checkouts can't hold stock.
    try {
      await db.$transaction(async (tx) => {
        await deductStockForOrderItems(
          tx,
          order.items.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            quantity: item.quantity,
          }))
        )
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'pending',
            smsVerified: true,
            smsVerifiedAt: new Date(),
            smsVerifiedPhone: order.customerPhone,
            smsOtpHash: null,
            smsOtpExpiresAt: null,
            smsFailReason: null,
            paymentStatus: isOnline
              ? PAYMENT_STATUS.PENDING
              : PAYMENT_STATUS.UNPAID,
            ...(isOnline ? { transactionId: order.id } : {}),
          },
        })
      })
    } catch (stockError) {
      const message =
        stockError instanceof Error ? stockError.message : 'Insufficient stock'
      await db.order.update({
        where: { id: order.id },
        data: { status: 'cancelled', smsFailReason: 'out_of_stock' },
      })
      return NextResponse.json(
        {
          error: `Your phone was verified, but ${message.toLowerCase()}. Nothing has been charged.`,
          outOfStock: true,
        },
        { status: 409 }
      )
    }

    const verifiedOrder = await db.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { items: true },
    })

    await syncCustomerProfile({
      userId: session?.user?.id ?? verifiedOrder.userId,
      customerName: verifiedOrder.customerName,
      customerPhone: verifiedOrder.customerPhone,
      shippingAddress: verifiedOrder.shippingAddress,
      city: verifiedOrder.city,
      state: verifiedOrder.state,
      zipCode: verifiedOrder.zipCode,
    })

    const finalized = await finalizeOrder({
      requestUrl: request.url,
      order: verifiedOrder,
      paymentMethod,
    })

    if (!finalized.ok) {
      return NextResponse.json(
        { error: finalized.error, orderId: finalized.orderId },
        { status: finalized.status }
      )
    }

    return NextResponse.json({
      order: verifiedOrder,
      smsVerified: true,
      payment: finalized.payment,
      invoiceEmailSent: false,
      invoiceEmailQueued: finalized.invoiceEmailQueued,
    })
  } catch (error) {
    console.error('SMS verify POST error:', error)
    return NextResponse.json(
      { error: 'Could not verify right now. Please try again.' },
      { status: 500 }
    )
  }
}
