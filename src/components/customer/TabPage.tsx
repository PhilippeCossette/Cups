/**
 * One tab of the customer app: the café's blocks for that tab, in the café's order
 * (appTabs in src/lib/blocks.ts). A tab the café doesn't have (e.g. /carte for a café
 * without a loyalty program) goes back to the café's home instead of a blank page.
 *
 *   top          → above the blocks (e.g. the member card on "Ma carte")
 *   afterHeader  → right after the café's header block, wherever the owner placed it
 *                  (e.g. the card shortcut on "Accueil")
 */
import { Navigate } from '@tanstack/react-router'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { BlockList } from '#/blocks/BlockList'
import { appTabs, type AppTabId } from '#/lib/blocks'
import { useCustomerApp } from './CustomerApp'

type Props = { id: AppTabId; top?: ReactNode; afterHeader?: ReactNode }

export function TabPage({ id, top, afterHeader }: Props) {
  const { cafe, progress, rewardsAvailable, openLogin } = useCustomerApp()
  const tab = appTabs(cafe.layout).find((t) => t.id === id)
  if (!tab) return <Navigate to="/$slug" params={{ slug: cafe.slug }} search={true} replace />

  const list = {
    cafe,
    progress,
    rewardsAvailable,
    onLogin: openLogin,
    // Infos reads as one list of facts: closer together than the other tabs.
    className: id === 'infos' ? 'space-y-4' : 'space-y-10',
  }
  const headerAt = tab.blocks.findIndex((b) => b.type === 'hero')
  const before = afterHeader && headerAt >= 0 ? tab.blocks.slice(0, headerAt + 1) : tab.blocks
  const after = afterHeader && headerAt >= 0 ? tab.blocks.slice(headerAt + 1) : []

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="space-y-8"
    >
      {/* Home starts with the café's own big header; the other tabs get a page title. */}
      {id !== 'accueil' && (
        <h1 className="pt-2 font-display text-3xl font-semibold tracking-tight">{tab.label}</h1>
      )}
      {top}
      <BlockList layout={before} {...list} />
      {afterHeader && headerAt >= 0 && afterHeader}
      {after.length > 0 && <BlockList layout={after} {...list} />}
    </motion.div>
  )
}
