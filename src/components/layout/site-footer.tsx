import { Mail, MapPin, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { ROUTES, sectionLink, SECTIONS } from '@/app/navigation'
import { Logo } from '@/components/brand/logo'
import { site } from '@/lib/site'

const currentYear = new Date().getFullYear()

const linkClass =
  "relative rounded-sm text-sm text-forest-200 underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2.5 after:content-[''] outline-none transition-colors hover:text-sand-50 hover:underline focus-visible:ring-2 focus-visible:ring-water-300"

const columns: { heading: string; links: { label: string; to: string }[] }[] = [
  {
    heading: 'Product',
    links: [
      { label: 'Groundwater potential mapping', to: sectionLink(SECTIONS.features) },
      { label: 'Drilling depth estimation', to: sectionLink(SECTIONS.features) },
      { label: 'Borewell monitoring', to: sectionLink(SECTIONS.features) },
      { label: 'Sample groundwater map', to: sectionLink(SECTIONS.preview) },
      { label: 'Open workspace', to: ROUTES.app },
    ],
  },
  {
    heading: 'Learn',
    links: [
      { label: 'The problem', to: sectionLink(SECTIONS.problem) },
      { label: 'How it works', to: sectionLink(SECTIONS.howItWorks) },
      { label: 'Technology', to: sectionLink(SECTIONS.technology) },
      { label: 'About JalDrishti', to: sectionLink(SECTIONS.about) },
    ],
  },
]

function FooterHeading({ children }: { children: ReactNode }) {
  return <h2 className="text-eyebrow text-forest-300 uppercase">{children}</h2>
}

function ContactDetails() {
  const { email, phone, address } = site.contact

  if (!email && !phone && !address) {
    return <p className="mt-4 text-sm leading-relaxed text-forest-200">Contact details will be published here soon.</p>
  }

  return (
    <ul className="mt-4 grid gap-3 text-sm text-forest-200">
      {email ? (
        <li className="flex items-start gap-2.5">
          <Mail className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <a href={`mailto:${email}`} className={linkClass}>
            {email}
          </a>
        </li>
      ) : null}
      {phone ? (
        <li className="flex items-start gap-2.5">
          <Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <a href={`tel:${phone.replace(/\s+/g, '')}`} className={linkClass}>
            {phone}
          </a>
        </li>
      ) : null}
      {address ? (
        <li className="flex items-start gap-2.5">
          <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{address}</span>
        </li>
      ) : null}
    </ul>
  )
}

export function SiteFooter() {
  return (
    <footer className="bg-forest-950 text-forest-200">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 sm:py-16 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))] lg:gap-8">
        <div>
          <Link
            to={ROUTES.home}
            className="inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-water-300"
          >
            <Logo tone="light" />
          </Link>
          <p className="mt-4 max-w-xs text-sm leading-relaxed">{site.tagline}.</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed">
            Groundwater potential, drilling depth and borewell health, explained for the people who farm the
            land.
          </p>
        </div>

        {columns.map((column) => (
          <nav key={column.heading} aria-label={column.heading}>
            <FooterHeading>{column.heading}</FooterHeading>
            <ul className="mt-4 grid gap-3">
              {column.links.map((link) => (
                <li key={link.label}>
                  <Link to={link.to} className={linkClass}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}

        <div>
          <FooterHeading>Contact</FooterHeading>
          <ContactDetails />
        </div>
      </div>

      <div className="border-t border-forest-800">
        <div className="container-page grid gap-4 py-8 text-[0.8125rem] leading-relaxed text-forest-300">
          <p className="max-w-4xl">
            <strong className="font-semibold text-forest-200">Disclaimer.</strong> JalDrishti provides estimates
            to support decisions about groundwater and borewells. Groundwater conditions are variable and no
            estimate can guarantee that water will be found, or at what depth or yield. JalDrishti is not a
            substitute for an on-site hydrogeological survey or for advice from a qualified professional, and
            users remain responsible for complying with local groundwater regulations. Maps, figures and
            results shown on this website are demonstration data unless stated otherwise.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {currentYear} {site.name}. Base maps ©{' '}
              <a
                href="https://www.openstreetmap.org/copyright"
                target="_blank"
                rel="noreferrer"
                className="rounded-sm underline underline-offset-4 outline-none hover:text-sand-50 focus-visible:ring-2 focus-visible:ring-water-300"
              >
                OpenStreetMap
              </a>{' '}
              contributors.
            </p>
            <Link to={ROUTES.designSystem} className={linkClass.replace('text-sm ', '')}>
              Design system
            </Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
