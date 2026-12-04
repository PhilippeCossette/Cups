/**
 * Owner signup, step 2 (after the email is confirmed): name the café and pick its link.
 * Creates the café as a hidden DRAFT, then continues to the setup wizard.
 * Plain shadcn: never café-themed.
 */
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { Check, Loader2, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { AuthPage, FormError } from '#/components/auth/AuthPage'
import { Button } from '#/components/ui/button'
import { Input } from '#/components/ui/input'
import { Label } from '#/components/ui/label'
import { cafeNameSchema, newCafeSlugSchema, SLUG_MAX, slugify } from '#/lib/slug'
import { checkCafeSlugAvailability, createMyCafe, getSignupContext } from '#/server/owner.functions'

export const Route = createFileRoute('/creer')({
  head: () => ({ meta: [{ title: 'Créer mon café · Cups' }] }),
  loader: async () => {
    const context = await getSignupContext()
    if (context.state === 'LOGGED_OUT' || context.state === 'EMAIL_NOT_VERIFIED') {
      throw redirect({ to: '/connexion' })
    }
    if (context.state === 'HAS_CAFE') throw redirect({ to: '/dashboard' })
    return context
  },
  component: CreateCafePage,
})

type SlugStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available' }
  | { state: 'unavailable'; message: string }

function CreateCafePage() {
  const { firstName } = Route.useLoaderData()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  // Until the owner edits the link themselves, it follows the name.
  const [slugEdited, setSlugEdited] = useState(false)
  const [slugStatus, setSlugStatus] = useState<SlugStatus>({ state: 'idle' })
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  // The site's own address, shown before the link (e.g. "localhost:3000/"). Read after
  // the first render: the server doesn't know which host the visitor typed.
  const [host, setHost] = useState('')
  useEffect(() => setHost(window.location.host), [])

  // Live availability check, 400 ms after the last keystroke.
  useEffect(() => {
    if (!slug) {
      setSlugStatus({ state: 'idle' })
      return
    }
    const format = newCafeSlugSchema.safeParse(slug)
    if (!format.success) {
      setSlugStatus({ state: 'unavailable', message: format.error.issues[0]?.message ?? 'Lien invalide.' })
      return
    }
    setSlugStatus({ state: 'checking' })
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const result = await checkCafeSlugAvailability({ data: { slug } })
        if (cancelled) return
        setSlugStatus(result.available ? { state: 'available' } : { state: 'unavailable', message: result.message })
      } catch {
        if (!cancelled) setSlugStatus({ state: 'idle' }) // the submit will check again anyway
      }
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [slug])

  function onNameChange(value: string) {
    setName(value)
    if (!slugEdited) setSlug(slugify(value))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsedName = cafeNameSchema.safeParse(name)
    if (!parsedName.success) return setError(parsedName.error.issues[0]?.message ?? 'Nom invalide.')
    const parsedSlug = newCafeSlugSchema.safeParse(slug)
    if (!parsedSlug.success) return setError(parsedSlug.error.issues[0]?.message ?? 'Lien invalide.')

    setPending(true)
    setError(null)
    try {
      const result = await createMyCafe({ data: { name: parsedName.data, slug: parsedSlug.data } })
      if (result.ok) {
        // Straight into the setup wizard.
        await navigate({ to: '/dashboard/bienvenue' })
        return
      }
      if (result.reason === 'ALREADY_OWNER') {
        await navigate({ to: '/dashboard' })
        return
      }
      setSlugStatus({ state: 'unavailable', message: 'Ce lien est déjà pris.' })
      setError('Ce lien vient d’être pris. Choisis-en un autre.')
    } catch (err) {
      console.error(err)
      setError('Impossible de créer ton café pour l’instant. Réessaie.')
    } finally {
      setPending(false)
    }
  }

  return (
    <AuthPage
      title={firstName ? `Bienvenue ${firstName}!` : 'Bienvenue!'}
      description="Comment s’appelle ton café? Tu pourras tout personnaliser ensuite."
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="cafe-name">Nom du café</Label>
          <Input
            id="cafe-name"
            value={name}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder="Café du Coin"
            maxLength={60}
            autoFocus
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="cafe-slug">Lien de ton app</Label>
          <div className="flex items-center rounded-md border border-input shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <span className="pl-3 text-sm text-muted-foreground select-none">{host}/</span>
            <Input
              id="cafe-slug"
              value={slug}
              onChange={(e) => {
                setSlugEdited(true)
                setSlug(e.target.value.toLowerCase().replace(/\s+/g, '-'))
              }}
              placeholder="cafe-du-coin"
              maxLength={SLUG_MAX}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby="slug-status"
              aria-invalid={slugStatus.state === 'unavailable' ? true : undefined}
              className="border-0 pl-0.5 shadow-none focus-visible:ring-0"
              required
            />
            <SlugStatusIcon status={slugStatus} />
          </div>
          <p id="slug-status" className="min-h-4 text-xs text-muted-foreground" aria-live="polite">
            {slugStatus.state === 'available' && 'Disponible.'}
            {slugStatus.state === 'unavailable' && <span className="text-destructive">{slugStatus.message}</span>}
            {slugStatus.state === 'idle' && 'Lettres minuscules, chiffres et tirets.'}
          </p>
        </div>

        <FormError message={error} />
        <Button
          type="submit"
          className="w-full"
          disabled={pending || slugStatus.state === 'unavailable' || slugStatus.state === 'checking'}
        >
          {pending ? 'Création…' : 'Créer mon café'}
        </Button>
      </form>
    </AuthPage>
  )
}

function SlugStatusIcon({ status }: { status: SlugStatus }) {
  return (
    <span className="pr-3" aria-hidden>
      {status.state === 'checking' && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      {status.state === 'available' && <Check className="size-4 text-green-600" />}
      {status.state === 'unavailable' && <X className="size-4 text-destructive" />}
    </span>
  )
}
