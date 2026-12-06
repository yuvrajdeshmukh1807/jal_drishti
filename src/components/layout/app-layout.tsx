import { Suspense, useState } from 'react'
import { Navigate, Outlet, ScrollRestoration, useLocation, useMatches } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { ErrorState, LoadingState } from '@/components/feedback/states'
import { AppTopbar } from '@/components/layout/app-topbar'
import { MobileTabBar } from '@/components/layout/mobile-tab-bar'
import { SidebarNav } from '@/components/layout/sidebar-nav'
import { SkipLink } from '@/components/layout/skip-link'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useAccount, useT } from '@/lib/account/account-context'
import { cn } from '@/lib/utils'

interface RouteHandle {
  fullBleed?: boolean
  adminOnly?: boolean
}

/**
 * Dashboard shell. Requires a signed-in session: visitors who are not signed
 * in are sent to the login page and returned here afterwards.
 * Desktop: fixed sidebar. Phone and tablet: bottom tab bar plus a slide-in menu.
 *
 * A route can set `handle: { fullBleed: true }` to take the whole area below
 * the top bar (used by the map), and `handle: { adminOnly: true }` to be shown
 * to administrators only. The server enforces the same rule on every request.
 */
export function AppLayout() {
  const t = useT()
  const { session, user, data, dataError, reload } = useAccount()
  const location = useLocation()
  const matches = useMatches()
  const [menuOpen, setMenuOpen] = useState(false)
  // Whether a session existed when the dashboard opened: tells "arrived signed
  // out" (send to login, then bring them back) apart from "just signed out"
  // (send home).
  const [arrivedSignedIn, setArrivedSignedIn] = useState(false)
  if (session === 'signed_in' && !arrivedSignedIn) setArrivedSignedIn(true)

  if (session === 'checking') return <LoadingState variant="page" label="Opening your account…" />

  if (session === 'signed_out' || !user) {
    return arrivedSignedIn ? (
      <Navigate to={ROUTES.home} replace />
    ) : (
      <Navigate to={ROUTES.login} replace state={{ from: location.pathname + location.search }} />
    )
  }

  const handles = matches.map((match) => (match.handle ?? {}) as RouteHandle)
  const fullBleed = handles.some((handle) => handle.fullBleed)
  if (handles.some((handle) => handle.adminOnly) && user.role !== 'admin') return <Navigate to={ROUTES.app} replace />

  const content =
    data === 'error' ? (
      <ErrorState
        title="Your records could not be loaded"
        description={dataError ?? undefined}
        onRetry={() => void reload()}
      />
    ) : (
      <Suspense fallback={<LoadingState variant="page" />}>
        <Outlet />
      </Suspense>
    )

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      <SkipLink />
      <aside className="sticky top-0 hidden h-dvh lg:block print:hidden">
        <SidebarNav />
      </aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent title={t('nav.menu')} className="border-0 bg-forest-900 text-sand-100">
          <SidebarNav onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className={cn('flex min-w-0 flex-col', fullBleed ? 'h-dvh' : 'min-h-dvh')}>
        <AppTopbar onOpenMenu={() => setMenuOpen(true)} />

        {fullBleed ? (
          <main id="main" tabIndex={-1} className="relative min-h-0 flex-1 outline-none">
            {content}
          </main>
        ) : (
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            <div className="container-page py-6 pb-24 sm:py-8 sm:pb-24 lg:py-10 lg:pb-12 print:py-0">{content}</div>
          </main>
        )}
      </div>

      <MobileTabBar onOpenMenu={() => setMenuOpen(true)} />
      <ScrollRestoration />
    </div>
  )
}
