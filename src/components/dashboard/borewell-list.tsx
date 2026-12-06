import { ChevronRight, Droplets, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'

import { borewellPath, ROUTES } from '@/app/navigation'
import { AddReadingDialog } from '@/components/dashboard/add-reading-dialog'
import { EmptyState, LoadingState } from '@/components/feedback/states'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Tip } from '@/components/ui/tooltip'
import { useToast } from '@/components/ui/toast-context'
import { useAccount, useAction } from '@/lib/account/account-context'
import type { Borewell } from '@/lib/account/types'
import { formatDate } from '@/lib/format'
import { latestReading, measuredOnly } from '@/lib/monitoring/stats'

interface BorewellListProps {
  /** Show only the first few borewells (used on the overview). */
  limit?: number
  /** Offer a remove action on each row. */
  allowRemove?: boolean
  loading?: boolean
}

function LastMeasured({ borewell, outdated }: { borewell: Borewell; outdated: boolean }) {
  const latest = latestReading(measuredOnly(borewell.readings))
  if (!latest) return <span className="text-muted-foreground">Not measured yet</span>

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="numeric">{formatDate(latest.date)}</span>
      {outdated ? <Badge variant="warning">Outdated</Badge> : null}
    </span>
  )
}

/**
 * Registered borewells: a table on wide containers, stacked cards on narrow
 * ones. Each row opens the borewell's monitoring page. Owns the "add reading"
 * and "remove" flows.
 */
export function BorewellList({ limit, allowRemove = false, loading = false }: BorewellListProps) {
  const { borewells, alerts, removeBorewell } = useAccount()
  const removal = useAction()
  const toast = useToast()
  const [readingFor, setReadingFor] = useState<Borewell | null>(null)
  const [removing, setRemoving] = useState<Borewell | null>(null)

  if (loading) return <LoadingState variant="list" label="Loading borewells" />

  const shown = (limit ? borewells.slice(0, limit) : borewells).map((borewell) => ({
    borewell,
    outdated: alerts.some((alert) => alert.borewellId === borewell.id && alert.rule === 'data_outdated'),
  }))

  const actions = (borewell: Borewell) => (
    <div className="flex items-center justify-end gap-1">
      <Button size="sm" variant="outline" onClick={() => setReadingFor(borewell)}>
        <Plus aria-hidden="true" />
        Add reading
      </Button>
      {allowRemove ? (
        <Tip label={`Remove ${borewell.code}`}>
          <Button
            size="icon"
            variant="ghost"
            className="size-9 text-muted-foreground hover:text-destructive"
            aria-label={`Remove ${borewell.code}`}
            onClick={() => setRemoving(borewell)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </Tip>
      ) : null}
    </div>
  )

  const nameLink = (borewell: Borewell) => (
    <Link
      to={borewellPath(borewell.id)}
      className="group inline-flex flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="numeric inline-flex items-center gap-1 font-semibold text-foreground group-hover:text-forest-700 group-hover:underline">
        {borewell.code}
        <ChevronRight className="size-3.5 text-sand-500" aria-hidden="true" />
      </span>
      <span className="text-[0.8125rem] font-normal text-muted-foreground">{borewell.name}</span>
    </Link>
  )

  return (
    <>
      {shown.length === 0 ? (
        <EmptyState
          icon={Droplets}
          title="No borewells registered yet"
          description="Register a borewell you already own to start tracking its water level."
          action={
            <Button asChild>
              <Link to={ROUTES.borewellNew}>
                <Plus aria-hidden="true" />
                Register a borewell
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="@container">
          {/* Wide: table */}
          <Card className="hidden overflow-hidden @3xl:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-sand-100/70 text-[0.8125rem] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Borewell ID
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Location
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Drilling depth
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Current status
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    Last measured
                  </th>
                  <th scope="col" className="px-5 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shown.map(({ borewell, outdated }) => (
                  <tr key={borewell.id} className="align-middle">
                    <th scope="row" className="px-5 py-3.5 font-normal">
                      {nameLink(borewell)}
                    </th>
                    <td className="px-3 py-3.5 text-muted-foreground">{borewell.location}</td>
                    <td className="numeric px-3 py-3.5 whitespace-nowrap text-foreground">{borewell.drillingDepth} m</td>
                    <td className="px-3 py-3.5">
                      <StatusBadge status={borewell.status} />
                    </td>
                    <td className="px-3 py-3.5 text-foreground">
                      <LastMeasured borewell={borewell} outdated={outdated} />
                    </td>
                    <td className="px-5 py-3.5">{actions(borewell)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {/* Narrow: cards */}
          <ul className="grid gap-3 @3xl:hidden">
            {shown.map(({ borewell, outdated }) => (
              <li key={borewell.id}>
                <Card className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">{nameLink(borewell)}</div>
                    <StatusBadge status={borewell.status} />
                  </div>
                  <dl className="mt-4 grid gap-2.5 text-sm">
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-muted-foreground">Location</dt>
                      <dd className="text-right text-foreground">{borewell.location}</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Drilling depth</dt>
                      <dd className="numeric text-foreground">{borewell.drillingDepth} m</dd>
                    </div>
                    <div className="flex justify-between gap-4">
                      <dt className="shrink-0 text-muted-foreground">Last measured</dt>
                      <dd className="text-right text-foreground">
                        <LastMeasured borewell={borewell} outdated={outdated} />
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 border-t pt-3">{actions(borewell)}</div>
                </Card>
              </li>
            ))}
          </ul>
        </div>
      )}

      <AddReadingDialog borewell={readingFor} onClose={() => setReadingFor(null)} />

      <Dialog open={removing !== null} onOpenChange={(open) => !open && setRemoving(null)}>
        {removing ? (
          <DialogContent
            title={`Remove ${removing.code}?`}
            description={`${removing.name} and all its readings will be deleted. This cannot be undone.`}
          >
            {removal.error ? (
              <p role="alert" className="mb-4 rounded-lg bg-[#fbf1ee] p-3 text-sm text-destructive">
                {removal.error}
              </p>
            ) : null}
            <DialogFooter className="mt-0">
              <DialogClose asChild>
                <Button variant="ghost">Keep it</Button>
              </DialogClose>
              <Button
                variant="destructive"
                loading={removal.pending}
                onClick={async () => {
                  const done = await removal.run(async () => {
                    await removeBorewell(removing.id)
                    return true
                  })
                  if (done) {
                    toast('Borewell removed', { detail: `${removing.code} and its readings were deleted.` })
                    setRemoving(null)
                  }
                }}
              >
                Remove borewell
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  )
}
