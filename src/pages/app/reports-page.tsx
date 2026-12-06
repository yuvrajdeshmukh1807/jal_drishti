import { FileText, Printer } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/states'
import { PageHeader } from '@/components/layout/page-header'
import { StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccount, useT } from '@/lib/account/account-context'
import { useFetch } from '@/lib/api/use-fetch'
import { formatDate } from '@/lib/format'
import type { Recommendation, RuleId, Severity } from '@/lib/monitoring/types'
import type { HealthStatus } from '@/types'

interface ReportRow {
  borewell_id: string
  code: string
  name: string
  status: HealthStatus
  warnings: { rule: RuleId; severity: Severity; title: string; body: string }[]
  recommendations: Recommendation[]
  change_over_year_m: number | null
  last_measured_on: string | null
  latest_depth_m: number | null
}

interface RiskReport {
  generated_on: string
  borewell_count: number
  needing_attention: number
  borewells: ReportRow[]
  note: string
}

function yearChange(change: number | null) {
  if (change === null) return 'no measured reading from a year ago to compare with'
  if (change === 0) return 'no change in a year'
  return `${Math.abs(change)} m ${change > 0 ? 'deeper' : 'higher'} than a year ago`
}

/** Risk report: the server's warning rules' verdict and next steps for each borewell. Printable. */
export default function ReportsPage() {
  const t = useT()
  const { farm } = useAccount()
  const { state, reload } = useFetch<RiskReport>('/api/reports/borewell-risk')
  const report = state.data
  const place = farm ? [farm.farm, farm.village, farm.district].filter(Boolean).join(', ') : null

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('nav.reports')}
        description="A risk report for your borewells: how each one is doing and what to do about it."
        actions={
          report?.borewell_count ? (
            <Button variant="outline" onClick={() => window.print()} className="print:hidden">
              <Printer aria-hidden="true" />
              Print report
            </Button>
          ) : undefined
        }
      />

      {state.status === 'error' ? (
        <ErrorState description={state.message} onRetry={reload} />
      ) : !report ? (
        <LoadingState variant="list" label="Preparing report" />
      ) : report.borewell_count === 0 ? (
        <EmptyState
          icon={FileText}
          title="Nothing to report yet"
          description="Register a borewell and its risk report will appear here."
          action={
            <Button asChild>
              <Link to={ROUTES.borewellNew}>Register a borewell</Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="border-b p-5 sm:p-6">
            <h2 className="text-heading text-foreground">Borewell risk report</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {place ? `${place} · ` : ''}Prepared {formatDate(report.generated_on)}
            </p>
            <p className="mt-4 text-[0.9375rem] leading-relaxed text-foreground">
              {report.needing_attention === 0
                ? report.borewell_count === 1
                  ? 'Your borewell shows no warning signs.'
                  : `All ${report.borewell_count} of your borewells show no warning signs.`
                : `${report.needing_attention} of your ${report.borewell_count} ${report.borewell_count === 1 ? 'borewell' : 'borewells'} ${report.needing_attention === 1 ? 'needs' : 'need'} attention.`}
            </p>
          </div>
          <ul className="divide-y">
            {report.borewells.map((row) => (
              <li key={row.borewell_id} className="grid gap-3 p-5 sm:p-6 md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
                <div>
                  <p className="numeric font-semibold text-foreground">{row.code}</p>
                  <p className="text-sm text-muted-foreground">{row.name}</p>
                  <StatusBadge status={row.status} className="mt-2.5" />
                </div>
                <div className="text-sm leading-relaxed">
                  {row.warnings.length === 0 ? (
                    <p className="font-medium text-foreground">No warning signs. Keep recording a reading every month.</p>
                  ) : (
                    <ul className="grid gap-1.5">
                      {row.warnings.map((warning) => (
                        <li key={warning.rule}>
                          <span className="font-medium text-foreground">{warning.title}.</span>{' '}
                          <span className="text-muted-foreground">{warning.body}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-muted-foreground">
                    Measured water level: {yearChange(row.change_over_year_m)}.{' '}
                    {row.last_measured_on && row.latest_depth_m !== null
                      ? `Last measured ${formatDate(row.last_measured_on)} at ${row.latest_depth_m} m below ground.`
                      : 'Not measured yet.'}
                  </p>
                  {row.recommendations.length ? (
                    <p className="mt-2 text-foreground">
                      <span className="font-medium">What to do:</span> {row.recommendations.map((item) => item.title).join('; ')}.
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          <p className="border-t p-5 text-[0.8125rem] leading-relaxed text-muted-foreground sm:p-6">{report.note}</p>
        </Card>
      )}
    </div>
  )
}
