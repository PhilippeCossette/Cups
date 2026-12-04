/**
 * Hero block: the café's logo, club name, name and welcome text.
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

export function Hero({ name, logoUrl, clubName, welcome }: HeroProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      className="flex flex-col items-center pt-8 text-center"
    >
      <Avatar className="size-20 shadow-md ring-4 ring-card">
        {logoUrl && <AvatarImage src={logoUrl} alt={name} className="object-cover" />}
        <AvatarFallback className="bg-primary font-display text-2xl font-semibold text-primary-foreground">
          {initials(name)}
        </AvatarFallback>
      </Avatar>

      <Badge
        variant="secondary"
        className="mt-5 rounded-full px-3 py-1 tracking-[0.14em] uppercase"
      >
        {clubName}
      </Badge>

      <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight text-balance">
        {name}
      </h1>

      {welcome && <p className="mt-3 max-w-xs text-pretty text-muted-foreground">{welcome}</p>}
    </motion.header>
  )
}
