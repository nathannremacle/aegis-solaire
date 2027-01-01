import fs from "node:fs"
import path from "node:path"
import Link from "next/link"
import { Footer } from "@/components/footer"
import { PageStructuredData, type FaqItem } from "@/components/StructuredData"
import {
  InstallerDirectory,
  type RescertInstaller,
} from "@/components/partners/installer-directory"
import { PROVINCE_SEO_META } from "@/lib/rescert-directory"
import { ShieldCheck, Award, Users2, MapPin, ArrowRight } from "lucide-react"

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

function buildDirectoryFaq(count: number): FaqItem[] {
  return [
    {
      question: "Comment vérifier si un installateur de panneaux photovoltaïques est agréé RESCert en Belgique ?",
      answer:
        "Chaque entreprise listée dans notre annuaire est issue du registre public RESCert (Catégorie Systèmes Solaires Photovoltaïques) avec numéro BCE vérifiable. Contrôlez toujours que la certification est active à la date du devis ainsi que la conformité Synergrid C10/11 de l'onduleur et la réception RGIE incluse.",
    },
    {
      question: "Quelle est la différence entre RESCert (Wallonie & Bruxelles) et erkende zonnepanelen installateurs ?",
      answer:
        "En Belgique, RESCert est le régime officiel de certification des installateurs d'énergies renouvelables reconnu par les Régions (Wallonie, Bruxelles et Flandre — où il correspond aux installateurs agréés « erkende zonnepanelen installateurs »).",
    },
    {
      question: "Comment comparer plusieurs installateurs photovoltaïques agréés sans démarchage abusif ?",
      answer:
        `Sur Aegis Solaire, vous décrivez une seule fois votre projet pour être mis en relation avec un nombre strictement limité d'entreprises agréées parmi les ${count} installateurs référencés : jusqu'à 3 en résidentiel et jusqu'à 2 en professionnel / B2B. Vous pouvez aussi faire relire gratuitement un devis reçu sous 24 h ouvrées sur /verifier-mon-devis.`,
    },
    {
      question: "Quelles provinces et quels gestionnaires de réseau (GRD) sont couverts ?",
      answer:
        "L'annuaire couvre l'ensemble de la Wallonie et de Bruxelles : Liège (RESA, ORES), Hainaut (ORES, AIESH, AIEG), Namur (ORES, AIEG, AIESH), Brabant wallon (ORES, REW à Wavre), Bruxelles-Capitale (Sibelga) et Luxembourg (ORES).",
    },
  ]
}

export function generateMetadata() {
  const count = getInstallersData().length
  return {
    title: {
      absolute: `Liste installateurs panneaux solaires agréés RESCert Belgique (${count}) | Aegis Solaire`,
    },
    description: `Liste vérifiée des ${count} installateurs photovoltaïques agréés RESCert en Belgique (Wallonie & Bruxelles) : Liège, Hainaut, Namur, Brabant wallon, Bruxelles, Luxembourg. Comparez jusqu'à 3 devis (2 en B2B).`,
    keywords: [
      "liste installateur agréé panneaux photovoltaïques belgique",
      "installateur photovoltaïque agréé wallonie",
      "meilleur installateur panneaux photovoltaïques belgique",
      "installateurs de panneaux photovoltaïques en brabant wallon",
      "panneaux photovoltaiques entreprise agréée",
      "rescert zonnepanelen",
      "erkende zonnepanelen installateurs",
    ],
    alternates: {
      canonical: `${baseUrl}/partenaires/annuaire`,
    },
    openGraph: {
      title: `Liste des ${count} installateurs agréés RESCert en Belgique | Aegis Solaire`,
      description: `Consultez les ${count} entreprises photovoltaïques certifiées RESCert en Wallonie et à Bruxelles par province et GRD. Comparez jusqu'à 3 devis résidentiels (2 en B2B) sans démarchage abusif.`,
      url: `${baseUrl}/partenaires/annuaire`,
      siteName: "Aegis Solaire",
      locale: "fr_BE",
      type: "website",
      images: [{ url: "/og/featured_01_comparer_1200x627.png", width: 1200, height: 627, alt: "Liste des installateurs solaires agréés RESCert Belgique — Aegis Solaire" }],
    },
    twitter: {
      card: "summary_large_image",
      title: `Liste des ${count} installateurs agréés RESCert Belgique | Aegis Solaire`,
      description: `Annuaire vérifié des ${count} installateurs photovoltaïques certifiés RESCert en Wallonie et à Bruxelles.`,
      images: ["/og/featured_01_comparer_1200x627.png"],
    },
  }
}

export default function AnnuairePartenairesPage() {
  const installers = getInstallersData()
  const provinces = Object.values(PROVINCE_SEO_META)
  const provinceCounts = installers.reduce<Record<string, number>>((acc, inst) => {
    const key = inst.provinceKey || ""
    if (key) acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  const faq = buildDirectoryFaq(installers.length)

  const itemListNode = {
    "@type": "ItemList",
    "@id": `${baseUrl}/partenaires/annuaire#list`,
    name: "Liste des installateurs photovoltaïques agréés RESCert en Belgique (Wallonie & Bruxelles)",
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
          title="Liste des installateurs panneaux solaires agréés RESCert en Belgique"
          description={`Répertoire des ${installers.length} entreprises photovoltaïques agréées RESCert en Belgique (Wallonie et Bruxelles).`}
          breadcrumbs={[
            { name: "Accueil", path: "/" },
            { name: "Partenaires", path: "/partenaires" },
            { name: "Annuaire RESCert", path: "/partenaires/annuaire" },
          ]}
          faq={faq}
          extraNodes={[itemListNode]}
        />

        {/* ─── Hero Section de l'Annuaire RESCert ─── */}
        <section className="border-b border-border py-14 md:py-20 bg-background [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
          <div className="mx-auto max-w-6xl min-w-0 px-4 sm:px-6 lg:px-8">
            <div className="max-w-3xl flex flex-col gap-3">
              <div className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 font-mono text-xs font-semibold text-accent border border-accent/20 w-fit">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>REGISTRE OFFICIEL CERTIFIÉ · BELGIQUE (WALLONIE &amp; BRUXELLES)</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-foreground font-heading">
                Liste des installateurs photovoltaïques agréés RESCert en Belgique
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed font-sans">
                Consultez les{" "}
                <span className="font-mono tabular-nums font-semibold text-foreground">{installers.length}</span>{" "}
                entreprises agréées RESCert Photovoltaïque actives en Wallonie et à Bruxelles (<em>erkende zonnepanelen installateurs</em>). Comparez jusqu&apos;à{" "}
                <span className="font-mono tabular-nums font-semibold text-foreground">3</span> devis en résidentiel ou{" "}
                <span className="font-mono tabular-nums font-semibold text-foreground">2</span> en professionnel / B2B sur un même cahier des charges technique.
              </p>

              {/* Badges de Réassurance */}
              <div className="mt-4 flex flex-wrap items-center gap-3 text-xs font-mono text-muted-foreground">
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <Award className="h-3.5 w-3.5 text-accent" />
                  <span className="tabular-nums">{installers.length} Entreprises Agréées</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <Users2 className="h-3.5 w-3.5 text-accent" />
                  <span>100 % Vérifiés BCE &amp; RESCert</span>
                </span>
                <span className="flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5 border border-border">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent" />
                  <span>Zéro Poseur Non-Qualifié</span>
                </span>
              </div>

              {/* Actions rapides */}
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href="/devis-panneaux-solaires"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs sm:text-sm font-semibold text-primary-foreground hover:opacity-95 transition-opacity"
                >
                  <span>Comparer des installateurs RESCert</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/verifier-mon-devis"
                  className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-semibold text-foreground hover:border-accent/40 transition-colors"
                >
                  <span>Vérifier un devis gratuitement (24 h)</span>
                </Link>
              </div>
            </div>

            {/* Cartes des 6 hubs provinciaux avec compteurs réels */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {provinces.map((prov) => (
                <Link
                  key={prov.key}
                  href={`/partenaires/annuaire/province/${prov.key}`}
                  className="group rounded-2xl border border-border bg-card p-4 hover:border-accent/40 transition-colors flex flex-col gap-1.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground group-hover:text-accent transition-colors">
                      <MapPin className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span>{prov.shortLabel}</span>
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-accent bg-accent/10 px-2 py-0.5 rounded-md border border-accent/20">
                      {provinceCounts[prov.key] ?? 0} agréés
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-snug">
                    {prov.mainCities.slice(0, 4).join(", ")} · GRD {prov.grds.join("/")}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ─── Contenu Interactif : Moteur de Recherche & Fiches ─── */}
        <section className="py-12 md:py-16 border-b border-border bg-background [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
          <div className="mx-auto max-w-6xl min-w-0 px-4 sm:px-6 lg:px-8">
            <InstallerDirectory initialInstallers={installers} />
          </div>
        </section>

        {/* ─── FAQ structurée (cible AI Overviews & requêtes FR/NL) ─── */}
        <section className="py-12 md:py-16 border-b border-border bg-secondary/20 [padding-left:max(1rem,env(safe-area-inset-left))] [padding-right:max(1rem,env(safe-area-inset-right))]">
          <div className="mx-auto max-w-6xl min-w-0 px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
            <h2 className="text-2xl font-bold tracking-tight text-foreground font-heading">
              Questions fréquentes sur les installateurs agréés RESCert en Belgique
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {faq.map((item) => (
                <article
                  key={item.question}
                  className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2 shadow-2xs"
                >
                  <h3 className="text-sm font-bold text-foreground font-heading leading-snug">
                    {item.question}
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    {item.answer}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
