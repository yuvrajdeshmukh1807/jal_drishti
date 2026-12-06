import { Compass } from 'lucide-react'
import { Link } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { EmptyState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'
import { useDocumentTitle } from '@/hooks/use-document-title'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="container-page flex min-h-dvh items-center justify-center py-10">
      <EmptyState
        className="w-full max-w-lg"
        icon={Compass}
        title="Page not found"
        description="The page you are looking for does not exist or has moved."
        action={
          <Button asChild>
            <Link to={ROUTES.home}>Back to home</Link>
          </Button>
        }
      />
    </div>
  )
}
