import { LogOut } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'

import { ROUTES } from '@/app/navigation'
import { PageHeader } from '@/components/layout/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast-context'
import { useAccount, useAction, useT } from '@/lib/account/account-context'
import { languages, type Language } from '@/lib/i18n/dictionaries'

function SettingsCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="grid gap-5 p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:gap-10">
      <div>
        <h2 className="text-subheading text-foreground">{title}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </Card>
  )
}

/** The result of a form: what went wrong, or that it was saved. */
function Outcome({ error, saved }: { error: string | null; saved: string | null }) {
  if (error) {
    return (
      <p role="alert" className="text-sm leading-relaxed text-destructive">
        {error}
      </p>
    )
  }
  return (
    <p role="status" className={saved ? 'text-sm font-medium text-forest-700' : 'sr-only'}>
      {saved}
    </p>
  )
}

function ProfileForm() {
  const { user, saveName } = useAccount()
  const action = useAction()
  const [name, setName] = useState(user?.name ?? '')
  const [saved, setSaved] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    const done = await action.run(async () => {
      await saveName(name.trim())
      return true
    })
    if (done) setSaved('Name saved.')
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:max-w-sm">
      <Field label="Your name" required>
        <Input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" required maxLength={120} />
      </Field>
      <Field label="Email" hint="You sign in with this address.">
        <Input value={user?.email ?? ''} readOnly disabled />
      </Field>
      <Button type="submit" variant="outline" loading={action.pending} className="justify-self-start">
        Save name
      </Button>
      <Outcome error={action.error} saved={saved} />
    </form>
  )
}

function NotificationsForm() {
  const { notificationPrefs, channels, setNotificationPrefs } = useAccount()
  const action = useAction()
  const [prefs, setPrefs] = useState(notificationPrefs)
  const [saved, setSaved] = useState<string | null>(null)
  const channel = (id: 'email' | 'sms') => channels.find((item) => item.id === id)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    const done = await action.run(async () => {
      await setNotificationPrefs(prefs)
      return true
    })
    if (done) setSaved('Notification choices saved.')
  }

  const status = (id: 'email' | 'sms') =>
    channel(id)?.connected ? <Badge variant="success">Connected</Badge> : <Badge variant="neutral">Not connected yet</Badge>

  return (
    <form onSubmit={submit} className="grid gap-5 sm:max-w-md">
      <div className="grid gap-3">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={prefs.email.enabled}
            onChange={(event) => setPrefs({ ...prefs, email: { ...prefs.email, enabled: event.target.checked } })}
            className="size-4 accent-forest-700"
          />
          <span className="flex-1">Email me about new alerts</span>
          {status('email')}
        </label>
        {prefs.email.enabled ? (
          <Field label="Email address for alerts" required>
            <Input
              type="email"
              value={prefs.email.address}
              onChange={(event) => setPrefs({ ...prefs, email: { ...prefs.email, address: event.target.value } })}
              autoComplete="email"
              required
            />
          </Field>
        ) : null}
      </div>

      <div className="grid gap-3">
        <label className="flex min-h-11 items-center gap-3 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={prefs.sms.enabled}
            onChange={(event) => setPrefs({ ...prefs, sms: { ...prefs.sms, enabled: event.target.checked } })}
            className="size-4 accent-forest-700"
          />
          <span className="flex-1">Text me about new alerts</span>
          {status('sms')}
        </label>
        {prefs.sms.enabled ? (
          <Field label="Mobile number for alerts" required hint="For example +91 98765 43210.">
            <Input
              type="tel"
              value={prefs.sms.phone}
              onChange={(event) => setPrefs({ ...prefs, sms: { ...prefs.sms, phone: event.target.value } })}
              autoComplete="tel"
              inputMode="tel"
              required
            />
          </Field>
        ) : null}
      </div>

      <Button type="submit" variant="outline" loading={action.pending} className="justify-self-start">
        Save notification choices
      </Button>
      <Outcome error={action.error} saved={saved} />
    </form>
  )
}

function PasswordForm() {
  const { changePassword } = useAccount()
  const action = useAction()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [mismatch, setMismatch] = useState(false)
  const [saved, setSaved] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    if (next !== confirm) {
      setMismatch(true)
      return
    }
    setMismatch(false)
    const done = await action.run(async () => {
      await changePassword(current, next)
      return true
    })
    if (done) {
      setCurrent('')
      setNext('')
      setConfirm('')
      setSaved('Password changed.')
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:max-w-sm">
      <Field label="Current password" required>
        <Input type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" required maxLength={128} />
      </Field>
      <Field label="New password" required hint="At least 8 characters. Avoid common words.">
        <Input type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" required minLength={8} maxLength={128} />
      </Field>
      <Field label="Repeat new password" required error={mismatch ? 'The two passwords are not the same.' : undefined}>
        <Input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" required maxLength={128} />
      </Field>
      <Button type="submit" variant="outline" loading={action.pending} className="justify-self-start">
        Change password
      </Button>
      <Outcome error={action.error} saved={saved} />
    </form>
  )
}

export default function SettingsPage() {
  const t = useT()
  const navigate = useNavigate()
  const { language, setLanguage, signOut, data } = useAccount()
  const languageAction = useAction()
  const signOutAction = useAction()
  const toast = useToast()

  return (
    <div className="grid gap-6">
      <PageHeader title={t('nav.settings')} description="Your name, your language, how you are told about alerts, and your password." />

      <SettingsCard title={t('top.profile')} description="The name shown on your dashboard.">
        <ProfileForm />
      </SettingsCard>

      <SettingsCard
        title={t('top.language')}
        description="हिन्दी and मराठी currently cover menus and headings only. The rest stays in English for now."
      >
        <div className="grid gap-2 sm:max-w-sm">
          <Field label={t('top.language')}>
            <Select
              value={language}
              disabled={languageAction.pending}
              onChange={(event) => {
                const next = event.target.value as Language
                void languageAction.run(async () => {
                  await setLanguage(next)
                  toast(`Language: ${languages.find((item) => item.code === next)?.name ?? next}`)
                })
              }}
            >
              {languages.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Outcome error={languageAction.error} saved={null} />
        </div>
      </SettingsCard>

      <SettingsCard
        title="Alert notifications"
        description="Alerts always appear in the app. Email and SMS are not connected yet: you can ask for them now, and nothing is sent until they are."
      >
        {/* Mounted once the saved choices have arrived, so the form starts from them. */}
        {data === 'ready' ? <NotificationsForm /> : null}
      </SettingsCard>

      <SettingsCard title="Password" description="Change the password you sign in with. Other devices are signed out.">
        <PasswordForm />
      </SettingsCard>

      <SettingsCard title={t('top.signOut')} description="Sign out of your account on this device.">
        <Button
          variant="outline"
          loading={signOutAction.pending}
          onClick={() =>
            void signOutAction.run(async () => {
              await signOut()
              navigate(ROUTES.home)
            })
          }
        >
          {signOutAction.pending ? null : <LogOut aria-hidden="true" />}
          {t('top.signOut')}
        </Button>
      </SettingsCard>
    </div>
  )
}
