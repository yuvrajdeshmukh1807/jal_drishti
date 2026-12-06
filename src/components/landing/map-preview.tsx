import { Info } from 'lucide-react'

import { SECTIONS } from '@/app/navigation'
import { ZoneExplorer } from '@/components/data/zone-explorer'
import { SectionHeading } from '@/components/landing/section-heading'
import { Badge } from '@/components/ui/badge'

export function MapPreview() {
  return (
    <section id={SECTIONS.preview} className="scroll-mt-16 border-y bg-sand-100/70">
      <div className="container-page section-y">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <SectionHeading
            eyebrow="Interactive preview"
            title="What a groundwater potential map looks like"
            lead="Tap a zone to see how its result is described. Use the legend to show or hide each level."
          />
          <Badge variant="warning" className="self-start px-3 py-1.5 md:self-auto">
            <Info className="size-3.5" aria-hidden="true" />
            Demonstration data
          </Badge>
        </div>

        <ZoneExplorer className="mt-10 shadow-raised" />

        <p className="mt-4 max-w-3xl text-[0.8125rem] leading-relaxed text-muted-foreground">
          The zones above are hand-drawn examples placed on a real base map. They do not describe actual
          groundwater conditions at this or any location and must not be used to choose a drilling site.
        </p>
      </div>
    </section>
  )
}
