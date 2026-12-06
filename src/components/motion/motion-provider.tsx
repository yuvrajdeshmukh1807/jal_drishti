import { LazyMotion } from 'framer-motion'
import type { ReactNode } from 'react'

const loadFeatures = () => import('@/components/motion/features').then((module) => module.default)

/**
 * Wraps the pages that animate (the landing page). The animation code is
 * fetched separately after first paint, so the dashboard never downloads it.
 * `strict` makes any accidental full `motion.*` import throw.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={loadFeatures} strict>
      {children}
    </LazyMotion>
  )
}
