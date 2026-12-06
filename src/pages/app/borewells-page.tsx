import { Plus } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { BorewellList } from '@/components/dashboard/borewell-list'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { useDataReady, useT } from '@/lib/account/account-context'

export default function BorewellsPage() {
  const t = useT()
  const ready = useDataReady()

  return (
    <div className="grid gap-6">
      <PageHeader
        title={t('nav.borewells')}
        description="Every borewell you have registered. Open one to see its water level history, warnings and details."
        actions={
          <Button asChild>
              <Link to={ROUTES.borewellNew}>
                <Plus aria-hidden="true" />
                Register a borewell
              </Link>
          </Button>
        }
      />
      <BorewellList allowRemove loading={!ready} />
    </div>
  )
}
