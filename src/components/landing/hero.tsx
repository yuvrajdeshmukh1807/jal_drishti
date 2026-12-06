import { ArrowDown, MapPin } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES, sectionLink, SECTIONS } from '@/app/navigation'
import { GroundwaterScene } from '@/components/landing/groundwater-scene'
import { Button } from '@/components/ui/button'
import { Eyebrow, Lead } from '@/components/ui/typography'

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b">
      <div className="container-page relative z-10 pt-12 sm:pt-16 lg:pt-24">
        {/* A CSS entrance, so the first screen never waits for the animation code to download. */}
        <div className="max-w-2xl animate-in duration-500 ease-out fade-in slide-in-from-bottom-3 motion-reduce:animate-none">
          <Eyebrow>Groundwater intelligence for farmers</Eyebrow>
          <h1 className="mt-4 text-display text-forest-900">
            Don&rsquo;t Drill Blind.
            <br />
            Know Your Groundwater.
          </h1>
          <Lead className="mt-5 max-w-xl">
            Understand groundwater potential, estimate drilling depth and protect your investment with
            intelligent groundwater insights.
          </Lead>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link to={ROUTES.analyze}>
                <MapPin aria-hidden="true" />
                Analyze My Location
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to={sectionLink(SECTIONS.howItWorks)}>
                Explore How It Works
                <ArrowDown aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </div>

      <div className="relative mt-10 lg:-mt-20">
        <GroundwaterScene className="h-[27.5rem] sm:h-[30rem] lg:aspect-[1440/560] lg:h-auto" />
        <p className="absolute bottom-3 left-4 rounded-full bg-forest-950/70 px-3 py-1.5 text-xs font-medium text-sand-50 sm:left-6 lg:left-8">
          Illustration · not to scale
        </p>
      </div>
    </section>
  )
}
