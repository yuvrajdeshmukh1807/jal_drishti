import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  /** 'dark' for light surfaces, 'light' for the forest sidebar and footer. */
  tone?: 'dark' | 'light'
  /** Hide the wordmark and show only the mark. */
  markOnly?: boolean
}

export function LogoMark({ className, tone = 'dark' }: Pick<LogoProps, 'className' | 'tone'>) {
  const surface = tone === 'dark' ? 'var(--color-forest-800)' : 'var(--color-sand-50)'
  const drop = tone === 'dark' ? 'var(--color-sand-50)' : 'var(--color-forest-800)'

  return (
    <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="8" fill={surface} />
      <path d="M16 6.5c3.6 4.4 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 2.4-6.2 6-10.6Z" fill={drop} />
      <path
        d="M11.2 17.6c1.6-1.1 3.2-1.1 4.8 0s3.2 1.1 4.8 0"
        stroke="var(--color-water-500)"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function Logo({ className, tone = 'dark', markOnly = false }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark tone={tone} />
      {markOnly ? (
        <span className="sr-only">JalDrishti</span>
      ) : (
        <span
          className={cn(
            'font-display text-[1.0625rem] font-bold tracking-tight',
            tone === 'dark' ? 'text-forest-900' : 'text-sand-50',
          )}
        >
          JalDrishti
        </span>
      )}
    </span>
  )
}
