/**
 * Step 1: the logo. Drag & drop (or click) an image; it's uploaded right away and shows
 * in the phone preview. No logo? The app shows the café's initials instead.
 */
import * as Sentry from '@sentry/tanstackstart-react'
import { ImageUp, Loader2, Trash2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useRef, useState, type DragEvent } from 'react'
import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Button } from '#/components/ui/button'
import { cn } from '#/lib/utils'
import { deleteLogo, uploadLogo } from '#/server/onboarding.functions'
import { FieldError, StepHeader } from './ui'

const ACCEPT = 'image/png,image/jpeg,image/webp'
const MAX_BYTES = 2 * 1024 * 1024

type Props = {
  cafeName: string
  logoUrl: string | null
  onChange: (logoUrl: string | null) => void
}

export function LogoStep({ cafeName, logoUrl, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | undefined>()

  async function upload(file: File) {
    setError(undefined)
    // Quick checks here for instant feedback; the server checks again (and the real content).
    if (!ACCEPT.split(',').includes(file.type)) return setError('Utilise une image PNG, JPG ou WebP.')
    if (file.size > MAX_BYTES) return setError('Image trop lourde (2 Mo maximum).')

    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const result = await uploadLogo({ data: form })
      if (result.ok) onChange(result.logoUrl)
      else setError(result.message)
    } catch (err) {
      Sentry.captureException(err)
      console.error(err)
      setError('Impossible d’envoyer l’image pour l’instant. Réessaie.')
    } finally {
      setUploading(false)
    }
  }

  async function remove() {
    setError(undefined)
    try {
      await deleteLogo()
      onChange(null)
    } catch (err) {
      Sentry.captureException(err)
      setError('Impossible de retirer le logo pour l’instant.')
    }
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void upload(file)
  }

  return (
    <div className="space-y-6">
      <StepHeader
        title="Ton logo"
        description="Il apparaît en haut de ton app et sur l’écran d’accueil du téléphone de tes clients."
      />

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void upload(file)
          e.target.value = '' // picking the same file again still triggers a change
        }}
      />

      <motion.button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        disabled={uploading}
        animate={{ scale: dragging ? 1.02 : 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        aria-describedby="logo-help"
        className={cn(
          'flex w-full flex-col items-center gap-4 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
          dragging ? 'border-primary bg-primary/5' : 'border-border hover:border-foreground/30 hover:bg-muted/50',
        )}
      >
        <div className="relative">
          <Avatar className="size-24 shadow-sm ring-4 ring-background">
            {logoUrl && <AvatarImage src={logoUrl} alt="" className="object-cover" />}
            <AvatarFallback className="bg-muted text-2xl font-semibold text-muted-foreground">
              {initials(cafeName)}
            </AvatarFallback>
          </Avatar>
          <AnimatePresence>
            {uploading && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 grid place-items-center rounded-full bg-background/70"
              >
                <Loader2 className="size-6 animate-spin" aria-label="Envoi en cours" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="space-y-1">
          <p className="flex items-center justify-center gap-2 font-medium">
            <ImageUp className="size-4" aria-hidden />
            {logoUrl ? 'Changer le logo' : 'Glisse ton logo ici, ou clique pour choisir'}
          </p>
          <p id="logo-help" className="text-sm text-muted-foreground">
            PNG, JPG ou WebP · 2 Mo max · idéalement carré, au moins 512 × 512 px
          </p>
        </div>
      </motion.button>

      <FieldError message={error} />

      {logoUrl && (
        <Button type="button" variant="ghost" size="sm" onClick={remove} className="text-muted-foreground">
          <Trash2 aria-hidden />
          Retirer le logo
        </Button>
      )}

      <p className="text-sm text-muted-foreground">
        Pas de logo pour l’instant? Continue : on affichera les initiales de ton café, et tu pourras
        l’ajouter plus tard.
      </p>
    </div>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
}
