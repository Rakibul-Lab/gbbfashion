import crypto from 'crypto'
import { getSiteSettings } from '@/lib/site-settings'
import {
  isSmsCheckoutVerificationEnabled,
  normalizeSmsSettings,
  type SmsPhoneFormat,
  type SmsSettings,
} from '@/lib/sms-settings'

export const SMS_OTP_MAX_ATTEMPTS = 5
export const SMS_OTP_RESEND_COOLDOWN_SECONDS = 60
export const SMS_OTP_MAX_SENDS_PER_HOUR = 5

/**
 * Throttle for the public send/resend endpoints, keyed by phone and by IP.
 * The per-order DB counters are the authoritative limit; this stops traffic
 * that never reaches an order (scripts cycling through random phone numbers).
 */
export const SMS_SEND_IP_LIMIT_PER_HOUR = 10
export const SMS_SEND_PHONE_LIMIT_PER_HOUR = 5

function otpSecret(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.SMS_OTP_SECRET ||
    'gbb-fashion-secret-key-2024'
  )
}

export function generateSmsOtpCode(): string {
  const num = crypto.randomInt(100000, 1000000)
  return String(num)
}

/**
 * HMAC-SHA256 rather than a bare hash of the code. A plain sha256 of a 6-digit
 * number is reversible by brute force in microseconds if the digest ever leaks
 * (a DB dump, an admin API that returns one field too many). Keying it with the
 * server secret makes the stored value useless on its own.
 */
export function hashSmsOtp(orderId: string, otp: string): string {
  return crypto
    .createHmac('sha256', otpSecret())
    .update(`${orderId}:${otp.trim()}`)
    .digest('hex')
}

/** Constant-time comparison — never `===` on a secret. */
export function verifySmsOtpHash(
  orderId: string,
  otp: string,
  storedHash: string | null | undefined
): boolean {
  if (!storedHash) return false
  const candidate = hashSmsOtp(orderId, otp)
  const a = Buffer.from(candidate, 'utf8')
  const b = Buffer.from(storedHash, 'utf8')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('8801') && digits.length === 13) {
    return digits
  }
  if (digits.startsWith('01') && digits.length === 11) {
    return `88${digits}`
  }
  if (digits.startsWith('1') && digits.length === 10) {
    return `880${digits}`
  }
  return raw.trim()
}

/**
 * Gateways disagree on number format. We store/compare the international form
 * (8801XXXXXXXXX) and only convert on the way out, so switching this setting
 * never breaks existing order records.
 */
export function formatPhoneForGateway(
  raw: string,
  format: SmsPhoneFormat
): string {
  const international = normalizeBdPhone(raw)
  if (format === 'local' && /^8801\d{9}$/.test(international)) {
    return `0${international.slice(3)}`
  }
  return international
}

/** For customer-facing copy: 8801XXXXXXXXX -> 01XXXXXXX99 */
export function maskPhone(raw: string): string {
  const digits = normalizeBdPhone(raw)
  if (digits.startsWith('8801') && digits.length === 13) {
    const local = `0${digits.slice(3)}`
    return `${local.slice(0, 4)}****${local.slice(-2)}`
  }
  if (digits.length > 4) {
    return `${digits.slice(0, 3)}****${digits.slice(-2)}`
  }
  return digits
}

function parseExtraParams(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  const trimmed = raw.trim()
  if (!trimmed) return out

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      for (const [k, v] of Object.entries(parsed)) {
        if (k.trim() && v !== undefined && v !== null) {
          out[k.trim()] = String(v)
        }
      }
      return out
    } catch {
      // fall through to line/query parsing
    }
  }

  for (const part of trimmed.split(/[\n&]+/)) {
    const clean = part.trim()
    if (!clean) continue
    const eqIdx = clean.indexOf('=')
    if (eqIdx > 0) {
      const k = clean.slice(0, eqIdx).trim()
      const v = clean.slice(eqIdx + 1).trim()
      if (k) out[k] = v
    } else {
      out[clean] = ''
    }
  }
  return out
}

export type SmsDispatchResult = {
  ok: boolean
  status: number
  responseText: string
  error?: string
}

/** True when the panel has both halves of the credential needed to send. */
export function isSmsGatewayConfigured(settings: SmsSettings): boolean {
  return Boolean(settings.gatewayUrl.trim() && settings.apiKey.trim())
}

export async function dispatchSms(
  phone: string,
  message: string,
  overrideSettings?: Partial<SmsSettings>
): Promise<SmsDispatchResult> {
  const saved = (await getSiteSettings()).sms
  const cfg = overrideSettings
    ? normalizeSmsSettings({ ...saved, ...overrideSettings })
    : saved

  // Local/test mode: skip the paid gateway entirely. The message (including the
  // OTP) is printed to the server terminal so the full checkout flow can be
  // exercised for free. Never enable this in production.
  if (process.env.SMS_TEST_MODE === 'true') {
    console.log(`[SMS TEST MODE] ${phone} -> ${message}`)
    return { ok: true, status: 200, responseText: 'test-mode' }
  }

  const gatewayUrl = cfg.gatewayUrl.trim()
  if (!gatewayUrl) {
    return {
      ok: false,
      status: 0,
      responseText: '',
      error: 'SMS Gateway URL is not configured in Admin Settings',
    }
  }
  if (!cfg.apiKey.trim()) {
    return {
      ok: false,
      status: 0,
      responseText: '',
      error: 'SMS API Key is not configured in Admin Settings',
    }
  }

  const normalizedPhone = formatPhoneForGateway(phone, cfg.phoneFormat)
  const payload: Record<string, string> = {
    ...parseExtraParams(cfg.extraParams),
  }
  if (cfg.apiKeyParam) payload[cfg.apiKeyParam] = cfg.apiKey.trim()
  if (cfg.phoneParam) payload[cfg.phoneParam] = normalizedPhone
  if (cfg.messageParam) payload[cfg.messageParam] = message
  if (cfg.senderIdParam && cfg.senderId.trim()) {
    payload[cfg.senderIdParam] = cfg.senderId.trim()
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 12_000)

  try {
    let res: Response
    if (cfg.httpMethod === 'GET') {
      const url = new URL(gatewayUrl)
      for (const [k, v] of Object.entries(payload)) {
        url.searchParams.set(k, v)
      }
      res = await fetch(url.toString(), {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
      })
    } else if (cfg.httpMethod === 'POST_FORM') {
      const form = new URLSearchParams()
      for (const [k, v] of Object.entries(payload)) {
        form.set(k, v)
      }
      res = await fetch(gatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
        signal: controller.signal,
        cache: 'no-store',
      })
    } else {
      res = await fetch(gatewayUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
        cache: 'no-store',
      })
    }

    const responseText = await res.text().catch(() => '')
    const ok = res.ok
    return {
      ok,
      status: res.status,
      responseText: responseText.slice(0, 500),
      ...(ok ? {} : { error: `Gateway responded with HTTP ${res.status}` }),
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'SMS request failed'
    return {
      ok: false,
      status: 0,
      responseText: '',
      error: msg,
    }
  } finally {
    clearTimeout(timeout)
  }
}

export function renderOtpMessage(template: string, otp: string, minutes: number): string {
  const base = template.trim() || DEFAULT_OTP_TEMPLATE
  const withCode = base.includes('{otp}') ? base.replace(/\{otp\}/g, otp) : `${base} ${otp}`
  return withCode.replace(/\{minutes\}/g, String(minutes))
}

const DEFAULT_OTP_TEMPLATE =
  'Your GBB Fashion order verification code is {otp}. Valid for {minutes} minutes.'

export async function sendOrderOtpSms(
  phone: string,
  otp: string,
  overrideSettings?: Partial<SmsSettings>
): Promise<SmsDispatchResult> {
  const saved = (await getSiteSettings()).sms
  const cfg = overrideSettings
    ? normalizeSmsSettings({ ...saved, ...overrideSettings })
    : saved
  const message = renderOtpMessage(
    cfg.messageTemplate,
    otp,
    cfg.otpExpiryMinutes
  )
  return dispatchSms(phone, message, overrideSettings)
}

export { isSmsCheckoutVerificationEnabled }
