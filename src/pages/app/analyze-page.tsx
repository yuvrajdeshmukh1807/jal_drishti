import { ArrowLeft, Check, CircleCheck, CircleDashed, FlaskConical, Home, Info, LocateFixed, Map as MapIcon, Printer } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { DepthRange } from '@/components/data/depth-range'
import { MapView } from '@/components/data/map-view'
import { PotentialScale } from '@/components/data/potential-scale'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/states'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast-context'
import { InfoTip } from '@/components/ui/tooltip'
import { usePlaceName } from '@/hooks/use-place-name'
import { useAccount, useAction, useT } from '@/lib/account/account-context'
import { errorMessage } from '@/lib/api/client'
import {
  FORMATION_OPTIONS,
  LITHOLOGY_OPTIONS,
  SOIL_OPTIONS,
  confidenceWords,
  predictDepth,
  predictPotential,
  type DepthResult,
  type Factor,
  type PotentialClass,
  type PotentialResult,
  type SiteDetails,
} from '@/lib/api/predictions'
import { todayIso } from '@/lib/format'
import { distanceKm, formatCoordinate, pointFromParams } from '@/lib/geo/geometry'
import type { GeoPoint } from '@/types'

const mapLink = (point: GeoPoint) => `${ROUTES.map}?lat=${point.lat}&lng=${point.lng}`
const analyzeLink = (point: GeoPoint) => `${ROUTES.analyze}?lat=${point.lat}&lng=${point.lng}`

const potentialWords: Record<PotentialClass, string> = { low: 'Low', moderate: 'Moderate', high: 'High' }
const potentialColor: Record<PotentialClass, string> = {
  low: 'var(--color-potential-low)',
  moderate: 'var(--color-potential-moderate)',
  high: 'var(--color-potential-high)',
}
/** The middle of each band on the three-step scale. */
const scalePosition: Record<PotentialClass, number> = { low: 17, moderate: 50, high: 83 }

function Panel({ title, help, tag, children }: { title: string; help?: string; tag?: ReactNode; children: ReactNode }) {
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <h2 className="text-subheading text-foreground">{title}</h2>
        {help ? <InfoTip label={`About: ${title}`}>{help}</InfoTip> : null}
        {tag ? <span className="ml-auto">{tag}</span> : null}
      </div>
      <div className="mt-4">{children}</div>
    </Card>
  )
}

/** Shown when the engine declines: its own words, its reasons, and what would help. */
function Declined({ result }: { result: PotentialResult | DepthResult }) {
  return (
    <div>
      <p className="text-[0.9375rem] font-semibold text-foreground">{result.message}</p>
      {result.reasons.length ? (
        <ul className="mt-3 grid list-disc gap-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
          {result.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
      {result.what_would_help.length ? (
        <p className="mt-3 text-sm leading-relaxed text-foreground">
          <span className="font-medium">What would help:</span> {result.what_would_help.join(' ')}
        </p>
      ) : null}
    </div>
  )
}

function Factors({ factors }: { factors: Factor[] }) {
  if (!factors.length) return null
  return (
    <details className="mt-4 border-t pt-3 text-sm">
      <summary className="cursor-pointer font-medium text-forest-700 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        What affected this result
      </summary>
      <ul className="mt-2.5 grid gap-2 leading-relaxed text-muted-foreground">
        {factors.map((factor) => (
          <li key={factor.feature}>{factor.explanation}</li>
        ))}
      </ul>
    </details>
  )
}

interface Results {
  key: string
  potential: PotentialResult
  depth: DepthResult
}

type FormValues = Record<keyof SiteDetails, string>

const emptyForm: FormValues = {
  lithology: '',
  geological_formation: '',
  soil_type: '',
  annual_rainfall_mm: '',
  monsoon_rainfall_mm: '',
  pre_monsoon_depth_m: '',
  post_monsoon_depth_m: '',
  observations_as_of: '',
  nearby_borewell_count: '',
  nearby_success_rate: '',
  nearby_median_depth_m: '',
}

/** Turn the form into what the engine accepts. Empty boxes are left out, never sent as zero. */
function toDetails(form: FormValues): SiteDetails {
  const details: SiteDetails = {}
  const text = (key: 'lithology' | 'geological_formation' | 'soil_type' | 'observations_as_of') => {
    if (form[key]) details[key] = form[key]
  }
  const number = (key: keyof SiteDetails, scale = 1) => {
    const raw = form[key].trim()
    if (raw === '' || !Number.isFinite(Number(raw))) return
    ;(details as Record<string, number>)[key] = Number(raw) * scale
  }
  text('lithology')
  text('geological_formation')
  text('soil_type')
  text('observations_as_of')
  number('annual_rainfall_mm')
  number('monsoon_rainfall_mm')
  number('pre_monsoon_depth_m')
  number('post_monsoon_depth_m')
  number('nearby_borewell_count')
  number('nearby_success_rate', 0.01)
  number('nearby_median_depth_m')
  return details
}

/**
 * Groundwater analysis for one location, opened from the map. The page sends
 * what is known about the spot to the prediction engine and shows exactly what
 * it answers: an estimate with its confidence, or its refusal with the reasons.
 */
export default function AnalyzePage() {
  const t = useT()
  const [params] = useSearchParams()
  const { farm, language, setFarm } = useAccount()
  const farmAction = useAction()
  const toast = useToast()
  const point = pointFromParams(params)
  const pointKey = point ? `${point.lat},${point.lng}` : null
  const place = usePlaceName(point, language)

  const [form, setForm] = useState<FormValues>(emptyForm)
  const [results, setResults] = useState<Results | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
  const [running, setRunning] = useState(false)
  const requested = useRef<string | null>(null)

  const run = useCallback(async (target: GeoPoint, details: SiteDetails) => {
    const key = `${target.lat},${target.lng}`
    setRunning(true)
    setFailure(null)
    try {
      const [potential, depth] = await Promise.all([predictPotential(target, details), predictDepth(target, details)])
      setResults({ key, potential, depth })
    } catch (error) {
      setFailure({ key, message: errorMessage(error) })
    } finally {
      setRunning(false)
    }
  }, [])

  // Opening the page for a location runs the analysis once with what the server already holds.
  useEffect(() => {
    if (!point || !pointKey || requested.current === pointKey) return
    requested.current = pointKey
    void run(point, {})
    // `point` is rebuilt on every render; its key says when it really changes.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [pointKey, run])

  if (!point) {
    return (
      <div className="grid gap-8">
        <PageHeader
          title={t('nav.analyze')}
          description="Pick a spot on your land to ask for its groundwater potential and a likely drilling depth."
        />
        <EmptyState
          icon={LocateFixed}
          title="Choose a location first"
          description="Open the groundwater map, tap the spot you are thinking of drilling, then press Analyze This Location."
          action={
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button asChild>
                <Link to={ROUTES.map}>
                  <MapIcon aria-hidden="true" />
                  Open groundwater map
                </Link>
              </Button>
              {farm ? (
                <Button asChild variant="outline">
                  <Link to={analyzeLink(farm.coords)}>
                    <Home aria-hidden="true" />
                    Analyze my farm location
                  </Link>
                </Button>
              ) : null}
            </div>
          }
        />
      </div>
    )
  }

  const info = place.status === 'ready' ? place.place : null
  const placeText =
    place.status === 'loading'
      ? 'Finding place name…'
      : info
        ? [info.village, info.district, info.state].filter(Boolean).join(', ') || info.displayName
        : 'Unnamed location'
  const isFarm = farm !== null && distanceKm(point, farm.coords) < 0.005
  const current = results?.key === pointKey ? results : null
  const failed = failure?.key === pointKey ? failure : null
  const set = (key: keyof FormValues) => (event: { target: { value: string } }) =>
    setForm((values) => ({ ...values, [key]: event.target.value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void run(point, toDetails(form))
  }

  const saveFarm = () =>
    void farmAction.run(async () => {
      await setFarm({
        farm: farm?.farm ?? 'My farm',
        village: info?.village ?? undefined,
        district: info?.district ?? undefined,
        state: info?.state ?? undefined,
        coords: point,
      })
      toast('Farm location saved', { detail: 'Your dashboard now uses this location.' })
    })

  const first = current?.potential
  const declinedBoth = current ? current.potential.status !== 'ok' && current.depth.status !== 'ok' : false

  return (
    <div className="grid gap-6">
      <PageHeader
        eyebrow="Groundwater analysis"
        title={placeText}
        description={`${formatCoordinate(point.lat, 'lat')}, ${formatCoordinate(point.lng, 'lng')}`}
        actions={
          <Button asChild variant="outline" className="print:hidden">
            <Link to={mapLink(point)}>
              <ArrowLeft aria-hidden="true" />
              Back to map
            </Link>
          </Button>
        }
      />

      {failed ? (
        <ErrorState
          title="The analysis could not be run"
          description={failed.message}
          onRetry={() => void run(point, toDetails(form))}
          retrying={running}
        />
      ) : !current ? (
        <Card>
          <LoadingState label="Analysing this location…" />
        </Card>
      ) : (
        <>
          {first?.demonstration_only && !declinedBoth ? (
            <p className="flex gap-2.5 rounded-xl bg-clay-100 p-4 text-sm leading-relaxed text-clay-700">
              <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{first.notice}</span>
            </p>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Groundwater potential"
              help="How likely it is that a borewell here will find a useful amount of water."
              tag={
                current.potential.status === 'ok' && current.potential.demonstration_only ? (
                  <Badge variant="warning">Demonstration only</Badge>
                ) : undefined
              }
            >
              {current.potential.status === 'ok' && current.potential.prediction && current.potential.confidence ? (
                <>
                  <p className="flex items-center gap-2.5 font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">
                    <span
                      className="size-4 rounded-full"
                      style={{ backgroundColor: potentialColor[current.potential.prediction.class] }}
                      aria-hidden="true"
                    />
                    {potentialWords[current.potential.prediction.class]}
                  </p>
                  <PotentialScale
                    className="mt-2"
                    level={current.potential.prediction.class}
                    score={scalePosition[current.potential.prediction.class]}
                  />
                  <p className="mt-4 text-sm leading-relaxed text-foreground">{current.potential.summary}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {confidenceWords[current.potential.confidence.level]} (
                      {Math.round(current.potential.confidence.probability * 100)}%).
                    </span>{' '}
                    {current.potential.confidence.explanation}
                  </p>
                  <Factors factors={current.potential.contributing_factors} />
                </>
              ) : (
                <Declined result={current.potential} />
              )}
            </Panel>

            <Panel
              title="Likely drilling depth"
              help="How far down a borewell is likely to need to go to reach rock that holds water, measured from the ground."
              tag={
                current.depth.status === 'ok' && current.depth.demonstration_only ? (
                  <Badge variant="warning">Demonstration only</Badge>
                ) : undefined
              }
            >
              {current.depth.status === 'ok' && current.depth.prediction && current.depth.confidence ? (
                <>
                  <p className="numeric font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">
                    {current.depth.prediction.range_m.lower}–{current.depth.prediction.range_m.upper}
                    <span className="ml-1.5 font-sans text-sm font-normal text-muted-foreground">metres</span>
                  </p>
                  <DepthRange
                    className="mt-2"
                    min={current.depth.prediction.range_m.lower}
                    max={current.depth.prediction.range_m.upper}
                    scaleMax={Math.max(150, Math.ceil(current.depth.prediction.range_m.upper / 30) * 30)}
                  />
                  <p className="mt-4 text-sm leading-relaxed text-foreground">{current.depth.summary}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">{confidenceWords[current.depth.confidence.level]}.</span>{' '}
                    {current.depth.confidence.explanation}
                  </p>
                  <Factors factors={current.depth.contributing_factors} />
                </>
              ) : (
                <Declined result={current.depth} />
              )}
            </Panel>
          </div>

          <Card className="p-4 sm:p-5 print:hidden">
            <h2 className="text-subheading text-foreground">What you know about this spot</h2>
            <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              The engine only answers when it has enough to go on. Fill in what you know for certain, from a survey
              report, a nearby well or local drilling records, and run the analysis again. Leave a box empty if you are
              not sure: a guess is treated as fact.
            </p>
            <form onSubmit={submit} className="mt-5 grid gap-5">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Rock type" optionalLabel="If known">
                  <Select value={form.lithology} onChange={set('lithology')}>
                    <option value="">Not known</option>
                    {LITHOLOGY_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Geological formation" optionalLabel="If known">
                  <Select value={form.geological_formation} onChange={set('geological_formation')}>
                    <option value="">Not known</option>
                    {FORMATION_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Soil" optionalLabel="If known">
                  <Select value={form.soil_type} onChange={set('soil_type')}>
                    <option value="">Not known</option>
                    {SOIL_OPTIONS.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Yearly rainfall" optionalLabel="If known" hint="Long-term average.">
                  <Input type="number" inputMode="decimal" min={0} max={12000} value={form.annual_rainfall_mm} onChange={set('annual_rainfall_mm')} suffix="mm" />
                </Field>
                <Field label="Monsoon rainfall" optionalLabel="If known" hint="June to September average.">
                  <Input type="number" inputMode="decimal" min={0} max={12000} value={form.monsoon_rainfall_mm} onChange={set('monsoon_rainfall_mm')} suffix="mm" />
                </Field>
                <Field label="Water level before monsoon" optionalLabel="If measured" hint="In a well close by, below ground.">
                  <Input type="number" inputMode="decimal" min={0} max={500} step="0.1" value={form.pre_monsoon_depth_m} onChange={set('pre_monsoon_depth_m')} suffix="m" />
                </Field>
                <Field label="Water level after monsoon" optionalLabel="If measured">
                  <Input type="number" inputMode="decimal" min={0} max={500} step="0.1" value={form.post_monsoon_depth_m} onChange={set('post_monsoon_depth_m')} suffix="m" />
                </Field>
                <Field label="Date of the latest level" optionalLabel="If measured">
                  <Input type="date" max={todayIso()} value={form.observations_as_of} onChange={set('observations_as_of')} />
                </Field>
                <Field label="Borewells within about 3 km" optionalLabel="If known" hint="Only ones you have records for.">
                  <Input type="number" inputMode="numeric" min={0} max={10000} step="1" value={form.nearby_borewell_count} onChange={set('nearby_borewell_count')} />
                </Field>
                <Field label="Share of those that found water" optionalLabel="If known">
                  <Input type="number" inputMode="decimal" min={0} max={100} value={form.nearby_success_rate} onChange={set('nearby_success_rate')} suffix="%" />
                </Field>
                <Field label="Their typical depth" optionalLabel="If known">
                  <Input type="number" inputMode="decimal" min={0} max={1000} value={form.nearby_median_depth_m} onChange={set('nearby_median_depth_m')} suffix="m" />
                </Field>
              </div>
              <Button type="submit" loading={running} className="justify-self-start">
                Run analysis again
              </Button>
            </form>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              title="Information used"
              tag={
                <Badge variant="neutral">
                  {current.potential.data_sources.inputs.filter((item) => item.provided).length} of{' '}
                  {current.potential.data_sources.inputs.length} kinds
                </Badge>
              }
            >
              <ul className="grid gap-2.5">
                {current.potential.data_sources.inputs.map((item) => (
                  <li key={item.group} className="flex items-start gap-2.5 text-[0.8125rem] leading-snug">
                    {item.provided ? (
                      <CircleCheck className="mt-px size-4 shrink-0 text-forest-600" aria-hidden="true" />
                    ) : (
                      <CircleDashed className="mt-px size-4 shrink-0 text-sand-600" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">{item.label}</span>
                      <span className="block text-muted-foreground">Usually from: {item.typical_source}</span>
                    </span>
                    <span className={item.provided ? 'shrink-0 text-xs font-medium text-forest-600' : 'shrink-0 text-xs font-medium text-sand-600'}>
                      {item.provided ? 'Given' : 'Not given'}
                    </span>
                  </li>
                ))}
              </ul>
              {current.potential.data_sources.geology_filled_from?.length ? (
                <p className="mt-3 text-[0.8125rem] text-muted-foreground">
                  Geology filled in from: {current.potential.data_sources.geology_filled_from.join(', ')}.
                </p>
              ) : null}
            </Panel>

            <Panel title="Where this is">
              <MapView center={point} zoom={13} markers={[{ id: 'point', label: placeText, ...point }]} className="h-52" />
            </Panel>
          </div>

          <div className="flex gap-2.5 rounded-xl border bg-sand-50 p-4 text-[0.8125rem] leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0 text-sand-700" aria-hidden="true" />
            <div>
              <ul className="grid gap-1">
                {current.potential.limitations.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <p className="numeric mt-2 text-xs">
                Models: potential {current.potential.model.version} · depth {current.depth.model.version}. Saved to your
                prediction history.
              </p>
            </div>
          </div>

          <div className="print:hidden">
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Button onClick={saveFarm} loading={farmAction.pending} disabled={isFarm || place.status === 'loading'}>
                {farmAction.pending ? null : isFarm ? <Check aria-hidden="true" /> : <Home aria-hidden="true" />}
                {isFarm ? 'This is your farm location' : 'Set as my farm location'}
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer aria-hidden="true" />
                Print this page
              </Button>
            </div>
            {farmAction.error ? (
              <p role="alert" className="mt-2 text-sm text-destructive">
                {farmAction.error}
              </p>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
