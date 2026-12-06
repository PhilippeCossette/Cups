/**
 * The member's account, opened from the top bar: who is logged in, since when they're a
 * member here, and "Me déconnecter". Styled like the login dialog (café brand on :root).
 */
import { LogOut } from 'lucide-react'
import { Avatar, AvatarFallback } from '#/components/ui/avatar'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '#/components/ui/dialog'
import { formatPhone } from '#/lib/auth-client'
import type { MyCard } from '#/server/member.functions'
import { memberInitial, memberSinceLabel } from '#/lib/member-format'

type Props = {
  open: boolean
  onClose: () => void
  card: Extract<MyCard, { loggedIn: true }>
  onLogout: () => Promise<void>
}

export function AccountSheet({ open, onClose, card, onLogout }: Props) {
  const since = memberSinceLabel(card.memberSince)

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-sm gap-6 bg-card p-6 text-card-foreground sm:max-w-sm">
        <DialogHeader className="items-center text-center">
          <Avatar className="mb-2 size-16">
            <AvatarFallback className="bg-primary font-display text-2xl font-semibold text-primary-foreground">
              {memberInitial(card.name, card.phone)}
            </AvatarFallback>
          </Avatar>
          <DialogTitle className="font-display text-xl">{card.name ?? 'Mon compte'}</DialogTitle>
          <DialogDescription className="tabular-nums">
            {formatPhone(card.phone)}
            {since && <> · {since}</>}
          </DialogDescription>
        </DialogHeader>
        <Button variant="outline" size="lg" onClick={onLogout}>
          <LogOut aria-hidden />
          Me déconnecter
        </Button>
      </DialogContent>
    </Dialog>
  )
}
