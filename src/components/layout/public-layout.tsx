import { Suspense } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'

import { LoadingState } from '@/components/feedback/states'
import { SiteFooter } from '@/components/layout/site-footer'
import { SiteHeader } from '@/components/layout/site-header'
import { SkipLink } from '@/components/layout/skip-link'

/**
 * Shell for public pages: landing page and reference pages.
 * ScrollRestoration also scrolls to `#section` targets for in-page nav links.
 */
export function PublicLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <SiteHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<LoadingState variant="page" />}>
          <Outlet />
        </Suspense>
      </main>
      <SiteFooter />
      <ScrollRestoration />
    </div>
  )
}
