import { db } from '@/lib/db'
import {
  colorSlugMatches,
  productSlugFromFields,
  sizeSlugMatches,
  slugify,
} from '@/lib/product-slug'
import { resolveProductColorVariants } from '@/lib/product-colors'

/**
 * Owner of a retired slug, or null when there is none.
 *
 * Never throws: slug history is an enhancement (old URLs keep redirecting), so
 * an unreachable table must not block creating or renaming a product. A dev
 * server still holding a Prisma client from before this model existed is the
 * usual cause.
 */
async function retiredSlugOwnerId(slug: string): Promise<string | null> {
  try {
    const row = await db.productSlugHistory.findUnique({
      where: { slug },
      select: { productId: true },
    })
    return row?.productId ?? null
  } catch (error) {
    console.error('slug history unavailable; continuing without it', error)
    return null
  }
}

export async function allocateUniqueProductSlug(
  base: string,
  excludeId?: string
): Promise<string> {
  const root = slugify(base)
  let candidate = root
  let n = 2

  while (true) {
    const existing = await db.product.findUnique({
      where: { slug: candidate },
      select: { id: true },
    })
    // A retired slug belonging to another product is also taken: handing it
    // out again would make its redirect point at the wrong product.
    const retiredOwner = existing ? null : await retiredSlugOwnerId(candidate)

    const ownedByThis =
      (existing && excludeId && existing.id === excludeId) ||
      (retiredOwner && excludeId && retiredOwner === excludeId)

    if ((!existing && !retiredOwner) || ownedByThis) {
      return candidate
    }
    candidate = `${root}-${n}`
    n += 1
    if (n > 500) {
      return `${root}-${Date.now().toString(36)}`
    }
  }
}

/**
 * Record the slug a product is moving away from, so the old URL keeps
 * resolving. Clears any history row that matches the new slug, since a live
 * slug must never also be a redirect source.
 */
export async function recordRetiredSlug(
  productId: string,
  previousSlug: string | null | undefined,
  nextSlug: string
): Promise<void> {
  const prev = (previousSlug || '').trim()
  if (prev === nextSlug) return

  // Best-effort: keeping the old URL alive is secondary to saving the product.
  // If this table is unreachable — a stale Prisma client in a dev server that
  // has not restarted since the model was added, for instance — the rename
  // must still go through, just without a redirect.
  try {
    await db.productSlugHistory.deleteMany({ where: { slug: nextSlug } })
    if (!prev) return
    await db.productSlugHistory.upsert({
      where: { slug: prev },
      create: { slug: prev, productId },
      update: { productId },
    })
  } catch (error) {
    console.error(
      `recordRetiredSlug: could not record "${prev}" -> "${nextSlug}"; the rename still applied, but the old URL will not redirect.`,
      error
    )
  }
}

export async function resolveProductSlugInput(opts: {
  name: string
  image?: string | null
  excludeId?: string
}) {
  const base = productSlugFromFields({ name: opts.name, image: opts.image })
  return allocateUniqueProductSlug(base, opts.excludeId)
}

/**
 * Find product by public URL param: current slug, then id, then a retired
 * slug. The page compares what it got against the canonical path and issues a
 * 301, so an old link lands on the new URL instead of 404ing.
 */
export async function findProductByParam(param: string) {
  const key = String(param || '').trim()
  if (!key) return null

  const bySlug = await db.product.findUnique({ where: { slug: key } })
  if (bySlug) return bySlug

  const byId = await db.product.findUnique({ where: { id: key } })
  if (byId) return byId

  // History is only a fallback for retired URLs, so an unreachable table must
  // not take down lookups that would otherwise have simply returned null.
  const ownerId = await retiredSlugOwnerId(key)
  if (!ownerId) return null
  return db.product.findUnique({ where: { id: ownerId } })
}

/** Colour variants of a product, in display order. */
export function productColorNames(product: {
  image: string
  secondaryImage?: string | null
  galleryImages?: string | null
  colors?: string | null
}): string[] {
  return resolveProductColorVariants({
    image: product.image || '',
    secondaryImage: product.secondaryImage,
    galleryImages: product.galleryImages,
    colors: product.colors,
  })
    .map((v) => v.name?.trim())
    .filter((n): n is string => Boolean(n))
}

/**
 * Resolve a URL colour segment to the variant's real name, or null when the
 * product has no such colour — which the route turns into a 404 rather than
 * silently showing the default variant under a wrong URL.
 */
export function resolveColorFromSlug(
  product: {
    image: string
    secondaryImage?: string | null
    galleryImages?: string | null
    colors?: string | null
  },
  segment: string
): string | null {
  const names = productColorNames(product)
  return names.find((name) => colorSlugMatches(name, segment)) || null
}

/** Size labels available for one colour of a product. */
export function productSizeLabels(
  product: {
    image: string
    secondaryImage?: string | null
    galleryImages?: string | null
    colors?: string | null
  },
  colorName: string
): string[] {
  const variant = resolveProductColorVariants({
    image: product.image || '',
    secondaryImage: product.secondaryImage,
    galleryImages: product.galleryImages,
    colors: product.colors,
  }).find((v) => v.name?.trim().toLowerCase() === colorName.trim().toLowerCase())

  return (variant?.sizes || [])
    .map((s) => s.label?.trim())
    .filter((l): l is string => Boolean(l))
}

/**
 * Resolve a URL size segment to the real size label for a colour, or null
 * when that colour has no such size.
 */
export function resolveSizeFromSlug(
  product: {
    image: string
    secondaryImage?: string | null
    galleryImages?: string | null
    colors?: string | null
  },
  colorName: string,
  segment: string
): string | null {
  return (
    productSizeLabels(product, colorName).find((label) =>
      sizeSlugMatches(label, segment)
    ) || null
  )
}
