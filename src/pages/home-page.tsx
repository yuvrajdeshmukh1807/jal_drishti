import { AboutSection } from '@/components/landing/about-section'
import { FeaturesSection } from '@/components/landing/features-section'
import { FinalCta } from '@/components/landing/final-cta'
import { Hero } from '@/components/landing/hero'
import { HowItWorks } from '@/components/landing/how-it-works'
import { MapPreview } from '@/components/landing/map-preview'
import { ProblemSection } from '@/components/landing/problem-section'
import { TechnologySection } from '@/components/landing/technology-section'
import { MotionProvider } from '@/components/motion/motion-provider'

/** Public landing page. Each section is its own component under components/landing. */
export function HomePage() {
  return (
    <MotionProvider>
      <Hero />
      <ProblemSection />
      <HowItWorks />
      <FeaturesSection />
      <MapPreview />
      <TechnologySection />
      <AboutSection />
      <FinalCta />
    </MotionProvider>
  )
}
