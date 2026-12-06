/**
 * Hero block: the café's logo, club name, name and welcome text. Three looks:
 *   centered → round logo in the middle, warm
 *   banner   → a band in the café's color, logo on the left
 *   minimal  → just the name, big
 * shadcn components + theme tokens only: colors, radius and fonts come from the café.
 */
import { motion } from 'motion/react'
import { Avatar, AvatarFallback, AvatarImage } from '#/components/ui/avatar'
import { Badge } from '#/components/ui/badge'

export type HeroProps = {
  name: string
  logoUrl: string | null
  clubName: string
  welcome: string
  variant?: string
}

/** "Sacré Cœur Café" → "SC". Shown when a café has no logo yet. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

const enter = {
  initial: { opacity: 0, y: 16 },
  animate: { opacity: 1, y: 0 },
  transition: { type: 'spring', stiffness: 260, damping: 24 },
} as const

/**
 * The café's logo in a circle, or its initials on its color when it has none.
 * `small`: for tight spots like the app's top bar (smaller initials).
 */
export function CafeLogo({
  name,
  logoUrl,
  className,
  small = false,
}: {
  name: string
  logoUrl: string | null
  className: string
  small?: boolean
}) {
  return (
    <Avatar className={className}>
      {logoUrl && <AvatarImage src={logoUrl} alt={name} className="object-cover" />}
      <AvatarFallback
        className={`bg-primary font-display font-semibold text-primary-foreground ${small ? 'text-xs' : 'text-2xl'}`}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}

export function Hero({ name, logoUrl, clubName, welcome, variant = 'centered' }: HeroProps) {
  if (variant === 'banner') {
    return (
      <motion.header
        {...enter}
        className="-mx-5 rounded-b-[calc(var(--radius)*2)] bg-primary px-5 pt-10 pb-8 text-primary-foreground"
      >
        <div className="flex items-center gap-4">
          <CafeLogo
            name={name}
            logoUrl={logoUrl}
            className="size-16 shadow-md ring-4 ring-primary-foreground/20"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-[0.14em] uppercase opacity-80">{clubName}</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-balance">{name}</h1>
          </div>
        </div>
        {welcome && <p className="mt-4 text-pretty opacity-90">{welcome}</p>}
      </motion.header>
    )
  }

  if (variant === 'minimal') {
    return (
      <motion.header {...enter} className="pt-10">
        <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">{clubName}</p>
        <h1 className="mt-2 font-display text-5xl leading-[1.05] font-semibold tracking-tight text-balance">
          {name}
        </h1>
        {welcome && <p className="mt-4 max-w-sm text-pretty text-muted-foreground">{welcome}</p>}
      </motion.header>
    )
  }

  return (
    <motion.header {...enter} className="flex flex-col items-center pt-8 text-center">
      <CafeLogo name={name} logoUrl={logoUrl} className="size-20 shadow-md ring-4 ring-card" />

      <Badge variant="secondary" className="mt-5 rounded-full px-3 py-1 tracking-[0.14em] uppercase">
        {clubName}
      </Badge>

      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">{name}</h1>

      {welcome && <p className="mt-3 max-w-xs text-pretty text-muted-foreground">{welcome}</p>}
    </motion.header>
  )
}
