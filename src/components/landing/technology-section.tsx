import { BrainCircuit, CloudRain, Gauge, Mountain, Satellite, type LucideIcon } from 'lucide-react'
import { useState } from 'react'

import { SECTIONS } from '@/app/navigation'
import { SectionHeading } from '@/components/landing/section-heading'
import { cn } from '@/lib/utils'

interface Layer {
  icon: LucideIcon
  title: string
  body: string
  color: string
}

const layers: Layer[] = [
  {
    icon: Satellite,
    title: 'Geospatial intelligence',
    body: 'Terrain, drainage, land use and satellite-derived surface data are brought onto a single map of your location.',
    color: 'var(--color-forest-500)',
  },
  {
    icon: CloudRain,
    title: 'Rainfall analysis',
    body: 'Seasonal and long-term rainfall patterns show how much water is available to soak in and recharge the ground.',
    color: 'var(--color-water-400)',
  },
  {
    icon: Mountain,
    title: 'Geological datasets',
    body: 'Rock type, weathering and fracturing describe where water can be stored underground and how easily it moves.',
    color: 'var(--color-clay-400)',
  },
  {
    icon: Gauge,
    title: 'Groundwater monitoring',
    body: 'Measured water levels over time anchor the estimates and reveal when a borewell is trending towards trouble.',
    color: 'var(--color-water-600)',
  },
  {
    icon: BrainCircuit,
    title: 'Machine learning',
    body: 'Models learn how these layers relate to known borewell outcomes, then estimate potential and depth where no well exists yet.',
    color: 'var(--color-forest-800)',
  },
]

/** Stacked map layers; the active one lifts and the rest recede. */
function LayerStack({ active }: { active: number }) {
  const cx = 180
  const halfWidth = 150
  const halfHeight = 52
  const gap = 50

  return (
    <svg viewBox="0 0 360 340" aria-hidden="true" className="mx-auto w-full max-w-sm">
      {/* Drawn bottom-up so upper layers overlap lower ones */}
      {layers
        .map((layer, index) => ({ layer, index }))
        .reverse()
        .map(({ layer, index }) => {
          const isActive = index === active
          const cy = 70 + index * gap
          return (
            <g
              key={layer.title}
              className="transition-[transform,opacity] duration-300 ease-out"
              style={{ transform: `translateY(${isActive ? -10 : 0}px)`, opacity: isActive ? 1 : 0.42 }}
            >
              <polygon
                points={`${cx},${cy - halfHeight} ${cx + halfWidth},${cy} ${cx},${cy + halfHeight} ${cx - halfWidth},${cy}`}
                fill={layer.color}
                stroke="var(--color-sand-50)"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <polyline
                points={`${cx - halfWidth * 0.5},${cy - halfHeight * 0.1} ${cx},${cy + halfHeight * 0.4} ${cx + halfWidth * 0.5},${cy - halfHeight * 0.1}`}
                fill="none"
                stroke="var(--color-sand-50)"
                strokeOpacity="0.4"
                strokeWidth="1.5"
              />
            </g>
          )
        })}
    </svg>
  )
}

export function TechnologySection() {
  const [active, setActive] = useState(0)

  return (
    <section id={SECTIONS.technology} className="container-page section-y scroll-mt-16">
      <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            eyebrow="Technology"
            title="Many layers of evidence, read together"
            lead="No single dataset can say where water is. JalDrishti is designed to combine several, each covering what the others cannot see."
          />
          <div className="mt-10 hidden lg:block">
            <LayerStack active={active} />
          </div>
        </div>

        <div>
          <ul className="border-t">
            {layers.map((layer, index) => {
              const isActive = index === active
              return (
                <li key={layer.title} className="border-b">
                  <button
                    type="button"
                    aria-pressed={isActive}
                    onMouseEnter={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onClick={() => setActive(index)}
                    className="group flex w-full gap-4 py-6 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring sm:gap-5"
                  >
                    <span
                      className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-full transition-colors duration-300',
                        isActive ? 'bg-forest-800 text-sand-50' : 'bg-sand-200 text-forest-700',
                      )}
                    >
                      <layer.icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2.5 text-heading text-foreground">
                        {layer.title}
                        <span
                          aria-hidden="true"
                          className="hidden size-2.5 rounded-full lg:block"
                          style={{ backgroundColor: layer.color }}
                        />
                      </span>
                      <span className="mt-2 block text-[0.9375rem] leading-relaxed text-muted-foreground">
                        {layer.body}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-6 text-[0.8125rem] leading-relaxed text-muted-foreground">
            JalDrishti is under active development. Its outputs are estimates that support a decision; they are
            not a guarantee that water will be found.
          </p>
        </div>
      </div>
    </section>
  )
}
