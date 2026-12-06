/**
 * Renders a café page from its layout: each block, in the café's order, with the
 * café's chosen look (variant). Used by the customer app AND the owner's live preview,
 * so what the owner sees while setting up is exactly what customers get.
 */
import { motion } from 'motion/react'
import type { BlockInstance, CafeCopy, CafeInfo } from '#/server/db/schema'
import type { PublicProgram } from '#/server/cafe'
import { Hero } from './Hero'
import { AboutBlock, ContactBlock, HoursBlock, SocialBlock } from './InfoBlocks'
import { News } from './News'
import { PunchCard } from './PunchCard'

/** The café data blocks need (a subset of PublicCafe, so the preview can build it too). */
export type BlockCafe = {
  name: string
  logoUrl: string | null
  stampUrl: string | null
  copy: CafeCopy
  info: CafeInfo
  programs: PublicProgram[]
}

type Props = {
  layout: BlockInstance[]
  cafe: BlockCafe
  progress?: Record<string, number>
  rewardsAvailable?: Record<string, number>
  onLogin?: () => void
  /** Owner preview: empty blocks show a hint instead of disappearing, and reordering animates. */
  preview?: boolean
  /** Spacing between blocks (default: roomy). The Infos tab lists them closer together. */
  className?: string
}

export function BlockList({ layout, cafe, progress, rewardsAvailable, onLogin, preview, className }: Props) {
  return (
    <div className={className ?? 'space-y-10'}>
      {layout.map((block) => (
        // `layout` makes blocks glide to their new place when the owner reorders them.
        // `empty:hidden`: a block with nothing to show leaves no gap.
        <motion.div key={block.id} layout={preview ? 'position' : false} className="empty:hidden">
          <Block
            block={block}
            cafe={cafe}
            progress={progress}
            rewardsAvailable={rewardsAvailable}
            onLogin={onLogin}
            preview={preview}
          />
        </motion.div>
      ))}
    </div>
  )
}

function Block({
  block,
  cafe,
  progress,
  rewardsAvailable,
  onLogin,
  preview,
}: Omit<Props, 'layout' | 'className'> & { block: BlockInstance }) {
  switch (block.type) {
    case 'hero':
      return (
        <Hero
          variant={block.variant}
          name={cafe.name}
          logoUrl={cafe.logoUrl}
          clubName={cafe.copy.clubName}
          welcome={cafe.copy.welcome}
        />
      )
    case 'punchcard':
      return (
        <PunchCard
          variant={block.variant}
          programs={cafe.programs}
          pointsWord={cafe.copy.pointsWord}
          stampUrl={cafe.stampUrl}
          progress={progress}
          rewardsAvailable={rewardsAvailable}
          onLogin={onLogin}
        />
      )
    case 'news':
      // News posts arrive with the dashboard: empty state until then.
      return <News posts={[]} />
    case 'hours':
      return <HoursBlock info={cafe.info} preview={preview} />
    case 'contact':
      return <ContactBlock info={cafe.info} preview={preview} />
    case 'social':
      return <SocialBlock info={cafe.info} preview={preview} />
    case 'about':
      return <AboutBlock info={cafe.info} preview={preview} />
  }
}
