/**
 * Forgotten password: enter your email, get a reset link (valid 1 hour).
 * The answer is the same whether the email has an account or not, so this page can't
 * be used to find out who has an account. Plain shadcn: never café-themed.
 */
import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, type FormEvent } from 'react'
import { AuthPage, FormError } from '#/components/auth/AuthPage'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/mot-de-passe-oublie')({
  head: () => ({ meta: [{ title: 'Mot de passe oublié · Cups' }] }),
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim()
    setPending(true)
    setError(null)
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: '/reinitialiser' })
    setPending(false)
    if (error?.status === 429) return setError('Trop de demandes. Réessaie dans une minute.')
    // Any other answer: same message (never reveal whether the account exists).
    setSent(true)
  }

  return (
    <AuthPage
      title="Mot de passe oublié"
      description={
        sent
          ? 'Si un compte existe avec ce courriel, on vient de t’envoyer un lien. Il expire dans 1 heure.'
          : 'Entre ton courriel : on t’envoie un lien pour choisir un nouveau mot de passe.'
      }
      footer={
        <Link to="/connexion" className="underline underline-offset-4">
          Retour à la connexion
        </Link>
      }
    >
      {!sent && (
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Courriel</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <FormError message={error} />
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? 'Envoi…' : 'Recevoir le lien'}
          </Button>
        </form>
      )}
    </AuthPage>
  )
}
