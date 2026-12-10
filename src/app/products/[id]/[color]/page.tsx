import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { JsonLd } from '@/components/json-ld'
import { findProductByParam, resolveColorFromSlug } from '@/lib/product-slug-db'
import { productUrlPath } from '@/lib/product-slug'
import { resolveProductColorVariants } from '@/lib/product-colors'
import {
  getProductBreadcrumbs,
  getProductJsonLd,
  getProductMetadata,
} from '@/lib/seo'
import { ProductClient } from '../product-client'

type RouteParams = { id: string; color: string }

/** Variant image for the colour, so shares and previews show the right photo. */
function variantImage(
  product: {
    image: string
    secondaryImage?: string | null
    galleryImages?: string | null
    colors?: string | null
  },
  color: string
): string | null {
  const match = resolveProductColorVariants({
    image: product.image || '',
    secondaryImage: product.secondaryImage,
    galleryImages: product.galleryImages,
    colors: product.colors,
  }).find((v) => v.name?.trim().toLowerCase() === color.trim().toLowerCase())
  return match?.image?.trim() || null
}

export async function generateMetadata({
  params,
}: {
  params: Promise<RouteParams>
}): Promise<Metadata> {
  const { id, color } = await params
  const product = await findProductByParam(id)
  if (!product) return { title: 'Product Not Found' }

  const resolved = resolveColorFromSlug(product, color)
  if (!resolved) return { title: 'Product Not Found' }

  return getProductMetadata(product, {
    color: resolved,
    image: variantImage(product, resolved),
  })
}

export default async function ProductColorPage({
  params,
}: {
  params: Promise<RouteParams>
}) {
  const { id, color } = await params
  const product = await findProductByParam(id)
  if (!product) notFound()

  // An unknown colour is a real 404 rather than a silent fallback to the
  // default variant, which would leave wrong content on a shareable URL.
  const resolved = resolveColorFromSlug(product, color)
  if (!resolved) notFound()

  // Reached by id or by a stale slug — send clients to the canonical path.
  const canonical = productUrlPath(product, resolved)
  if (canonical !== `/products/${id}/${color}`) {
    permanentRedirect(canonical)
  }

  return (
    <>
      <JsonLd data={getProductJsonLd(product)} />
      <JsonLd data={getProductBreadcrumbs(product, resolved)} />
      <ProductClient productId={product.id} color={resolved} />
    </>
  )
}
