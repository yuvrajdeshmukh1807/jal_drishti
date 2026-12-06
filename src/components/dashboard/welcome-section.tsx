import { Droplets } from 'lucide-react'
import { useState } from 'react'

import { ContourPattern } from '@/components/brand/contour-pattern'
import { useAccount, useT } from '@/lib/account/account-context'
import type { TranslationKey } from '@/lib/i18n/dictionaries'

function greetingKey(hour: number): TranslationKey {
  if (hour < 12) return 'greet.morning'
  if (hour < 17) return 'greet.afternoon'
  return 'greet.evening'
}

/** One sentence on how the user's borewells are doing, from their own records. */
function conditionMessage(total: number, atRisk: number, watch: number, needReading: number) {
  if (total === 0) return 'Register a borewell and record its water level to start monitoring your groundwater.'
  if (atRisk) {
    return `${atRisk} of your ${total} ${total === 1 ? 'borewell is' : 'borewells are'} showing serious warning signs. Check the alerts and see what you can do.`
  }
  if (watch) {
    return `${watch} of your ${total} ${total === 1 ? 'borewell is' : 'borewells are'} showing warning signs. Keep measuring and use water carefully.`
  }
  if (needReading) {
    return `${needReading} of your ${total} ${total === 1 ? 'borewell needs' : 'borewells need'} a new water level reading before its condition can be judged.`
  }
  return `Your ${total === 1 ? 'borewell shows' : `${total} borewells show`} no warning signs in the latest measured readings. Keep recording a reading every month.`
}

/** Greeting and a one-line summary of groundwater conditions. */
export function WelcomeSection() {
  const t = useT()
  const { user, borewells, data } = useAccount()
  const [hour] = useState(() => new Date().getHours())

  const count = (...statuses: string[]) => borewells.filter((borewell) => statuses.includes(borewell.status)).length

  return (
    <section className="relative overflow-hidden rounded-2xl bg-forest-800 px-5 py-6 text-sand-50 sm:px-8 sm:py-8">
      <ContourPattern className="absolute inset-0 size-full text-sand-50/[0.07]" />
      <div className="relative max-w-2xl">
        {user ? <p className="text-sm font-medium text-forest-200">{user.name}</p> : null}
        <h1 className="mt-1 text-title text-sand-50">
          {t(greetingKey(hour))} {t('welcome.title')}
        </h1>
        {data === 'ready' ? (
          <p className="mt-4 flex gap-3 text-[0.9375rem] leading-relaxed text-forest-100 sm:text-base">
            <Droplets className="mt-0.5 size-5 shrink-0 text-water-300" aria-hidden="true" />
            {conditionMessage(borewells.length, count('at-risk'), count('watch'), count('needs-reading', 'no-data'))}
          </p>
        ) : null}
      </div>
    </section>
  )
}
