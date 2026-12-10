export type SmsGatewayPreset =
  | 'custom'
  | 'bulksmsbd'
  | 'greenweb'
  | 'alpha'
  | 'sslwireless'

export type SmsHttpMethod = 'GET' | 'POST_JSON' | 'POST_FORM'

/**
 * How the gateway wants the mobile number written. Most BD providers accept
 * 8801XXXXXXXXX, but several only accept the local 01XXXXXXXXX form.
 */
export type SmsPhoneFormat = 'international' | 'local'

/** OTP validity is set from the admin panel, so these bound the input. */
export const OTP_EXPIRY_MIN_MINUTES = 1
export const OTP_EXPIRY_MAX_MINUTES = 30
export const DEFAULT_OTP_EXPIRY_MINUTES = 3

export type SmsSettings = {
  /** Master switch — turns the gateway on. Without this nothing is sent. */
  enabled: boolean
  /** How long a one-time code stays valid, in minutes (admin-configurable). */
  otpExpiryMinutes: number
  /**
   * Require a verified OTP before an order is really placed.
   * When off, SMS can still be used for other messages but checkout is untouched.
   */
  enforceOnCheckout: boolean
  /**
   * What to do when the gateway itself fails (bad key, network down, provider
   * outage) — as opposed to the customer entering a wrong code.
   * true  = let the order through, flagged unverified (protects revenue)
   * false = block checkout (strictest, costs sales during provider outages)
   */
  failOpen: boolean
  preset: SmsGatewayPreset
  gatewayUrl: string
  httpMethod: SmsHttpMethod
  phoneFormat: SmsPhoneFormat
  apiKey: string
  senderId: string
  apiKeyParam: string
  phoneParam: string
  messageParam: string
  senderIdParam: string
  extraParams: string
  messageTemplate: string
}

export const DEFAULT_SMS_SETTINGS: SmsSettings = {
  enabled: false,
  otpExpiryMinutes: DEFAULT_OTP_EXPIRY_MINUTES,
  enforceOnCheckout: true,
  failOpen: true,
  preset: 'bulksmsbd',
  gatewayUrl: 'http://bulksmsbd.net/api/smsapi',
  httpMethod: 'GET',
  phoneFormat: 'international',
  apiKey: '',
  senderId: '',
  apiKeyParam: 'api_key',
  phoneParam: 'number',
  messageParam: 'message',
  senderIdParam: 'senderid',
  extraParams: 'type=text',
  messageTemplate:
    'Your GBB Fashion order verification code is {otp}. Valid for {minutes} minutes.',
}

/** Public-safe view exposed to the storefront — never includes the API key. */
export function isSmsCheckoutVerificationEnabled(
  settings: SmsSettings | null | undefined
): boolean {
  return Boolean(settings?.enabled && settings?.enforceOnCheckout)
}

export const SMS_PRESET_DEFAULTS: Record<
  SmsGatewayPreset,
  Partial<SmsSettings> & { label: string }
> = {
  bulksmsbd: {
    label: 'BulkSMSBD',
    gatewayUrl: 'http://bulksmsbd.net/api/smsapi',
    httpMethod: 'GET',
    apiKeyParam: 'api_key',
    phoneParam: 'number',
    messageParam: 'message',
    senderIdParam: 'senderid',
    extraParams: 'type=text',
  },
  greenweb: {
    label: 'GreenWeb BD',
    gatewayUrl: 'https://api.greenweb.com.bd/api.php',
    httpMethod: 'POST_FORM',
    apiKeyParam: 'token',
    phoneParam: 'to',
    messageParam: 'message',
    senderIdParam: '',
    extraParams: 'json',
  },
  alpha: {
    label: 'Alpha SMS',
    gatewayUrl: 'https://api.sms.net.bd/sendsms',
    httpMethod: 'POST_JSON',
    apiKeyParam: 'api_key',
    phoneParam: 'to',
    messageParam: 'msg',
    senderIdParam: 'sender_id',
    extraParams: '',
  },
  sslwireless: {
    label: 'SSL Wireless',
    gatewayUrl: 'https://smsplus.sslwireless.com/api/v3/send-sms',
    httpMethod: 'POST_JSON',
    apiKeyParam: 'api_token',
    phoneParam: 'msisdn',
    messageParam: 'sms',
    senderIdParam: 'sid',
    extraParams: '',
  },
  custom: {
    label: 'Custom HTTP Gateway',
    httpMethod: 'GET',
    apiKeyParam: 'api_key',
    phoneParam: 'number',
    messageParam: 'message',
    senderIdParam: 'senderid',
    extraParams: '',
  },
}

function cleanStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val.trim() : fallback
}

function normalizePreset(val: unknown): SmsGatewayPreset {
  if (
    val === 'bulksmsbd' ||
    val === 'greenweb' ||
    val === 'alpha' ||
    val === 'sslwireless' ||
    val === 'custom'
  ) {
    return val
  }
  return DEFAULT_SMS_SETTINGS.preset
}

export function clampOtpExpiryMinutes(val: unknown): number {
  const n = typeof val === 'number' ? val : Number(val)
  if (!Number.isFinite(n)) return DEFAULT_OTP_EXPIRY_MINUTES
  return Math.min(
    OTP_EXPIRY_MAX_MINUTES,
    Math.max(OTP_EXPIRY_MIN_MINUTES, Math.round(n))
  )
}

function normalizeMethod(val: unknown): SmsHttpMethod {
  if (val === 'GET' || val === 'POST_JSON' || val === 'POST_FORM') {
    return val
  }
  return DEFAULT_SMS_SETTINGS.httpMethod
}

export function normalizeSmsSettings(value: unknown): SmsSettings {
  const raw =
    value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

  return {
    enabled: raw.enabled === true,
    otpExpiryMinutes: clampOtpExpiryMinutes(raw.otpExpiryMinutes),
    enforceOnCheckout: raw.enforceOnCheckout !== false,
    failOpen: raw.failOpen !== false,
    preset: normalizePreset(raw.preset),
    gatewayUrl: cleanStr(raw.gatewayUrl, DEFAULT_SMS_SETTINGS.gatewayUrl),
    httpMethod: normalizeMethod(raw.httpMethod),
    phoneFormat: raw.phoneFormat === 'local' ? 'local' : 'international',
    apiKey: cleanStr(raw.apiKey, ''),
    senderId: cleanStr(raw.senderId, ''),
    apiKeyParam: cleanStr(raw.apiKeyParam, DEFAULT_SMS_SETTINGS.apiKeyParam) || 'api_key',
    phoneParam: cleanStr(raw.phoneParam, DEFAULT_SMS_SETTINGS.phoneParam) || 'number',
    messageParam: cleanStr(raw.messageParam, DEFAULT_SMS_SETTINGS.messageParam) || 'message',
    senderIdParam: cleanStr(raw.senderIdParam, DEFAULT_SMS_SETTINGS.senderIdParam),
    extraParams: cleanStr(raw.extraParams, ''),
    messageTemplate:
      cleanStr(raw.messageTemplate) || DEFAULT_SMS_SETTINGS.messageTemplate,
  }
}
