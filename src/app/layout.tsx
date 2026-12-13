import type { Metadata, Viewport } from 'next'
import Script from 'next/script'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { AuthProvider } from '@/components/auth-provider'
import { SiteFavicon } from '@/components/site-favicon'
import { JsonLd } from '@/components/json-ld'
import { absoluteUrl, getOrganizationSchema, getWebsiteSchema, siteConfig } from '@/lib/seo'
import { getSiteSettings } from '@/lib/site-settings'
import { mimeFromUrl } from '@/lib/site-settings-client'

const GTM_ID = 'GTM-TFQVPLST'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
}

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
  display: 'swap',
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
})

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()
  const iconUrl = settings.logoUrl || '/uploads/logo.png'
  const iconType = mimeFromUrl(iconUrl)
  const faviconHref = `/api/favicon?v=${encodeURIComponent(iconUrl)}`
  const maintenanceOn = settings.maintenance?.enabled === true

  return {
    metadataBase: new URL(siteConfig.url),
    title: {
      default: maintenanceOn
        ? `${siteConfig.name} — Under maintenance`
        : siteConfig.title,
      template: `%s | ${siteConfig.name}`,
    },
    description: maintenanceOn
      ? settings.maintenance.message || siteConfig.description
      : siteConfig.description,
    keywords: siteConfig.keywords,
    authors: [{ name: siteConfig.name }],
    creator: siteConfig.name,
    publisher: siteConfig.name,
    formatDetection: { email: false, address: false, telephone: false },
    alternates: { canonical: '/' },
    icons: {
      icon: [{ url: faviconHref, type: iconType }],
      shortcut: faviconHref,
      apple: [{ url: faviconHref, type: iconType }],
    },
    robots: {
      index: !maintenanceOn,
      follow: !maintenanceOn,
      googleBot: {
        index: !maintenanceOn,
        follow: !maintenanceOn,
        'max-image-preview': 'large',
      },
    },
    openGraph: {
      type: 'website',
      locale: siteConfig.locale,
      url: siteConfig.url,
      siteName: siteConfig.name,
      title: siteConfig.title,
      description: siteConfig.description,
      images: [{ url: absoluteUrl('/hero-mothers-day.jpg'), width: 1200, height: 630 }],
    },
    twitter: {
      card: 'summary_large_image',
      title: siteConfig.title,
      description: siteConfig.description,
      images: [absoluteUrl('/hero-mothers-day.jpg')],
    },
  }
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Google Tag Manager (non-blocking afterInteractive) */}
        <Script id="google-tag-manager" strategy="afterInteractive">{`
          (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
          new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
          j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
          'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
          })(window,document,'script','dataLayer','${GTM_ID}');
        `}</Script>
        <link rel="preconnect" href={siteConfig.url} />
      </head>
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {/* Google Tag Manager (noscript) */}
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: 'none', visibility: 'hidden' }}
            title="Google Tag Manager"
          />
        </noscript>
        <JsonLd data={getOrganizationSchema()} />
        <JsonLd data={getWebsiteSchema()} />
        <AuthProvider>
          <SiteFavicon />
          {children}
        </AuthProvider>
        <Toaster richColors position="top-center" />
      </body>
    </html>
  )
}
