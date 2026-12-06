import { CheckCheck, Settings } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { AlertList } from '@/components/dashboard/alert-list'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/toast-context'
import { unreadCount, useAccount, useAction, useDataReady, useT } from '@/lib/account/account-context'

/** How the user is told about alerts: which channels really work, and which they have asked for. */
function ChannelSummary() {
  const { channels } = useAccount()
  if (!channels.length) return null

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-subheading text-foreground">How you are notified</h2>
        <Button asChild size="sm" variant="outline">
          <Link to={ROUTES.settings}>
            <Settings aria-hidden="true" />
            Notification settings
          </Link>
        </Button>
      </div>
      <ul className="mt-4 grid gap-3 sm:grid-cols-3">
        {channels.map((channel) => (
          <li key={channel.id} className="rounded-lg border bg-sand-50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">{channel.label}</p>
              {channel.connected ? <Badge variant="success">On</Badge> : <Badge variant="neutral">Not connected</Badge>}
            </div>
            <p className="mt-1.5 text-[0.8125rem] leading-snug text-muted-foreground">
              {channel.connected
                ? channel.description
                : channel.wanted
                  ? `You have asked for this. ${channel.reason ?? ''} Nothing is sent until it is.`
                  : `${channel.reason ?? ''} You can ask for it in settings so it is ready when it is.`}
            </p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Alert centre: current warnings with what to do, and a history of those that have cleared. */
export default function AlertsPage() {
  const t = useT()
  const ready = useDataReady()
  const { alerts, resolvedAlerts, markAllAlertsRead } = useAccount()
  const action = useAction()
  const toast = useToast()
  const unread = unreadCount(alerts)

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('nav.alerts')}
        description="Warnings raised from your measured readings, most serious first. Each one says what was seen and what you can do."
        actions={
          unread > 0 ? (
            <Button variant="outline" loading={action.pending} onClick={async () => {
                const done = await action.run(async () => {
                  await markAllAlertsRead()
                  return true
                })
                if (done) toast('All alerts marked as read')
              }}>
              {action.pending ? null : <CheckCheck aria-hidden="true" />}
              Mark all as read
            </Button>
          ) : undefined
        }
      />

      {action.error ? (
        <p role="alert" className="text-sm text-destructive">
          {action.error}
        </p>
      ) : null}

      <Tabs defaultValue="active">
        <TabsList aria-label="Alerts">
          <TabsTrigger value="active">Current ({alerts.length})</TabsTrigger>
          <TabsTrigger value="resolved">Cleared ({resolvedAlerts.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">
          <AlertList detailed loading={!ready} />
        </TabsContent>
        <TabsContent value="resolved">
          <AlertList resolved loading={!ready} />
        </TabsContent>
      </Tabs>

      <ChannelSummary />

      <p className="max-w-3xl text-[0.8125rem] leading-relaxed text-muted-foreground">
        Alerts come from fixed rules applied to measured water levels: a level much deeper than a year ago, a level near
        the critical depth you set, a season unlike earlier years, or a record that has gone out of date. They are
        warning signs to act on. They are not predictions that a borewell will fail.
      </p>
    </div>
  )
}
