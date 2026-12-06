import { ArrowLeft, Home, LocateFixed, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'

import { borewellPath, ROUTES } from '@/app/navigation'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { useGeolocation } from '@/hooks/use-geolocation'
import { useToast } from '@/components/ui/toast-context'
import { useAccount, useAction } from '@/lib/account/account-context'
import { monitoringConfig } from '@/lib/monitoring/config'
import { isValidDay, today } from '@/lib/monitoring/dates'
import { borewellTypeLabels, pumpTypeLabels } from '@/lib/monitoring/labels'
import type { BorewellType, PumpType, Reading, ReadingKind } from '@/lib/monitoring/types'

const MAX_DEPTH = 600

interface HistoryRow {
  key: number
  date: string
  depth: string
  kind: ReadingKind
}

function FormSection({ step, title, description, children }: { step: number; title: string; description: string; children: ReactNode }) {
  return (
    <Card className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:gap-10">
      <div>
        <p className="numeric text-eyebrow text-forest-600 uppercase">Step {step}</p>
        <h2 className="mt-2 text-subheading text-foreground">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="grid min-w-0 content-start gap-4">{children}</div>
    </Card>
  )
}

const optional = (value: string) => (value.trim() === '' ? undefined : Number(value))

/** Register an existing borewell: what it is, where it is, how it is pumped, and what is known of its water level. */
export default function BorewellRegisterPage() {
  const navigate = useNavigate()
  const { farm, registerBorewell } = useAccount()
  const action = useAction()
  const toast = useToast()

  const [name, setName] = useState('')
  const [type, setType] = useState<BorewellType>('borewell')
  const [location, setLocation] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [depth, setDepth] = useState('')
  const [installedOn, setInstalledOn] = useState('')
  const [pumpType, setPumpType] = useState<PumpType | ''>('')
  const [pumpPower, setPumpPower] = useState('')
  const [pumpHours, setPumpHours] = useState('')
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [critical, setCritical] = useState('')
  const [submitted, setSubmitted] = useState(false)

  const geolocation = useGeolocation((position) => {
    setLatitude(position.lat.toFixed(5))
    setLongitude(position.lng.toFixed(5))
  })

  const depthValue = Number(depth)
  const depthValid = depth !== '' && depthValue >= 1 && depthValue <= MAX_DEPTH
  const suggestedCritical = depthValid ? Math.round(depthValue * monitoringConfig.defaultCriticalShare) : null
  const lat = optional(latitude)
  const lng = optional(longitude)
  const power = optional(pumpPower)
  const hours = optional(pumpHours)
  const criticalValue = optional(critical)
  const day = today()

  const historyErrors = history.map((row) => {
    if (!isValidDay(row.date) || row.date > day) return 'Choose a date that is not in the future.'
    const value = Number(row.depth)
    if (row.depth === '' || value < 0 || (depthValid && value > depthValue)) {
      return 'Enter a depth between 0 and the drilled depth of the borewell.'
    }
    return undefined
  })

  const errors = {
    name: name.trim() ? undefined : 'Give this borewell a name you will recognise.',
    location: location.trim() ? undefined : 'Describe where it is on your farm.',
    coordinates:
      lat === undefined && lng === undefined
        ? undefined
        : lat !== undefined && lng !== undefined && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
          ? undefined
          : 'Enter both latitude and longitude, or leave both empty.',
    depth: depthValid ? undefined : `Enter the drilled depth in metres, between 1 and ${MAX_DEPTH}.`,
    installedOn:
      installedOn === '' || (isValidDay(installedOn) && installedOn <= day) ? undefined : 'The installation date cannot be in the future.',
    pumpPower: power === undefined || (power > 0 && power <= 100) ? undefined : 'Enter the pump power in HP, up to 100.',
    pumpHours: hours === undefined || (hours >= 0 && hours <= 24) ? undefined : 'Enter hours between 0 and 24.',
    critical:
      criticalValue === undefined || (criticalValue > 0 && (!depthValid || criticalValue <= depthValue))
        ? undefined
        : 'The critical level must be above the bottom of the borewell.',
  }
  const hasErrors = Object.values(errors).some(Boolean) || historyErrors.some(Boolean)
  const show = <T,>(value: T) => (submitted ? value : undefined)

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (hasErrors) {
      window.requestAnimationFrame(() => document.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' }))
      return
    }

    const readings: Reading[] = history.map((row) => ({
      date: row.date,
      depth: Math.round(Number(row.depth) * 10) / 10,
      source: 'manual',
      kind: row.kind,
    }))
    const id = await action.run(() =>
      registerBorewell({
      name,
      location,
      coords: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
      drillingDepth: depthValue,
      type,
      installedOn: installedOn || undefined,
      pump: { type: pumpType || undefined, powerHp: power, hoursPerDay: hours },
      criticalDepth: criticalValue,
      history: readings,
      }),
    )
    if (id) {
      toast('Borewell registered', { detail: readings.length ? `${readings.length} past ${readings.length === 1 ? 'level' : 'levels'} saved with it.` : 'Add a water level reading to start monitoring it.' })
      navigate(borewellPath(id))
    }
  }

  const updateRow = (key: number, changes: Partial<HistoryRow>) =>
    setHistory((rows) => rows.map((row) => (row.key === key ? { ...row, ...changes } : row)))

  return (
    <div className="grid gap-6">
      <div>
        <Button asChild variant="link" className="mb-3 text-muted-foreground">
          <Link to={ROUTES.borewells}>
            <ArrowLeft aria-hidden="true" />
            My borewells
          </Link>
        </Button>
        <PageHeader
          title="Register an existing borewell"
          description="Tell us about a borewell you already own. Fill in what you know; only the name, place and depth are needed to start."
        />
      </div>

      <form onSubmit={handleSubmit} noValidate className="grid gap-4">
        <FormSection step={1} title="The borewell" description="A name you will recognise, and what kind of well it is.">
          <Field label="Borewell name" required error={show(errors.name)}>
            <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Well near the road" />
          </Field>
          <Field label="Borewell type" required>
            <Select value={type} onChange={(event) => setType(event.target.value as BorewellType)}>
              {Object.entries(borewellTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        </FormSection>

        <FormSection
          step={2}
          title="Location"
          description="Describe where it is, and add its position if you can. The position puts it on your groundwater map."
        >
          <Field label="Where is it?" required error={show(errors.location)}>
            <Input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. West field, beside the neem tree" />
          </Field>
          <div className="grid items-start gap-4 xs:grid-cols-2">
            <Field label="Latitude" optionalLabel="Optional">
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                placeholder="19.79900"
                aria-invalid={show(errors.coordinates) ? true : undefined}
              />
            </Field>
            <Field label="Longitude" optionalLabel="Optional">
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                placeholder="75.86500"
                aria-invalid={show(errors.coordinates) ? true : undefined}
              />
            </Field>
          </div>
          {show(errors.coordinates) ? (
            <p role="alert" className="-mt-2 text-[0.8125rem] text-destructive">
              {errors.coordinates}
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={geolocation.locate} loading={geolocation.state.status === 'locating'}>
              {geolocation.state.status === 'locating' ? null : <LocateFixed aria-hidden="true" />}
              Use my current location
            </Button>
            {farm ? (
              <Button
                variant="outline"
                onClick={() => {
                  setLatitude(farm.coords.lat.toFixed(5))
                  setLongitude(farm.coords.lng.toFixed(5))
                }}
              >
                <Home aria-hidden="true" />
                Use my farm location
              </Button>
            ) : null}
          </div>
          {geolocation.state.status === 'error' ? (
            <p role="status" className="rounded-lg bg-clay-100 p-3 text-[0.8125rem] leading-snug text-clay-700">
              {geolocation.state.message}
            </p>
          ) : null}
        </FormSection>

        <FormSection step={3} title="Depth and age" description="How deep it was drilled, and when.">
          <Field label="Total drilling depth" required hint="How deep the borewell was drilled." error={show(errors.depth)}>
            <Input type="number" inputMode="decimal" min={1} max={MAX_DEPTH} value={depth} onChange={(event) => setDepth(event.target.value)} placeholder="0" suffix="m" />
          </Field>
          <Field label="Installation date" optionalLabel="Optional" hint="An approximate date is fine." error={show(errors.installedOn)}>
            <Input type="date" max={day} value={installedOn} onChange={(event) => setInstalledOn(event.target.value)} />
          </Field>
        </FormSection>

        <FormSection step={4} title="Pumping" description="How water is drawn from it. Heavy pumping is one of the things that makes a water level fall.">
          <Field label="Pump type" optionalLabel="Optional">
            <Select value={pumpType} onChange={(event) => setPumpType(event.target.value as PumpType | '')}>
              <option value="">Not sure</option>
              {Object.entries(pumpTypeLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid items-start gap-4 xs:grid-cols-2">
            <Field label="Pump power" optionalLabel="Optional" error={show(errors.pumpPower)}>
              <Input type="number" inputMode="decimal" min={0} step="0.5" value={pumpPower} onChange={(event) => setPumpPower(event.target.value)} placeholder="0" suffix="HP" />
            </Field>
            <Field label="Pumping each day" optionalLabel="Optional" hint="In the irrigation season." error={show(errors.pumpHours)}>
              <Input type="number" inputMode="decimal" min={0} max={24} step="0.5" value={pumpHours} onChange={(event) => setPumpHours(event.target.value)} placeholder="0" suffix="hours" />
            </Field>
          </div>
        </FormSection>

        <FormSection
          step={5}
          title="Past water levels"
          description="Any levels you know from before. Mark each one as measured or estimated: estimates are shown on the chart but are never used to raise a warning."
        >
          {history.length === 0 ? (
            <p className="rounded-lg border border-dashed border-sand-400 bg-sand-100/60 p-4 text-sm text-muted-foreground">
              No past levels added. You can skip this and add readings later.
            </p>
          ) : (
            <ul className="grid gap-3">
              {history.map((row, index) => (
                <li key={row.key} className="rounded-lg border bg-sand-50 p-3.5">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
                    <Field label="Date">
                      <Input type="date" max={day} value={row.date} onChange={(event) => updateRow(row.key, { date: event.target.value })} />
                    </Field>
                    <Field label="Depth to water">
                      <Input type="number" inputMode="decimal" min={0} step="0.1" value={row.depth} onChange={(event) => updateRow(row.key, { depth: event.target.value })} placeholder="0" suffix="m" />
                    </Field>
                    <Field label="This level is">
                      <Select value={row.kind} onChange={(event) => updateRow(row.key, { kind: event.target.value as ReadingKind })}>
                        <option value="estimated">An estimate</option>
                        <option value="measured">Measured</option>
                      </Select>
                    </Field>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive"
                      aria-label={`Remove past level ${index + 1}`}
                      onClick={() => setHistory((rows) => rows.filter((item) => item.key !== row.key))}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                  {show(historyErrors[index]) ? (
                    <p role="alert" className="mt-2 text-[0.8125rem] text-destructive">
                      {historyErrors[index]}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => setHistory((rows) => [...rows, { key: Date.now(), date: '', depth: '', kind: 'estimated' }])}
          >
            <Plus aria-hidden="true" />
            Add a past level
          </Button>
        </FormSection>

        <FormSection
          step={6}
          title="Critical water level"
          description="You are warned when the measured level comes close to this depth. Choose the level at which this borewell stops giving enough water."
        >
          <Field
            label="Warn me when the water reaches"
            optionalLabel="Optional"
            hint={
              suggestedCritical
                ? `If you are not sure, ${suggestedCritical} m (${monitoringConfig.defaultCriticalShare * 100}% of the drilled depth) is a reasonable start. You can change it later.`
                : 'Enter the drilling depth above to see a suggestion. You can change this later.'
            }
            error={show(errors.critical)}
          >
            <Input type="number" inputMode="decimal" min={1} value={critical} onChange={(event) => setCritical(event.target.value)} placeholder={suggestedCritical ? String(suggestedCritical) : '0'} suffix="m" />
          </Field>
          {suggestedCritical && critical === '' ? (
            <Button variant="outline" className="justify-self-start" onClick={() => setCritical(String(suggestedCritical))}>
              Use {suggestedCritical} m
            </Button>
          ) : null}
        </FormSection>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
          <p className="text-[0.8125rem] text-muted-foreground sm:mr-auto">Saved to your account. Only you can see it.</p>
          <Button asChild variant="ghost">
            <Link to={ROUTES.borewells}>Cancel</Link>
          </Button>
          <Button type="submit" size="lg" loading={action.pending}>
            Register borewell
          </Button>
        </div>
        {action.error ? (
          <p role="alert" className="text-right text-sm font-medium text-destructive">
            {action.error}
          </p>
        ) : null}
        {submitted && hasErrors ? (
          <p role="status" className="text-right text-sm font-medium text-destructive">
            Some details need attention. Check the messages above.
          </p>
        ) : null}
      </form>
    </div>
  )
}
