import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { SMS_PENDING_STATUS, issueOtpForOrder } from '@/lib/checkout-sms'
import {
  SMS_OTP_RESEND_COOLDOWN_SECONDS,
  SMS_SEND_IP_LIMIT_PER_HOUR,
  SMS_SEND_PHONE_LIMIT_PER_HOUR,
  isSmsCheckoutVerificationEnabled,
  maskPhone,
  normalizeBdPhone,
} from '@/lib/sms'
import { getSiteSettings } from '@/lib/site-settings'
import { checkRateLimit, clientIpFrom } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function POST(request: NextRequest) {
  try {
    const settings = await getSiteSettings()
    if (!isSmsCheckoutVerificationEnabled(settings.sms)) {
      return NextResponse.json(
        { error: 'Phone verification is not enabled' },
        { status: 400 }
      )
    }

    const ipLimit = checkRateLimit(
      `resend:ip:${clientIpFrom(request)}`,
      SMS_SEND_IP_LIMIT_PER_HOUR,
      60 * 60
    )
    if (!ipLimit.ok) {
      return NextResponse.json(
        {
          error: 'Too many codes requested from this device. Please try again later.',
          retryAfterSeconds: ipLimit.retryAfterSeconds,
        },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const orderId = String(body.orderId || '').trim()
    if (!orderId) {
      return NextResponse.json({ error: 'Missing order reference' }, { status: 400 })
    }

    const order = await db.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        status: true,
        smsVerified: true,
        customerPhone: true,
      },
    })

    if (!order || order.smsVerified || order.status !== SMS_PENDING_STATUS) {
      return NextResponse.json(
        { error: 'This verification is no longer available' },
        { status: 404 }
      )
    }

    const phone = normalizeBdPhone(order.customerPhone)

    const phoneLimit = checkRateLimit(
      `resend:phone:${phone}`,
      SMS_SEND_PHONE_LIMIT_PER_HOUR,
      60 * 60
    )
    if (!phoneLimit.ok) {
      return NextResponse.json(
        {
          error: 'Too many codes requested for this number. Please try again later.',
          retryAfterSeconds: phoneLimit.retryAfterSeconds,
        },
        { status: 429 }
      )
    }

    const issued = await issueOtpForOrder({
      orderId: order.id,
      phone,
      enforceCooldown: true,
    })

    if (!issued.ok) {
      return NextResponse.json(
        {
          error: issued.error,
          ...(issued.retryAfterSeconds
            ? { retryAfterSeconds: issued.retryAfterSeconds }
            : {}),
        },
        { status: issued.retryAfterSeconds ? 429 : 502 }
      )
    }

    return NextResponse.json({
      ok: true,
      orderId: order.id,
      phoneMasked: maskPhone(phone),
      expiresInMinutes: issued.expiresInMinutes,
      resendCooldownSeconds: SMS_OTP_RESEND_COOLDOWN_SECONDS,
    })
  } catch (error) {
    console.error('OTP resend POST error:', error)
    return NextResponse.json(
      { error: 'Could not send a new code right now.' },
      { status: 500 }
    )
  }
}
