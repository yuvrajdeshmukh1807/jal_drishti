import { Activity, BellRing, Gauge, Map, Radar, Ruler, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { SECTIONS } from '@/app/navigation'
import { DepthProfile } from '@/components/data/depth-profile'
import { SectionHeading } from '@/components/landing/section-heading'
import { Reveal } from '@/components/motion/reveal'
import { sampleRecommendedDepth, sampleStrata, sampleWaterTable } from '@/lib/sample-data'
import { cn } from '@/lib/utils'

/** Small stylised potential map used inside the mapping feature. */
function ZoneSketch() {
  return (
    <svg viewBox="0 0 320 190" aria-hidden="true" preserveAspectRatio="xMidYMid slice" className="size-full">
      <rect width="320" height="190" fill="var(--color-sand-100)" />
      <g stroke="var(--color-sand-300)" strokeWidth="1">
        {[40, 80, 120, 160, 200, 240, 280].map((x) => (
          <line key={x} x1={x} y1="0" x2={x - 24} y2="190" />
        ))}
        {[38, 76, 114, 152].map((y) => (
          <line key={y} x1="0" y1={y} x2="320" y2={y + 10} />
        ))}
      </g>
      <path
        d="M58 62 C84 26 150 30 162 70 C172 108 132 134 94 124 C58 114 40 88 58 62 Z"
        fill="var(--color-potential-high)"
        fillOpacity="0.85"
      />
      <path
        d="M184 40 C220 16 278 34 288 76 C296 108 254 124 222 110 C196 98 168 70 184 40 Z"
        fill="var(--color-potential-moderate)"
        fillOpacity="0.85"
      />
      <path
        d="M150 132 C176 114 236 122 256 146 C268 166 218 180 182 172 C150 166 130 148 150 132 Z"
        fill="var(--color-potential-low)"
        fillOpacity="0.85"
      />
      <path d="M-10 160 C70 150 110 176 330 150" fill="none" stroke="var(--color-card)" strokeWidth="4" />
    </svg>
  )
}

interface LeadFeature {
  icon: LucideIcon
  title: string
  body: string
  visual: ReactNode
}

const leadFeatures: LeadFeature[] = [
  {
    icon: Map,
    title: 'Groundwater Potential Mapping',
    body: 'See which parts of your land are more likely to hold water, drawn as clear high, moderate and low potential zones.',
    visual: <ZoneSketch />,
  },
  {
    icon: Ruler,
    title: 'Smart Drilling Depth Estimation',
    body: 'An estimated depth to the water-bearing layer, so you can plan the bore and its cost before the rig arrives.',
    visual: (
      <div className="flex size-full items-center bg-sand-100 p-4 sm:p-5">
        <DepthProfile
          className="w-full"
          layers={sampleStrata}
          waterTable={sampleWaterTable}
          recommendedDepth={sampleRecommendedDepth}
          height={156}
        />
      </div>
    ),
  },
]

const moreFeatures: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Activity,
    title: 'Borewell Failure Prediction',
    body: 'Water level and yield trends are assessed to flag borewells that are heading towards failure.',
  },
  {
    icon: Gauge,
    title: 'Groundwater Monitoring',
    body: 'Keep a season-by-season record of the water level in every borewell you own.',
  },
  {
    icon: BellRing,
    title: 'Early Warning System',
    body: 'Be alerted when levels fall faster than expected, while there is still time to act.',
  },
  {
    icon: Radar,
    title: 'Regional Groundwater Intelligence',
    body: 'Understand how groundwater is behaving across your village and block, not only under your own field.',
  },
]

export function FeaturesSection() {
  return (
    <section id={SECTIONS.features} className="container-page section-y scroll-mt-16">
      <SectionHeading
        eyebrow="Features"
        title="Everything a borewell decision needs, in one place"
        lead="Two tools for before you drill, and four that look after the borewells you already have."
      />

      <div className="mt-12 grid gap-5 lg:grid-cols-2">
        {leadFeatures.map((feature, index) => (
          <Reveal key={feature.title} delay={index * 0.08}>
            <article className="group h-full overflow-hidden rounded-2xl border bg-card shadow-card transition-[border-color,box-shadow] duration-300 hover:border-forest-300 hover:shadow-raised">
              <div className="h-60 overflow-hidden border-b sm:h-64">{feature.visual}</div>
              <div className="p-5 sm:p-7">
                <feature.icon className="size-5 text-forest-600" aria-hidden="true" />
                <h3 className="mt-4 text-heading text-foreground">{feature.title}</h3>
                <p className="mt-2 max-w-md text-[0.9375rem] leading-relaxed text-muted-foreground">
                  {feature.body}
                </p>
              </div>
            </article>
          </Reveal>
        ))}
      </div>

      <ul className="mt-5 grid overflow-hidden rounded-2xl border bg-card shadow-card sm:grid-cols-2 lg:grid-cols-4">
        {moreFeatures.map((feature, index) => (
          <li
            key={feature.title}
            className={cn(
              'group border-b p-5 transition-colors duration-300 last:border-b-0 hover:bg-forest-50 sm:p-6',
              'sm:[&:nth-child(odd)]:border-r sm:[&:nth-last-child(-n+2)]:border-b-0',
              'lg:border-r lg:border-b-0 lg:last:border-r-0',
            )}
          >
            <Reveal delay={index * 0.06}>
              <span className="flex size-10 items-center justify-center rounded-full bg-forest-100 text-forest-700 transition-colors duration-300 group-hover:bg-forest-800 group-hover:text-sand-50">
                <feature.icon className="size-[1.125rem]" aria-hidden="true" />
              </span>
              <h3 className="mt-5 text-subheading text-foreground">{feature.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{feature.body}</p>
            </Reveal>
          </li>
        ))}
      </ul>
    </section>
  )
}
