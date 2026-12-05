/**
 * Owner & staff login (email + password). Plain shadcn: never café-themed.
 * New owners sign up at /inscription; staff will join with an invite code (step D).
 */
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { AuthPage, FormError } from '#/components/auth/AuthPage'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/connexion')({
  head: () => ({ meta: [{ title: 'Connexion · Cups' }] }),
  // `?reinitialise=1` → coming back from a password reset: show a success message.
  validateSearch: (search: Record<string, unknown>): { reinitialise?: 1 } =>
    search.reinitialise === 1 || search.reinitialise === '1' ? { reinitialise: 1 } : {},
  component: LoginPage,
})

function LoginPage() {
  const navigate = useNavigate()
  const { reinitialise } = Route.useSearch()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(null)

    const { error } = await authClient.signIn.email({
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
      // Better Auth uses this for TWO things: where a successful login goes (its client
      // jumps there by itself), and where the fresh confirmation link leads if the email
      // isn't confirmed yet. Both must be /dashboard: it works for owners AND staff (and
      // offers "Créer mon café" to a new owner without one). Never /creer: an employee
      // owns no café, so they'd be asked to create one.
      callbackURL: '/dashboard',
    })

    setPending(false)
    if (error) {
      setError(
        error.status === 429
          ? 'Trop de tentatives. Réessaie dans une minute.'
          : error.status === 403
            ? 'Confirme ton courriel d’abord : on vient de t’envoyer un nouveau lien.'
            : // Same message whether the email or the password is wrong: don't reveal
              // which emails have an account.
              'Courriel ou mot de passe incorrect.',
      )
      return
    }
    await navigate({ to: '/dashboard' })
  }

  return (
    <AuthPage
      title="Connexion"
      description="Espace café : propriétaires et employés."
      footer={
        <>
          <p>
            Nouveau?{' '}
            <Link to="/inscription" className="font-medium text-foreground underline underline-offset-4">
              Créer mon café
            </Link>
          </p>
          <Link to="/mot-de-passe-oublie" className="underline underline-offset-4">
            Mot de passe oublié?
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {reinitialise && (
          <p role="status" className="rounded-md bg-muted p-3 text-sm">
            Mot de passe changé. Tu peux te connecter.
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Courriel</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Connexion…' : 'Me connecter'}
        </Button>
      </form>
    </AuthPage>
  )
}
