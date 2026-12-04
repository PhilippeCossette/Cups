/**
 * The live preview: the café's REAL blocks inside a phone frame, painted with the
 * draft's colors and fonts. The theme variables are set on the screen element only, so
 * the dashboard around it keeps its plain shadcn look.
 */
import type { CSSProperties } from 'react'
import { BlockList, type BlockCafe } from '#/blocks/BlockList'
import { themeToCssVars } from '#/lib/cafe-config'
import type { BlockInstance, CafeTheme } from '#/server/db/schema'

type Props = {
  theme: CafeTheme
  layout: BlockInstance[]
  cafe: BlockCafe
  /** Sample stamps so the owner sees a card in use, not an empty one. */
  sampleProgress?: Record<string, number>
}

export function PhonePreview({ theme, layout, cafe, sampleProgress }: Props) {
  return (
    <figure className="mx-auto w-[300px]">
      <div className="relative rounded-[2.75rem] bg-zinc-900 p-2.5 shadow-2xl ring-1 ring-zinc-800">
        {/* The notch */}
        <div
          aria-hidden
          className="absolute top-2.5 left-1/2 z-10 h-6 w-28 -translate-x-1/2 rounded-b-2xl bg-zinc-900"
        />
        <div
          style={themeToCssVars(theme) as CSSProperties}
          className="h-[600px] overflow-y-auto overscroll-contain rounded-[2.25rem] bg-background font-sans text-foreground transition-colors duration-300 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <div className="px-5 pt-6 pb-10">
            <BlockList layout={layout} cafe={cafe} progress={sampleProgress} preview />
          </div>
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
