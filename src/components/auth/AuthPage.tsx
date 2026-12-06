/**
 * The frame shared by the owner/staff account pages (connexion, inscription, mot de
 * passe...): a slim top bar (logo, back to the home page) and a centered card.
 * Plain shadcn: these pages are never café-themed.
 */
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'
import { CupsLogo } from '#/components/site/CupsLogo'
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
    <div className="flex min-h-dvh flex-col bg-muted/40">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <CupsLogo />
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Retour à l’accueil
        </Link>
      </header>

      <main className="grid flex-1 place-items-center px-4 pb-16">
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
    </div>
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
