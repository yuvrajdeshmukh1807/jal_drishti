import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast-context'
import { useAccount, useAction } from '@/lib/account/account-context'
import type { Borewell } from '@/lib/account/types'
import { isValidDay, today } from '@/lib/monitoring/dates'
import type { ReadingKind } from '@/lib/monitoring/types'
import { cn } from '@/lib/utils'

const kinds: { value: ReadingKind; title: string; detail: string }[] = [
  { value: 'measured', title: 'I measured it', detail: 'With a tape, sounder or marked rope.' },
  { value: 'estimated', title: 'It is an estimate', detail: 'A rough figure. Shown, but not used for warnings.' },
]

function ReadingForm({ borewell, onDone }: { borewell: Borewell; onDone: () => void }) {
  const { addReading } = useAccount()
  const { run, pending, error: saveError } = useAction()
  const toast = useToast()
  const [date, setDate] = useState(today)
  const [depth, setDepth] = useState('')
  const [kind, setKind] = useState<ReadingKind>('measured')
  const [submitted, setSubmitted] = useState(false)

  const value = Number(depth)
  const errors = {
    date: isValidDay(date) && date <= today() ? undefined : 'Choose the day of the reading. It cannot be in the future.',
    depth:
      depth && value >= 0 && value <= borewell.drillingDepth
        ? undefined
        : `Enter a depth between 0 and ${borewell.drillingDepth} m (the depth of this borewell).`,
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSubmitted(true)
    if (errors.date || errors.depth) return
    const saved = await run(async () => {
      await addReading(borewell.id, { date, depth: Math.round(value * 10) / 10, kind })
      return true
    })
    if (saved) {
      toast('Reading saved', {
        detail: `${borewell.code}: ${Math.round(value * 10) / 10} m, ${kind === 'measured' ? 'measured' : 'estimated'}.`,
      })
      onDone()
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-4">
      <Field label="Date of the reading" required error={submitted ? errors.date : undefined}>
        <Input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} />
      </Field>
      <Field
        label="Depth to water"
        required
        hint="From the ground down to the water surface."
        error={submitted ? errors.depth : undefined}
      >
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          max={borewell.drillingDepth}
          step="0.1"
          value={depth}
          onChange={(event) => setDepth(event.target.value)}
          placeholder="0"
          suffix="m"
        />
      </Field>

      <fieldset>
        <legend className="text-sm font-medium text-foreground">How do you know this level?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {kinds.map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer gap-2.5 rounded-lg border p-3 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                kind === option.value ? 'border-forest-600 bg-forest-50' : 'bg-card hover:bg-muted',
              )}
            >
              <input
                type="radio"
                name="reading-kind"
                value={option.value}
                checked={kind === option.value}
                onChange={() => setKind(option.value)}
                className="mt-1 size-4 accent-forest-700 outline-none"
              />
              <span>
                <span className="block text-sm font-medium text-foreground">{option.title}</span>
                <span className="block text-[0.8125rem] leading-snug text-muted-foreground">{option.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {saveError ? (
        <p role="alert" className="rounded-lg bg-[#fbf1ee] p-3 text-sm text-destructive">
          {saveError}
        </p>
      ) : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" loading={pending}>
          Save reading
        </Button>
      </DialogFooter>
    </form>
  )
}

interface AddReadingDialogProps {
  /** The borewell to record a reading for; null keeps the dialog closed. */
  borewell: Borewell | null
  onClose: () => void
}

/** Manual monitoring: record a water level for a borewell. */
export function AddReadingDialog({ borewell, onClose }: AddReadingDialogProps) {
  return (
    <Dialog open={borewell !== null} onOpenChange={(open) => !open && onClose()}>
      {borewell ? (
        <DialogContent title={`Add a reading for ${borewell.code}`} description={borewell.name}>
          <ReadingForm borewell={borewell} onDone={onClose} />
        </DialogContent>
      ) : null}
    </Dialog>
  )
}
