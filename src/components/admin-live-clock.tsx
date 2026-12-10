'use client'

import { useEffect, useState } from 'react'

/**
 * Ticking date/time for the overview header.
 *
 * Deliberately its own component: the clock state used to live in
 * AdminDashboard, so every tick re-rendered the whole dashboard once a second
 * — recomputing every stat and rebuilding the orders table. Keeping the state
 * here means only these two lines of text re-render.
 */
export function AdminLiveClock() {
  // Start null so the server and first client render agree; a formatted
  // local time would differ between them and trip hydration.
  const [now, setNow] = useState<Date | null>(null)

  useEffect(() => {
    const update = () => setNow(new Date())
    // Scheduled rather than set inline, so mounting does not cascade a second
    // render pass synchronously inside the effect.
    const first = window.setTimeout(update, 0)
    const id = window.setInterval(() => {
      // No point re-rendering a clock nobody is looking at.
      if (document.visibilityState !== 'visible') return
      update()
    }, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(id)
    }
  }, [])

  if (!now) {
    return (
      <p className="mt-0.5 text-sm font-medium tabular-nums tracking-wide text-slate-100">
        &nbsp;
      </p>
    )
  }

  return (
    <p className="mt-0.5 text-sm font-medium tabular-nums tracking-wide text-slate-100">
      {now.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}
      <span className="mx-1.5 text-slate-500">·</span>
      {now.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })}
    </p>
  )
}
