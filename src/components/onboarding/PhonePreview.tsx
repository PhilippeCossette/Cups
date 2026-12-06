/**
 * The live preview: the café's REAL blocks inside a phone frame, painted with the
 * draft's colors and fonts, with the same bottom tabs as the customer app (Accueil /
 * Ma carte / Infos). The theme variables are set on the screen element only, so the
 * dashboard around it keeps its plain shadcn look.
 *
 * `focusTab`: the tab the wizard's current step is about (Fidélité → "Ma carte"), so
 * the owner sees what they're editing. They can still tap the other tabs.
 */
import { LayoutGroup } from 'motion/react'
import { useEffect, useId, useState, type CSSProperties } from 'react'
import { BlockList, type BlockCafe } from '#/blocks/BlockList'
import { TabBar } from '#/components/customer/TabBar'
import { appTabs, type AppTabId } from '#/lib/blocks'
import { themeToCssVars } from '#/lib/cafe-config'
import type { BlockInstance, CafeTheme } from '#/server/db/schema'

type Props = {
  theme: CafeTheme
  layout: BlockInstance[]
  cafe: BlockCafe
  /** Sample stamps so the owner sees a card in use, not an empty one. */
  sampleProgress?: Record<string, number>
  focusTab?: AppTabId
}

export function PhonePreview({ theme, layout, cafe, sampleProgress, focusTab = 'accueil' }: Props) {
  // Two previews can be on screen (desktop + mobile dialog): each tab bar animates alone.
  const group = useId()
  const [selected, setSelected] = useState<AppTabId>(focusTab)
  useEffect(() => setSelected(focusTab), [focusTab])

  const tabs = appTabs(layout)
  // The tab may disappear while editing (e.g. loyalty turned off): fall back to Accueil.
  const tab = tabs.find((t) => t.id === selected) ?? tabs[0]!

  return (
    <figure className="mx-auto w-75">
      <div className="relative rounded-[2.75rem] bg-zinc-900 p-2.5 shadow-2xl ring-1 ring-zinc-800">
        {/* The notch */}
        <div
          aria-hidden
          className="absolute top-2.5 left-1/2 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-zinc-900"
        />
        <div
          style={themeToCssVars(theme) as CSSProperties}
          className="relative h-150 overflow-hidden rounded-[2.25rem] bg-background font-sans text-foreground transition-colors duration-300"
        >
          <div className="h-full overflow-y-auto overscroll-contain scrollbar-none [&::-webkit-scrollbar]:hidden">
            <div className={tabs.length > 1 ? 'space-y-8 px-5 pt-8 pb-24' : 'space-y-8 px-5 pt-6 pb-10'}>
              {tab.id !== 'accueil' && (
                <h1 className="font-display text-3xl font-semibold tracking-tight">{tab.label}</h1>
              )}
              <BlockList
                layout={tab.blocks}
                cafe={cafe}
                progress={sampleProgress}
                preview
                className={tab.id === 'infos' ? 'space-y-4' : 'space-y-10'}
              />
            </div>
          </div>

          {tabs.length > 1 && (
            <LayoutGroup id={group}>
              <TabBar
                tabs={tabs}
                activeId={tab.id}
                onSelect={setSelected}
                className="absolute pb-1"
              />
            </LayoutGroup>
          )}
        </div>
      </div>
      <figcaption className="mt-4 flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-green-500 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-green-500" />
        </span>
        Aperçu en direct
      </figcaption>
    </figure>
  )
}
