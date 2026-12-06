import { clsx, type ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

/**
 * tailwind-merge must know our custom type-scale names, otherwise it reads
 * `text-title` as a colour and drops it when a real text colour follows.
 * Keep this list in step with the --text-* tokens in styles/globals.css.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'title', 'heading', 'subheading', 'eyebrow'],
    },
  },
})

/** Merge conditional class names and resolve conflicting Tailwind utilities. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Format a number for display with locale-aware grouping. */
export function formatNumber(value: number, maximumFractionDigits = 1) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(value)
}
