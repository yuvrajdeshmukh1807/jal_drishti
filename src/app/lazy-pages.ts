import { lazy } from 'react'

/** Route-level code splitting. Heavy pages (charts, maps) load on demand. */
export const DesignSystemPage = lazy(() =>
  import('@/pages/design-system-page').then((module) => ({ default: module.DesignSystemPage })),
)

export const OverviewPage = lazy(() => import('@/pages/app/overview-page'))
export const AnalyzePage = lazy(() => import('@/pages/app/analyze-page'))
export const MapPage = lazy(() => import('@/pages/app/map-page'))
export const BorewellsPage = lazy(() => import('@/pages/app/borewells-page'))
export const BorewellRegisterPage = lazy(() => import('@/pages/app/borewell-register-page'))
export const BorewellDetailPage = lazy(() => import('@/pages/app/borewell-detail-page'))
export const MonitoringPage = lazy(() => import('@/pages/app/monitoring-page'))
export const AlertsPage = lazy(() => import('@/pages/app/alerts-page'))
export const ReportsPage = lazy(() => import('@/pages/app/reports-page'))
export const SettingsPage = lazy(() => import('@/pages/app/settings-page'))
export const AdminPage = lazy(() => import('@/pages/app/admin-page'))
