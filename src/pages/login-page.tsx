import { ArrowRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { LogoMark } from '@/components/brand/logo'
import { LoadingState } from '@/components/feedback/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { useDocumentTitle } from '@/hooks/use-document-title'
import { useAccount, useAction } from '@/lib/account/account-context'

type Mode = 'login' | 'register'

/** Sign in to an existing account, or create one. Both talk to the server; nothing is stored in the browser. */
export function LoginPage() {
  const { session, signIn, register } = useAccount()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const action = useAction()

  const mode: Mode = params.get('mode') === 'register' ? 'register' : 'login'
  useDocumentTitle(mode === 'register' ? 'Create your account' : 'Login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [mismatch, setMismatch] = useState(false)

  const destination = (location.state as { from?: string } | null)?.from ?? ROUTES.app

  if (session === 'checking') return <LoadingState variant="page" label="Checking your session…" />
  if (session === 'signed_in') return <Navigate to={destination} replace />

  const switchMode = (next: Mode) => {
    action.clearError()
    setMismatch(false)
    setPassword('')
    setConfirm('')
    setParams(next === 'register' ? { mode: 'register' } : {}, { replace: true, state: location.state })
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (mode === 'register' && password !== confirm) {
      setMismatch(true)
      return
    }
    setMismatch(false)
    void action.run(() => (mode === 'register' ? register(name.trim(), email.trim(), password) : signIn(email.trim(), password)))
  }

  const registering = mode === 'register'

  return (
    <div className="container-page flex min-h-[70dvh] items-center justify-center py-12">
      <Card tone="raised" className="w-full max-w-md p-6 sm:p-8">
        <LogoMark className="size-10" />
        <h1 className="mt-5 text-title text-foreground">{registering ? 'Create your account' : 'Login to JalDrishti'}</h1>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-muted-foreground">
          {registering
            ? 'Keep your farm, your borewells and their water levels in one place.'
            : 'See your farm, your borewells and your alerts.'}
        </p>

        <form onSubmit={handleSubmit} className="mt-6 grid gap-5" noValidate={false}>
          {registering ? (
            <Field label="Your name" required>
              <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={120} />
            </Field>
          ) : null}
          <Field label="Email" required>
            <Input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              inputMode="email"
              required
            />
          </Field>
          <Field label="Password" required hint={registering ? 'At least 8 characters. Avoid common words.' : undefined}>
            <Input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={registering ? 'new-password' : 'current-password'}
              required
              minLength={registering ? 8 : 1}
              maxLength={128}
            />
          </Field>
          {registering ? (
            <Field label="Repeat password" required error={mismatch ? 'The two passwords are not the same.' : undefined}>
              <Input
                type="password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                autoComplete="new-password"
                required
                maxLength={128}
              />
            </Field>
          ) : null}

          {action.error ? (
            <p role="alert" className="rounded-lg bg-[#fbf1ee] px-3.5 py-3 text-sm leading-relaxed text-destructive">
              {action.error}
            </p>
          ) : null}

          <Button type="submit" size="lg" block loading={action.pending}>
            {registering ? 'Create account' : 'Login'}
            {action.pending ? null : <ArrowRight aria-hidden="true" />}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          {registering ? 'Already have an account?' : 'New to JalDrishti?'}{' '}
          <button
            type="button"
            onClick={() => switchMode(registering ? 'login' : 'register')}
            className="rounded-sm font-semibold text-forest-700 underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {registering ? 'Login' : 'Create an account'}
          </button>
        </p>
      </Card>
    </div>
  )
}
