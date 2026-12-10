import type { Metadata } from 'next'
import { notFound, permanentRedirect } from 'next/navigation'
import { JsonLd } from '@/components/json-ld'
import {
  findProductByParam,
  resolveColorFromSlug,
  resolveSizeFromSlug,
} from '@/lib/product-slug-db'
import { productUrlPath } from '@/lib/product-slug'
import { resolveProductColorVariants } from '@/lib/product-colors'
import {
  getProductBreadcrumbs,
  getProductJsonLd,
  getProductMetadata,
} from '@/lib/seo'
import { ProductClient } from '../../product-client'

type RouteParams = { id: string; color: string; size: string }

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
  const { id, color, size } = await params
  const product = await findProductByParam(id)
  if (!product) return { title: 'Product Not Found' }

  const resolvedColor = resolveColorFromSlug(product, color)
  if (!resolvedColor) return { title: 'Product Not Found' }

  const resolvedSize = resolveSizeFromSlug(product, resolvedColor, size)
  if (!resolvedSize) return { title: 'Product Not Found' }

  const meta = getProductMetadata(product, {
    color: resolvedColor,
    image: variantImage(product, resolvedColor),
  })

  // Size pages are a shareable deep link, not a separate thing to index:
  // they point search engines back at the colour page.
  return {
    ...meta,
    title: `${product.name} — ${resolvedColor} / ${resolvedSize}`,
    alternates: {
      canonical: productUrlPath(product, resolvedColor),
    },
    robots: { index: false, follow: true },
  }
}

export default async function ProductColorSizePage({
  params,
}: {
  params: Promise<RouteParams>
}) {
  const { id, color, size } = await params
  const product = await findProductByParam(id)
  if (!product) notFound()

  const resolvedColor = resolveColorFromSlug(product, color)
  if (!resolvedColor) notFound()

  const resolvedSize = resolveSizeFromSlug(product, resolvedColor, size)
  if (!resolvedSize) notFound()

  const canonical = productUrlPath(product, resolvedColor, resolvedSize)
  if (canonical !== `/products/${id}/${color}/${size}`) {
    permanentRedirect(canonical)
  }

  return (
    <>
      <JsonLd data={getProductJsonLd(product)} />
      <JsonLd data={getProductBreadcrumbs(product, resolvedColor)} />
      <ProductClient
        productId={product.id}
        color={resolvedColor}
        size={resolvedSize}
      />
    </>
  )
}
