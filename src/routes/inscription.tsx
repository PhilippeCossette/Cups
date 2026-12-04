/**
 * Owner signup, step 1: first name, email, password. Then "check your email": the
 * account can't log in until the email is confirmed. The link in the email logs them in
 * and continues to /creer (create the café). Plain shadcn: never café-themed.
 */
import { createFileRoute, Link } from '@tanstack/react-router'
import { MailCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AuthPage, FormError } from '#/components/auth/AuthPage'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { authClient } from '#/lib/auth-client'

export const Route = createFileRoute('/inscription')({
  head: () => ({ meta: [{ title: 'Créer mon café · Cups' }] }),
  component: SignupPage,
})

const MIN_PASSWORD = 10
/** Where the email link sends them once their address is confirmed. */
const AFTER_VERIFY = '/creer'

function SignupPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const email = String(form.get('email') ?? '').trim().toLowerCase()
    const password = String(form.get('password') ?? '')

    if (!name) return setError('Entre ton prénom.')
    if (password.length < MIN_PASSWORD) {
      return setError(`Ton mot de passe doit avoir au moins ${MIN_PASSWORD} caractères.`)
    }

    setPending(true)
    setError(null)
    const { error } = await authClient.signUp.email({
      name,
      email,
      password,
      callbackURL: AFTER_VERIFY,
    })
    setPending(false)

    if (error) {
      setError(
        error.status === 429
          ? 'Trop de tentatives. Réessaie dans une minute.'
          : error.status === 400 || error.status === 422
            ? 'Vérifie ton courriel et ton mot de passe.'
            : 'Impossible de créer ton compte pour l’instant. Réessaie.',
      )
      return
    }
    // Same screen whether the email was new or already had an account: we never reveal which.
    setSentTo(email)
  }

  if (sentTo) return <CheckYourEmail email={sentTo} />

  return (
    <AuthPage
      title="Créer mon café"
      description="Ton app de fidélité, à tes couleurs. Commence par ton compte."
      footer={
        <p>
          Déjà un compte?{' '}
          <Link to="/connexion" className="font-medium text-foreground underline underline-offset-4">
            Me connecter
          </Link>
        </p>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="name">Prénom</Label>
          <Input id="name" name="name" autoComplete="given-name" maxLength={60} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Courriel</Label>
          <Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            maxLength={128}
            aria-describedby="password-hint"
            required
          />
          <p id="password-hint" className="text-xs text-muted-foreground">
            Au moins {MIN_PASSWORD} caractères.
          </p>
        </div>
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Création…' : 'Créer mon compte'}
        </Button>
      </form>
    </AuthPage>
  )
}

function CheckYourEmail({ email }: { email: string }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')

  async function resend() {
    setStatus('sending')
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: AFTER_VERIFY })
    setStatus(error ? 'error' : 'sent')
  }

  return (
    <AuthPage
      title="Vérifie tes courriels"
      description={
        <>
          On a envoyé un lien à <strong className="text-foreground">{email}</strong>. Clique dessus
          pour confirmer ton adresse et créer ton café.
        </>
      }
      footer={
        <Link to="/connexion" className="underline underline-offset-4">
          Retour à la connexion
        </Link>
      }
    >
      <div className="space-y-4">
        <MailCheck className="mx-auto size-10 text-muted-foreground" aria-hidden />
        <p className="text-center text-sm text-muted-foreground">
          Pas reçu? Regarde dans tes indésirables. Le lien expire dans 1 heure.
        </p>
        <Button
          variant="outline"
          className="w-full"
          onClick={resend}
          disabled={status === 'sending' || status === 'sent'}
        >
          {status === 'sent' ? 'Lien renvoyé ✓' : status === 'sending' ? 'Envoi…' : 'Renvoyer le lien'}
        </Button>
        {status === 'error' && <FormError message="Impossible de renvoyer pour l’instant. Réessaie dans une minute." />}
      </div>
    </AuthPage>
  )
}
