/**
 * Info blocks: opening hours, address & contact, social links, "à propos".
 * Each one shows nothing when the café hasn't filled it in, except in the owner's
 * preview, where a dashed hint says what's missing.
 * shadcn components + theme tokens only: colors, radius and fonts come from the café.
 */
import { Clock, Facebook, Globe, Instagram, MapPin, Music2, Phone, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '#/components/ui/card'
import {
  DAY_LABELS,
  dayIndex,
  formatTime,
  isOpenAt,
  mapsUrl,
  socialUrl,
  telUrl,
  type CafeInfo,
  type CafeSocials,
} from '#/lib/cafe-info'
import { cn } from '#/lib/utils'

const MotionCard = motion.create(Card)
const enter = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 240, damping: 26, delay: 0.15 },
} as const

type InfoBlockProps = { info: CafeInfo; preview?: boolean }

/** Owner preview only: a dashed card saying what to fill in. */
function Placeholder({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <Card className="items-center gap-2 border-dashed bg-transparent px-6 py-6 text-center shadow-none">
      <Icon className="size-5 text-muted-foreground" aria-hidden />
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </Card>
  )
}

function BlockTitle({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <CardTitle className="flex items-center gap-2 font-display text-lg">
      <Icon className="size-4 text-primary" aria-hidden />
      {children}
    </CardTitle>
  )
}

/**
 * The current time, but only after the page is in the browser. The server and the
 * phone may be in different time zones: computing "now" during server rendering would
 * show the wrong day and make React's hydration fail.
 */
function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    setNow(new Date())
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function HoursBlock({ info, preview }: InfoBlockProps) {
  const now = useNow()
  const hours = info.hours
  if (!hours || hours.length !== 7) {
    return preview ? <Placeholder icon={Clock} title="Horaires" hint="Ajoute tes heures d’ouverture." /> : null
  }
  const today = now ? dayIndex(now) : null
  const open = now ? isOpenAt(hours, now) : null

  return (
    <MotionCard {...enter} className="gap-4">
      <CardHeader>
        <BlockTitle icon={Clock}>Horaires</BlockTitle>
        {open !== null && (
          <CardAction>
            <Badge variant={open ? 'default' : 'secondary'} className="rounded-full">
              {open ? 'Ouvert maintenant' : 'Fermé'}
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <dl className="space-y-1 text-sm">
          {DAY_LABELS.map((label, i) => {
            const day = hours[i]!
            return (
              <div
                key={label}
                className={cn(
                  '-mx-2 flex justify-between rounded-md px-2 py-1',
                  today === i && 'bg-secondary font-semibold text-secondary-foreground',
                )}
              >
                <dt>{label}</dt>
                <dd className={cn('tabular-nums', day.closed && 'text-muted-foreground')}>
                  {day.closed ? 'Fermé' : `${formatTime(day.open)} – ${formatTime(day.close)}`}
                </dd>
              </div>
            )
          })}
        </dl>
      </CardContent>
    </MotionCard>
  )
}

export function ContactBlock({ info, preview }: InfoBlockProps) {
  if (!info.address && !info.phone) {
    return preview ? (
      <Placeholder icon={MapPin} title="Adresse & contact" hint="Ajoute ton adresse ou ton téléphone." />
    ) : null
  }
  return (
    <MotionCard {...enter} className="gap-3">
      <CardHeader>
        <BlockTitle icon={MapPin}>Nous trouver</BlockTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {info.address && (
          <a
            href={mapsUrl(info.address)}
            target="_blank"
            rel="noopener noreferrer"
            className="-mx-2 flex items-start gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-secondary"
          >
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span>{info.address}</span>
          </a>
        )}
        {info.phone && (
          <a
            href={telUrl(info.phone)}
            className="-mx-2 flex items-center gap-3 rounded-md px-2 py-2 text-sm transition-colors hover:bg-secondary"
          >
            <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <span className="tabular-nums">{info.phone}</span>
          </a>
        )}
      </CardContent>
    </MotionCard>
  )
}

const SOCIALS: { key: keyof CafeSocials; label: string; icon: LucideIcon }[] = [
  { key: 'instagram', label: 'Instagram', icon: Instagram },
  { key: 'facebook', label: 'Facebook', icon: Facebook },
  { key: 'tiktok', label: 'TikTok', icon: Music2 },
  { key: 'website', label: 'Site web', icon: Globe },
]

export function SocialBlock({ info, preview }: InfoBlockProps) {
  const links = SOCIALS.filter((s) => info.socials?.[s.key])
  if (links.length === 0) {
    return preview ? (
      <Placeholder icon={Instagram} title="Réseaux sociaux" hint="Ajoute ton Instagram, Facebook…" />
    ) : null
  }
  return (
    <motion.section {...enter} aria-labelledby="social-title" className="space-y-3">
      <h2 id="social-title" className="font-display text-xl font-semibold tracking-tight">
        Suis-nous
      </h2>
      <div className="flex flex-wrap gap-2">
        {links.map(({ key, label, icon: Icon }) => (
          <Button key={key} asChild variant="outline" className="rounded-full bg-card">
            <a href={socialUrl(key, info.socials![key]!)} target="_blank" rel="noopener noreferrer">
              <Icon aria-hidden />
              {label}
            </a>
          </Button>
        ))}
      </div>
    </motion.section>
  )
}

export function AboutBlock({ info, preview }: InfoBlockProps) {
  if (!info.about) {
    return preview ? (
      <Placeholder icon={Globe} title="À propos" hint="Raconte ton café en quelques lignes." />
    ) : null
  }
  return (
    <MotionCard {...enter} className="gap-3">
      <CardHeader>
        <CardTitle className="font-display text-lg">À propos</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed whitespace-pre-line text-muted-foreground">{info.about}</p>
      </CardContent>
    </MotionCard>
  )
}
