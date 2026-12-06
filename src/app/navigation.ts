import {
  Activity,
  BellRing,
  Droplets,
  FileText,
  LayoutDashboard,
  LocateFixed,
  Map,
  Settings,
  type LucideIcon,
} from 'lucide-react'

import type { TranslationKey } from '@/lib/i18n/dictionaries'

/** Single source of truth for route paths. */
export const ROUTES = {
  home: '/',
  login: '/login',
  designSystem: '/design-system',
  app: '/app',
  analyze: '/app/analyze',
  map: '/app/map',
  borewells: '/app/borewells',
  borewellNew: '/app/borewells/new',
  monitoring: '/app/monitoring',
  alerts: '/app/alerts',
  reports: '/app/reports',
  settings: '/app/settings',
  admin: '/app/admin',
} as const

/** The monitoring page for one borewell. */
export const borewellPath = (id: string) => `/app/borewells/${encodeURIComponent(id)}`

/** Element ids of the landing page sections, used for in-page links. */
export const SECTIONS = {
  problem: 'problem',
  howItWorks: 'how-it-works',
  features: 'features',
  preview: 'preview',
  technology: 'technology',
  about: 'about',
} as const

/** Build a link to a landing page section that works from any route. */
export const sectionLink = (id: string) => `${ROUTES.home}#${id}`

export interface NavItem {
  labelKey: TranslationKey
  to: string
  icon: LucideIcon
  /** Match the path exactly (used for index routes). */
  end?: boolean
}

/** Primary navigation inside the farmer dashboard. */
export const appNav: NavItem[] = [
  { labelKey: 'nav.overview', to: ROUTES.app, icon: LayoutDashboard, end: true },
  { labelKey: 'nav.analyze', to: ROUTES.analyze, icon: LocateFixed },
  { labelKey: 'nav.map', to: ROUTES.map, icon: Map },
  { labelKey: 'nav.borewells', to: ROUTES.borewells, icon: Droplets },
  { labelKey: 'nav.monitoring', to: ROUTES.monitoring, icon: Activity },
  { labelKey: 'nav.alerts', to: ROUTES.alerts, icon: BellRing },
  { labelKey: 'nav.reports', to: ROUTES.reports, icon: FileText },
  { labelKey: 'nav.settings', to: ROUTES.settings, icon: Settings },
]

/** The four destinations pinned to the phone's bottom bar. */
export const mobileTabs = [appNav[0], appNav[2], appNav[3], appNav[5]]

/** Links shown in the public site header. */
export const publicNav = [
  { label: 'Home', to: ROUTES.home },
  { label: 'How It Works', to: sectionLink(SECTIONS.howItWorks) },
  { label: 'Features', to: sectionLink(SECTIONS.features) },
  { label: 'Technology', to: sectionLink(SECTIONS.technology) },
  { label: 'About', to: sectionLink(SECTIONS.about) },
] as const
