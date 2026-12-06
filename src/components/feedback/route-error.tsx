import { isRouteErrorResponse, Link, useRouteError } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { ErrorState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'

/** Route-level error boundary. Catches render and loader errors for a route branch. */
export function RouteError() {
  const error = useRouteError()

  const notFound = isRouteErrorResponse(error) && error.status === 404
  const title = notFound ? 'Page not found' : 'This page ran into a problem'
  const description = notFound
    ? 'The page you are looking for does not exist or has moved.'
    : 'An unexpected error occurred while showing this page. Reloading usually fixes it.'

  return (
    <div className="container-page flex min-h-dvh items-center justify-center py-10">
      <ErrorState
        className="w-full max-w-lg"
        title={title}
        description={description}
        onRetry={notFound ? undefined : () => window.location.reload()}
        action={
          <Button asChild variant="ghost">
            <Link to={ROUTES.home}>Back to home</Link>
          </Button>
        }
      />
    </div>
  )
}
