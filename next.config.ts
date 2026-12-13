import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  output: 'standalone',
  // `next build` and `next dev` otherwise share .next, so a build run while the
  // dev server is up overwrites BUILD_ID/static/manifests underneath it and the
  // dev server starts failing requests. Set NEXT_DIST_DIR to build into a
  // throwaway directory instead. Unset (CI, deploys) it stays '.next'.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  poweredByHeader: false,
  compress: true,
  serverExternalPackages: ['sslcommerz-lts', 'nodemailer', 'pdfkit'],
  images: {
    unoptimized: true,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    minimumCacheTTL: 60 * 60 * 24 * 30,
  },
  allowedDevOrigins: [
    'preview-chat-4ed73552-bf0f-47e1-935e-9ac81007b1ef.space-z.ai',
  ],
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', 'recharts'],
    // Turbopack's persistent dev cache memory-maps large .sst files under
    // .next/dev/cache. On Windows it grows past ~1 GB in a single session and
    // exhausts system resources ("os error 1450"), which freezes the machine.
    // Build caching is unaffected; only the dev cache is disabled.
    turbopackFileSystemCacheForDev: false,
  },
  async headers() {
    return [
      {
        source: '/api/products',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=120, stale-while-revalidate=600',
          },
        ],
      },
      {
        source: '/api/products/:id',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store',
          },
        ],
      },
      {
        // Fresh admin uploads must not be treated as immutable forever
        source: '/uploads/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=60, must-revalidate',
          },
        ],
      },
      {
        source: '/:path*\\.(jpg|jpeg|png|gif|webp|svg|ico|woff2)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },
}

export default nextConfig
