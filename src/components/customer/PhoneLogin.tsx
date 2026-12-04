/**
 * Customer phone login: number → SMS code → logged in. A shadcn Dialog; colors, radius
 * and fonts come from the café (its brand is on :root, see routes/c/$slug.tsx).
 *
 * In development the code is printed in the terminal running `npm run dev`.
 */
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { authClient, formatPhone, toE164 } from '#/lib/auth-client'

type Props = {
  open: boolean
  onClose: () => void
  /** Called once the code is accepted (the session cookie is set). */
  onLoggedIn: () => Promise<void> | void
}

export function PhoneLogin({ open, onClose, onLoggedIn }: Props) {
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('') // E.164 once validated
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  // Start fresh every time it opens.
  useEffect(() => {
    if (!open) return
    setStep('phone')
    setError(null)
  }, [open])

  async function sendCode(e164: string) {
    setPending(true)
    setError(null)
    const { error } = await authClient.phoneNumber.sendOtp({ phoneNumber: e164 })
    setPending(false)
    if (error) {
      setError(
        error.status === 429
          ? 'Trop de demandes. Réessaie dans une minute.'
          : 'Impossible d’envoyer le code pour l’instant.',
      )
      return false
    }
    return true
  }

  async function onSubmitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const e164 = toE164(String(new FormData(event.currentTarget).get('phone') ?? ''))
    if (!e164) {
      setError('Entre un numéro canadien ou américain à 10 chiffres.')
      return
    }
    setPhone(e164)
    if (await sendCode(e164)) setStep('code')
  }

  async function onSubmitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = String(new FormData(event.currentTarget).get('code') ?? '').replace(/\D/g, '')
    setPending(true)
    setError(null)
    const { error } = await authClient.phoneNumber.verify({ phoneNumber: phone, code })
    if (error) {
      setPending(false)
      setError(
        error.status === 429
          ? 'Trop d’essais. Réessaie dans une minute.'
          : 'Code invalide ou expiré.',
      )
      return
    }
    await onLoggedIn()
    setPending(false)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm gap-5 bg-card p-6 text-card-foreground sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {step === 'phone' ? 'Ton numéro de téléphone' : 'Entre ton code'}
          </DialogTitle>
          <DialogDescription>
            {step === 'phone' ? (
              'On t’envoie un code par texto. Pas de mot de passe.'
            ) : (
              <>
                Envoyé au <strong className="text-foreground">{formatPhone(phone)}</strong>.{' '}
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => {
                    setStep('phone')
                    setError(null)
                  }}
                >
                  Changer
                </button>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {/*
          The `key`s matter: they tell React these are two DIFFERENT forms. Without them,
          React reuses the same <input> element for both steps, and the phone number
          typed in step 1 stays inside the code field of step 2.
        */}
        {step === 'phone' ? (
          <form key="phone" onSubmit={onSubmitPhone} className="space-y-4" noValidate>
            <Input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="819 555-0101"
              aria-label="Numéro de téléphone"
              autoFocus
              required
              className="h-12 bg-background px-4 text-lg md:text-lg"
            />
            <FormError message={error} />
            <SubmitButton pending={pending}>Recevoir mon code</SubmitButton>
          </form>
        ) : (
          <form key="code" onSubmit={onSubmitCode} className="space-y-4">
            <Input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="••••••"
              aria-label="Code reçu par texto"
              autoFocus
              required
              className="h-14 bg-background text-center text-2xl tracking-[0.5em] tabular-nums md:text-2xl"
            />
            <FormError message={error} />
            <SubmitButton pending={pending}>Me connecter</SubmitButton>
            <Button
              type="button"
              variant="link"
              disabled={pending}
              onClick={() => void sendCode(phone)}
              className="w-full text-muted-foreground"
            >
              Renvoyer le code
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm font-medium text-destructive">
      {message}
    </p>
  )
}

function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button
      type="submit"
      size="lg"
      disabled={pending}
      className="h-12 w-full rounded-full text-base font-semibold transition-transform active:scale-[0.97]"
    >
      {pending ? '…' : children}
    </Button>
  )
}
