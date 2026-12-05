/**
 * Step 7: "Ton app est prête!" A QR code opens the app on the owner's own phone, through
 * a signed preview link (works for 24 h, even though the café is still a draft).
 */
import { Check, Copy, ExternalLink, Rocket } from 'lucide-react'
import { motion } from 'motion/react'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { Button } from '#/components/ui/button'
import { TRIAL_DAYS } from '#/lib/billing'
import { StepHeader } from './ui'

export function PreviewStep({ previewPath }: { previewPath: string }) {
  const [url, setUrl] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // The full address needs the browser's location: computed after the page loads.
  useEffect(() => {
    const full = new URL(previewPath, window.location.origin).toString()
    setUrl(full)
    QRCode.toDataURL(full, { margin: 1, width: 440, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch((err: unknown) => console.error(err))
  }, [previewPath])

  async function copy() {
    if (!url) return
    await navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <motion.div
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.1 }}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-green-600 text-white"
        >
          <Check className="size-6" strokeWidth={3} aria-hidden />
        </motion.div>
        <StepHeader title="Ton app est prête!" description="Ouvre-la sur ton téléphone pour la voir comme tes clients." />
      </div>

      <div className="flex flex-col items-center gap-6 rounded-2xl border bg-muted/30 p-6 sm:flex-row">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="grid size-44 shrink-0 place-items-center rounded-xl bg-white p-2 shadow-sm"
        >
          {qr ? (
            <img src={qr} alt="Code QR vers l’aperçu de ton app" className="size-full" />
          ) : (
            <div className="size-full animate-pulse rounded-lg bg-muted" />
          )}
        </motion.div>
        <div className="space-y-3 text-center sm:text-left">
          <p className="font-medium">Scanne avec l’appareil photo de ton téléphone</p>
          <p className="text-sm text-muted-foreground">
            Ce lien d’aperçu fonctionne 24 h. Personne d’autre ne peut trouver ton café tant qu’il
            n’est pas publié.
          </p>
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            <Button type="button" variant="outline" size="sm" onClick={copy} disabled={!url}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? 'Copié' : 'Copier le lien'}
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={previewPath} target="_blank" rel="noopener">
                <ExternalLink aria-hidden />
                Ouvrir
              </a>
            </Button>
          </div>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border p-4">
        <Rocket className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        <div className="text-sm">
          <p className="font-medium">Prochaine étape : publier ton café</p>
          <p className="text-muted-foreground">
            Quand tout te plaît, clique sur « Publier mon café » : {TRIAL_DAYS} jours d’essai gratuit, puis tes
            clients peuvent s’inscrire. Tu pourras tout modifier ensuite, depuis ton tableau de
            bord.
          </p>
        </div>
      </div>
    </div>
  )
}
