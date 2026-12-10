'use client'

import { useEffect } from 'react'
import { AppShell } from '@/components/app-shell'
import { useStore } from '@/lib/store'
import {
  setPendingProductColor,
  setPendingProductSize,
} from '@/lib/pending-product-color'

export function ProductClient({
  productId,
  color,
  size,
}: {
  productId: string
  /** Colour from the URL, pre-selected on the detail view. */
  color?: string | null
  /** Size from the URL, pre-selected on the detail view. */
  size?: string | null
}) {
  const selectProduct = useStore((s) => s.selectProduct)
  const setView = useStore((s) => s.setView)

  useEffect(() => {
    // Hand the variant over before the detail mounts; it reads these once and
    // falls back to the first colour when nothing is pending.
    if (color) setPendingProductColor(color)
    if (size) setPendingProductSize(size)
    selectProduct(productId)
    setView('product', { syncUrl: false })
  }, [productId, color, size, selectProduct, setView])

  return <AppShell />
}
