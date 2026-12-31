import fs from "node:fs"
import path from "node:path"
import Link from "next/link"
import { Footer } from "@/components/footer"
import { PageStructuredData } from "@/components/StructuredData"
import {
  InstallerDirectory,
  type RescertInstaller,
} from "@/components/partners/installer-directory"
import { PROVINCE_SEO_META } from "@/lib/rescert-directory"
import { ShieldCheck, Award, Users2 } from "lucide-react"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

function getInstallersData(): RescertInstaller[] {
  try {
    const filePath = path.resolve(process.cwd(), "lib/data/rescert-wallonie-installateurs.json")
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf-8")
      return JSON.parse(raw)
    }
  } catch (err) {
    console.error("Erreur lecture annuaire rescert:", err)
  }
  return []
}

export function generateMetadata() {
  const count = getInstallersData().length
  return {
    title: "Annuaire Officiel des Installateurs RESCert Photovoltaïque Wallonie & Bruxelles | Aegis Solaire",
    description: `Consultez les ${count} installateurs photovoltaïques certifiés RESCert en Wallonie et à Bruxelles (Liège, Namur, Hainaut, Brabant wallon, Bruxelles, Luxembourg). Revendiquez votre fiche entreprise et accédez aux chantiers solaires qualifiés.`,
    alternates: {
      canonical: `${baseUrl}/partenaires/annuaire`,
    },
    openGraph: {
      title: "Annuaire Officiel des Installateurs RESCert Photovoltaïque Wallonie & Bruxelles | Aegis Solaire",
      description: `Consultez les ${count} installateurs photovoltaïques certifiés RESCert en Wallonie et à Bruxelles. Revendiquez votre fiche entreprise et accédez aux opportunités de chantiers qualifiés.`,
      url: `${baseUrl}/partenaires/annuaire`,
      siteName: "Aegis Solaire",
      locale: "fr_BE",
      type: "website",
      images: [{ url: "/og/featured_01_comparer_1200x627.png", width: 1200, height: 627, alt: "Aegis Solaire" }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Annuaire Officiel des Installateurs RESCert Photovoltaïque Wallonie & Bruxelles",
      description: `Consultez les ${count} installateurs photovoltaïques certifiés RESCert en Wallonie et à Bruxelles.`,
    },
  }
}

export default function AnnuairePartenairesPage() {
  const installers = getInstallersData()
  const provinces = Object.values(PROVINCE_SEO_META)

  const itemListNode = {
    "@type": "ItemList",
    "@id": `${baseUrl}/partenaires/annuaire#list`,
    name: "Annuaire des Installateurs Photovoltaïques Certifiés RESCert en Wallonie & Bruxelles",
    description: "Répertoire des professionnels de l'énergie solaire agréés RESCert en Wallonie et à Bruxelles.",
    numberOfItems: installers.length,
    itemListElement: installers.slice(0, 30).map((inst, index) => ({
      "@type": "ListItem",
      position: index + 1,
      item: {
        "@type": "LocalBusiness",
        name: inst.companyName,
        address: {
          "@type": "PostalAddress",
          addressLocality: inst.city,
          postalCode: inst.postalCode,
          addressRegion: inst.provinceLabel,
          addressCountry: "BE",
        },
      },
    })),
  }

  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden font-sans bg-background text-foreground selection:bg-accent/15 selection:text-foreground">
      <main className="min-w-0 flex-1">
        <PageStructuredData
          path="/partenaires/annuaire"
          title="Annuaire des installateurs solaires agréés RESCert en Wallonie & Bruxelles"
          description={`Répertoire des ${installers.length} entreprises photovoltaïques certifiées RESCert en Wallonie et à Bruxelles.`}
          breadcrumbs={[
            { name: "Accueil", path: "/" },
            { name: "Partenaires", path: "/partenaires" },
            { name: "Annuaire RESCert", path: "/partenaires/annuaire" },
          ]}
          extraNodes={[itemListNode]}
        />

        {/* ─── Hero Section de l'Annuaire RESCert ─── */}
        <section className="border-b border-border py-14 md:py-20 bg-background [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
          <div className="mx-auto max-w-6xl min-w-0 px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl flex flex-col gap-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 font-mono text-xs font-semibold text-accent border border-accent/20 w-fit">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>REGISTRE OFFICIEL CERTIFIÉ · WALLONIE &amp; BRUXELLES</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground font-heading">
                Annuaire des installateurs solaires agréés RESCert en Wallonie &amp; Bruxelles
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed font-sans">
                Aegis Solaire collabore exclusivement avec les professionnels qualifiés du photovoltaïque. Retrouvez les{" "}
                <span className="font-mono tabular-nums font-semibold text-foreground">{installers.length}</span>{" "}
                entreprises certifiées de Wallonie et de Bruxelles sélectionnées pour leur rigueur technique et leur conformité réglementaire.
              </p>

              {/* Badges de Réassurance */}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-mono text-muted-foreground">
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <Award className="h-3.5 w-3.5 text-accent" />
                  <span className="tabular-nums">{installers.length} Entreprises Agréées</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <Users2 className="h-3.5 w-3.5 text-accent" />
                  <span>100% Vérifiés BCE &amp; RESCert</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                  <span>Zéro Poseur Non-Qualifié</span>
                </span>
              </div>

              {/* Navigation directe vers les 6 hubs provinciaux */}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {provinces.map((prov) => (
                  <Link
                    key={prov.key}
                    href={`/partenaires/annuaire/province/${prov.key}`}
                    className="rounded-lg border border-border bg-card hover:border-accent/40 px-3 py-1.5 text-xs font-mono font-medium text-foreground transition-colors"
                  >
                    {prov.shortLabel}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ─── Contenu Interactif : Moteur de Recherche & Fiches ─── */}
        <section className="py-12 md:py-16 bg-background [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
          <div className="mx-auto max-w-6xl min-w-0 px-4 sm:px-6 lg:px-8">
            <InstallerDirectory initialInstallers={installers} />
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
