/**
 * "Ma carte": the member's card and stamps at this café. A café without a loyalty
 * program has no such tab: TabPage sends the visitor back to the café's home.
 */
import { createFileRoute } from '@tanstack/react-router'
import { MemberCard } from '#/components/customer/MemberCard'
import { TabPage } from '#/components/customer/TabPage'

export const Route = createFileRoute('/$slug/carte')({
  component: () => <TabPage id="carte" top={<MemberCard />} />,
})
