import { MapWorkspace } from '@/components/map/map-workspace'
import { useT } from '@/lib/account/account-context'

/** Full-screen groundwater map. The route is marked `fullBleed` so the layout gives it the whole area. */
export default function MapPage() {
  const t = useT()

  return (
    <>
      <h1 className="sr-only">{t('nav.map')}</h1>
      <MapWorkspace />
    </>
  )
}
