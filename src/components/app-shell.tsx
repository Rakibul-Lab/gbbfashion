'use client'

import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { enableStorePersistWrites, useStore } from '@/lib/store'
import { Header } from '@/components/header'
import { Footer } from '@/components/footer'
import { WhatsAppFloat } from '@/components/whatsapp-float'
import { AuthGuard } from '@/components/auth-guard'
import { MaintenanceScreen } from '@/components/maintenance-screen'
import { useMaintenanceMode } from '@/hooks/use-maintenance-mode'
import { parseShopSlug } from '@/lib/shop-navigation'
import { parseAppPath } from '@/lib/view-routes'
import { registerAppNavigator } from '@/lib/app-navigate'
import { getCachedSettings } from '@/lib/client-data-cache'
import dynamic from 'next/dynamic'

/** Rehydrate persisted cart before any route-driven store writes */
function useStoreHydration() {
  // Always start false so the server and the first client render agree.
  // Reading hasHydrated() here would return true on a fast client pass and
  // false on the server, which React reports as a hydration mismatch.
  // The layout effect below settles it before the first paint.
  const [hydrated, setHydrated] = useState(false)

  useLayoutEffect(() => {
    let cancelled = false

    const finish = () => {
      enableStorePersistWrites()
      if (!cancelled) setHydrated(true)
    }

    if (useStore.persist.hasHydrated()) {
      finish()
      return
    }

    const unsub = useStore.persist.onFinishHydration(finish)
    void useStore.persist.rehydrate()

    return () => {
      cancelled = true
      unsub()
    }
  }, [])

  return hydrated
}

function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-slate-800" />
    </div>
  )
}

function SectionLoader() {
  return <div className="h-48" />
}

const HeroSection = dynamic(() => import('@/components/hero-section').then(m => ({ default: m.HeroSection })), { loading: SectionLoader })
const FeaturedCollections = dynamic(() => import('@/components/featured-collections').then(m => ({ default: m.FeaturedCollections })), { loading: SectionLoader })
const PromoBanners = dynamic(() => import('@/components/promo-banners').then(m => ({ default: m.PromoBanners })), { loading: SectionLoader })
const NewInTrend = dynamic(() => import('@/components/new-in-trend').then(m => ({ default: m.NewInTrend })), { loading: SectionLoader })
const StoriesSection = dynamic(() => import('@/components/stories-section').then(m => ({ default: m.StoriesSection })), { loading: SectionLoader })
const BackpackSeries = dynamic(() => import('@/components/backpack-series').then(m => ({ default: m.BackpackSeries })), { loading: SectionLoader })
const BagTheVibe = dynamic(() => import('@/components/bag-the-vibe').then(m => ({ default: m.BagTheVibe })), { loading: SectionLoader })
const LuxeLeatherBags = dynamic(() => import('@/components/luxe-leather-bags').then(m => ({ default: m.LuxeLeatherBags })), { loading: SectionLoader })
const ToteBackpack = dynamic(() => import('@/components/tote-backpack').then(m => ({ default: m.ToteBackpack })), { loading: SectionLoader })
const OwnItLeadIt = dynamic(() => import('@/components/own-it-lead-it').then(m => ({ default: m.OwnItLeadIt })), { loading: SectionLoader })
const TrustBar = dynamic(() => import('@/components/trust-bar').then(m => ({ default: m.TrustBar })), { loading: SectionLoader })
const ProductGrid = dynamic(() => import('@/components/product-grid').then(m => ({ default: m.ProductGrid })), { loading: () => <PageLoader /> })
const ProductDetail = dynamic(() => import('@/components/product-detail').then(m => ({ default: m.ProductDetail })), { loading: () => <PageLoader /> })
const CartView = dynamic(() => import('@/components/cart-view').then(m => ({ default: m.CartView })), { loading: () => <PageLoader /> })
const CheckoutView = dynamic(() => import('@/components/checkout-view').then(m => ({ default: m.CheckoutView })), { loading: () => <PageLoader /> })
const OrderConfirmation = dynamic(() => import('@/components/order-confirmation').then(m => ({ default: m.OrderConfirmation })), { loading: () => <PageLoader /> })
const AdminDashboard = dynamic(() => import('@/components/admin-dashboard').then(m => ({ default: m.AdminDashboard })), { loading: () => <PageLoader /> })
const LoginForm = dynamic(() => import('@/components/auth/login-form').then(m => ({ default: m.LoginForm })), { loading: () => <PageLoader /> })
const SignupForm = dynamic(() => import('@/components/auth/signup-form').then(m => ({ default: m.SignupForm })), { loading: () => <PageLoader /> })
const AccountView = dynamic(() => import('@/components/account-view').then(m => ({ default: m.AccountView })), { loading: () => <PageLoader /> })

function LazySection({
  children,
  minHeight = 220,
  id,
}: {
  children: ReactNode
  minHeight?: number
  id?: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    if (mounted) return
    const el = hostRef.current
    if (!el) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setMounted(true)
          observer.disconnect()
        }
      },
      { rootMargin: '400px 0px' }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [mounted])

  if (mounted) return <>{children}</>
  return <div id={id} ref={hostRef} style={{ minHeight }} className="scroll-mt-20" aria-hidden="true" />
}

function ProgressiveHome() {
  const [enabled, setEnabled] = useState<Record<string, boolean>>({})

  useEffect(() => {
    getCachedSettings()
      .then((data) => {
        if (data && Array.isArray(data.homepageSections)) {
          const map: Record<string, boolean> = {}
          for (const s of data.homepageSections as Array<{ key: string; enabled?: boolean }>) {
            map[s.key] = s.enabled !== false
          }
          setEnabled(map)
        }
      })
      .catch(() => {})
  }, [])

  const show = (key: string) => enabled[key] !== false
  const showTrendSection = show('newInTrend') || show('newArrivals')
  const showPrimeSection = show('primeBags') || show('primeShoes')

  return (
    <>
      {show('hero') && <HeroSection />}
      {showPrimeSection && (
        <LazySection minHeight={360}>
          <FeaturedCollections
            showBags={show('primeBags')}
            showShoes={show('primeShoes')}
          />
        </LazySection>
      )}
      {show('promoBanners') && (
        <LazySection minHeight={420}>
          <PromoBanners />
        </LazySection>
      )}
      {showTrendSection && (
        <LazySection minHeight={380}>
          <NewInTrend
            showTrend={show('newInTrend')}
            showArrivals={show('newArrivals')}
          />
        </LazySection>
      )}
      {show('stories') && (
        <LazySection id="stories-anchor" minHeight={420}>
          <StoriesSection />
        </LazySection>
      )}
      {show('backpackSeries') && (
        <LazySection minHeight={360}>
          <BackpackSeries />
        </LazySection>
      )}
      {show('bagTheVibe') && (
        <LazySection minHeight={360}>
          <BagTheVibe />
        </LazySection>
      )}
      {show('luxeLeather') && (
        <LazySection minHeight={360}>
          <LuxeLeatherBags />
        </LazySection>
      )}
      {show('toteBackpack') && (
        <LazySection minHeight={340}>
          <ToteBackpack />
        </LazySection>
      )}
      {show('ownItLeadIt') && (
        <LazySection minHeight={340}>
          <OwnItLeadIt />
        </LazySection>
      )}
      {show('trustBar') && (
        <LazySection minHeight={140}>
          <TrustBar />
        </LazySection>
      )}
    </>
  )
}

function ViewRenderer({ view }: { view: string }) {
  const { user, setView } = useStore()
  const { status: authStatus } = useSession()
  const pathname = usePathname()
  const onAdmin = pathname === '/admin' || Boolean(pathname?.startsWith('/admin/'))

  useEffect(() => {
    if (view !== 'admin' && !onAdmin) return
    if (authStatus === 'loading') return
    if (authStatus === 'unauthenticated') return
    if (!user) return
    // Confirmed signed-in non-admin — leave admin
    if (user.role !== 'admin') {
      setView('home', { replace: true })
    }
  }, [view, user, setView, authStatus, onAdmin])

  // URL is /admin — force admin view only while authenticated (or still loading session)
  const effectiveView =
    onAdmin && authStatus !== 'unauthenticated'
      ? view === 'login'
        ? 'login'
        : 'admin'
      : view

  const authRequired = effectiveView === 'account' || effectiveView === 'admin'
  const authPending =
    (effectiveView === 'admin' || onAdmin) &&
    (authStatus === 'loading' || (authStatus === 'authenticated' && !user))

  if (authPending) {
    return <PageLoader />
  }

  // Logged out on /admin — AuthGuard navigates to /login; show site login meanwhile
  if (onAdmin && authStatus === 'unauthenticated') {
    return <LoginForm />
  }

  if (authRequired && authStatus === 'unauthenticated') {
    return <LoginForm />
  }

  if (effectiveView === 'admin' && user && user.role !== 'admin') {
    return <PageLoader />
  }

  switch (effectiveView) {
    case 'home':
      return <ProgressiveHome />
    case 'shop':
      return <ProductGrid />
    case 'product':
      return <ProductDetail />
    case 'cart':
      return <CartView />
    case 'checkout':
      return <CheckoutView />
    case 'confirmation':
      return <OrderConfirmation />
    case 'admin':
      return user?.role === 'admin' ? <AdminDashboard /> : <PageLoader />
    case 'login':
      return <LoginForm />
    case 'signup':
      return <SignupForm />
    case 'account':
      return <AccountView />
    default:
      return null
  }
}

interface AppShellProps {
  collectionSlug?: string[]
}

function AppShellInner({ collectionSlug }: AppShellProps) {
  const view = useStore((s) => s.view)
  const user = useStore((s) => s.user)
  const applyShopRoute = useStore((s) => s.applyShopRoute)
  const applyRouteState = useStore((s) => s.applyRouteState)
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { status: authStatus } = useSession()
  const storeHydrated = useStoreHydration()
  const [routeReady, setRouteReady] = useState(false)
  const { settings: maintenance, loaded: maintenanceLoaded } = useMaintenanceMode()

  useEffect(() => {
    registerAppNavigator((path, mode) => {
      if (mode === 'replace') router.replace(path)
      else router.push(path)
    })
  }, [router])

  // Prefetch common storefront routes once the main thread is idle
  useEffect(() => {
    if (typeof window === 'undefined') return
    const prefetchCore = () => {
      router.prefetch('/collections/all')
      router.prefetch('/cart')
      router.prefetch('/checkout')
    }
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(prefetchCore, { timeout: 2500 })
      return () => win.cancelIdleCallback?.(id)
    }
    const timer = window.setTimeout(prefetchCore, 1200)
    return () => window.clearTimeout(timer)
  }, [router])

  useLayoutEffect(() => {
    if (!storeHydrated) return
    const search = searchParams?.toString() ? `?${searchParams.toString()}` : ''
    const parsed = parseAppPath(pathname, search)
    if (parsed) {
      applyRouteState({
        view: parsed.view,
        productId: parsed.productId,
        accountTab: parsed.accountTab,
        orderId: parsed.orderId,
      })
    } else if (pathname === '/admin' || pathname?.startsWith('/admin/')) {
      // Fallback if parser ever misses — never leave /admin as "home"
      applyRouteState({ view: 'admin' })
    }
    setRouteReady(true)
    // Depend on the query string value, not the searchParams object identity
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeHydrated, pathname, searchParams?.toString(), applyRouteState])

  useEffect(() => {
    if (!storeHydrated || collectionSlug === undefined) return
    const params = parseShopSlug(collectionSlug)
    applyShopRoute(params)
  }, [storeHydrated, collectionSlug, applyShopRoute])

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseAppPath(
        window.location.pathname,
        window.location.search
      )
      if (parsed) {
        applyRouteState({
          view: parsed.view,
          productId: parsed.productId,
          accountTab: parsed.accountTab,
          orderId: parsed.orderId,
        })
      }
      if (window.location.pathname.startsWith('/collections')) {
        const slug = window.location.pathname
          .replace(/^\/collections\/?/, '')
          .split('/')
          .filter(Boolean)
        applyShopRoute(parseShopSlug(slug))
      }
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [applyRouteState, applyShopRoute])

  const hideChrome =
    view === 'admin' ||
    pathname === '/admin' ||
    Boolean(pathname?.startsWith('/admin/'))
  const ready = storeHydrated && routeReady
  const authReady = authStatus !== 'loading'
  const isAdmin = user?.role === 'admin'
  const onAdminPath =
    pathname === '/admin' || Boolean(pathname?.startsWith('/admin/'))
  const allowDuringMaintenance =
    view === 'admin' || view === 'login' || onAdminPath
  const showMaintenance =
    maintenanceLoaded &&
    authReady &&
    maintenance.enabled &&
    !isAdmin &&
    !allowDuringMaintenance

  // Only block rendering behind a loader when an admin/account route needs auth resolution.
  // Public storefront routes render immediately without waiting on session/settings roundtrips.
  const needsAuthGate = view === 'admin' || view === 'account' || onAdminPath
  if (needsAuthGate && !authReady) {
    return (
      <div className="min-h-screen flex flex-col bg-white overflow-x-clip">
        <AuthGuard>
          <PageLoader />
        </AuthGuard>
      </div>
    )
  }

  if (showMaintenance) {
    return (
      <AuthGuard>
        <MaintenanceScreen settings={maintenance} />
      </AuthGuard>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-white overflow-x-clip">
      <AuthGuard>
        {!hideChrome && <Header />}
        <main className="flex-1 min-w-0">
          {!ready ? <PageLoader /> : <ViewRenderer view={view} />}
        </main>
        {!hideChrome && <Footer />}
        {!hideChrome && <WhatsAppFloat />}
      </AuthGuard>
    </div>
  )
}

export function AppShell(props: AppShellProps) {
  return (
    <Suspense fallback={<PageLoader />}>
      <AppShellInner {...props} />
    </Suspense>
  )
}
