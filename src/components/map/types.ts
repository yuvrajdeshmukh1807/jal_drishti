/** Which data layers are drawn over the base map. */
export interface MapOverlays {
  geology: boolean
  borewells: boolean
}

export const defaultOverlays: MapOverlays = { geology: true, borewells: true }

/** Fill colours for geological units, assigned in order of appearance. */
export const GEOLOGY_COLORS = [
  'var(--color-clay-400)',
  'var(--color-water-400)',
  'var(--color-sand-600)',
  'var(--color-forest-400)',
  'var(--color-clay-600)',
  'var(--color-water-700)',
]

/** A stable colour per unit name, so the map and its legend agree. */
export function geologyColor(names: string[], name: string) {
  const index = Math.max(0, names.indexOf(name))
  return GEOLOGY_COLORS[index % GEOLOGY_COLORS.length]
}

/** Where the map opens for someone who has not set a farm yet: the whole of India. */
export const COUNTRY_VIEW = { center: { lat: 22.6, lng: 79.4 }, zoom: 5 } as const
