/**
 * The café's home tab ("Accueil"): its header, a shortcut to the member's card, and its
 * news, in the café's order.
 * The frame (top bar, tab bar, login) comes from the /<slug> layout.
 */
import { createFileRoute } from '@tanstack/react-router'
import { CardShortcut } from '#/components/customer/CardShortcut'
import { TabPage } from '#/components/customer/TabPage'

export const Route = createFileRoute('/$slug/')({
  component: () => <TabPage id="accueil" afterHeader={<CardShortcut />} />,
})
