import Link from "next/link"
import Image from "next/image"

export function Footer() {
  return (
    <footer className="border-t border-neutral-200 bg-white text-neutral-800 [padding-bottom:max(2.5rem,env(safe-area-inset-bottom))]" role="contentinfo">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8 [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:gap-10 lg:grid-cols-5 lg:gap-12">
          {/* Brand */}
          <div className="min-w-0 lg:col-span-1">
            <Link href="/" className="inline-flex min-w-0 items-center">
              <div className="relative h-12 w-48 min-w-0 max-w-[55vw] shrink sm:h-16 sm:w-60 sm:max-w-none md:h-20 md:w-80">
                <Image
                  src="/logo.png"
                  alt="Aegis Solaire"
                  fill
                  className="object-contain object-left"
                  sizes="(max-width: 640px) 240px, 320px"
                />
              </div>
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-neutral-500">
              Financement, rentabilité et ombrières professionnelles. La plateforme de référence pour le solaire B2B et les obligations PEB en Wallonie.
            </p>
          </div>

          {/* Navigation */}
          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-foreground">
              Navigation
            </h2>
            <ul className="flex flex-col gap-2">
              <li>
                <Link
                  href="/#preuve"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Études de cas B2B
                </Link>
              </li>
              <li>
                <Link
                  href="/particuliers"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Espace Particuliers
                </Link>
              </li>
              <li>
                <Link
                  href="/devis-panneaux-solaires"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Devis comparatifs gratuits
                </Link>
              </li>
              <li>
                <Link
                  href="/#expert"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Notre expertise
                </Link>
              </li>
              <li>
                <Link
                  href="/#simulateur"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Simulateur ROI B2B
                </Link>
              </li>
              <li>
                <Link
                  href="/partenaires"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Devenir Partenaire
                </Link>
              </li>
              <li>
                <Link
                  href="/media-partners"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Media Partners
                </Link>
              </li>
            </ul>
          </div>

          {/* Ressources (Content Marketing / SEO) */}
          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-foreground">
              Ressources
            </h2>
            <ul className="flex flex-col gap-2">
              <li>
                <Link
                  href="/guides"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Guides photovoltaïques 2026
                </Link>
              </li>
              <li>
                <Link
                  href="/verifier-mon-devis"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Vérifier mon devis (24 h)
                </Link>
              </li>
              <li>
                <Link
                  href="/partenaires/annuaire"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Annuaire installateurs RESCert
                </Link>
              </li>
              <li>
                <Link
                  href="/webinaire"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Webinaires &amp; masterclass
                </Link>
              </li>
              <li>
                <Link
                  href="/faq-technique"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  FAQ technique (PEB, CV, financement)
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-foreground">
              Informations légales
            </h2>
            <ul className="flex flex-col gap-2">
              <li>
                <Link
                  href="/mentions-legales"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Mentions légales
                </Link>
              </li>
              <li>
                <Link
                  href="/politique-confidentialite"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Politique de confidentialité
                </Link>
              </li>
              <li>
                <Link
                  href="/politique-confidentialite#desinscription"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  Désinscription / Opposition
                </Link>
              </li>
              <li>
                <Link
                  href="/cgv"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  CGV
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div className="min-w-0">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-foreground">
              Contact
            </h2>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li className="break-all">contact@aegissolaire.com</li>
              <li>
                <a
                  href="https://www.linkedin.com/company/aegis-solaire"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                >
                  LinkedIn — Aegis Solaire
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-neutral-200 pt-6 sm:mt-12 sm:pt-8 text-center text-xs text-neutral-400 sm:text-sm flex flex-col gap-1">
          <p>
            &copy; {new Date().getFullYear()} Aegis Solaire — Tous droits réservés.
          </p>
          <p className="text-[11px] text-neutral-400 font-mono tabular-nums">
            Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
          </p>
        </div>
      </div>
    </footer>
  )
}
