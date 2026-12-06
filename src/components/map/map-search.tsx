import { LoaderCircle, MapPin, Search, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'

import { searchPlaces, type PlaceResult } from '@/lib/geo/geocoder'
import { parseCoordinates } from '@/lib/geo/geometry'
import { cn } from '@/lib/utils'
import type { GeoPoint } from '@/types'

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'results'; results: PlaceResult[] }
  | { status: 'error' }

interface MapSearchProps {
  /** Language for place names in results. */
  language: string
  onPick: (point: GeoPoint) => void
  className?: string
}

/**
 * Find a village, district or pincode. The search runs when the form is
 * submitted, not on every keystroke. Typing "19.83, 75.88" jumps straight to
 * those coordinates without contacting the place service.
 */
export function MapSearch({ language, onPick, className }: MapSearchProps) {
  const [query, setQuery] = useState('')
  const [state, setState] = useState<SearchState>({ status: 'idle' })
  const request = useRef<AbortController | null>(null)

  useEffect(() => () => request.current?.abort(), [])

  const close = () => {
    request.current?.abort()
    setState({ status: 'idle' })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const text = query.trim()
    if (text.length < 2) return

    const coordinates = parseCoordinates(text)
    if (coordinates) {
      close()
      onPick(coordinates)
      return
    }

    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setState({ status: 'loading' })

    searchPlaces(text, language, controller.signal)
      .then((results) => setState({ status: 'results', results }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setState({ status: 'error' })
      })
  }

  const pick = (result: PlaceResult) => {
    setQuery(result.title)
    setState({ status: 'idle' })
    onPick({ lat: result.lat, lng: result.lng })
  }

  return (
    <div className={cn('relative', className)}>
      <form
        role="search"
        onSubmit={handleSubmit}
        className="flex h-12 items-center rounded-xl border bg-card shadow-raised focus-within:border-forest-500 focus-within:ring-3 focus-within:ring-forest-500/20"
      >
        <label htmlFor="map-search" className="sr-only">
          Search for a village, district or pincode
        </label>
        <Search className="ml-3.5 size-[1.125rem] shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          id="map-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && close()}
          placeholder="Village, district or pincode"
          autoComplete="off"
          enterKeyHint="search"
          className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base text-foreground outline-none placeholder:text-muted-foreground/80 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {query ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('')
              close()
            }}
            className="flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={state.status === 'loading'}
          className="mr-1.5 flex h-9 shrink-0 items-center justify-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground outline-none transition-colors hover:bg-forest-700 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-60"
        >
          {state.status === 'loading' ? <LoaderCircle className="size-4 animate-spin" aria-label="Searching" /> : 'Search'}
        </button>
      </form>

      {state.status === 'results' || state.status === 'error' ? (
        <div
          role="region"
          aria-label="Search results"
          aria-live="polite"
          className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl border bg-popover shadow-raised"
        >
          {state.status === 'error' ? (
            <p className="p-4 text-sm leading-relaxed text-muted-foreground">
              Place search is not reachable right now. Check your connection and try again, or tap the map to choose a
              spot.
            </p>
          ) : state.results.length === 0 ? (
            <p className="p-4 text-sm leading-relaxed text-muted-foreground">
              No places found for &ldquo;{query.trim()}&rdquo;. Check the spelling, or try the district name or pincode.
            </p>
          ) : (
            <ul className="max-h-72 divide-y overflow-y-auto">
              {state.results.map((result) => (
                <li key={result.id}>
                  <button
                    type="button"
                    onClick={() => pick(result)}
                    className="flex w-full items-start gap-3 px-3.5 py-3 text-left outline-none hover:bg-muted focus-visible:bg-muted"
                  >
                    <MapPin className="mt-0.5 size-4 shrink-0 text-forest-600" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{result.title}</span>
                      <span className="block truncate text-[0.8125rem] text-muted-foreground">{result.subtitle}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="border-t bg-sand-50 px-3.5 py-2 text-xs text-muted-foreground">
            Place names from OpenStreetMap
          </p>
        </div>
      ) : null}
    </div>
  )
}
