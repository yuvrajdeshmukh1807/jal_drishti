import { useState } from 'react'

import type { Paged } from '@/lib/api/client'
import { useFetch } from '@/lib/api/use-fetch'

/** A paginated list from the API. `query` is the path with any filters, without paging. */
export function usePaged<T>(query: string, pageSize = 20) {
  // The page belongs to one query; a new query starts again at page 1.
  const [position, setPosition] = useState({ query, page: 1 })
  const page = position.query === query ? position.page : 1
  const separator = query.includes('?') ? '&' : '?'
  const { state, reload } = useFetch<Paged<T>>(`${query}${separator}page=${page}&page_size=${pageSize}`)
  return { state, reload, page, setPage: (next: number) => setPosition({ query, page: next }) }
}
