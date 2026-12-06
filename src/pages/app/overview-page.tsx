import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { AccountSummary } from '@/components/dashboard/account-summary'
import { AlertList } from '@/components/dashboard/alert-list'
import { BorewellList } from '@/components/dashboard/borewell-list'
import { DashboardSection } from '@/components/dashboard/dashboard-section'
import { GroundwaterTrend } from '@/components/dashboard/groundwater-trend'
import { LocationOverview } from '@/components/dashboard/location-overview'
import { QuickActions } from '@/components/dashboard/quick-actions'
import { WelcomeSection } from '@/components/dashboard/welcome-section'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useDataReady, useT } from '@/lib/account/account-context'

/** The farmer's home screen: where things stand and what to do next. */
export default function OverviewPage() {
  const t = useT()
  useDocumentTitle(t('nav.overview'))
  const loading = !useDataReady()

  return (
    <div className="grid gap-8 lg:gap-10">
      <WelcomeSection />
      <LocationOverview loading={loading} />
      <AccountSummary loading={loading} />
      <QuickActions />

      <div className="grid gap-8 2xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-10">
        <DashboardSection
          title={t('sec.borewells')}
          action={
            <Button asChild variant="link">
              <Link to={ROUTES.borewells}>See all</Link>
            </Button>
          }
        >
          <BorewellList limit={4} loading={loading} />
        </DashboardSection>

        <DashboardSection
          title={t('sec.alerts')}
          action={
            <Button asChild variant="link">
              <Link to={ROUTES.alerts}>See all</Link>
            </Button>
          }
        >
          <AlertList limit={3} loading={loading} />
        </DashboardSection>
      </div>

      <DashboardSection
        title={t('sec.trend')}
        help="How deep the water has been over time in one of your borewells, from your measured readings. Lower on the chart means deeper."
      >
        <GroundwaterTrend loading={loading} />
      </DashboardSection>
    </div>
  )
}
