import { db } from '@/lib/db'
import { PAYMENT_METHODS, PAYMENT_STATUS, type PaymentMethod } from '@/lib/payment'
import {
  buildProductName,
  getAppBaseUrl,
  initSslCommerzPayment,
  resolveHostedGatewayUrl,
} from '@/lib/sslcommerz'
import { sendOrderInvoiceEmail } from '@/lib/order-invoice-mail'
import { restoreStockForOrderItems } from '@/lib/order-stock'

/**
 * Everything that happens once an order is allowed to be a real order:
 * invoice email, SSLCommerz session, and the rollback if the gateway refuses.
 *
 * Shared by the plain checkout path and the SMS-verified path so the two can
 * never drift apart. Callers must have ALREADY deducted stock — that is the
 * contract that lets a failed gateway init restore it here.
 */

/**
 * Push the checkout form back onto the signed-in customer's profile.
 * Runs only once an order is real, so an abandoned OTP attempt can't rewrite
 * someone's saved address.
 */
export async function syncCustomerProfile(opts: {
  userId?: string | null
  customerName: string
  customerPhone: string
  shippingAddress: string
  city: string
  state: string
  zipCode: string
}) {
  if (!opts.userId) return
  try {
    const sessionUser = await db.user.findUnique({
      where: { id: opts.userId },
      select: { id: true, role: true, name: true },
    })

    // NEVER overwrite an admin account from an order checkout!
    if (!sessionUser || sessionUser.role === 'admin') return

    await db.user.update({
      where: { id: opts.userId },
      data: {
        // Keep customer's existing name if already set, only fill if empty
        ...(sessionUser.name ? {} : { name: opts.customerName }),
        phone: opts.customerPhone || null,
        shippingAddress: opts.shippingAddress || null,
        city: opts.city || null,
        state: opts.state || null,
        zipCode: opts.zipCode || null,
      },
    })
  } catch (error) {
    console.error(
      'Failed to update customer user address after checkout:',
      error
    )
  }
}

export type FinalizeOrderInput = {
  requestUrl: string
  order: {
    id: string
    customerName: string
    customerEmail: string
    customerPhone: string
    shippingAddress: string
    city: string
    state: string
    zipCode: string
    totalAmount: number
    status: string
    paymentMethod: string
    paymentStatus: string
    createdAt: Date
    items: {
      productId: string | null
      productName: string
      quantity: number
      price: number
    }[]
  }
  paymentMethod: PaymentMethod
}

export type FinalizeOrderResult =
  | {
      ok: true
      payment:
        | { method: typeof PAYMENT_METHODS.COD; status: string }
        | { method: typeof PAYMENT_METHODS.SSLCOMMERZ; status: string; gatewayUrl: string }
      invoiceEmailQueued: boolean
    }
  | { ok: false; status: number; error: string; orderId: string }

export async function finalizeOrder({
  requestUrl,
  order,
  paymentMethod,
}: FinalizeOrderInput): Promise<FinalizeOrderResult> {
  const isOnline = paymentMethod === PAYMENT_METHODS.SSLCOMMERZ
  const emailNormalized = (order.customerEmail || '').trim().toLowerCase()

  // Order is already saved. Invoice email runs in the background via SMTP_HOST.
  // If SMTP connects → invoice is emailed. If not → order still succeeds.
  let invoiceEmailQueued = false
  if (emailNormalized) {
    invoiceEmailQueued = true
    void sendOrderInvoiceEmail({
      id: order.id,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      shippingAddress: order.shippingAddress,
      city: order.city,
      state: order.state,
      zipCode: order.zipCode,
      totalAmount: order.totalAmount,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        productName: item.productName,
        quantity: item.quantity,
        price: item.price,
      })),
    })
      .then((mailResult) => {
        if (!mailResult.ok) {
          console.warn(
            '[orders] invoice email skipped (order still complete):',
            mailResult.reason
          )
        } else {
          console.info('[orders] invoice email sent:', order.id)
        }
      })
      .catch((mailError) => {
        console.error('[orders] invoice email error (order still complete):', mailError)
      })
  }

  if (!isOnline) {
    return {
      ok: true,
      payment: { method: PAYMENT_METHODS.COD, status: PAYMENT_STATUS.UNPAID },
      invoiceEmailQueued,
    }
  }

  const baseUrl = getAppBaseUrl(requestUrl)
  const sslPayload = {
    total_amount: order.totalAmount,
    currency: 'BDT',
    tran_id: order.id,
    success_url: `${baseUrl}/api/payments/sslcommerz/success`,
    fail_url: `${baseUrl}/api/payments/sslcommerz/fail`,
    cancel_url: `${baseUrl}/api/payments/sslcommerz/cancel`,
    ipn_url: `${baseUrl}/api/payments/sslcommerz/ipn`,
    shipping_method: 'Courier',
    num_of_item: order.items.reduce((n, i) => n + i.quantity, 0) || 1,
    product_name: buildProductName(order.items),
    product_category: 'fashion',
    product_profile: 'general',
    cus_name: order.customerName,
    cus_email: emailNormalized || 'guest@gbbfashion.com',
    cus_add1: order.shippingAddress,
    cus_city: order.city,
    cus_state: order.state,
    cus_postcode: order.zipCode,
    cus_country: 'Bangladesh',
    cus_phone: order.customerPhone,
    ship_name: order.customerName,
    ship_add1: order.shippingAddress,
    ship_city: order.city,
    ship_state: order.state,
    ship_postcode: order.zipCode,
    ship_country: 'Bangladesh',
    value_a: order.id,
    value_b: paymentMethod,
  }

  /** Gateway refused or threw — put the inventory back and void the order. */
  const voidOrder = async (meta: unknown) => {
    await db.$transaction(async (tx) => {
      await restoreStockForOrderItems(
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
          paymentStatus: PAYMENT_STATUS.FAILED,
          status: 'cancelled',
          paymentMeta: JSON.stringify(meta),
        },
      })
    })
  }

  let gatewayUrl: string | undefined
  try {
    const sslRes = await initSslCommerzPayment(sslPayload)
    gatewayUrl = resolveHostedGatewayUrl(sslRes)

    if (!gatewayUrl || (sslRes.status || '').toUpperCase() !== 'SUCCESS') {
      console.error('SSLCommerz init failed:', sslRes)
      await voidOrder(sslRes)
      return {
        ok: false,
        status: 502,
        error:
          sslRes.failedreason || 'Could not initialize SSLCommerz payment session',
        orderId: order.id,
      }
    }

    await db.order.update({
      where: { id: order.id },
      data: {
        paymentMeta: JSON.stringify({
          sessionkey: sslRes.sessionkey,
          GatewayPageURL: gatewayUrl,
        }),
      },
    })
  } catch (error) {
    console.error('SSLCommerz init exception:', error)
    await voidOrder({
      error: error instanceof Error ? error.message : 'init failed',
    })
    return {
      ok: false,
      status: 502,
      error: 'Payment gateway unavailable',
      orderId: order.id,
    }
  }

  return {
    ok: true,
    payment: {
      method: PAYMENT_METHODS.SSLCOMMERZ,
      status: PAYMENT_STATUS.PENDING,
      gatewayUrl,
    },
    invoiceEmailQueued,
  }
}
