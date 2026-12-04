/**
 * Reset password, from the emailed link. Better Auth checks the link and sends the
 * person here with `?token=...` (or `?error=INVALID_TOKEN` if it expired or was used).
 * Every other device is logged out after the reset. Plain shadcn: never café-themed.
 */
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { AuthPage, FormError } from '#/components/auth/AuthPage'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/reinitialiser')({
  head: () => ({ meta: [{ title: 'Nouveau mot de passe · Cups' }] }),
  validateSearch: (search: Record<string, unknown>): { token?: string } =>
    typeof search.token === 'string' && search.token.length <= 200 && !search.error
      ? { token: search.token }
      : {},
  component: ResetPasswordPage,
})

const MIN_PASSWORD = 10

function ResetPasswordPage() {
  const { token } = Route.useSearch()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  if (!token) {
    return (
      <AuthPage
        title="Lien invalide ou expiré"
        description="Ce lien a déjà servi ou a plus d’une heure. Demandes-en un nouveau."
      >
        <Button asChild className="w-full">
          <Link to="/mot-de-passe-oublie">Recevoir un nouveau lien</Link>
        </Button>
      </AuthPage>
    )
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const confirm = String(form.get('confirm') ?? '')
    if (password.length < MIN_PASSWORD) {
      return setError(`Au moins ${MIN_PASSWORD} caractères.`)
    }
    if (password !== confirm) return setError('Les deux mots de passe ne sont pas pareils.')

    setPending(true)
    setError(null)
    const { error } = await authClient.resetPassword({ newPassword: password, token })
    setPending(false)
    if (error) {
      setError(
        error.status === 429
          ? 'Trop de tentatives. Réessaie dans une minute.'
          : 'Ce lien est invalide ou expiré. Demandes-en un nouveau.',
      )
      return
    }
    await navigate({ to: '/connexion', search: { reinitialise: 1 } })
  }

  return (
    <AuthPage title="Nouveau mot de passe" description="Choisis un nouveau mot de passe.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="password">Nouveau mot de passe</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            maxLength={128}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirme le mot de passe</Label>
          <Input
            id="confirm"
            name="confirm"
            type="password"
            autoComplete="new-password"
            maxLength={128}
            required
          />
        </div>
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Enregistrement…' : 'Changer mon mot de passe'}
        </Button>
      </form>
    </AuthPage>
  )
}
