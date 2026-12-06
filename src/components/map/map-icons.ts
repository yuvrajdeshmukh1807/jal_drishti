import { divIcon } from 'leaflet'

/** Pin for the location the user has chosen. Anchored at its tip. */
export const selectionIcon = divIcon({
  className: '',
  iconSize: [36, 46],
  iconAnchor: [18, 45],
  html: `<svg width="36" height="46" viewBox="0 0 36 46" fill="none" aria-hidden="true" style="filter: drop-shadow(0 3px 4px rgb(14 31 22 / 0.35))">
    <path d="M18 44.5C9 32.5 3 25.6 3 17a15 15 0 0 1 30 0c0 8.6-6 15.5-15 27.5Z" fill="#14291d" stroke="#fffefb" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="18" cy="17" r="5.5" fill="#fffefb"/>
  </svg>`,
})

/** Badge marking the saved farm location. */
export const farmIcon = divIcon({
  className: '',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
  html: `<svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true" style="filter: drop-shadow(0 2px 3px rgb(14 31 22 / 0.3))">
    <circle cx="16" cy="16" r="14" fill="#fffefb" stroke="#234b35" stroke-width="2.5"/>
    <path d="M9.5 15.5 16 9.5l6.5 6v7h-4.2v-4.4h-4.6v4.4H9.5v-7Z" fill="#234b35"/>
  </svg>`,
})
