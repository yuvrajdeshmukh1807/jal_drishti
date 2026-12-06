import type { BorewellType, PumpType, ReadingKind, ReadingSource } from '@/lib/monitoring/types'

export const borewellTypeLabels: Record<BorewellType, string> = {
  borewell: 'Borewell',
  tubewell: 'Tubewell',
  dug_well: 'Open dug well',
  dug_cum_borewell: 'Dug well with a bore inside',
}

export const pumpTypeLabels: Record<PumpType, string> = {
  submersible: 'Submersible pump',
  jet: 'Jet pump',
  centrifugal: 'Centrifugal (surface) pump',
  other: 'Other',
}

export const readingKindLabels: Record<ReadingKind, string> = {
  measured: 'Measured',
  estimated: 'Estimated',
}

export const readingSourceLabels: Record<ReadingSource, string> = {
  manual: 'Entered by hand',
  sensor: 'Sensor',
}
