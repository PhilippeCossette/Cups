/**
 * Onboarding, shown right after a customer's first SMS login at a café (and on later
 * visits until it's done): asks for their first name, so the café's staff can confirm
 * who they're scanning.
 *
 * It can't be dismissed: the name is required. It reappears until it's saved.
 * Colors, radius and fonts come from the café (its brand is on :root).
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { getRouteApi } from '@tanstack/react-router'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { MEMBER_NAME_MAX, memberNameSchema } from '#/lib/member-name'
import { saveMyName } from '#/server/member.functions'

const cafeRoute = getRouteApi('/$slug')

type Props = {
  open: boolean
  /** Pre-fills the field (the name they gave at another café), or null. */
  suggestedName: string | null
  /** Called once the name is saved, to reload the card. */
  onSaved: () => Promise<void> | void
}

export function NameOnboarding({ open, suggestedName, onSaved }: Props) {
  const { cafe } = cafeRoute.useLoaderData()
  const { slug } = cafeRoute.useParams()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    // Same rules as the server, checked here first for instant feedback.
    const parsed = memberNameSchema.safeParse(
      String(new FormData(event.currentTarget).get('name') ?? ''),
    )
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Prénom invalide.')
      return
    }

    setPending(true)
    setError(null)
    try {
      await saveMyName({ data: { slug, name: parsed.data } })
      await onSaved()
    } catch (err) {
      Sentry.captureException(err)
      console.error(err)
      setError('Impossible d’enregistrer pour l’instant. Réessaie.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Dialog open={open}>
      <DialogContent
        showCloseButton={false}
        // Required step: Escape and clicking outside don't close it.
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-sm gap-6 bg-card p-6 text-card-foreground sm:max-w-sm"
      >
        <DialogHeader className="items-center text-center sm:text-center">
          <motion.div
            aria-hidden
            className="mb-1 grid size-14 place-items-center rounded-full bg-secondary text-3xl"
            initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.1 }}
          >
            👋
          </motion.div>
          <DialogTitle className="font-display text-2xl">
            Bienvenue!
          </DialogTitle>
          <DialogDescription>
            Comment tu t’appelles? L’équipe de {cafe.name} verra ton prénom quand elle scanne
            ta carte.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="member-name">Prénom</Label>
            <Input
              id="member-name"
              name="name"
              defaultValue={suggestedName ?? ''}
              autoComplete="given-name"
              autoCapitalize="words"
              enterKeyHint="done"
              maxLength={MEMBER_NAME_MAX}
              placeholder="Marie"
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'member-name-error' : undefined}
              className="h-12 bg-background px-4 text-lg md:text-lg"
            />
            {error && (
              <p id="member-name-error" role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={pending}
            className="h-12 w-full rounded-full text-base font-semibold"
          >
            {pending ? '…' : 'C’est parti'}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
