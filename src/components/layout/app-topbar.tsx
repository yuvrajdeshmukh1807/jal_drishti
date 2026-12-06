import { Bell, ChevronDown, Languages, LocateFixed, LogOut, Map, MapPin, Menu, Settings } from 'lucide-react'
import { useNavigate } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useAccount, useT } from '@/lib/account/account-context'
import { formatDate } from '@/lib/format'
import { languages, type Language } from '@/lib/i18n/dictionaries'

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

/** Dashboard top bar: current location, notifications, language and profile. */
export function AppTopbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const { user, farm, alerts, language, setLanguage, signOut, markAlertRead } = useAccount()

  const unread = alerts.filter((alert) => !alert.read)
  const currentLanguage = languages.find((item) => item.code === language) ?? languages[0]

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-background/95 px-2 backdrop-blur-sm sm:gap-2 sm:px-4 lg:h-16 lg:px-8 print:hidden">
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('nav.menu')} onClick={onOpenMenu}>
        <Menu className="size-5" aria-hidden="true" />
      </Button>

      {/* Current location */}
      <DropdownMenu>
        <Tip label={t('top.location')}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="min-w-0 shrink gap-1.5 px-2 sm:px-3">
              <MapPin className="text-forest-600" aria-hidden="true" />
              <span className="truncate font-semibold">{farm ? (farm.village ?? farm.farm) : 'Set your farm location'}</span>
              {farm?.district ? (
                <span className="hidden truncate font-normal text-muted-foreground md:inline">
                  · {[farm.district, farm.state].filter(Boolean).join(', ')}
                </span>
              ) : null}
              <ChevronDown className="text-muted-foreground" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel>{t('top.location')}</DropdownMenuLabel>
          <div className="px-2.5 pb-2">
            {farm ? (
              <>
                <p className="text-[0.9375rem] font-semibold text-foreground">{farm.village ?? farm.farm}</p>
                <p className="text-sm text-muted-foreground">
                  {[farm.district, farm.state].filter(Boolean).join(', ') || 'District not known'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{farm.farm}</p>
              </>
            ) : (
              <p className="text-sm leading-relaxed text-muted-foreground">No farm location yet. Choose it on the groundwater map.</p>
            )}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate(ROUTES.map)}>
            <Map aria-hidden="true" />
            {t('act.map')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => navigate(ROUTES.analyze)}>
            <LocateFixed aria-hidden="true" />
            {t('act.analyze')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1.5">
        {/* Notifications */}
        <DropdownMenu>
          <Tip label={t('top.notifications')}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative"
                aria-label={
                  unread.length ? `${t('top.notifications')}: ${unread.length} new` : t('top.notifications')
                }
              >
                <Bell className="size-5" aria-hidden="true" />
                {unread.length > 0 ? (
                  <span className="numeric absolute top-1 right-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-destructive px-1 text-[0.6875rem] leading-none font-bold text-white ring-2 ring-background">
                    {unread.length}
                  </span>
                ) : null}
              </Button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent className="w-80">
            <DropdownMenuLabel>{t('top.notifications')}</DropdownMenuLabel>
            {unread.length === 0 ? (
              <p className="px-2.5 pb-2 text-sm text-muted-foreground">{t('top.noNew')}</p>
            ) : (
              unread.slice(0, 3).map((alert) => (
                <DropdownMenuItem
                  key={alert.id}
                  className="flex-col items-start gap-0.5"
                  onSelect={() => {
                    void markAlertRead(alert.id).catch(() => undefined)
                    navigate(ROUTES.alerts)
                  }}
                >
                  <span className="font-medium">{alert.title}</span>
                  <span className="numeric text-xs text-muted-foreground">{formatDate(alert.date)}</span>
                </DropdownMenuItem>
              ))
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate(ROUTES.alerts)} className="font-medium text-forest-700">
              {t('top.seeAll')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Language */}
        <DropdownMenu>
          <Tip label={t('top.language')}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-1.5 px-2.5" aria-label={`${t('top.language')}: ${currentLanguage.name}`}>
                <Languages className="size-5" aria-hidden="true" />
                <span className="text-sm font-semibold">{currentLanguage.short}</span>
              </Button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent>
            <DropdownMenuLabel>{t('top.language')}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={language} onValueChange={(value) => void setLanguage(value as Language).catch(() => undefined)}>
              {languages.map((item) => (
                <DropdownMenuRadioItem key={item.code} value={item.code}>
                  {item.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <p className="px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
              Preview: हिन्दी and मराठी currently cover menus and headings only.
            </p>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Profile */}
        <DropdownMenu>
          <Tip label={t('top.profile')}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('top.profile')}
                className="ml-0.5 flex size-10 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <span className="flex size-9 items-center justify-center rounded-full bg-forest-800 text-sm font-semibold text-sand-50">
                  {initials(user?.name ?? '')}
                </span>
              </button>
            </DropdownMenuTrigger>
          </Tip>
          <DropdownMenuContent>
            <div className="px-2.5 py-2">
              <p className="truncate text-[0.9375rem] font-semibold text-foreground">{user?.name}</p>
              <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate(ROUTES.settings)}>
              <Settings aria-hidden="true" />
              {t('nav.settings')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut aria-hidden="true" />
              {t('top.signOut')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
