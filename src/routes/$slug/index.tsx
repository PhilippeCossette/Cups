/**
 * The café's home tab ("Accueil"): its header and its news, in the café's order.
 * The frame (top bar, tab bar, login) comes from the /<slug> layout.
 */
import { createFileRoute } from '@tanstack/react-router'
import { TabPage } from '#/components/customer/TabPage'

export const Route = createFileRoute('/$slug/')({
  component: () => <TabPage id="accueil" />,
})
