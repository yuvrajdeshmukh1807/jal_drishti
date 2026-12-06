import { CalendarClock, Check, CircleCheck, Gauge, Ruler, TrendingDown, TriangleAlert, Waves, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

import { borewellPath, ROUTES } from '@/app/navigation'
import { EmptyState, LoadingState } from '@/components/feedback/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccount } from '@/lib/account/account-context'
import { formatDate } from '@/lib/format'
import type { AlertRecord, RuleId, Severity } from '@/lib/monitoring/types'
import { cn } from '@/lib/utils'

const ruleIcon: Record<RuleId, LucideIcon> = {
  rapid_decline: TrendingDown,
  critical_threshold: Gauge,
  unusual_seasonal: Waves,
  data_outdated: CalendarClock,
  no_readings: Ruler,
  needs_measurements: Ruler,
}

const severityClasses: Record<Severity, string> = {
  danger: 'bg-[#f6e1dc] text-destructive',
  warning: 'bg-clay-100 text-clay-700',
  info: 'bg-water-100 text-water-700',
}

const severityLabel: Record<Severity, string> = { danger: 'Serious', warning: 'Warning', info: 'Notice' }

function actionFor(alert: AlertRecord): { label: string; to: string } {
  if (alert.action === 'view_map') return { label: 'Check groundwater map', to: ROUTES.map }
  const to = alert.borewellId ? borewellPath(alert.borewellId) : ROUTES.monitoring
  return alert.action === 'add_reading' ? { label: 'Add a reading', to } : { label: 'See the details', to }
}

interface AlertListProps {
  /** Show only the most serious few (used on the overview). */
  limit?: number
  /** Show alerts whose condition has cleared, instead of current ones. */
  resolved?: boolean
  /** Include what to do and how the user was notified. */
  detailed?: boolean
  loading?: boolean
}

/** Alerts raised by the server's warning rules, most serious first, each with one clear next step. */
export function AlertList({ limit, resolved = false, detailed = false, loading = false }: AlertListProps) {
  const { alerts, resolvedAlerts, channels, markAlertRead } = useAccount()

  if (loading) return <LoadingState variant="list" label="Loading alerts" />

  const relevant = resolved ? resolvedAlerts : alerts
  const shown = limit ? relevant.slice(0, limit) : relevant
  const channelLabel = (id: string) => channels.find((channel) => channel.id === id)?.label ?? id

  if (shown.length === 0) {
    return resolved ? (
      <EmptyState
        icon={CircleCheck}
        title="No cleared alerts yet"
        description="When a warning stops being true, for example after you add an overdue reading, it moves here."
      />
    ) : (
      <EmptyState
        icon={CircleCheck}
        title="No alerts right now"
        description="When something needs your attention, such as a falling water level, it will appear here."
      />
    )
  }

  return (
    <Card className="divide-y">
      {shown.map((alert) => {
        const Icon = ruleIcon[alert.rule] ?? TriangleAlert
        const action = actionFor(alert)
        const read = () => void markAlertRead(alert.id).catch(() => undefined)

        return (
          <article key={alert.id} className={cn('flex gap-3.5 p-4 sm:p-5', resolved && 'opacity-75')}>
            <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-full', severityClasses[alert.severity])}>
              <Icon className="size-[1.125rem]" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-[0.9375rem] font-semibold text-foreground">{alert.title}</h3>
                {detailed ? (
                  <Badge variant={alert.severity === 'danger' ? 'danger' : alert.severity === 'warning' ? 'warning' : 'info'}>
                    {severityLabel[alert.severity]}
                  </Badge>
                ) : null}
                {!alert.read && !resolved ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-700">
                    <span className="size-1.5 rounded-full bg-forest-600" aria-hidden="true" />
                    New
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{alert.body}</p>

              {detailed && !resolved && alert.recommendations.length ? (
                <div className="mt-3 rounded-lg bg-sand-100 p-3.5">
                  <p className="text-[0.8125rem] font-semibold text-foreground">What you can do</p>
                  <ul className="mt-2 grid gap-2">
                    {alert.recommendations.map((item) => (
                      <li key={item.id} className="text-[0.8125rem] leading-snug text-muted-foreground">
                        <span className="font-medium text-foreground">{item.title}.</span> {item.detail}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2">
                {resolved ? (
                  <span className="text-xs text-muted-foreground">
                    Raised {formatDate(alert.date)} · Cleared {formatDate(alert.resolvedOn ?? alert.date)}
                  </span>
                ) : (
                  <>
                    <Button asChild size="sm" variant="outline">
                      <Link to={action.to} onClick={read}>
                        {action.label}
                      </Link>
                    </Button>
                    {!alert.read ? (
                      <Button size="sm" variant="ghost" onClick={read}>
                        <Check aria-hidden="true" />
                        Mark as read
                      </Button>
                    ) : null}
                    <span className="numeric ml-auto text-xs text-muted-foreground">Since {formatDate(alert.date)}</span>
                  </>
                )}
              </div>

              {detailed && !resolved ? (
                <p className="mt-2.5 text-xs text-muted-foreground">
                  Notified:{' '}
                  {alert.deliveries
                    .map((delivery) =>
                      delivery.status === 'delivered'
                        ? `${channelLabel(delivery.channel)} (shown)`
                        : `${channelLabel(delivery.channel)} (not sent: not connected)`,
                    )
                    .join(' · ')}
                </p>
              ) : null}
            </div>
          </article>
        )
      })}
    </Card>
  )
}
