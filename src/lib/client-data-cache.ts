'use client'

type CacheEntry<T> = {
  data: T | null
  timestamp: number
  inflight: Promise<T | null> | null
}

const CACHE_TTL_MS = 60_000

const settingsCache: CacheEntry<Record<string, unknown>> = {
  data: null,
  timestamp: 0,
  inflight: null,
}

const productsCache: CacheEntry<unknown[]> = {
  data: null,
  timestamp: 0,
  inflight: null,
}

const categoriesCache: CacheEntry<unknown[]> = {
  data: null,
  timestamp: 0,
  inflight: null,
}

let listenersRegistered = false

function ensureCacheInvalidationListeners() {
  if (listenersRegistered || typeof window === 'undefined') return
  listenersRegistered = true

  window.addEventListener('site-settings-updated', () => {
    settingsCache.data = null
    settingsCache.timestamp = 0
  })

  window.addEventListener('site-section-media-updated', () => {
    settingsCache.data = null
    settingsCache.timestamp = 0
  })

  window.addEventListener('products-updated', () => {
    productsCache.data = null
    productsCache.timestamp = 0
  })

  window.addEventListener('categories-updated', () => {
    categoriesCache.data = null
    categoriesCache.timestamp = 0
  })
}

export function peekCachedSettings(): Record<string, unknown> | null {
  if (!settingsCache.data) return null
  if (Date.now() - settingsCache.timestamp >= CACHE_TTL_MS) return null
  return settingsCache.data
}

export async function getCachedSettings(
  forceRefresh = false
): Promise<Record<string, unknown> | null> {
  ensureCacheInvalidationListeners()
  const now = Date.now()

  if (!forceRefresh && settingsCache.data && now - settingsCache.timestamp < CACHE_TTL_MS) {
    return settingsCache.data
  }
  if (!forceRefresh && settingsCache.inflight) {
    return settingsCache.inflight
  }

  const promise = fetch('/api/settings', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && typeof data === 'object') {
        settingsCache.data = data as Record<string, unknown>
        settingsCache.timestamp = Date.now()
        return settingsCache.data
      }
      return null
    })
    .catch(() => settingsCache.data)
    .finally(() => {
      settingsCache.inflight = null
    })

  settingsCache.inflight = promise
  return promise
}

export function peekCachedProducts<T = unknown>(): T[] | null {
  if (!productsCache.data) return null
  if (Date.now() - productsCache.timestamp >= CACHE_TTL_MS) return null
  return productsCache.data as T[]
}

export async function getCachedProducts<T = unknown>(
  forceRefresh = false
): Promise<T[]> {
  ensureCacheInvalidationListeners()
  const now = Date.now()

  if (!forceRefresh && productsCache.data && now - productsCache.timestamp < CACHE_TTL_MS) {
    return productsCache.data as T[]
  }
  if (!forceRefresh && productsCache.inflight) {
    return (await productsCache.inflight) as T[]
  }

  const promise = fetch('/api/products', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : []))
    .then((data) => {
      const arr = Array.isArray(data) ? data : []
      productsCache.data = arr
      productsCache.timestamp = Date.now()
      return arr
    })
    .catch(() => productsCache.data ?? [])
    .finally(() => {
      productsCache.inflight = null
    })

  productsCache.inflight = promise
  return (await promise) as T[]
}

export function peekCachedProductById<T extends { id?: string; slug?: string | null }>(
  idOrSlug: string
): T | null {
  const list = peekCachedProducts<T>()
  if (!list) return null
  return (
    list.find((p) => p.id === idOrSlug || (p.slug && p.slug === idOrSlug)) ?? null
  )
}

export function peekCachedCategories<T = unknown>(): T[] | null {
  if (!categoriesCache.data) return null
  if (Date.now() - categoriesCache.timestamp >= CACHE_TTL_MS) return null
  return categoriesCache.data as T[]
}

export async function getCachedCategories<T = unknown>(
  forceRefresh = false
): Promise<T[]> {
  ensureCacheInvalidationListeners()
  const now = Date.now()

  if (!forceRefresh && categoriesCache.data && now - categoriesCache.timestamp < CACHE_TTL_MS) {
    return categoriesCache.data as T[]
  }
  if (!forceRefresh && categoriesCache.inflight) {
    return (await categoriesCache.inflight) as T[]
  }

  const promise = fetch('/api/categories?nav=1', { cache: 'no-store' })
    .then((res) => (res.ok ? res.json() : []))
    .then((data) => {
      const arr = Array.isArray(data) ? data : []
      categoriesCache.data = arr
      categoriesCache.timestamp = Date.now()
      return arr
    })
    .catch(() => categoriesCache.data ?? [])
    .finally(() => {
      categoriesCache.inflight = null
    })

  categoriesCache.inflight = promise
  return (await promise) as T[]
}
