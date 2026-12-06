/**
 * One tab of the customer app: the café's blocks for that tab, in the café's order
 * (appTabs in src/lib/blocks.ts). A tab the café doesn't have (e.g. /carte for a café
 * without a loyalty program) goes back to the café's home instead of a blank page.
 *
 * `top`: what goes above the blocks (e.g. the member card on "Ma carte").
 */
import { Navigate } from '@tanstack/react-router'
import { motion } from 'motion/react'
import type { ReactNode } from 'react'
import { BlockList } from '#/blocks/BlockList'
import { appTabs, type AppTabId } from '#/lib/blocks'
import { useCustomerApp } from './CustomerApp'

export function TabPage({ id, top }: { id: AppTabId; top?: ReactNode }) {
  const { cafe, progress, rewardsAvailable, openLogin } = useCustomerApp()
  const tab = appTabs(cafe.layout).find((t) => t.id === id)
  if (!tab) return <Navigate to="/$slug" params={{ slug: cafe.slug }} search={true} replace />

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      className="space-y-10"
    >
      {/* Home starts with the café's own big header; the other tabs get a page title. */}
      {id !== 'accueil' && (
        <h1 className="pt-2 font-display text-3xl font-semibold tracking-tight">{tab.label}</h1>
      )}
      {top}
      <BlockList
        layout={tab.blocks}
        cafe={cafe}
        progress={progress}
        rewardsAvailable={rewardsAvailable}
        onLogin={openLogin}
      />
    </motion.div>
  )
}
