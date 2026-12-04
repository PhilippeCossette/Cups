/**
 * Customer phone login: number → SMS code → logged in.
 * Shared by every theme pack. Uses theme tokens only (bg-card, bg-primary,
 * --font-heading...), so it takes each café's colors and fonts automatically.
 *
 * In development the code is printed in the terminal running `npm run dev`.
 */
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authClient, formatPhone, toE164 } from '#/lib/auth-client'

type Props = {
  open: boolean
  onClose: () => void
  /** Called once the code is accepted (the session cookie is set). */
  onLoggedIn: () => Promise<void> | void
}

const spring = { type: 'spring', stiffness: 320, damping: 30 } as const

export function PhoneLogin({ open, onClose, onLoggedIn }: Props) {
  const [step, setStep] = useState<'phone' | 'code'>('phone')
  const [phone, setPhone] = useState('') // E.164 once validated
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Start fresh every time it opens; focus the field.
  useEffect(() => {
    if (!open) return
    setStep('phone')
    setError(null)
    const t = setTimeout(() => inputRef.current?.focus(), 150)
    return () => clearTimeout(t)
  }, [open])

  useEffect(() => {
    if (open && step === 'code') inputRef.current?.focus()
  }, [open, step])

  // Escape closes, like any dialog.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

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
    <AnimatePresence>
      {open && (
        <motion.div
          key="backdrop"
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 p-3 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="phone-login-title"
            className="w-full max-w-md rounded-(--radius) bg-card p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-card-foreground shadow-xl"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={spring}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2
                id="phone-login-title"
                className="font-(family-name:--font-heading) text-xl font-semibold"
              >
                {step === 'phone' ? 'Ton numéro de téléphone' : 'Entre ton code'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="-m-2 rounded-full p-2 text-muted-foreground hover:bg-muted"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {step === 'phone' ? (
              <form onSubmit={onSubmitPhone} className="mt-4 space-y-4">
                <p className="text-sm text-muted-foreground">
                  On t’envoie un code par texto. Pas de mot de passe.
                </p>
                <input
                  ref={inputRef}
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="819 555-0101"
                  required
                  className="h-12 w-full rounded-(--radius) border border-input bg-background px-4 text-lg outline-none focus:ring-2 focus:ring-ring"
                />
                <FormError message={error} />
                <SubmitButton pending={pending}>Recevoir mon code</SubmitButton>
              </form>
            ) : (
              <form onSubmit={onSubmitCode} className="mt-4 space-y-4">
                <p className="text-sm text-muted-foreground">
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
                </p>
                <input
                  ref={inputRef}
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  placeholder="••••••"
                  required
                  className="h-14 w-full rounded-(--radius) border border-input bg-background text-center text-2xl tracking-[0.5em] tabular-nums outline-none focus:ring-2 focus:ring-ring"
                />
                <FormError message={error} />
                <SubmitButton pending={pending}>Me connecter</SubmitButton>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void sendCode(phone)}
                  className="w-full text-sm text-muted-foreground underline underline-offset-2"
                >
                  Renvoyer le code
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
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
    <motion.button
      type="submit"
      disabled={pending}
      whileTap={{ scale: 0.97 }}
      className="h-12 w-full rounded-full bg-primary font-semibold text-primary-foreground transition-opacity disabled:opacity-60"
    >
      {pending ? '…' : children}
    </motion.button>
  )
}
