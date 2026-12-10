import type { MetadataRoute } from 'next'
import { db } from '@/lib/db'
import { absoluteUrl, getAllCollectionPaths } from '@/lib/seo'
import { productUrlPath } from '@/lib/product-slug'
import { productColorNames } from '@/lib/product-slug-db'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()

  const staticPages: MetadataRoute.Sitemap = [
  {
      url: absoluteUrl('/'),
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1,
    },
  ]

  const collectionPages: MetadataRoute.Sitemap = getAllCollectionPaths().map((slug) => ({
    url: absoluteUrl(slug ? `/collections/${slug}` : '/collections'),
    lastModified: now,
    changeFrequency: 'daily' as const,
    priority: slug.includes('/') ? 0.75 : 0.85,
  }))

  let productPages: MetadataRoute.Sitemap = []
  try {
    const products = await db.product.findMany({
      select: {
        id: true,
        slug: true,
        updatedAt: true,
        image: true,
        secondaryImage: true,
        galleryImages: true,
        colors: true,
      },
      orderBy: { updatedAt: 'desc' },
    })

    productPages = products.flatMap((product) => {
      const base = {
        lastModified: product.updatedAt,
        changeFrequency: 'weekly' as const,
      }
      const entries: MetadataRoute.Sitemap = [
        { url: absoluteUrl(productUrlPath(product)), ...base, priority: 0.7 },
      ]
      // One entry per colour variant — each is its own indexable page with
      // distinct title, description and image.
      for (const color of productColorNames(product)) {
        entries.push({
          url: absoluteUrl(productUrlPath(product, color)),
          ...base,
          priority: 0.6,
        })
      }
      return entries
    })
  } catch {
    // Database may be unavailable during build
  }

  return [...staticPages, ...collectionPages, ...productPages]
}
