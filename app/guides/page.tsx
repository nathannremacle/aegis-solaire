import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, BookOpen, Calculator, Clock, FileSearch, ShieldCheck } from "lucide-react"
import { Footer } from "@/components/footer"
import { PageStructuredData } from "@/components/StructuredData"
import { Button } from "@/components/ui/button"
import { getAllSeoGuides } from "@/lib/seo-guides-data"
import { PROVINCE_SEO_META } from "@/lib/rescert-directory"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

export const metadata: Metadata = {
  title: "Guides photovoltaïques Belgique 2026 : prix, CV, batterie & DPI 40 %",
  description:
    "Guides techniques indépendants pour particuliers et entreprises en Wallonie et à Bruxelles : prix €/kWc 2026, Certificats Verts (CWaPE / BRUGEL), batterie LFP, vérification de devis et DPI 40 %.",
  alternates: {
    canonical: `${baseUrl}/guides`,
  },
  openGraph: {
    type: "website",
    locale: "fr_BE",
    url: `${baseUrl}/guides`,
    siteName: "Aegis Solaire",
    title: "Guides photovoltaïques Belgique 2026 | Aegis Solaire",
    description:
      "Repères chiffrés et réglementaires belges pour réussir un projet photovoltaïque résidentiel ou B2B sans mauvaise surprise.",
    images: [
      {
        url: "/og/featured_01_comparer_1200x627.png",
        width: 1200,
        height: 627,
        alt: "Guides photovoltaïques Aegis Solaire — Wallonie et Bruxelles",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Guides photovoltaïques Belgique 2026 | Aegis Solaire",
    description:
      "Repères chiffrés et réglementaires belges pour réussir un projet photovoltaïque résidentiel ou B2B sans mauvaise surprise.",
    images: ["/og/featured_01_comparer_1200x627.png"],
  },
}

export default function GuidesIndexPage() {
  const guides = getAllSeoGuides()
  const provinces = Object.values(PROVINCE_SEO_META)

  const itemListNode = {
    "@type": "ItemList",
    "@id": `${baseUrl}/guides#list`,
    name: "Guides photovoltaïques Wallonie & Bruxelles — Aegis Solaire",
    numberOfItems: guides.length,
    itemListElement: guides.map((guide, index) => ({
      "@type": "ListItem",
      position: index + 1,
      url: `${baseUrl}/guides/${guide.slug}`,
      name: guide.title,
    })),
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-sans">
      <main className="flex-1">
        <PageStructuredData
          path="/guides"
          title="Guides photovoltaïques Wallonie & Bruxelles (2026)"
          description="Repères techniques, tarifaires et réglementaires belges pour particuliers et entreprises : prix €/kWc, Certificats Verts, batterie LFP, checklist devis et DPI 40 %."
          breadcrumbs={[
            { name: "Accueil", path: "/" },
            { name: "Guides", path: "/guides" },
          ]}
          extraNodes={[itemListNode]}
        />

        <section className="border-b border-border bg-card py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col gap-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 font-mono text-xs font-semibold text-accent w-fit">
              <BookOpen className="h-3.5 w-3.5" />
              <span>CENTRE TECHNIQUE · WALLONIE &amp; BRUXELLES</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground font-heading">
              Guides photovoltaïques Belgique <span className="font-mono tabular-nums">2026</span>
            </h1>

            <p className="text-sm sm:text-base text-muted-foreground max-w-3xl leading-relaxed">
              Repères chiffrés, règles CWaPE / BRUGEL, fiscalité B2B et points de contrôle techniques pour comparer vos devis sur une base objective avant signature.
            </p>
          </div>
        </section>

        <section className="border-b border-border py-14 md:py-20 bg-background">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {guides.map((guide) => (
                <article
                  key={guide.slug}
                  className="rounded-2xl border border-border bg-card p-6 flex flex-col justify-between gap-5 shadow-2xs hover:border-accent/40 transition-colors"
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="rounded-md border border-accent/20 bg-accent/10 px-2 py-0.5 font-semibold text-accent">
                        {guide.category}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                        <Clock className="h-3 w-3" />
                        {guide.readMinutes} min
                      </span>
                    </div>

                    <h2 className="text-lg font-bold tracking-tight text-foreground font-heading leading-snug">
                      <Link href={`/guides/${guide.slug}`} className="hover:text-accent transition-colors">
                        {guide.title}
                      </Link>
                    </h2>

                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {guide.summary}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between">
                    <Link
                      href={`/guides/${guide.slug}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
                    >
                      <span>Lire le guide</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            {/* Raccourcis outils & annuaire */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
              <Link
                href="/verifier-mon-devis"
                className="rounded-2xl border border-border bg-secondary/40 p-5 flex items-start gap-3 hover:border-accent/40 transition-colors"
              >
                <FileSearch className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold text-foreground">Vérifier mon devis (24 h)</span>
                  <span className="text-xs text-muted-foreground">
                    Contrôle écrit, gratuit et confidentiel avant acompte.
                  </span>
                </div>
              </Link>
              <Link
                href="/partenaires/outils/calculateur-dpi-b2b"
                className="rounded-2xl border border-border bg-secondary/40 p-5 flex items-start gap-3 hover:border-accent/40 transition-colors"
              >
                <Calculator className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold text-foreground">Calculateur DPI 40 % B2B</span>
                  <span className="text-xs text-muted-foreground">
                    Simulation ISoc et Note Financière CFO gratuite.
                  </span>
                </div>
              </Link>
              <Link
                href="/partenaires/annuaire"
                className="rounded-2xl border border-border bg-secondary/40 p-5 flex items-start gap-3 hover:border-accent/40 transition-colors"
              >
                <ShieldCheck className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-bold text-foreground">Annuaire officiel RESCert</span>
                  <span className="text-xs text-muted-foreground">
                    Explorez les installateurs agréés par province belge.
                  </span>
                </div>
              </Link>
            </div>

            {/* Hubs provinciaux */}
            <div className="rounded-2xl border border-border bg-card p-6 flex flex-col gap-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-foreground font-heading">
                  Installateurs RESCert &amp; GRD par province
                </h2>
                <Button asChild variant="outline" size="sm" className="rounded-xl text-xs w-fit">
                  <Link href="/faq-technique">FAQ technique B2B &rarr;</Link>
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                {provinces.map((prov) => (
                  <Link
                    key={prov.key}
                    href={`/partenaires/annuaire/province/${prov.key}`}
                    className="rounded-lg border border-border bg-secondary/50 hover:bg-secondary px-3 py-1.5 text-xs font-mono text-foreground transition-colors"
                  >
                    {prov.shortLabel} ({prov.grds.join("/")})
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  )
}
