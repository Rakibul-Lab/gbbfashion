/**
 * Tiny in-process sliding-window rate limiter.
 *
 * Scope note: this lives in module memory, so it protects a single running
 * Node process. On a cPanel/Passenger host (one always-on Node instance) that
 * covers the real threat — someone hammering the OTP endpoint to burn your SMS
 * credit. If this ever runs behind multiple instances or serverless, swap the
 * store for Redis or a DB table; the call sites don't need to change.
 *
 * The authoritative OTP throttle is still the per-order counters in the
 * database (smsOtpSendCount / smsOtpLastSentAt). This is defence in depth for
 * traffic that never reaches an order — e.g. a script spamming random phones.
 */

type Bucket = {
  hits: number[]
}

const buckets = new Map<string, Bucket>()

/** Drop empty buckets so a long-running process doesn't leak memory. */
const SWEEP_INTERVAL_MS = 10 * 60 * 1000
let lastSweep = Date.now()

function sweep(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS) return
  lastSweep = now
  for (const [key, bucket] of buckets) {
    if (bucket.hits.length === 0) buckets.delete(key)
  }
}

export type RateLimitResult = {
  ok: boolean
  /** Requests still allowed in the current window. */
  remaining: number
  /** Seconds until the caller may retry (0 when ok). */
  retryAfterSeconds: number
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): RateLimitResult {
  const now = Date.now()
  sweep(now)

  const windowMs = windowSeconds * 1000
  const bucket = buckets.get(key) ?? { hits: [] }
  bucket.hits = bucket.hits.filter((t) => now - t < windowMs)

  if (bucket.hits.length >= limit) {
    const oldest = bucket.hits[0]
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    buckets.set(key, bucket)
    return { ok: false, remaining: 0, retryAfterSeconds }
  }

  bucket.hits.push(now)
  buckets.set(key, bucket)
  return {
    ok: true,
    remaining: Math.max(0, limit - bucket.hits.length),
    retryAfterSeconds: 0,
  }
}

/**
 * Best-effort client IP. Behind the cPanel/Apache reverse proxy the first
 * x-forwarded-for entry is the real client.
 */
export function clientIpFrom(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim()
    if (first) return first
  }
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  )
}
