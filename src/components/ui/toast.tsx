import { CircleAlert, CircleCheck, X } from 'lucide-react'
import { Toast as ToastPrimitive } from 'radix-ui'
import { useCallback, useRef, useState, type ReactNode } from 'react'

import { ToastContext, type ShowToast, type ToastOptions } from '@/components/ui/toast-context'
import { cn } from '@/lib/utils'

interface ToastItem extends ToastOptions {
  id: number
  message: string
}

/**
 * Short confirmations ("Reading saved") shown at the edge of the screen and
 * announced to screen readers. They sit above the phone's bottom bar and never
 * cover the page's main action for long.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const show = useCallback<ShowToast>((message, options) => {
    const id = nextId.current++
    // At most three at once: the oldest gives way.
    setItems((current) => [...current.slice(-2), { id, message, ...options }])
  }, [])

  const remove = (id: number) => setItems((current) => current.filter((item) => item.id !== id))

  return (
    <ToastContext.Provider value={show}>
      <ToastPrimitive.Provider duration={4500} swipeDirection="right" label="Notification">
        {children}
        {items.map((item) => {
          const error = item.tone === 'error'
          const Icon = error ? CircleAlert : CircleCheck
          return (
            <ToastPrimitive.Root
              key={item.id}
              type={error ? 'foreground' : 'background'}
              duration={error ? 8000 : undefined}
              onOpenChange={(open) => {
                if (!open) remove(item.id)
              }}
              className={cn(
                'flex items-start gap-3 rounded-xl border bg-card p-3.5 pr-2 shadow-raised',
                'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-bottom-2',
                'data-[swipe=end]:animate-out data-[swipe=end]:fade-out-0 data-[swipe=move]:translate-x-(--radix-toast-swipe-move-x)',
                error ? 'border-destructive/30' : 'border-forest-200',
              )}
            >
              <Icon className={cn('mt-0.5 size-5 shrink-0', error ? 'text-destructive' : 'text-forest-600')} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <ToastPrimitive.Title className="text-sm font-medium text-foreground">{item.message}</ToastPrimitive.Title>
                {item.detail ? (
                  <ToastPrimitive.Description className="mt-0.5 text-[0.8125rem] leading-snug text-muted-foreground">
                    {item.detail}
                  </ToastPrimitive.Description>
                ) : null}
              </div>
              <ToastPrimitive.Close
                aria-label="Dismiss"
                className="-my-1 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </ToastPrimitive.Close>
            </ToastPrimitive.Root>
          )
        })}
        <ToastPrimitive.Viewport className="fixed inset-x-3 bottom-[4.75rem] z-[60] flex flex-col gap-2 outline-none sm:inset-x-auto sm:right-5 sm:w-96 lg:bottom-5 print:hidden" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  )
}
