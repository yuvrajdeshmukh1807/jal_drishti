import { useEffect, useRef, useState } from 'react'

/**
 * True once the element has come within `margin` of the screen, and from then
 * on. Used to hold back heavy content (a map and its tiles) until the visitor
 * is about to see it.
 */
export function useNearViewport<T extends Element>(margin = '400px') {
  const ref = useRef<T>(null)
  // Without the observer (very old browsers) there is nothing to wait for.
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    const element = ref.current
    if (!element || near) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true)
      },
      { rootMargin: margin },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [margin, near])

  return [ref, near] as const
}
