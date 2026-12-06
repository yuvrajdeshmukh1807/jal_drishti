import { ArrowRight, Droplets, Gauge, MapPin, Plus, Ruler, Search, Sprout } from 'lucide-react'
import { useState } from 'react'

import { ChartCard } from '@/components/data/chart-card'
import { DepthProfile } from '@/components/data/depth-profile'
import { MapView } from '@/components/data/map-view'
import { Meter } from '@/components/data/meter'
import { StatCard } from '@/components/data/stat-card'
import { WaterLevelChart } from '@/components/data/water-level-chart'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/states'
import { PageHeader, Section } from '@/components/layout/page-header'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select, Textarea } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  sampleMapCenter,
  sampleMarkers,
  sampleRecommendedDepth,
  sampleStrata,
  sampleWaterLevels,
  sampleWaterTable,
} from '@/lib/sample-data'
import { cn } from '@/lib/utils'

const palettes = [
  { name: 'Forest', role: 'Primary, navigation, success', steps: ['100', '300', '500', '700', '800', '900'] },
  { name: 'Sand', role: 'Surfaces, borders, neutral text', steps: ['50', '100', '200', '300', '500', '700'] },
  { name: 'Water', role: 'Accent, water data, info', steps: ['100', '200', '300', '500', '600', '800'] },
  { name: 'Clay', role: 'Soil strata, warnings', steps: ['100', '200', '300', '400', '500', '700'] },
]

const typeScale = [
  { token: 'text-display', sample: 'See the water under your land', note: 'Manrope 700 · hero only' },
  { token: 'text-title', sample: 'Borewell monitoring', note: 'Manrope 700 · page titles' },
  { token: 'text-heading', sample: 'Depth to water, last 12 months', note: 'Manrope 600 · sections' },
  { token: 'text-subheading', sample: 'Recommended drilling depth', note: 'Manrope 600 · cards' },
  { token: 'text-base', sample: 'Body copy is set in Inter for comfortable reading.', note: 'Inter 400 · body' },
  { token: 'text-sm', sample: 'Supporting text, table cells and form hints.', note: 'Inter 400 · secondary' },
]

export function DesignSystemPage() {
  const [retrying, setRetrying] = useState(false)

  const simulateRetry = () => {
    setRetrying(true)
    window.setTimeout(() => setRetrying(false), 1200)
  }

  return (
    <div className="container-page grid gap-14 py-10 sm:py-14">
      <PageHeader
        eyebrow="Foundation"
        title="Design system"
        description="The tokens and reusable components every JalDrishti screen is built from. All figures on this page are illustrative sample data."
      />

      {/* Colour */}
      <Section title="Colour" description="Four scales. Forest leads, sand carries the surfaces, water and clay are used with restraint.">
        <div className="grid gap-6 md:grid-cols-2">
          {palettes.map((palette) => (
            <div key={palette.name}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium text-foreground">{palette.name}</p>
                <p className="text-xs text-muted-foreground">{palette.role}</p>
              </div>
              <div className="grid grid-cols-6 overflow-hidden rounded-lg border">
                {palette.steps.map((step) => (
                  <div key={step}>
                    <div
                      className="h-12"
                      style={{ backgroundColor: `var(--color-${palette.name.toLowerCase()}-${step})` }}
                    />
                    <p className="numeric bg-card py-1.5 text-center text-[0.6875rem] text-muted-foreground">
                      {step}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Typography */}
      <Section title="Typography" description="Manrope for headings, Inter for everything else. Sizes scale fluidly between phone and desktop.">
        <Card>
          <ul className="divide-y">
            {typeScale.map((row) => (
              <li
                key={row.token}
                className="grid gap-1.5 p-4 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-baseline sm:gap-6 sm:p-5"
              >
                <p
                  className={cn(
                    row.token,
                    'min-w-0 text-foreground',
                    !row.token.startsWith('text-base') && !row.token.startsWith('text-sm') && 'font-display',
                  )}
                >
                  {row.sample}
                </p>
                <p className="text-xs text-muted-foreground">
                  <code className="text-forest-700">{row.token}</code> · {row.note}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      {/* Buttons */}
      <Section title="Buttons" description="One primary action per view. Every size meets a comfortable touch target on phones.">
        <Card>
          <CardContent className="grid gap-6">
            <div className="flex flex-wrap items-center gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="water">
                <Droplets aria-hidden="true" />
                Run prediction
              </Button>
              <Button variant="destructive">Remove</Button>
              <Button variant="link">Text link</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">
                Large
                <ArrowRight aria-hidden="true" />
              </Button>
              <Button size="icon" variant="outline" aria-label="Add borewell">
                <Plus aria-hidden="true" />
              </Button>
              <Button loading>Saving</Button>
              <Button disabled>Disabled</Button>
            </div>
            <div className="rounded-lg bg-forest-800 p-4">
              <Button variant="inverse">Inverse, on forest</Button>
            </div>
          </CardContent>
        </Card>
      </Section>

      {/* Forms */}
      <Section title="Inputs" description="Labels are always visible. Hints and errors are announced to assistive technology.">
        <Card>
          <CardContent>
            <form className="grid gap-5 md:grid-cols-2" onSubmit={(event) => event.preventDefault()} noValidate>
              <Field label="Village or location" required hint="Search by village, taluka or pin code.">
                <Input placeholder="Search a location" startIcon={<Search aria-hidden="true" />} />
              </Field>
              <Field label="Planned drilling depth" optionalLabel="Optional">
                <Input type="number" inputMode="decimal" placeholder="0" suffix="m" />
              </Field>
              <Field label="Soil type">
                <Select defaultValue="">
                  <option value="" disabled>
                    Choose a soil type
                  </option>
                  <option>Black cotton soil</option>
                  <option>Red loam</option>
                  <option>Alluvial</option>
                  <option>Laterite</option>
                </Select>
              </Field>
              <Field label="Pump power" error="Enter a value between 1 and 50 HP.">
                <Input type="number" inputMode="decimal" defaultValue="80" suffix="HP" />
              </Field>
              <Field label="Notes" className="md:col-span-2" optionalLabel="Optional">
                <Textarea placeholder="Anything a surveyor should know about this site" />
              </Field>
              <Field label="Survey number" hint="Locked after a site is verified.">
                <Input defaultValue="142/2B" disabled />
              </Field>
            </form>
          </CardContent>
        </Card>
      </Section>

      {/* Badges + tabs */}
      <Section title="Badges and tabs" description="Status is never shown by colour alone; every badge carries a label.">
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap gap-2">
                <StatusBadge status="healthy" />
                <StatusBadge status="watch" />
                <StatusBadge status="at-risk" />
                <StatusBadge status="offline" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>Neutral</Badge>
                <Badge variant="info">Info</Badge>
                <Badge variant="success">Success</Badge>
                <Badge variant="warning">Warning</Badge>
                <Badge variant="danger">Danger</Badge>
                <Badge variant="outline">Outline</Badge>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <Tabs defaultValue="levels">
                <TabsList aria-label="Borewell detail">
                  <TabsTrigger value="levels">Water level</TabsTrigger>
                  <TabsTrigger value="yield">Yield</TabsTrigger>
                  <TabsTrigger value="history">History</TabsTrigger>
                </TabsList>
                <TabsContent value="levels" className="text-sm text-muted-foreground">
                  Tabs switch between views of the same subject.
                </TabsContent>
                <TabsContent value="yield" className="text-sm text-muted-foreground">
                  The strip scrolls sideways on narrow screens.
                </TabsContent>
                <TabsContent value="history" className="text-sm text-muted-foreground">
                  Arrow keys move between tabs.
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </Section>

      {/* Cards + data */}
      <Section title="Cards and data" description="Stat cards for headline numbers, chart cards as a shared frame for every visual.">
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Depth to water"
              value="29"
              unit="m"
              icon={Droplets}
              delta={{ value: '3 m', direction: 'down', sentiment: 'negative' }}
              hint="deeper than last month"
            />
            <StatCard
              label="Recommended depth"
              value="85"
              unit="m"
              icon={Ruler}
              hint="for the selected site"
            />
            <StatCard
              label="Pump discharge"
              value="2.4"
              unit="L/s"
              icon={Gauge}
              delta={{ value: '0.2 L/s', direction: 'up', sentiment: 'positive' }}
              hint="vs last week"
            />
            <StatCard label="Sites tracked" value="3" icon={MapPin} hint="2 need attention" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <ChartCard
              title="Depth to water"
              description="Metres below ground, by month"
              action={<Badge variant="outline">Sample data</Badge>}
            >
              <WaterLevelChart data={sampleWaterLevels} />
            </ChartCard>

            <ChartCard title="Ground cross-section" description="Strata, water table and drilling depth">
              <DepthProfile
                layers={sampleStrata}
                waterTable={sampleWaterTable}
                recommendedDepth={sampleRecommendedDepth}
                height={236}
              />
            </ChartCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Standard card</CardTitle>
                <CardDescription>Header, content and an optional footer for actions.</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <Meter label="Prediction confidence" value={72} />
                <Meter label="Seasonal recharge" value={46} tone="water" />
                <Meter label="Failure risk" value={18} tone="clay" />
              </CardContent>
              <CardFooter>
                <Button size="sm" variant="outline">
                  <Sprout aria-hidden="true" />
                  View site
                </Button>
              </CardFooter>
            </Card>

            <ChartCard title="Site map" description="OpenStreetMap with status-coloured markers">
              <MapView center={sampleMapCenter} markers={sampleMarkers} zoom={11} className="h-64" />
            </ChartCard>
          </div>
        </div>
      </Section>

      {/* States */}
      <Section title="Loading, empty and error states" description="Every data view uses these three components, so waiting and failure always look the same.">
        <div className="grid gap-4">
          <LoadingState variant="cards" />
          <div className="grid gap-4 lg:grid-cols-2">
            <LoadingState variant="list" />
            <Card>
              <LoadingState variant="spinner" label="Analysing site…" className="h-full" />
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <EmptyState
              icon={Droplets}
              title="No borewells yet"
              description="Add your first borewell to start tracking its water level."
              action={
                <Button>
                  <Plus aria-hidden="true" />
                  Add borewell
                </Button>
              }
            />
            <ErrorState onRetry={simulateRetry} retrying={retrying} />
          </div>
        </div>
      </Section>
    </div>
  )
}
