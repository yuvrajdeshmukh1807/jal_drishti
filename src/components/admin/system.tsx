import { Upload } from 'lucide-react'
import { useRef, useState, type FormEvent, type ReactNode } from 'react'

import { ConfirmAction } from '@/components/admin/shared'
import { EmptyState, ErrorState, LoadingState } from '@/components/feedback/states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { useAction } from '@/lib/account/account-context'
import { del, post } from '@/lib/api/client'
import { useFetch } from '@/lib/api/use-fetch'
import { formatDateTime } from '@/lib/format'

function Stat({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-[0.8125rem] text-muted-foreground">{label}</p>
      <p className="numeric mt-2 font-display text-[1.75rem] leading-none font-bold tracking-tight text-foreground">{value}</p>
      {detail ? <p className="mt-2 text-[0.8125rem] text-muted-foreground">{detail}</p> : null}
    </Card>
  )
}

function Table({ label, head, children }: { label: string; head: string[]; children: ReactNode }) {
  return (
    <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b text-[0.8125rem] text-muted-foreground">
            {head.map((title) => (
              <th key={title} scope="col" className="px-4 py-3 font-medium whitespace-nowrap">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-4 [&_td]:py-3 [&_tr]:border-b [&_tr]:align-top [&_tr:last-child]:border-b-0">{children}</tbody>
      </table>
    </div>
  )
}

/* ------------------------------- Overview ------------------------------- */

interface Summary {
  users: { total: number; active: number; admins: number }
  borewells: number
  alerts: { open: number; serious: number }
  predictions: { total: number; declined: number }
  geological_records: number
}

interface Region {
  district: string
  state: string | null
  farmers: number
  borewells: number
  borewells_measured: number
  avg_latest_depth_m: number | null
  serious_alerts: number
  warning_alerts: number
}

interface Regions {
  regions: Region[]
  other: { farmers: number; borewells: number; borewells_measured: number; serious_alerts: number; warning_alerts: number } | null
  note: string
}

export function OverviewTab() {
  const summary = useFetch<Summary>('/api/admin/summary')
  const regions = useFetch<Regions>('/api/admin/analytics/regions')

  return (
    <div className="grid gap-6">
      {summary.state.status === 'error' ? (
        <ErrorState description={summary.state.message} onRetry={summary.reload} />
      ) : !summary.state.data ? (
        <LoadingState variant="cards" label="Loading totals" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Users"
            value={summary.state.data.users.total}
            detail={`${summary.state.data.users.active} active · ${summary.state.data.users.admins} admin`}
          />
          <Stat label="Borewells registered" value={summary.state.data.borewells} />
          <Stat label="Open alerts" value={summary.state.data.alerts.open} detail={`${summary.state.data.alerts.serious} serious`} />
          <Stat
            label="Predictions requested"
            value={summary.state.data.predictions.total}
            detail={`${summary.state.data.predictions.declined} declined for insufficient data`}
          />
        </div>
      )}

      <section className="min-w-0">
        <h2 className="text-subheading text-foreground">Regional analytics</h2>
        <p className="mt-1 text-sm text-muted-foreground">Totals by the district of each farmer's farm.</p>
        <div className="mt-4">
          {regions.state.status === 'error' ? (
            <ErrorState description={regions.state.message} onRetry={regions.reload} />
          ) : !regions.state.data ? (
            <LoadingState variant="list" label="Loading regional analytics" />
          ) : regions.state.data.regions.length === 0 && !regions.state.data.other ? (
            <EmptyState title="No regional figures yet" description="They appear once farmers have registered." />
          ) : (
            <Card className="min-w-0">
              <Table label="Regional analytics" head={['District', 'Farmers', 'Borewells', 'Measured', 'Average latest level', 'Serious alerts', 'Warnings']}>
                {regions.state.data.regions.map((row) => (
                  <tr key={row.district}>
                    <td>
                      <span className="font-medium text-foreground">{row.district}</span>
                      {row.state ? <span className="block text-[0.8125rem] text-muted-foreground">{row.state}</span> : null}
                    </td>
                    <td className="numeric">{row.farmers}</td>
                    <td className="numeric">{row.borewells}</td>
                    <td className="numeric">{row.borewells_measured}</td>
                    <td className="numeric whitespace-nowrap">
                      {row.avg_latest_depth_m !== null ? `${row.avg_latest_depth_m} m below ground` : 'No measurements'}
                    </td>
                    <td className="numeric">{row.serious_alerts}</td>
                    <td className="numeric">{row.warning_alerts}</td>
                  </tr>
                ))}
                {regions.state.data.other ? (
                  <tr>
                    <td>
                      <span className="font-medium text-foreground">Other districts</span>
                      <span className="block text-[0.8125rem] text-muted-foreground">Fewer than three farmers each</span>
                    </td>
                    <td className="numeric">{regions.state.data.other.farmers}</td>
                    <td className="numeric">{regions.state.data.other.borewells}</td>
                    <td className="numeric">{regions.state.data.other.borewells_measured}</td>
                    <td className="text-muted-foreground">Not shown</td>
                    <td className="numeric">{regions.state.data.other.serious_alerts}</td>
                    <td className="numeric">{regions.state.data.other.warning_alerts}</td>
                  </tr>
                ) : null}
              </Table>
              <p className="border-t px-4 py-3 text-[0.8125rem] leading-relaxed text-muted-foreground">{regions.state.data.note}</p>
            </Card>
          )}
        </div>
      </section>
    </div>
  )
}

/* -------------------------------- Models -------------------------------- */

interface ModelRow {
  id: string
  name: string
  version: string
  task: string
  algorithm: string
  demonstration_only: boolean
  validated: boolean
  training_data_kind: string
  trained_at: string
  is_active: boolean
  evaluation: {
    test?: {
      accuracy?: number
      macro?: { f1?: number }
      calibration?: { expected_calibration_error?: number }
      mae_m?: number
      rmse_m?: number
      interval?: { target_coverage?: number; actual_coverage?: number; mean_width_m?: number }
    }
  }
  usage: { requests: number; answered: number }
}

const percent = (value: number | undefined) => (value === undefined ? null : `${(value * 100).toFixed(1)}%`)

/** The held-out test scores a model reported when it was trained, in words. */
function scores(model: ModelRow): string[] {
  const test = model.evaluation.test
  if (!test) return []
  const lines: (string | null)[] = [
    test.accuracy !== undefined ? `Accuracy ${percent(test.accuracy)}` : null,
    test.macro?.f1 !== undefined ? `F1 (macro) ${test.macro.f1.toFixed(2)}` : null,
    test.calibration?.expected_calibration_error !== undefined
      ? `Calibration error ${test.calibration.expected_calibration_error.toFixed(3)}`
      : null,
    test.mae_m !== undefined ? `Typical error ${test.mae_m} m` : null,
    test.rmse_m !== undefined ? `RMSE ${test.rmse_m} m` : null,
    test.interval?.actual_coverage !== undefined
      ? `Range holds the truth ${percent(test.interval.actual_coverage)} of the time (target ${percent(test.interval.target_coverage)})`
      : null,
  ]
  return lines.filter((line): line is string => line !== null)
}

export function ModelsTab() {
  const { state, reload } = useFetch<{ items: ModelRow[]; note: string }>('/api/admin/models')

  if (state.status === 'error') return <ErrorState description={state.message} onRetry={reload} />
  if (!state.data) return <LoadingState variant="cards" label="Loading models" />
  if (state.data.items.length === 0) {
    return <EmptyState title="No models on record" description="Train the prediction engine and restart the server to register its models." />
  }

  return (
    <div className="grid gap-4">
      <p className="rounded-xl bg-clay-100 p-4 text-sm leading-relaxed text-clay-700">{state.data.note}</p>
      <div className="grid gap-4 lg:grid-cols-2">
        {state.data.items.map((model) => {
          const declined = model.usage.requests - model.usage.answered
          return (
            <Card key={model.id} className="min-w-0 p-4 sm:p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-subheading text-foreground">{model.task}</h3>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge variant={model.is_active ? 'success' : 'neutral'}>{model.is_active ? 'In use' : 'Earlier version'}</Badge>
                {model.demonstration_only ? <Badge variant="warning">Demonstration only</Badge> : null}
                <Badge variant={model.validated ? 'success' : 'neutral'}>{model.validated ? 'Validated' : 'Not validated'}</Badge>
              </div>
              <dl className="mt-4 grid gap-2 text-sm">
                <div>
                  <dt className="text-[0.8125rem] text-muted-foreground">Version</dt>
                  <dd className="numeric break-all text-foreground">{model.version}</dd>
                </div>
                <div>
                  <dt className="text-[0.8125rem] text-muted-foreground">Method</dt>
                  <dd className="text-foreground">{model.algorithm}</dd>
                </div>
                <div>
                  <dt className="text-[0.8125rem] text-muted-foreground">Trained</dt>
                  <dd className="text-foreground">
                    {formatDateTime(model.trained_at)} on {model.training_data_kind} data
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.8125rem] text-muted-foreground">Scores on held-out test data</dt>
                  <dd className="text-foreground">{scores(model).join(' · ') || 'None recorded'}</dd>
                </div>
                <div>
                  <dt className="text-[0.8125rem] text-muted-foreground">Use so far</dt>
                  <dd className="numeric text-foreground">
                    {model.usage.requests} {model.usage.requests === 1 ? 'request' : 'requests'}: {model.usage.answered} answered, {declined}{' '}
                    declined
                  </dd>
                </div>
              </dl>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

/* ----------------------------- Data sources ----------------------------- */

interface ExternalSource {
  id: string
  name: string
  provider: string
  status: 'in_use' | 'not_connected' | string
  note?: string
  coverage?: string
  checked_on?: string
}

interface Dataset {
  source: string
  source_kind: 'verified' | 'demo'
  records: number
  imported_at: string
}

interface Sources {
  external_sources: ExternalSource[]
  geological_datasets: Dataset[]
}

function ImportForm({ onDone }: { onDone: () => void }) {
  const action = useAction()
  const fileInput = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState('')
  const [kind, setKind] = useState<'demo' | 'verified'>('demo')
  const [recordType, setRecordType] = useState('lithology')
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setProblem(null)
    setSaved(null)
    const file = fileInput.current?.files?.[0]
    if (!file) {
      setProblem('Choose a GeoJSON file.')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setProblem('The file is larger than 8 MB. Split it into smaller files.')
      return
    }
    let collection: unknown
    try {
      collection = JSON.parse(await file.text())
    } catch {
      setProblem('The file is not valid JSON.')
      return
    }
    const result = await action.run(() =>
      post<{ records: number }>('/api/admin/geological-records/import', {
        source: source.trim(),
        source_kind: kind,
        record_type: recordType.trim(),
        feature_collection: collection,
      }),
    )
    if (result) {
      setSaved(`${result.records} ${result.records === 1 ? 'record' : 'records'} loaded.`)
      setSource('')
      if (fileInput.current) fileInput.current.value = ''
      onDone()
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Name of the source" required hint="Shown to users beside the data.">
          <Input value={source} onChange={(event) => setSource(event.target.value)} required maxLength={120} />
        </Field>
        <Field label="Standing" required>
          <Select value={kind} onChange={(event) => setKind(event.target.value as 'demo' | 'verified')}>
            <option value="demo">Demonstration: shown with a demo label</option>
            <option value="verified">Verified: shown as fact</option>
          </Select>
        </Field>
        <Field label="Kind of record" required>
          <Input value={recordType} onChange={(event) => setRecordType(event.target.value)} required maxLength={48} />
        </Field>
        <Field label="GeoJSON file" required hint="A FeatureCollection, up to 2000 features.">
          <input
            ref={fileInput}
            type="file"
            accept=".geojson,.json,application/geo+json,application/json"
            className="block w-full text-sm text-foreground file:mr-3 file:h-10 file:rounded-lg file:border file:border-input file:bg-card file:px-3 file:text-sm file:font-medium"
          />
        </Field>
      </div>
      {kind === 'verified' ? (
        <p className="rounded-lg bg-clay-100 p-3.5 text-sm leading-relaxed text-clay-700">
          Choose Verified only for data from an authoritative source whose licence permits this use. Verified records are
          shown to farmers as fact and are fed to predictions.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={action.pending}>
          {action.pending ? null : <Upload aria-hidden="true" />}
          Load records
        </Button>
        {problem || action.error ? (
          <p role="alert" className="text-sm text-destructive">
            {problem ?? action.error}
          </p>
        ) : (
          <p role="status" className={saved ? 'text-sm font-medium text-forest-700' : 'sr-only'}>
            {saved}
          </p>
        )}
      </div>
    </form>
  )
}

export function DataSourcesTab() {
  const { state, reload } = useFetch<Sources>('/api/admin/data-sources')

  if (state.status === 'error') return <ErrorState description={state.message} onRetry={reload} />
  if (!state.data) return <LoadingState variant="list" label="Loading data sources" />

  return (
    <div className="grid gap-6">
      <section className="min-w-0">
        <h2 className="text-subheading text-foreground">Geological datasets loaded</h2>
        <p className="mt-1 text-sm text-muted-foreground">These are drawn on the groundwater map and described in the location panel.</p>
        <div className="mt-4">
          {state.data.geological_datasets.length === 0 ? (
            <EmptyState title="No geological data loaded" description="The map shows no geology layer until a dataset is loaded below." />
          ) : (
            <Card className="min-w-0">
              <Table label="Geological datasets" head={['Source', 'Standing', 'Records', 'Loaded', 'Actions']}>
                {state.data.geological_datasets.map((dataset) => (
                  <tr key={`${dataset.source}:${dataset.source_kind}`}>
                    <td className="font-medium text-foreground">{dataset.source}</td>
                    <td>
                      <Badge variant={dataset.source_kind === 'verified' ? 'success' : 'warning'}>
                        {dataset.source_kind === 'verified' ? 'Verified' : 'Demonstration'}
                      </Badge>
                    </td>
                    <td className="numeric">{dataset.records}</td>
                    <td className="whitespace-nowrap">{formatDateTime(dataset.imported_at)}</td>
                    <td>
                      <ConfirmAction
                        label="Remove"
                        title={`Remove "${dataset.source}"?`}
                        description={`All ${dataset.records} records from this source are deleted and disappear from the map. It cannot be undone.`}
                        confirmLabel="Remove dataset"
                        doneMessage={`"${dataset.source}" removed`}
                        destructive
                        action={() => del(`/api/admin/geological-records?source=${encodeURIComponent(dataset.source)}`)}
                        onDone={reload}
                      />
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </div>
      </section>

      <Card className="p-4 sm:p-5">
        <h2 className="text-subheading text-foreground">Load a geological dataset</h2>
        <div className="mt-4">
          <ImportForm onDone={reload} />
        </div>
      </Card>

      <section className="min-w-0">
        <h2 className="text-subheading text-foreground">External sources</h2>
        <p className="mt-1 text-sm text-muted-foreground">What was found about each source the prediction engine could use.</p>
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {state.data.external_sources.map((source) => (
            <li key={source.id} className="rounded-xl border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">{source.name}</p>
                <Badge variant={source.status === 'in_use' ? 'success' : 'neutral'}>
                  {source.status === 'in_use' ? 'In use' : 'Not connected'}
                </Badge>
              </div>
              <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{source.provider}</p>
              {source.coverage ? <p className="mt-2 text-[0.8125rem] leading-relaxed text-foreground">{source.coverage}</p> : null}
              {source.note ? <p className="mt-2 text-[0.8125rem] leading-relaxed text-muted-foreground">{source.note}</p> : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
