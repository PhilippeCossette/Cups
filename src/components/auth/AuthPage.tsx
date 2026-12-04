/**
 * The frame shared by the owner/staff account pages (connexion, inscription, mot de
 * passe...): a centered card. Plain shadcn: these pages are never café-themed.
 */
import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '#/components/ui/card'

type Props = {
  title: string
  description?: ReactNode
  children: ReactNode
  /** Links under the card content ("Déjà un compte?"...). */
  footer?: ReactNode
}

export function AuthPage({ title, description, children, footer }: Props) {
  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
        {footer && (
          <CardFooter className="flex-col items-stretch gap-2 text-center text-sm text-muted-foreground">
            {footer}
          </CardFooter>
        )}
      </Card>
    </main>
  )
}

/** A form error, announced to screen readers. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}
