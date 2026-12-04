import { motion } from 'motion/react'
import type { HeroProps } from '../registry'

/** "Sacré Cœur Café" → "SC". Used when a café has no logo yet. */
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
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={name}
          className="size-20 rounded-full object-cover shadow-md ring-4 ring-card"
        />
      ) : (
        <div
          aria-hidden
          className="grid size-20 place-items-center rounded-full bg-primary font-(family-name:--font-heading) text-2xl font-semibold text-primary-foreground shadow-md ring-4 ring-card"
        >
          {initials(name)}
        </div>
      )}

      <span className="mt-5 rounded-full bg-secondary px-3 py-1 text-xs font-medium tracking-[0.14em] text-secondary-foreground uppercase">
        {clubName}
      </span>

      <h1 className="mt-3 font-(family-name:--font-heading) text-4xl font-semibold tracking-tight text-balance">
        {name}
      </h1>

      {welcome && <p className="mt-3 max-w-xs text-pretty text-muted-foreground">{welcome}</p>}
    </motion.header>
  )
}
