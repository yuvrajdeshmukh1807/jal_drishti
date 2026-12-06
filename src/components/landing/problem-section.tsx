import { EyeOff, IndianRupee, TrendingDown, type LucideIcon } from 'lucide-react'

import { SECTIONS } from '@/app/navigation'
import { ContourPattern } from '@/components/brand/contour-pattern'
import { SectionHeading } from '@/components/landing/section-heading'
import { Reveal } from '@/components/motion/reveal'

interface Problem {
  icon: LucideIcon
  title: string
  body: string
}

/*
 * No statistics appear here by design. Add figures only with a verified,
 * citable source, and show the source next to the number.
 */
const problems: Problem[] = [
  {
    icon: IndianRupee,
    title: 'Expensive drilling that finds no water',
    body: 'The rig, the casing and the labour are paid for whether or not the borewell yields. A dry bore leaves a family with the bill and nothing to irrigate with.',
  },
  {
    icon: EyeOff,
    title: 'No clear view of what lies below',
    body: 'Groundwater can change sharply from one corner of a field to the next. Without information, the drilling spot is chosen by guesswork, habit or hearsay.',
  },
  {
    icon: TrendingDown,
    title: 'Borewells that fail without warning',
    body: 'A working borewell can weaken over several seasons as the water level drops. Unmeasured, the first sign is often a dry pump when the crop needs water most.',
  },
]

export function ProblemSection() {
  return (
    <section id={SECTIONS.problem} className="relative scroll-mt-16 overflow-hidden bg-forest-900 text-sand-50">
      <ContourPattern className="absolute inset-0 size-full text-sand-50/[0.05]" />
      <div className="container-page section-y relative">
        <SectionHeading
          tone="dark"
          eyebrow="The problem"
          title="A borewell is one of a farm's biggest bets, and it is usually made blind."
          lead="Three risks sit behind almost every drilling decision. Each one is hard to see until the money is already spent."
        />

        <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-forest-700">
          {problems.map((problem, index) => (
            <li key={problem.title} className="md:px-8 md:first:pl-0 md:last:pr-0">
              <Reveal delay={index * 0.08}>
                <div className="flex items-center justify-between">
                  <span className="flex size-11 items-center justify-center rounded-full bg-forest-800 text-water-300">
                    <problem.icon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="numeric font-display text-sm font-semibold text-forest-400">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-6 text-heading text-sand-50">{problem.title}</h3>
                <p className="mt-3 text-[0.9375rem] leading-relaxed text-forest-200">{problem.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
