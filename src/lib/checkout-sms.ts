import { db } from '@/lib/db'
import { getSiteSettings } from '@/lib/site-settings'
import { clampOtpExpiryMinutes } from '@/lib/sms-settings'
import {
  SMS_OTP_MAX_SENDS_PER_HOUR,
  SMS_OTP_RESEND_COOLDOWN_SECONDS,
  generateSmsOtpCode,
  hashSmsOtp,
  sendOrderOtpSms,
} from '@/lib/sms'

/**
 * An order awaiting OTP is NOT a real order. It holds no inventory, sends no
 * invoice, opens no payment session, and never counts toward revenue — it
 * exists so the shop can see who tried and bailed, and so the customer can
 * resume verification.
 */
export const SMS_PENDING_STATUS = 'sms_pending'

export type SmsFailReason =
  | 'expired'
  | 'wrong_code'
  | 'abandoned'
  | 'gateway_error'
  | 'out_of_stock'
  | 'blocked'

/** Re-submitting checkout with the same phone inside this window updates the
 *  existing pending order instead of creating a duplicate. */
export const SMS_REUSE_WINDOW_MINUTES = 10

/** Validity comes from the admin panel's SMS settings, so it is passed in. */
export function smsOtpExpiryFromNow(minutes: number): Date {
  return new Date(Date.now() + clampOtpExpiryMinutes(minutes) * 60 * 1000)
}

export type IssueOtpResult =
  | { ok: true; expiresAt: Date; expiresInMinutes: number }
  | { ok: false; error: string; retryAfterSeconds?: number }

/**
 * Generate a fresh code, persist only its HMAC, then hand it to the gateway.
 * The throttle counters are bumped before the send so a failing gateway can't
 * be used to bypass the hourly cap.
 */
export async function issueOtpForOrder(opts: {
  orderId: string
  phone: string
  /** false only for the very first send of a brand-new order */
  enforceCooldown: boolean
}): Promise<IssueOtpResult> {
  const { orderId, phone, enforceCooldown } = opts

  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { smsOtpLastSentAt: true, smsOtpSendCount: true },
  })
  if (!order) {
    return { ok: false, error: 'Order not found' }
  }

  const now = Date.now()
  const lastSentMs = order.smsOtpLastSentAt?.getTime() ?? 0

  if (enforceCooldown && lastSentMs) {
    const elapsed = (now - lastSentMs) / 1000
    if (elapsed < SMS_OTP_RESEND_COOLDOWN_SECONDS) {
      return {
        ok: false,
        error: 'Please wait before requesting another code',
        retryAfterSeconds: Math.ceil(SMS_OTP_RESEND_COOLDOWN_SECONDS - elapsed),
      }
    }
  }

  // The counter is an hourly window, not a lifetime total.
  const withinHour = lastSentMs > 0 && now - lastSentMs < 60 * 60 * 1000
  const sendCount = withinHour ? order.smsOtpSendCount : 0

  if (sendCount >= SMS_OTP_MAX_SENDS_PER_HOUR) {
    return {
      ok: false,
      error: 'Too many codes requested. Please try again in an hour.',
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((lastSentMs + 60 * 60 * 1000 - now) / 1000)
      ),
    }
  }

  const code = generateSmsOtpCode()

  // Validity is admin-configurable; read it fresh so a settings change applies
  // to the very next code without a redeploy.
  const expiresInMinutes = clampOtpExpiryMinutes(
    (await getSiteSettings()).sms.otpExpiryMinutes
  )
  const expiresAt = smsOtpExpiryFromNow(expiresInMinutes)

  await db.order.update({
    where: { id: orderId },
    data: {
      smsOtpHash: hashSmsOtp(orderId, code),
      smsOtpExpiresAt: expiresAt,
      smsOtpAttempts: 0,
      smsOtpLastSentAt: new Date(now),
      smsOtpSendCount: sendCount + 1,
      smsFailReason: null,
    },
  })

  // Pass the same validity through, so the SMS text and the stored expiry can
  // never disagree.
  const result = await sendOrderOtpSms(phone, code, { otpExpiryMinutes: expiresInMinutes })
  if (!result.ok) {
    return {
      ok: false,
      error: result.error || 'Could not send the verification SMS',
    }
  }

  return { ok: true, expiresAt, expiresInMinutes }
}

/** Reads the live gateway config once per request. */
export async function smsCheckoutConfig() {
  const settings = await getSiteSettings()
  return settings.sms
}
