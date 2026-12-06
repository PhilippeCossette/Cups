/**
 * Step 6: the page. Blocks are grouped by the app tab they live in (Accueil, Ma carte,
 * Infos); drag to reorder them inside a tab (Motion's Reorder: no extra library),
 * pick each block's look, remove blocks, and add new ones from the library, sorted by
 * category. Every change shows in the phone preview, which animates the new order.
 */
import { GripVertical, LayoutTemplate, Lock, Plus, X, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import { useState } from 'react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group'
import {
  appTabs,
  BLOCK_CATEGORIES,
  BLOCK_TYPES,
  BLOCKS,
  newBlock,
  reorderTab,
  type BlockCategory,
  type BlockInstance,
  type BlockType,
} from '#/lib/blocks'
import { cn } from '#/lib/utils'
import { FEATURE_ICONS } from './FeaturesStep'
import { Section, StepHeader } from './ui'

const ICONS: Record<BlockType, LucideIcon> = { hero: LayoutTemplate, ...FEATURE_ICONS }

type Props = {
  layout: BlockInstance[]
  onChange: (layout: BlockInstance[]) => void
}

export function LayoutStep({ layout, onChange }: Props) {
  const [category, setCategory] = useState<BlockCategory | 'all'>('all')
  const onPage = new Set(layout.map((b) => b.type))
  const available = BLOCK_TYPES.filter(
    (type) => !onPage.has(type) && (category === 'all' || BLOCKS[type].category === category),
  )

  return (
    <div className="space-y-8">
      <StepHeader
        title="Ta page"
        description="Glisse les blocs pour les placer, choisis leur style, ajoute-en d’autres."
      />

      <Section
        title="Sur ta page"
        hint="Ton app range tes blocs dans ses onglets. Maintiens la poignée ⠿ et glisse pour changer l’ordre dans un onglet."
      >
        {/* One list per tab: a block can only move inside its own tab (its category
            decides the tab), so dragging never does something the app wouldn't show. */}
        <div className="space-y-5">
          {appTabs(layout).map((tab) => (
            <div key={tab.id} className="space-y-2">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Onglet « {tab.label} »
              </p>
              <Reorder.Group
                axis="y"
                values={tab.blocks}
                onReorder={(blocks) => onChange(reorderTab(layout, tab.id, blocks))}
                className="space-y-2"
              >
                <AnimatePresence initial={false}>
                  {tab.blocks.map((block) => (
                    <LayoutItem
                      key={block.id}
                      block={block}
                      onVariant={(variant) =>
                        onChange(layout.map((b) => (b.id === block.id ? { ...b, variant } : b)))
                      }
                      onRemove={() => onChange(layout.filter((b) => b.id !== block.id))}
                    />
                  ))}
                </AnimatePresence>
              </Reorder.Group>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Ajouter un bloc">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Catégories">
          {[{ id: 'all' as const, label: 'Tout' }, ...BLOCK_CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              aria-pressed={category === c.id}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                category === c.id
                  ? 'border-foreground bg-foreground text-background'
                  : 'text-muted-foreground hover:border-foreground/30 hover:text-foreground',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        <motion.div layout className="grid gap-2 sm:grid-cols-2">
          <AnimatePresence mode="popLayout" initial={false}>
            {available.map((type) => {
              const def = BLOCKS[type]
              const Icon = ICONS[type]
              return (
                <motion.button
                  key={type}
                  type="button"
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onChange([...layout, newBlock(type)])}
                  className="group flex items-start gap-3 rounded-xl border border-dashed bg-card p-3 text-left transition-colors outline-none hover:border-foreground/30 hover:bg-accent/40 focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      {def.label}
                      {def.variants.length > 1 && (
                        <Badge variant="secondary" className="font-normal">
                          {def.variants.length} styles
                        </Badge>
                      )}
                    </span>
                    <span className="block text-xs text-muted-foreground">{def.description}</span>
                  </span>
                  <Plus className="mt-1 size-4 text-muted-foreground group-hover:text-foreground" aria-hidden />
                </motion.button>
              )
            })}
          </AnimatePresence>
        </motion.div>
        {available.length === 0 && (
          <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">
            Tous les blocs de cette catégorie sont déjà sur ta page.
          </p>
        )}
      </Section>
    </div>
  )
}

function LayoutItem({
  block,
  onVariant,
  onRemove,
}: {
  block: BlockInstance
  onVariant: (variant: string) => void
  onRemove: () => void
}) {
  // The item only drags from its handle, so the style buttons stay clickable.
  const controls = useDragControls()
  const def = BLOCKS[block.type]
  const Icon = ICONS[block.type]

  return (
    <Reorder.Item
      value={block}
      dragListener={false}
      dragControls={controls}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -16, transition: { duration: 0.15 } }}
      whileDrag={{ scale: 1.02, boxShadow: '0 12px 30px -10px rgb(0 0 0 / 0.25)' }}
      className="relative flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3"
    >
      <button
        type="button"
        onPointerDown={(e) => controls.start(e)}
        aria-label={`Déplacer ${def.label}`}
        className="cursor-grab touch-none rounded-md p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{def.label}</p>
        <p className="text-xs text-muted-foreground">
          {BLOCK_CATEGORIES.find((c) => c.id === def.category)?.label}
        </p>
      </div>

      {def.variants.length > 1 && (
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          value={block.variant}
          onValueChange={(v) => v && onVariant(v)}
          aria-label={`Style de ${def.label}`}
          className="order-last w-full sm:order-none sm:w-auto"
        >
          {def.variants.map((v) => (
            <ToggleGroupItem key={v.id} value={v.id} title={v.description} className="px-3 text-xs">
              {v.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      )}

      {def.required ? (
        <span className="p-2 text-muted-foreground" title="Bloc obligatoire">
          <Lock className="size-4" aria-label="Bloc obligatoire" />
        </span>
      ) : (
        <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label={`Retirer ${def.label}`}>
          <X aria-hidden />
        </Button>
      )}
    </Reorder.Item>
  )
}
