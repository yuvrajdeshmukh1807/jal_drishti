import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from '@/components/ui/dialog'
import { useToast } from '@/components/ui/toast-context'
import { errorMessage } from '@/lib/api/client'
import type { usePaged } from '@/lib/api/use-paged'

interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  className?: string
}

interface DataTableProps<T> {
  label: string
  list: ReturnType<typeof usePaged<T>>
  columns: Column<T>[]
  rowKey: (row: T) => string | number
  emptyTitle: string
  emptyDescription?: string
}

/** A table with its loading, empty and error states and a pager. Scrolls sideways on narrow screens. */
export function DataTable<T>({ label, list, columns, rowKey, emptyTitle, emptyDescription }: DataTableProps<T>) {
  const { state, reload, page, setPage } = list

  if (state.status === 'error') return <ErrorState description={state.message} onRetry={reload} />
  if (!state.data) return <LoadingState variant="list" label={`Loading ${label.toLowerCase()}`} />
  if (state.data.page.total === 0) return <EmptyState title={emptyTitle} description={emptyDescription} />

  const { items, page: info } = state.data

  return (
    <Card className="min-w-0">
      <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
        <table className="w-full min-w-[40rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b text-[0.8125rem] text-muted-foreground">
              {columns.map((column) => (
                <th key={column.header} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={state.status === 'loading' ? 'opacity-60' : undefined}>
            {items.map((row) => (
              <tr key={rowKey(row)} className="border-b align-top last:border-b-0">
                {columns.map((column) => (
                  <td key={column.header} className={`px-4 py-3 ${column.className ?? ''}`}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        <p className="numeric text-[0.8125rem] text-muted-foreground">
          {info.total} in all · page {info.page} of {Math.max(1, info.pages)}
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft aria-hidden="true" />
            Previous
          </Button>
          <Button size="sm" variant="outline" disabled={page >= info.pages} onClick={() => setPage(page + 1)}>
            Next
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </Card>
  )
}

interface ConfirmActionProps {
  /** Text on the button that opens the confirmation. */
  label: string
  title: string
  description: string
  confirmLabel: string
  /** Shown briefly once the action has succeeded. */
  doneMessage: string
  destructive?: boolean
  action: () => Promise<unknown>
  onDone: () => void
}

/** A button that asks before it acts, and shows the server's message if the action fails. */
export function ConfirmAction({ label, title, description, confirmLabel, doneMessage, destructive = false, action, onDone }: ConfirmActionProps) {
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async () => {
    setPending(true)
    setError(null)
    try {
      await action()
      setOpen(false)
      toast(doneMessage)
      onDone()
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setError(null)
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        {error ? (
          <p role="alert" className="text-sm leading-relaxed text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <Button variant={destructive ? 'destructive' : 'primary'} loading={pending} onClick={() => void confirm()}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** A search box that applies when the form is submitted, so each keystroke is not a request. */
export function SearchBar({ placeholder, onSearch }: { placeholder: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form
      role="search"
      className="flex max-w-md gap-2"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(text.trim())
      }}
    >
      <input
        type="search"
        value={text}
        maxLength={120}
        onChange={(event) => {
          setText(event.target.value)
          if (event.target.value === '') onSearch('')
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-10 min-w-0 flex-1 rounded-lg border bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      />
      <Button type="submit" variant="outline" size="sm" className="h-10">
        Search
      </Button>
    </form>
  )
}
