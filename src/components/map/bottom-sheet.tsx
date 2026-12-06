import { ChevronUp } from 'lucide-react'
import { useId, type ReactNode } from 'react'

import { cn } from '@/lib/utils'

interface BottomSheetProps {
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  /** Always visible: the short version, with the main action. */
  summary: ReactNode
  /** Revealed when the sheet is pulled up. Omit when there is nothing more to show. */
  children?: ReactNode
  className?: string
}

/**
 * Phone panel anchored to the bottom of the map. It is not a modal: the map
 * stays usable above it. Collapsed, it shows the summary; expanded, it grows
 * to at most 70% of the area and scrolls, leaving a strip of map in view.
 */
export function BottomSheet({ expanded, onExpandedChange, summary, children, className }: BottomSheetProps) {
  const contentId = useId()
  const canExpand = Boolean(children)

  return (
    <section
      aria-label="Location details"
      className={cn(
        'flex max-h-[70%] flex-col rounded-t-2xl border-x border-t bg-card shadow-[0_-10px_30px_-18px_rgb(20_41_29/0.45)]',
        className,
      )}
    >
      {canExpand ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => onExpandedChange(!expanded)}
          className="flex h-8 w-full shrink-0 items-center justify-center gap-1.5 rounded-t-2xl text-xs font-medium text-muted-foreground outline-none focus-visible:bg-muted"
        >
          <ChevronUp className={cn('size-4 transition-transform duration-200', expanded && 'rotate-180')} aria-hidden="true" />
          {expanded ? 'Show less' : 'Show details'}
        </button>
      ) : (
        <div className="h-4 shrink-0" />
      )}

      <div className="shrink-0 px-4 pb-4">{summary}</div>

      {canExpand ? (
        <div id={contentId} hidden={!expanded} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t px-4 pt-4 pb-5">
          {children}
        </div>
      ) : null}
    </section>
  )
}
