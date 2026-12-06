/** The public site's footer: logo, the same sections as the header, account links. */
import { Link } from '@tanstack/react-router'
import { CupsLogo } from './CupsLogo'
import { SITE_SECTIONS } from './SiteHeader'

export function SiteFooter() {
  return (
    <footer className="border-t bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-3">
          <CupsLogo />
          <p className="max-w-xs text-sm text-muted-foreground">
            L’app de fidélité des cafés indépendants. Fait au Québec.
          </p>
        </div>

        <nav aria-label="Le produit">
          <p className="mb-3 text-sm font-medium">Le produit</p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {SITE_SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`/#${s.id}`} className="hover:text-foreground">
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Mon compte">
          <p className="mb-3 text-sm font-medium">Mon compte</p>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li>
              <Link to="/inscription" className="hover:text-foreground">
                Devenir partenaire
              </Link>
            </li>
            <li>
              <Link to="/connexion" className="hover:text-foreground">
                Se connecter
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground sm:px-6">
          © {new Date().getFullYear()} Cups. Tous droits réservés.
        </p>
      </div>
    </footer>
  )
}
