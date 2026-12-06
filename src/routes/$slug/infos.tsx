/**
 * "Infos": the café's hours, address, social links and "à propos", in the café's order.
 */
import { createFileRoute } from '@tanstack/react-router'
import { TabPage } from '#/components/customer/TabPage'

export const Route = createFileRoute('/$slug/infos')({
  component: () => <TabPage id="infos" />,
})
