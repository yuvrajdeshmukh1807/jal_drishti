import { CircleCheck, CircleDashed, FlaskConical, ShieldQuestion } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { useAction } from '@/lib/account/account-context'
import {
  LITHOLOGY_OPTIONS,
  confidenceWords,
  predictBorewellRisk,
  type PotentialClass,
  type RiskDetails,
  type RiskResult,
} from '@/lib/api/predictions'
import { formatDate } from '@/lib/format'
import type { Borewell } from '@/lib/monitoring/types'
import { cn } from '@/lib/utils'

const riskWords: Record<PotentialClass, string> = { low: 'Low risk', moderate: 'Moderate risk', high: 'High risk' }
/** For risk, low is good: the colours run the other way from groundwater potential. */
const riskColor: Record<PotentialClass, string> = {
  low: 'var(--color-potential-high)',
  moderate: 'var(--color-potential-moderate)',
  high: 'var(--color-potential-low)',
}
const order: PotentialClass[] = ['low', 'moderate', 'high']

/** A three-step scale with the estimated level filled in. Always paired with the words. */
function RiskScale({ level }: { level: PotentialClass }) {
  return (
    <div role="img" aria-label={riskWords[level]} className="mt-3">
      <div className="flex gap-1">
        {order.map((step) => (
          <span
            key={step}
            className={cn('h-2.5 flex-1 rounded-full', step !== level && 'opacity-25')}
            style={{ backgroundColor: riskColor[step] }}
          />
        ))}
      </div>
      <div className="mt-2 flex text-xs text-muted-foreground" aria-hidden="true">
        {order.map((step) => (
          <span key={step} className={cn('flex-1 text-center', step === level && 'font-semibold text-foreground')}>
            {riskWords[step].replace(' risk', '')}
          </span>
        ))}
      </div>
    </div>
  )
}

function Used({ ok, children }: { ok: boolean; children: string }) {
  const Icon = ok ? CircleCheck : CircleDashed
  return (
    <li className="flex items-start gap-2 text-[0.8125rem] leading-snug">
      <Icon className={cn('mt-px size-4 shrink-0', ok ? 'text-forest-600' : 'text-sand-600')} aria-hidden="true" />
      <span className={ok ? 'text-foreground' : 'text-muted-foreground'}>{children}</span>
    </li>
  )
}

/** What the server found in the borewell's record, so the farmer can see what the estimate rests on. */
function FromRecords({ result }: { result: RiskResult }) {
  const used = result.from_records
  return (
    <div className="mt-4 border-t pt-4">
      <p className="text-sm font-medium text-foreground">Taken from this borewell's record</p>
      <ul className="mt-2.5 grid gap-1.5 sm:grid-cols-2">
        <Used ok={used.measured_readings > 0}>
          {used.measured_readings > 0 && used.last_measured_on
            ? `${used.measured_readings} measured ${used.measured_readings === 1 ? 'reading' : 'readings'}, the latest on ${formatDate(used.last_measured_on)}`
            : 'No measured readings yet'}
        </Used>
        <Used ok={used.pre_monsoon_depth_m !== null}>
          {used.pre_monsoon_depth_m !== null ? `Before the monsoon: ${used.pre_monsoon_depth_m} m` : 'No measured level before the monsoon'}
        </Used>
        <Used ok={used.post_monsoon_depth_m !== null}>
          {used.post_monsoon_depth_m !== null ? `After the monsoon: ${used.post_monsoon_depth_m} m` : 'No measured level after the monsoon'}
        </Used>
        <Used ok={used.trend_m_per_year !== null}>
          {used.trend_m_per_year !== null && used.trend_over_years !== null
            ? used.trend_m_per_year === 0
              ? `No change over ${used.trend_over_years === 1 ? 'the last year' : `${used.trend_over_years} years`}`
              : `Getting ${Math.abs(used.trend_m_per_year)} m ${used.trend_m_per_year > 0 ? 'deeper' : 'higher'} a year, over ${used.trend_over_years === 1 ? 'the last year' : `${used.trend_over_years} years`}`
            : 'No earlier year to compare with'}
        </Used>
        <Used ok={used.borewell_age_years !== null}>
          {used.borewell_age_years !== null ? `About ${Math.round(used.borewell_age_years)} years old` : 'Installation date not given'}
        </Used>
        <Used ok={used.pump_hours_per_day !== null}>
          {used.pump_hours_per_day !== null ? `Pumped about ${used.pump_hours_per_day} hours a day` : 'Pumping hours not given'}
        </Used>
      </ul>
      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
        Only measured water levels are used. Estimated readings are left out.
        {used.position_from === 'farm' ? ' This borewell has no position of its own, so your farm location was used.' : ''}
      </p>
    </div>
  )
}

/**
 * Failure risk for one borewell, from the prediction engine. Run only when the
 * farmer asks, because each request is stored. It shows the engine's answer as
 * it is: a risk level with its confidence, or a refusal with the reasons.
 */
export function FailureRiskPanel({ borewell }: { borewell: Borewell }) {
  const { run, pending, error } = useAction()
  const [result, setResult] = useState<RiskResult | null>(null)
  const [lithology, setLithology] = useState('')
  const [rainfall, setRainfall] = useState('')
  const [monsoon, setMonsoon] = useState('')
  const [yieldChange, setYieldChange] = useState('')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const details: RiskDetails = {}
    if (lithology) details.lithology = lithology
    if (rainfall.trim() !== '') details.annual_rainfall_mm = Number(rainfall)
    if (monsoon.trim() !== '') details.monsoon_rainfall_mm = Number(monsoon)
    if (yieldChange !== '') details.recent_yield_change_percent = Number(yieldChange)
    const answer = await run(() => predictBorewellRisk(borewell.id, details))
    if (answer) setResult(answer)
  }

  const answered = result?.status === 'ok' && result.prediction && result.confidence ? result : null

  return (
    <Card className="p-4 sm:p-5">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-8">
        <form onSubmit={submit} className="grid content-start gap-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            The estimate uses this borewell's depth, age, pumping hours and measured water levels. Add anything below
            that you know for certain. Leave a box empty if you are not sure.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Rock type here" optionalLabel="If known">
              <Select value={lithology} onChange={(event) => setLithology(event.target.value)}>
                <option value="">Not known</option>
                {LITHOLOGY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Water it gives now" optionalLabel="If known" hint="Compared with two years ago.">
              <Select value={yieldChange} onChange={(event) => setYieldChange(event.target.value)}>
                <option value="">Not known</option>
                <option value="0">About the same</option>
                <option value="-15">A little less</option>
                <option value="-35">Much less</option>
                <option value="-60">Less than half</option>
                <option value="15">More</option>
              </Select>
            </Field>
            <Field label="Yearly rainfall" optionalLabel="If known">
              <Input type="number" inputMode="decimal" min={0} max={12000} value={rainfall} onChange={(event) => setRainfall(event.target.value)} suffix="mm" />
            </Field>
            <Field label="Monsoon rainfall" optionalLabel="If known">
              <Input type="number" inputMode="decimal" min={0} max={12000} value={monsoon} onChange={(event) => setMonsoon(event.target.value)} suffix="mm" />
            </Field>
          </div>
          <Button type="submit" variant="water" loading={pending} className="justify-self-start">
            {result ? 'Estimate again' : 'Estimate failure risk'}
          </Button>
          {error ? (
            <p role="alert" className="text-sm leading-relaxed text-destructive">
              {error}
            </p>
          ) : null}
        </form>

        <div className="min-w-0" aria-live="polite">
          {!result ? (
            <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-sand-400 bg-sand-100/60 px-5 py-8 text-center">
              <ShieldQuestion className="size-6 text-sand-600" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-foreground">No estimate yet</p>
              <p className="mt-1 max-w-xs text-[0.8125rem] leading-relaxed text-muted-foreground">
                Press the button to ask for one. If there is too little to go on, you will be told what is missing.
              </p>
            </div>
          ) : (
            <div>
              {answered ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="flex items-center gap-2.5 font-display text-[1.5rem] leading-none font-bold tracking-tight text-foreground">
                      <span className="size-3.5 rounded-full" style={{ backgroundColor: riskColor[answered.prediction!.class] }} aria-hidden="true" />
                      {riskWords[answered.prediction!.class]}
                    </p>
                    {answered.demonstration_only ? <Badge variant="warning">Demonstration only</Badge> : null}
                    <Badge variant="outline">Estimate</Badge>
                  </div>
                  <RiskScale level={answered.prediction!.class} />
                  <p className="mt-4 text-sm leading-relaxed text-foreground">{answered.summary}</p>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {confidenceWords[answered.confidence!.level]} ({Math.round(answered.confidence!.probability * 100)}%).
                    </span>{' '}
                    {answered.confidence!.explanation}
                  </p>
                  {answered.contributing_factors.length ? (
                    <details className="mt-3 text-sm">
                      <summary className="cursor-pointer font-medium text-forest-700 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        What affected this result
                      </summary>
                      <ul className="mt-2 grid gap-2 leading-relaxed text-muted-foreground">
                        {answered.contributing_factors.map((factor) => (
                          <li key={factor.feature}>{factor.explanation}</li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </>
              ) : (
                <>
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
                </>
              )}

              <FromRecords result={result} />

              {answered?.demonstration_only && answered.notice ? (
                <p className="mt-4 flex gap-2.5 rounded-lg bg-clay-100 p-3.5 text-[0.8125rem] leading-relaxed text-clay-700">
                  <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <span>{answered.notice}</span>
                </p>
              ) : null}
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                {result.limitations.join(' ')} This is a level of risk, not a prediction of when or whether this borewell
                will fail.
              </p>
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}
