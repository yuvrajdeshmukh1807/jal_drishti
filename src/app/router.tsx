import { createBrowserRouter, Navigate } from 'react-router'

import {
  AdminPage,
  AlertsPage,
  AnalyzePage,
  BorewellDetailPage,
  BorewellRegisterPage,
  BorewellsPage,
  DesignSystemPage,
  MapPage,
  MonitoringPage,
  OverviewPage,
  ReportsPage,
  SettingsPage,
} from '@/app/lazy-pages'
import { ROUTES } from '@/app/navigation'
import { RouteError } from '@/components/feedback/route-error'
import { AppLayout } from '@/components/layout/app-layout'
import { PublicLayout } from '@/components/layout/public-layout'
import { HomePage } from '@/pages/home-page'
import { LoginPage } from '@/pages/login-page'
import { NotFoundPage } from '@/pages/not-found-page'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <PublicLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'login', element: <LoginPage /> },
      { path: 'design-system', element: <DesignSystemPage /> },
    ],
  },
  {
    path: '/app',
    element: <AppLayout />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: <OverviewPage /> },
      { path: 'analyze', element: <AnalyzePage /> },
      // fullBleed: the layout gives this page the whole area instead of a padded column.
      { path: 'map', element: <MapPage />, handle: { fullBleed: true } },
      { path: 'borewells', element: <BorewellsPage /> },
      { path: 'borewells/new', element: <BorewellRegisterPage /> },
      { path: 'borewells/:borewellId', element: <BorewellDetailPage /> },
      { path: 'monitoring', element: <MonitoringPage /> },
      { path: 'alerts', element: <AlertsPage /> },
      { path: 'reports', element: <ReportsPage /> },
      { path: 'settings', element: <SettingsPage /> },
      // adminOnly: hidden from other roles here, and refused by the server.
      { path: 'admin', element: <AdminPage />, handle: { adminOnly: true } },
      // Paths from earlier phases.
      { path: 'groundwater', element: <Navigate to={ROUTES.analyze} replace /> },
      { path: 'drilling-depth', element: <Navigate to={ROUTES.analyze} replace /> },
      { path: '*', element: <Navigate to={ROUTES.app} replace /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
