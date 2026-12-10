'use client'

import { useState } from 'react'
import { Loader2, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { COD_TERMS_CONSENT, COD_TERMS_MESSAGE } from '@/lib/site-settings-client'

interface CodTermsDialogProps {
  open: boolean
  /** True while the order is being placed, so the dialog can't be double-fired. */
  submitting?: boolean
  onCancel: () => void
  onAgree: () => void
}

/**
 * Cash-on-delivery agreement.
 *
 * The order is only placed once the shopper ticks the consent box and submits,
 * so this gate must stay in front of checkout rather than beside it.
 */
export function CodTermsDialog({
  open,
  submitting = false,
  onCancel,
  onAgree,
}: CodTermsDialogProps) {
  const [agreed, setAgreed] = useState(false)
  const [wasOpen, setWasOpen] = useState(open)

  // Reopening must always start unticked — a previous agreement must never
  // carry into a new order. Adjusted during render rather than in an effect so
  // the box is never briefly shown already ticked.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setAgreed(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) onCancel()
      }}
    >
      <DialogContent className="max-w-md" showCloseButton={!submitting}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4.5 w-4.5 text-emerald-600" />
            অর্ডার কনফার্মেশন
          </DialogTitle>
          <DialogDescription className="sr-only">
            Cash on delivery terms agreement
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="text-sm leading-relaxed text-amber-950">
            {COD_TERMS_MESSAGE}
          </p>
        </div>

        <label
          className={`flex items-start gap-3 rounded-xl border p-3 transition ${
            agreed
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-slate-200 bg-white hover:border-slate-300'
          } ${submitting ? 'pointer-events-none opacity-70' : 'cursor-pointer'}`}
        >
          <Checkbox
            checked={agreed}
            disabled={submitting}
            onCheckedChange={(v) => setAgreed(v === true)}
            className="mt-0.5"
          />
          <span className="text-sm font-medium leading-relaxed text-slate-800">
            {COD_TERMS_CONSENT}
          </span>
        </label>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="rounded-lg"
            disabled={submitting}
            onClick={onCancel}
          >
            বাতিল
          </Button>
          <Button
            type="button"
            className="rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
            disabled={!agreed || submitting}
            onClick={onAgree}
          >
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                অর্ডার হচ্ছে…
              </>
            ) : (
              'সম্মত ও অর্ডার কনফার্ম'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
