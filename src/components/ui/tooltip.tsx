import { Info } from 'lucide-react'
import { Popover, Tooltip as TooltipPrimitive } from 'radix-ui'
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

export const TooltipProvider = TooltipPrimitive.Provider

interface TipProps {
  /** Short name of the control, shown on hover or keyboard focus. */
  label: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  children: ReactNode
}

/** Hover/focus label for icon-only controls. Wrap a single button or link. */
export function Tip({ label, side = 'bottom', children }: TipProps) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="z-50 rounded-md bg-forest-950 px-2.5 py-1.5 text-xs font-medium text-sand-50 shadow-raised data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0"
        >
          {label}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

interface InfoTipProps {
  /** What the help explains, e.g. "What is groundwater potential?" */
  label: string
  children: ReactNode
  className?: string
}

/**
 * A small "i" button that explains a term in plain words. Opens on tap or
 * click, so it works on phones where hover tooltips do not.
 */
export function InfoTip({ label, children, className }: InfoTipProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={label}
        className={cn(
          "relative inline-flex size-7 shrink-0 after:absolute after:-inset-2 after:content-[''] items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-sand-200 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-sand-200 data-[state=open]:text-foreground",
          className,
        )}
      >
        <Info className="size-4" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-64 max-w-[calc(100vw-1.5rem)] rounded-lg bg-forest-950 p-3 text-[0.8125rem] leading-relaxed font-normal text-sand-50 shadow-raised outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0"
        >
          {children}
          <Popover.Arrow className="fill-forest-950" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
