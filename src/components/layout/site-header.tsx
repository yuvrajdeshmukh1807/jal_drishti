import { ArrowRight, Menu } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { publicNav, ROUTES } from '@/app/navigation'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import { useAccount } from '@/lib/account/account-context'

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-ring'

/** Public site navbar: inline links on desktop, slide-in sheet below `lg`. */
export function SiteHeader() {
  const { user } = useAccount()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-sm">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link
          to={ROUTES.home}
          className={`rounded-md ${focusRing} focus-visible:ring-offset-2 focus-visible:ring-offset-background`}
        >
          <Logo />
        </Link>

        <nav aria-label="Main" className="hidden items-center lg:flex">
          {publicNav.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-forest-800 ${focusRing}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          <Button asChild variant="ghost" size="sm">
            <Link to={user ? ROUTES.app : ROUTES.login}>{user ? 'Dashboard' : 'Login'}</Link>
          </Button>
          <Button asChild size="sm">
            <Link to={user ? ROUTES.analyze : `${ROUTES.login}?mode=register`}>
              Get Started
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="-mr-2 lg:hidden" aria-label="Open menu">
              <Menu className="size-5" aria-hidden="true" />
            </Button>
          </SheetTrigger>
          <SheetContent title="Menu" side="right">
            <div className="flex h-16 shrink-0 items-center px-5">
              <Logo />
            </div>
            <nav aria-label="Main" className="grid gap-1 overflow-y-auto px-3 py-2">
              {publicNav.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={closeMenu}
                  className={`flex min-h-12 items-center rounded-md px-3 text-base font-medium text-foreground hover:bg-muted ${focusRing}`}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="mt-auto grid gap-2.5 border-t p-4">
              <Button asChild block size="lg">
                <Link to={user ? ROUTES.analyze : `${ROUTES.login}?mode=register`} onClick={closeMenu}>
                  Get Started
                  <ArrowRight aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild block size="lg" variant="outline">
                <Link to={user ? ROUTES.app : ROUTES.login} onClick={closeMenu}>
                  {user ? 'Dashboard' : 'Login'}
                </Link>
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </header>
  )
}
