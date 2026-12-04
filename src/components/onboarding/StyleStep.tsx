/**
 * Step 5: the café's look. Ready-made palettes (or two custom colors, with readable text
 * colors computed automatically), a font pair, and a corner style.
 */
import { AlertTriangle, Check } from 'lucide-react'
import { motion } from 'motion/react'
import { useId } from 'react'
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group'
import { fontStack } from '#/lib/cafe-config'
import { contrastRatio, FONT_PAIRS, PALETTES, RADIUS_OPTIONS, themeFromColors } from '#/lib/palettes'
import { cn } from '#/lib/utils'
import type { CafeTheme } from '#/server/db/schema'
import { Section, StepHeader } from './ui'

type Props = {
  theme: CafeTheme
  onChange: (theme: CafeTheme) => void
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export function StyleStep({ theme, onChange }: Props) {
  const activePalette = PALETTES.find(
    (p) => same(p.colors.primary, theme.primary) && same(p.colors.background, theme.background),
  )
  const activeFonts = FONT_PAIRS.find((f) => f.heading === theme.fontHeading && f.body === theme.fontBody)
  const activeRadius = RADIUS_OPTIONS.find((r) => r.value === theme.radius)
  const lowContrast = contrastRatio(theme.primary, theme.background) < 2.5

  return (
    <div className="space-y-8">
      <StepHeader title="Ton style" description="Les couleurs et les polices de ton café. Regarde l’aperçu changer." />

      <Section title="Couleurs">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PALETTES.map((palette) => {
            const selected = palette === activePalette
            return (
              <motion.button
                key={palette.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => onChange({ ...theme, ...palette.colors })}
                aria-pressed={selected}
                className={cn(
                  'group relative overflow-hidden rounded-xl border text-left transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  selected ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/30',
                )}
              >
                {/* A mini app: background, a card, a button in the main color. */}
                <div className="space-y-1.5 p-3" style={{ background: palette.colors.background }}>
                  <div className="h-2 w-10 rounded-full" style={{ background: palette.colors.foreground, opacity: 0.8 }} />
                  <div className="rounded-md p-2" style={{ background: palette.colors.card }}>
                    <div className="flex gap-1">
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className="size-2.5 rounded-full"
                          style={{ background: i < 2 ? palette.colors.primary : `${palette.colors.primary}33` }}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="h-3 rounded-full" style={{ background: palette.colors.primary }} />
                </div>
                <div className="flex items-center justify-between bg-card px-3 py-2 text-xs font-medium">
                  {palette.label}
                  {selected && <Check className="size-3.5" aria-hidden />}
                </div>
              </motion.button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/40 p-4">
          <span className="text-sm font-medium">Ou tes couleurs :</span>
          <ColorField
            label="Principale"
            value={theme.primary}
            onChange={(primary) => onChange({ ...theme, ...themeFromColors(primary, theme.background) })}
          />
          <ColorField
            label="Fond"
            value={theme.background}
            onChange={(background) => onChange({ ...theme, ...themeFromColors(theme.primary, background) })}
          />
        </div>
        {lowContrast && (
          <p className="flex items-center gap-2 text-sm text-amber-700">
            <AlertTriangle className="size-4" aria-hidden />
            Ta couleur principale ressort peu sur le fond : choisis-en une plus foncée ou plus claire.
          </p>
        )}
      </Section>

      <Section title="Polices">
        <div className="grid gap-2 sm:grid-cols-2">
          {FONT_PAIRS.map((pair) => {
            const selected = pair === activeFonts
            return (
              <motion.button
                key={pair.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => onChange({ ...theme, fontHeading: pair.heading, fontBody: pair.body })}
                aria-pressed={selected}
                className={cn(
                  'flex items-center gap-4 rounded-xl border bg-card px-4 py-3 text-left transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  selected ? 'border-primary ring-1 ring-primary' : 'hover:border-foreground/30',
                )}
              >
                <span className="w-12 text-3xl leading-none" style={{ fontFamily: fontStack(pair.heading) }}>
                  Aa
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{pair.label}</span>
                  <span className="block truncate text-xs text-muted-foreground" style={{ fontFamily: fontStack(pair.body) }}>
                    {pair.heading} · {pair.body}
                  </span>
                </span>
                {selected && <Check className="size-4 shrink-0" aria-hidden />}
              </motion.button>
            )
          })}
        </div>
      </Section>

      <Section title="Coins">
        <ToggleGroup
          type="single"
          variant="outline"
          value={activeRadius?.id ?? ''}
          onValueChange={(id) => {
            const option = RADIUS_OPTIONS.find((r) => r.id === id)
            if (option) onChange({ ...theme, radius: option.value })
          }}
          aria-label="Style des coins"
        >
          {RADIUS_OPTIONS.map((option) => (
            <ToggleGroupItem key={option.id} value={option.id} className="gap-2 px-4">
              <span
                aria-hidden
                className="size-4 border-2 border-current"
                style={{ borderRadius: `calc(${option.value} * 0.6)` }}
              />
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Section>
    </div>
  )
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  const id = useId()
  // <input type="color"> only understands #rrggbb.
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-2 text-sm">
      <span className="relative size-8 overflow-hidden rounded-full border shadow-xs" style={{ background: hex }}>
        <input
          id={id}
          type="color"
          value={hex}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </span>
      {label}
    </label>
  )
}
