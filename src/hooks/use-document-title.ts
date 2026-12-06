import { useEffect } from 'react'

const SITE = 'JalDrishti'
const DEFAULT_TITLE = 'JalDrishti — Smart Groundwater Intelligence'

/**
 * Names the browser tab after the page, so tabs, history and screen readers
 * can tell pages apart. Restores the site title when the page goes away.
 */
export function useDocumentTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return
    document.title = `${title} · ${SITE}`
    return () => {
      document.title = DEFAULT_TITLE
    }
  }, [title])
}
