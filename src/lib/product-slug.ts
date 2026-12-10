/** URL-safe slug helpers — product links follow the featured image filename when possible. */

export function slugify(input: string): string {
  const slug = String(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return slug || 'product'
}

/** Timestamp-style uploads like primary-1783938798569 are not useful as URLs. */
export function isGenericMediaSlug(slug: string): boolean {
  return /^(primary|gallery|product|image|file|media|photo|img|video|icon|logo|hero|poster)-\d+$/i.test(
    slug
  )
}

/** Basename of an image URL without extension, or null if generic/empty. */
export function slugFromImageUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const pathOnly = String(url).split('?')[0].replace(/\\/g, '/')
  const base = pathOnly.split('/').pop() || ''
  const withoutExt = base.replace(/\.[a-z0-9]+$/i, '')
  const slug = slugify(withoutExt)
  if (!slug || isGenericMediaSlug(slug)) return null
  return slug
}

/**
 * Product URL segment, taken from the product name.
 *
 * The image filename is only a fallback for unnamed products: a URL should read
 * as the product ("laptop-document-bag"), not as whatever the photo happened to
 * be called when it was uploaded.
 */
export function productSlugFromFields(opts: {
  name: string
  image?: string | null
}): string {
  const fromName = slugify(opts.name)
  if (fromName && fromName !== 'product') return fromName
  return slugFromImageUrl(opts.image) || fromName
}

/**
 * URL segment for a colour variant, e.g. "Off White" -> "off-white".
 * Returns '' when the name slugifies to nothing usable.
 */
export function colorSlug(name: string | null | undefined): string {
  const raw = String(name || '').trim()
  if (!raw) return ''
  const slug = slugify(raw)
  // slugify falls back to 'product' for empty input; that is not a colour.
  return slug === 'product' && !/product/i.test(raw) ? '' : slug
}

/**
 * URL segment for a size label, e.g. "14/9" -> "14-9", "M" -> "m".
 * Sizes hang off a colour, so this shares the colour slug rules.
 */
export function sizeSlug(label: string | null | undefined): string {
  return colorSlug(label)
}

/**
 * Canonical path for a product, optionally scoped to a colour and size:
 *   /products/laptop-bag
 *   /products/laptop-bag/off-white
 *   /products/laptop-bag/off-white/14-9
 *
 * A size without a colour is meaningless — sizes are defined per colour — so
 * the size segment is dropped unless a colour is present.
 */
export function productUrlPath(
  product: { id: string; slug?: string | null },
  color?: string | null,
  size?: string | null
) {
  const slug = typeof product.slug === 'string' ? product.slug.trim() : ''
  const base = `/products/${slug || product.id}`
  const colorPart = colorSlug(color)
  if (!colorPart) return base
  const sizePart = sizeSlug(size)
  return sizePart ? `${base}/${colorPart}/${sizePart}` : `${base}/${colorPart}`
}

/** Match a URL colour segment against a variant name. */
export function colorSlugMatches(
  variantName: string | null | undefined,
  segment: string | null | undefined
): boolean {
  const a = colorSlug(variantName)
  const b = colorSlug(segment)
  return Boolean(a) && a === b
}

/** Match a URL size segment against a size label. */
export function sizeSlugMatches(
  sizeLabel: string | null | undefined,
  segment: string | null | undefined
): boolean {
  return colorSlugMatches(sizeLabel, segment)
}

/** Sanitize an uploaded original filename into `name.ext` (no timestamp prefix). */
export function filenameFromOriginal(originalName: string, ext: string): string {
  const base = String(originalName || '')
    .split(/[/\\]/)
    .pop()
    ?.replace(/\.[^.]+$/, '')
  const slug = slugify(base || 'file')
  const safeExt = ext.startsWith('.') ? ext.toLowerCase() : `.${ext.toLowerCase()}`
  return `${slug}${safeExt}`
}
