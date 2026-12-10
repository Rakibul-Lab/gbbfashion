'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  ShieldCheck,
  Smartphone,
  X,
  XCircle,
} from 'lucide-react'

/**
 * Second half of the SMS checkout flow, presented as a modal so the customer
 * cannot miss it. The cart stays intact underneath; nothing has been charged,
 * reserved or confirmed until the code is accepted.
 */

export type VerifiedCheckoutPayload = {
  order: { id: string; [key: string]: unknown }
  payment?: {
    method: string
    status: string
    gatewayUrl?: string
  }
  invoiceEmailQueued?: boolean
  invoiceEmailSent?: boolean
}

type Props = {
  orderId: string
  phoneMasked: string
  expiresAt: string
  resendCooldownSeconds: number
  onVerified: (payload: VerifiedCheckoutPayload) => void
  onAbandon: () => void
}

function formatClock(totalSeconds: number): string {
  const secs = Math.max(0, totalSeconds)
  const mins = Math.floor(secs / 60)
  return `${mins}:${String(secs % 60).padStart(2, '0')}`
}

export function CheckoutOtpDialog({
  orderId,
  phoneMasked,
  expiresAt,
  resendCooldownSeconds,
  onVerified,
  onAbandon,
}: Props) {
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [resending, setResending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState<VerifiedCheckoutPayload | null>(null)
  const [expiresAtMs, setExpiresAtMs] = useState(() => {
    const parsed = new Date(expiresAt).getTime()
    return Number.isFinite(parsed) ? parsed : Date.now() + 3 * 60 * 1000
  })
  const [totalSeconds, setTotalSeconds] = useState(() => {
    const parsed = new Date(expiresAt).getTime()
    return Number.isFinite(parsed)
      ? Math.max(1, Math.round((parsed - Date.now()) / 1000))
      : 3 * 60
  })
  const [cooldownUntil, setCooldownUntil] = useState(
    () => Date.now() + resendCooldownSeconds * 1000
  )
  const [now, setNow] = useState(() => Date.now())
  const submittedRef = useRef(false)
  const successTimerRef = useRef<number | null>(null)

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    return () => {
      if (successTimerRef.current) window.clearTimeout(successTimerRef.current)
    }
  }, [])

  const secondsLeft = Math.max(0, Math.ceil((expiresAtMs - now) / 1000))
  const expired = secondsLeft <= 0
  const cooldown = Math.max(0, Math.ceil((cooldownUntil - now) / 1000))
  const progress = Math.max(0, Math.min(1, secondsLeft / Math.max(1, totalSeconds)))

  const verify = useCallback(
    async (value: string) => {
      if (submittedRef.current || success) return
      submittedRef.current = true
      setVerifying(true)
      setError('')
      try {
        const res = await fetch('/api/orders/verify-sms', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId, code: value }),
        })
        const data = await res.json().catch(() => ({}))

        if (!res.ok) {
          setError(data.error || 'That code did not match. Please try again.')
          if (data.expired) setExpiresAtMs(Date.now())
          setCode('')
          return
        }

        // Brief confirmation beat before handing over — makes the moment feel
        // deliberate rather than the screen simply vanishing.
        setSuccess(data as VerifiedCheckoutPayload)
        successTimerRef.current = window.setTimeout(() => {
          onVerified(data as VerifiedCheckoutPayload)
        }, 750)
      } catch {
        setError('We could not reach the server. Please try again.')
        setCode('')
      } finally {
        submittedRef.current = false
        setVerifying(false)
      }
    },
    [orderId, onVerified, success]
  )

  const handleResend = async () => {
    setResending(true)
    setError('')
    try {
      const res = await fetch('/api/checkout/otp/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(data.error || 'Could not send a new code.')
        if (data.retryAfterSeconds) {
          setCooldownUntil(Date.now() + Number(data.retryAfterSeconds) * 1000)
        }
        return
      }
      const minutes = Number(data.expiresInMinutes) || 3
      setExpiresAtMs(Date.now() + minutes * 60 * 1000)
      setTotalSeconds(minutes * 60)
      setCooldownUntil(
        Date.now() +
          (Number(data.resendCooldownSeconds) || resendCooldownSeconds) * 1000
      )
      setNow(Date.now())
      setCode('')
    } catch {
      setError('Could not send a new code.')
    } finally {
      setResending(false)
    }
  }

  const barColor =
    progress > 0.5
      ? 'bg-emerald-500'
      : progress > 0.2
        ? 'bg-amber-500'
        : 'bg-rose-500'

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        // Backdrop taps are ignored; a deliberate close counts as abandoning.
        if (!next && !verifying && !success) onAbandon()
      }}
    >
      <DialogContent
        showCloseButton={false}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="w-[calc(100vw-1.25rem)] max-w-[440px] gap-0 overflow-hidden rounded-2xl border-0 p-0 shadow-[0_24px_70px_-20px_rgba(15,23,42,0.55)] sm:max-w-[460px]"
      >
        {/* ── Premium header ─────────────────────────────────────────── */}
        <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-5 pb-7 pt-5 text-white sm:px-7 sm:pb-8 sm:pt-6">
          <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-emerald-400/10 blur-2xl" />

          <button
            type="button"
            onClick={() => {
              if (!verifying && !success) onAbandon()
            }}
            disabled={verifying || Boolean(success)}
            aria-label="Cancel verification"
            className="absolute right-3 top-3 z-10 rounded-full p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="relative flex flex-col items-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur-sm">
              {success ? (
                <CheckCircle2 className="h-6 w-6 text-emerald-400" />
              ) : (
                <Smartphone className="h-6 w-6 text-white" />
              )}
            </span>

            <DialogDescription className="sr-only">
              Enter the 6-digit code sent to {phoneMasked} to place your order.
            </DialogDescription>

            <DialogTitle className="mt-3 text-lg font-semibold tracking-tight text-white sm:text-xl">
              {success ? 'Number verified' : 'Verify your mobile number'}
            </DialogTitle>

            <p className="mt-1.5 max-w-[300px] text-xs leading-relaxed text-white/60 sm:text-sm">
              {success ? (
                'Confirming your order…'
              ) : (
                <>
                  We sent a 6-digit code to{' '}
                  <span className="font-medium text-white/90">{phoneMasked}</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* ── Body ───────────────────────────────────────────────────── */}
        <div className="bg-white px-5 pb-5 pt-5 sm:px-7 sm:pb-6 sm:pt-6">
          {success ? (
            <div className="flex flex-col items-center gap-3 py-6">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-emerald-200">
                <CheckCircle2 className="h-7 w-7 text-emerald-600" />
              </span>
              <p className="text-sm font-medium text-slate-700">
                Verified — placing your order…
              </p>
            </div>
          ) : (
            <>
              <div className="flex justify-center">
                <InputOTP
                  maxLength={6}
                  value={code}
                  onChange={(value) => {
                    const digits = value.replace(/\D/g, '')
                    setCode(digits)
                    if (error) setError('')
                    if (digits.length === 6) void verify(digits)
                  }}
                  disabled={verifying || expired}
                  autoFocus
                  containerClassName="flex items-center justify-center gap-1.5 max-[360px]:gap-1 sm:gap-2"
                >
                  <InputOTPGroup>
                    {[0, 1, 2, 3, 4, 5].map((index) => (
                      <InputOTPSlot
                        key={index}
                        index={index}
                        className="h-12 w-9 rounded-lg border text-lg font-semibold text-slate-900 first:rounded-l-lg first:border-l last:rounded-r-lg max-[360px]:h-11 max-[360px]:w-8 max-[360px]:text-base sm:h-14 sm:w-11 sm:text-xl"
                      />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>

              {/* Countdown bar */}
              <div className="mt-5">
                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-[width,background-color] duration-1000 ease-linear ${barColor}`}
                    style={{ width: `${progress * 100}%` }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3 text-emerald-500" />
                    Secure verification
                  </span>
                  <span className="tabular-nums">
                    {expired ? 'Code expired' : `Expires in ${formatClock(secondsLeft)}`}
                  </span>
                </div>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200"
                >
                  <XCircle className="mt-px h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              {expired && !error ? (
                <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  That code has expired. Request a new one below.
                </div>
              ) : null}

              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full rounded-xl sm:w-auto"
                  onClick={() => void handleResend()}
                  disabled={resending || cooldown > 0 || verifying}
                >
                  {resending ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </Button>

                <button
                  type="button"
                  onClick={onAbandon}
                  disabled={verifying}
                  className="text-xs font-medium text-slate-400 transition hover:text-slate-600 disabled:opacity-50"
                >
                  Cancel — order not placed
                </button>
              </div>

              <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Nothing is charged and no stock is reserved while you verify. If you
                  close this window, your cart is kept but the order is not placed.
                </p>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}