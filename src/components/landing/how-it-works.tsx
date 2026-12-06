import type { ReactNode } from 'react'

import { SECTIONS } from '@/app/navigation'
import { SectionHeading } from '@/components/landing/section-heading'
import {
  AnalyzeIllustration,
  LocateIllustration,
  ResultIllustration,
} from '@/components/landing/step-illustrations'
import { Reveal } from '@/components/motion/reveal'

interface Step {
  title: string
  body: string
  illustration: ReactNode
}

const steps: Step[] = [
  {
    title: 'Select your farm location',
    body: 'Drop a pin on the map or search for your village. Mark the part of your land where you are thinking of drilling.',
    illustration: <LocateIllustration />,
  },
  {
    title: 'Analyze geological and groundwater information',
    body: 'JalDrishti brings together what is known about the rock, the rainfall and the water levels around that point.',
    illustration: <AnalyzeIllustration />,
  },
  {
    title: 'Receive groundwater potential and drilling recommendations',
    body: 'You get a clear rating of groundwater potential and a suggested drilling depth, explained in plain language.',
    illustration: <ResultIllustration />,
  },
]

export function HowItWorks() {
  return (
    <section id={SECTIONS.howItWorks} className="scroll-mt-16 border-b bg-sand-100/70">
      <div className="container-page section-y">
        <SectionHeading
          eyebrow="How it works"
          title="From a pin on the map to a drilling decision"
          lead="Three steps, no technical knowledge needed."
        />

        <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-6 lg:gap-10">
          {steps.map((step, index) => (
            <li key={step.title} className="relative">
              <Reveal delay={index * 0.1}>
                <div className="aspect-[8/5] overflow-hidden rounded-xl border bg-card shadow-card">
                  {step.illustration}
                </div>

                <div className="mt-6 flex items-center gap-3">
                  <span className="numeric flex size-8 shrink-0 items-center justify-center rounded-full bg-forest-800 font-display text-sm font-bold text-sand-50">
                    {index + 1}
                  </span>
                  {/* Connector to the next step (desktop only) */}
                  {index < steps.length - 1 ? (
                    <span
                      aria-hidden="true"
                      className="hidden h-px flex-1 border-t border-dashed border-sand-500 md:block"
                    />
                  ) : null}
                </div>

                <h3 className="mt-4 text-heading text-foreground">{step.title}</h3>
                <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">{step.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
