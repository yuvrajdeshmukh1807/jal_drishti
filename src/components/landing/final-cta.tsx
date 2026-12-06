import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { ContourPattern } from '@/components/brand/contour-pattern'
import { Reveal } from '@/components/motion/reveal'
import { Button } from '@/components/ui/button'

export function FinalCta() {
  return (
    <section className="container-page section-y">
      <Reveal>
        <div className="relative overflow-hidden rounded-2xl bg-forest-800 px-5 py-12 text-sand-50 sm:px-10 sm:py-16 lg:px-16 lg:py-20">
          <ContourPattern className="absolute inset-0 size-full text-sand-50/[0.07]" />
          <div className="relative max-w-2xl">
            <h2 className="text-display text-sand-50">
              Your Next Borewell Decision Should Be an Informed One.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-forest-200 sm:text-[1.0625rem]">
              Start with your location. See what the ground is likely to hold before you commit to drilling.
            </p>
            <Button asChild size="lg" variant="inverse" className="mt-8">
              <Link to={ROUTES.analyze}>
                Start Groundwater Analysis
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
