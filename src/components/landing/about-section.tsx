import { SECTIONS } from '@/app/navigation'
import { SectionHeading } from '@/components/landing/section-heading'
import { Reveal } from '@/components/motion/reveal'

const principles = [
  {
    title: 'Plain language first',
    body: 'Results are written for the person paying for the borewell, not for a hydrogeologist.',
  },
  {
    title: 'Honest about uncertainty',
    body: 'Every estimate comes with how confident it is. Where the evidence is thin, we say so.',
  },
  {
    title: 'Made for the phone in your pocket',
    body: 'Every screen is designed to work on a small, basic smartphone and a slow connection.',
  },
]

export function AboutSection() {
  return (
    <section id={SECTIONS.about} className="scroll-mt-16 border-t bg-sand-100/70">
      <div className="container-page section-y grid gap-10 lg:grid-cols-2 lg:gap-16">
        <div>
          <SectionHeading eyebrow="About" title="Jal means water. Drishti means sight." />
          <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-[1.0625rem]">
            JalDrishti exists to give every farmer the kind of view below the ground that has usually been
            available only to those who can commission a survey. The aim is simple: fewer dry borewells, and
            fewer working ones lost without warning.
          </p>
        </div>

        <ul className="grid content-start gap-0 border-t lg:mt-10">
          {principles.map((principle, index) => (
            <li key={principle.title} className="border-b py-5">
              <Reveal delay={index * 0.06}>
                <h3 className="text-subheading text-foreground">{principle.title}</h3>
                <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-muted-foreground">{principle.body}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
