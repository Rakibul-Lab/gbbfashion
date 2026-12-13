'use client'

import { useCallback, useEffect, useState } from 'react'
import type { NavCategory } from '@/lib/categories'
import { navCategories as fallbackNav } from '@/lib/categories'
import { getCachedCategories, peekCachedCategories } from '@/lib/client-data-cache'

type ApiCategory = {
  slug: string
  label: string
  highlight: boolean
  showInNav: boolean
  specialType: string | null
  sortOrder: number
  subcategories: { slug: string; label: string; sortOrder: number }[]
}

function toNav(categories: ApiCategory[]): NavCategory[] {
  return categories
    .filter((c) => c.showInNav)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((c) => ({
      value: c.slug,
      label: c.label,
      highlight: c.highlight || undefined,
      subcategories: (c.subcategories || [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((s) => ({ value: s.slug, label: s.label })),
    }))
}

/** Loads nav categories from admin CMS with static fallback */
export function useNavCategories() {
  const [categories, setCategories] = useState<NavCategory[]>(() => {
    const cached = peekCachedCategories<ApiCategory>()
    return cached && cached.length > 0 ? toNav(cached) : fallbackNav
  })
  const [loaded, setLoaded] = useState(() => Boolean(peekCachedCategories()))

  const refresh = useCallback(async (force = false) => {
    try {
      const data = await getCachedCategories<ApiCategory>(force)
      if (Array.isArray(data) && data.length > 0) {
        setCategories(toNav(data))
      }
    } catch {
      // keep fallback
    } finally {
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return { categories, loaded, refresh }
}
