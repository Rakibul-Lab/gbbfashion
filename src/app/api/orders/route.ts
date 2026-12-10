import { getServerSession } from 'next-auth'
import { NextRequest, NextResponse } from 'next/server'
import { authOptions } from '@/lib/auth'
import { db } from '@/lib/db'
import { createUniqueOrderId } from '@/lib/order-id'
import {
  isPaymentMethod,
  PAYMENT_METHODS,
  PAYMENT_STATUS,
  type PaymentMethod,
} from '@/lib/payment'
import { getSiteSettings } from '@/lib/site-settings'
import { deductStockForOrderItems } from '@/lib/order-stock'
import { finalizeOrder, syncCustomerProfile } from '@/lib/order-finalize'
import {
  SMS_OTP_RESEND_COOLDOWN_SECONDS,
  isSmsCheckoutVerificationEnabled,
  isSmsGatewayConfigured,
  maskPhone,
  normalizeBdPhone,
} from '@/lib/sms'
import {
  SMS_PENDING_STATUS,
  SMS_REUSE_WINDOW_MINUTES,
  issueOtpForOrder,
} from '@/lib/checkout-sms'

export const dynamic = 'force-dynamic'
export const revalidate = 0

type OrderItemInput = {
  productId: string
  productName: string
  quantity: number
  price: number
  color?: string | null
  size?: string | null
}

function parseItems(raw: unknown): OrderItemInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null
  const items: OrderItemInput[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null
    const row = item as Record<string, unknown>
    const productId = typeof row.productId === 'string' ? row.productId : ''
    const productName = typeof row.productName === 'string' ? row.productName : ''
    const quantity = Number(row.quantity)
    const price = Number(row.price)
    const color =
      typeof row.color === 'string' && row.color.trim()
        ? row.color.trim()
        : null
    const size =
      typeof row.size === 'string' && row.size.trim()
        ? row.size.trim()
        : null
    if (!productId || !productName || !Number.isFinite(quantity) || quantity < 1) {
      return null
    }
    if (!Number.isFinite(price) || price < 0) return null
    items.push({
      productId,
      productName,
      quantity: Math.floor(quantity),
      price,
      color,
      size,
    })
  }
  return items
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const mine = searchParams.get('mine') === '1'

    if (mine) {
      const session = await getServerSession(authOptions)
      if (!session?.user?.id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }

      const orders = await db.order.findMany({
        where: {
          OR: [
            { userId: session.user.id },
            ...(session.user.email
              ? [{ customerEmail: session.user.email }]
              : []),
          ],
        },
        include: {
          items: true,
          returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      })
      return NextResponse.json(orders)
    }

    // Full order book — admin only. Customers must use ?mine=1 above.
    const session = await getServerSession(authOptions)
    if (!session?.user || session.user.role !== 'admin') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const orders = await db.order.findMany({
      include: {
        items: true,
        returns: { include: { items: true }, orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json(orders)
  } catch (error) {
    console.error('Orders GET error:', error)
    return NextResponse.json({ error: 'Failed to fetch orders' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const session = await getServerSession(authOptions)

    const customerName = String(body.customerName || '').trim()
    const customerEmailRaw = String(body.customerEmail || '').trim()
    const customerPhone = String(body.customerPhone || '').trim()
    const shippingAddress = String(body.shippingAddress || '').trim()
    const city = String(body.city || '').trim()
    const state = String(body.state || '').trim()
    const zipCode = String(body.zipCode || '').trim()
    const items = parseItems(body.items)

    if (
      !customerName ||
      !customerPhone ||
      !shippingAddress ||
      !city ||
      !state ||
      !items
    ) {
      return NextResponse.json({ error: 'Missing required order fields' }, { status: 400 })
    }

    if (customerEmailRaw && !isValidEmail(customerEmailRaw)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 })
    }

    const emailNormalized = customerEmailRaw ? customerEmailRaw.toLowerCase() : ''

    if (session?.user?.id && emailNormalized) {
      const existingUser = await db.user.findUnique({
        where: { id: session.user.id },
        select: { email: true },
      })
      if (existingUser && emailNormalized !== existingUser.email.toLowerCase()) {
        const taken = await db.user.findUnique({
          where: { email: emailNormalized },
          select: { id: true },
        })
        if (taken && taken.id !== session.user.id) {
          return NextResponse.json(
            { error: 'That email is already used by another account' },
            { status: 409 }
          )
        }
      }
    }

    const paymentMethod: PaymentMethod = isPaymentMethod(body.paymentMethod)
      ? body.paymentMethod
      : PAYMENT_METHODS.COD

    const settings = await getSiteSettings()
    const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0)
    const shipping =
      subtotal >= settings.freeDeliveryMin ? 0 : settings.deliveryCharge
    const totalAmount = Math.round((subtotal + shipping) * 100) / 100

    const clientTotal = Number(body.totalAmount)
    if (
      Number.isFinite(clientTotal) &&
      Math.abs(clientTotal - totalAmount) > 1
    ) {
      console.warn('Order total mismatch (using server total)', {
        clientTotal,
        totalAmount,
      })
    }

    const orderId = await createUniqueOrderId()
    const isOnline = paymentMethod === PAYMENT_METHODS.SSLCOMMERZ

    // ─── SMS verification gate ────────────────────────────────────────────
    // When the panel requires it, checkout stops here: we record the attempt
    // and text a code, but nothing is reserved, emailed, or charged until the
    // customer proves the number in /api/orders/verify-sms.
    if (isSmsCheckoutVerificationEnabled(settings.sms)) {
      // A blank API key / URL is a MISCONFIGURATION, not a provider outage.
      // Fail-open must never apply here — doing so would silently skip
      // verification for every order while the admin thinks it is enforced.
      if (!isSmsGatewayConfigured(settings.sms)) {
        console.error(
          '[checkout] SMS verification is enforced but the gateway is not configured (missing URL or API key). Refusing the order instead of bypassing verification.'
        )
        return NextResponse.json(
          {
            error:
              'Phone verification is temporarily unavailable. Please try again shortly.',
          },
          { status: 503 }
        )
      }

      return await startSmsVerifiedCheckout({
        request,
        orderId,
        sessionUserId: session?.user?.id ?? null,
        customerName,
        customerEmail: emailNormalized,
        customerPhone,
        shippingAddress,
        city,
        state,
        zipCode,
        totalAmount,
        paymentMethod,
        isOnline,
        items,
        failOpen: settings.sms.failOpen,
      })
    }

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
          }))
        )

        return tx.order.create({
          data: {
            id: orderId,
            userId: session?.user?.id ?? null,
            customerName,
            customerEmail: emailNormalized,
            customerPhone,
            shippingAddress,
            city,
            state,
            zipCode,
            totalAmount,
            status: 'pending',
            paymentMethod,
            paymentStatus: isOnline ? PAYMENT_STATUS.PENDING : PAYMENT_STATUS.UNPAID,
            transactionId: isOnline ? orderId : null,
            items: {
              create: items.map((item) => ({
                productId: item.productId,
                productName: item.productName,
                quantity: item.quantity,
                price: item.price,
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

    await syncCustomerProfile({
      userId: session?.user?.id ?? null,
      customerName,
      customerPhone,
      shippingAddress,
      city,
      state,
      zipCode,
    })

    // The order row is saved; invoice + payment session are handled by the
    // shared finalizer so this path and the SMS one can never drift.
    const finalized = await finalizeOrder({
      requestUrl: request.url,
      order,
      paymentMethod,
    })

    if (!finalized.ok) {
      return NextResponse.json(
        { error: finalized.error, orderId: finalized.orderId },
        { status: finalized.status }
      )
    }

    return NextResponse.json(
      {
        order,
        payment: finalized.payment,
        invoiceEmailSent: false,
        invoiceEmailQueued: finalized.invoiceEmailQueued,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error('Orders POST error:', error)
    return NextResponse.json({ error: 'Failed to create order' }, { status: 500 })
  }
}

// ─── SMS-verified checkout ────────────────────────────────────────────────
// Stage one of the two-step flow. We persist the attempt and text a code, but
// hold back everything that costs money or inventory until the customer proves
// the number. Verification itself lives in /api/orders/verify-sms.
type StartSmsCheckoutInput = {
  request: NextRequest
  orderId: string
  sessionUserId: string | null
  customerName: string
  customerEmail: string
  customerPhone: string
  shippingAddress: string
  city: string
  state: string
  zipCode: string
  totalAmount: number
  paymentMethod: PaymentMethod
  isOnline: boolean
  items: OrderItemInput[]
  failOpen: boolean
}

async function startSmsVerifiedCheckout(
  input: StartSmsCheckoutInput
): Promise<NextResponse> {
  const {
    request,
    orderId,
    sessionUserId,
    customerName,
    customerEmail,
    customerPhone,
    shippingAddress,
    city,
    state,
    zipCode,
    totalAmount,
    paymentMethod,
    isOnline,
    items,
    failOpen,
  } = input

  const normalizedPhone = normalizeBdPhone(customerPhone)
  const itemRows = items.map((item) => ({
    productId: item.productId,
    productName: item.productName,
    quantity: item.quantity,
    price: item.price,
  }))

  // A retry after a mistyped code must not litter the order table with
  // duplicates — reuse the last unresolved attempt for this phone.
  const reuseSince = new Date(
    Date.now() - SMS_REUSE_WINDOW_MINUTES * 60 * 1000
  )
  const existing = await db.order.findFirst({
    where: {
      status: SMS_PENDING_STATUS,
      smsVerified: false,
      customerPhone: {
        in: [customerPhone.trim(), normalizedPhone].filter(Boolean),
      },
      createdAt: { gte: reuseSince },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true },
  })

  let targetOrderId: string

  if (existing) {
    targetOrderId = existing.id
    await db.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: existing.id } })
      await tx.order.update({
        where: { id: existing.id },
        data: {
          userId: sessionUserId ?? null,
          customerName,
          customerEmail,
          customerPhone,
          shippingAddress,
          city,
          state,
          zipCode,
          totalAmount,
          paymentMethod,
          status: SMS_PENDING_STATUS,
          smsVerificationRequired: true,
          smsOtpAttempts: 0,
          smsFailReason: null,
          items: { create: itemRows },
        },
      })
    })
  } else {
    targetOrderId = orderId
    await db.order.create({
      data: {
        id: orderId,
        userId: sessionUserId ?? null,
        customerName,
        customerEmail,
        customerPhone,
        shippingAddress,
        city,
        state,
        zipCode,
        totalAmount,
        status: SMS_PENDING_STATUS,
        paymentMethod,
        // No stock reserved, no gateway session — nothing is owed yet.
        paymentStatus: PAYMENT_STATUS.UNPAID,
        transactionId: null,
        smsVerificationRequired: true,
        items: { create: itemRows },
      },
    })
  }

  const issued = await issueOtpForOrder({
    orderId: targetOrderId,
    phone: normalizedPhone,
    // Re-submitting checkout is itself the retry; the hourly cap still applies.
    enforceCooldown: false,
  })

  if (issued.ok) {
    return NextResponse.json(
      {
        smsRequired: true,
        orderId: targetOrderId,
        phoneMasked: maskPhone(normalizedPhone),
        expiresAt: issued.expiresAt.toISOString(),
        expiresInMinutes: issued.expiresInMinutes,
        resendCooldownSeconds: SMS_OTP_RESEND_COOLDOWN_SECONDS,
      },
      { status: 202 }
    )
  }

  // Throttled. Deliberately NOT eligible for fail-open — otherwise spamming
  // checkout would be a free way to skip verification entirely.
  if (issued.retryAfterSeconds) {
    return NextResponse.json(
      {
        error: issued.error,
        retryAfterSeconds: issued.retryAfterSeconds,
        orderId: targetOrderId,
      },
      { status: 429 }
    )
  }

  // The gateway itself is broken (bad key, provider down, timeout).
  if (!failOpen) {
    await db.order.update({
      where: { id: targetOrderId },
      data: { status: 'cancelled', smsFailReason: 'gateway_error' },
    })
    return NextResponse.json(
      {
        error:
          'We could not send your verification code right now. Please try again in a moment.',
        orderId: targetOrderId,
      },
      { status: 502 }
    )
  }

  // Fail open: take the sale, flag it loudly for the admin as unverified.
  const persisted = await db.order.update({
    where: { id: targetOrderId },
    data: {
      status: 'pending',
      smsFailReason: 'gateway_error',
      // The code never reached the customer — don't leave a live digest behind.
      smsOtpHash: null,
      smsOtpExpiresAt: null,
      ...(isOnline ? { transactionId: targetOrderId } : {}),
    },
    include: { items: true },
  })

  try {
    await db.$transaction(async (tx) => {
      await deductStockForOrderItems(
        tx,
        persisted.items.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
        }))
      )
    })
  } catch (stockError) {
    const message =
      stockError instanceof Error ? stockError.message : 'Insufficient stock'
    await db.order.update({
      where: { id: targetOrderId },
      data: { status: 'cancelled', smsFailReason: 'out_of_stock' },
    })
    return NextResponse.json({ error: message }, { status: 409 })
  }

  await syncCustomerProfile({
    userId: sessionUserId,
    customerName,
    customerPhone,
    shippingAddress,
    city,
    state,
    zipCode,
  })

  const finalized = await finalizeOrder({
    requestUrl: request.url,
    order: persisted,
    paymentMethod,
  })

  if (!finalized.ok) {
    return NextResponse.json(
      { error: finalized.error, orderId: finalized.orderId },
      { status: finalized.status }
    )
  }

  return NextResponse.json(
    {
      order: persisted,
      payment: finalized.payment,
      smsVerified: false,
      smsGatewayError: true,
      invoiceEmailSent: false,
      invoiceEmailQueued: finalized.invoiceEmailQueued,
    },
    { status: 201 }
  )
}
