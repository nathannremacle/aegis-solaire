import type { Metadata } from "next"
import { Hero } from "@/components/hero"
import { Testimonials } from "@/components/testimonials"
import { ROISimulator } from "@/components/roi-simulator"
import { Expert } from "@/components/expert"
import { Benefits } from "@/components/benefits"
import { WebinairePromo } from "@/components/webinaire-promo"
import { FaqHomeTeaser } from "@/components/faq-home-teaser"
import { Footer } from "@/components/footer"
import { MobileStickyCta } from "@/components/mobile-sticky-cta"
import { PageStructuredData } from "@/components/StructuredData"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

export const metadata: Metadata = {
  title: {
    absolute: "Panneaux solaires B2B & devis RESCERT — Wallonie & Bruxelles | Aegis Solaire",
  },
  description:
    "Panneaux solaires B2B et résidentiels en Wallonie & Bruxelles : simulez votre ROI (DPI 40 %, Easy'Green, Corporate PPA, Certificats Verts CWaPE/BRUGEL), comparez jusqu'à 2 offres B2B ou 3 offres résidentielles RESCERT et vérifiez votre devis en 24 h.",
  keywords: [
    "panneaux solaires b2b",
    "panneaux solaires b2b belgique",
    "panneaux solaires entreprise wallonie",
    "comparateur devis solaire RESCERT",
    "vérifier devis solaire Belgique",
    "DPI 40 % photovoltaïque",
    "Certificats Verts CWaPE",
  ],
  alternates: { canonical: baseUrl },
  openGraph: {
    type: "website",
    locale: "fr_BE",
    url: baseUrl,
    siteName: "Aegis Solaire",
    title: "Panneaux solaires B2B & devis RESCERT — Wallonie & Bruxelles | Aegis Solaire",
    description:
      "Simulez la rentabilité de vos panneaux solaires B2B en Wallonie & Bruxelles (DPI 40 %, PEB, PACE 2030, Certificats Verts) ou comparez des installateurs agréés RESCERT.",
    images: [
      {
        url: "/og/featured_01_comparer_1200x627.png",
        width: 1200,
        height: 627,
        alt: "Panneaux solaires B2B et résidentiels en Wallonie et à Bruxelles — Aegis Solaire",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Panneaux solaires B2B & devis RESCERT — Wallonie & Bruxelles | Aegis Solaire",
    description:
      "Simulez votre ROI photovoltaïque B2B (DPI 40 %, PPA, Certificats Verts) et comparez des installateurs certifiés RESCERT en Wallonie et à Bruxelles.",
    images: ["/og/featured_01_comparer_1200x627.png"],
  },
}

export default function Home() {
  return (
    <div className="flex min-h-screen min-w-0 flex-col overflow-x-hidden">
      <PageStructuredData
        path="/"
        title="Panneaux solaires B2B & devis RESCERT — Wallonie & Bruxelles | Aegis Solaire"
        description="Panneaux solaires B2B et résidentiels en Wallonie et à Bruxelles : simulez votre ROI (DPI 40 %, Easy'Green, Corporate PPA, Certificats Verts CWaPE/BRUGEL), comparez jusqu'à 2 offres B2B ou 3 offres résidentielles RESCERT et vérifiez votre devis en 24 h."
        softwareApp={{
          name: "Simulateur ROI photovoltaïque Aegis Solaire",
          description:
            "Estimation gratuite de production, autoconsommation, économies annuelles et temps de retour pour toitures et parkings en Wallonie et à Bruxelles.",
          path: "/",
          applicationCategory: "FinanceApplication",
        }}
        service={{
          name: "Comparateur & audit indépendant de devis solaires RESCERT",
          description:
            "Mise en relation avec jusqu'à 3 installateurs agréés RESCERT sur un cahier des charges identique et vérification gratuite de devis sous 24 h ouvrées.",
          serviceType: "Comparateur et audit technique photovoltaïque",
          path: "/devis-panneaux-solaires",
          isFree: true,
        }}
      />
      <main id="main-content" className="min-w-0 flex-1 [padding-bottom:env(safe-area-inset-bottom)]" role="main">
        {/* 1. Proposition de valeur institutionnelle */}
        <Hero />

        {/* 2. Preuve sociale immédiate (Liège 2 000 m², Brabant wallon 3 000 m², Hainaut 5 000 m²) */}
        <Testimonials />

        {/* 3. Cœur de conversion : Simulateur ROI B2B placé haut dans le parcours */}
        <ROISimulator />

        {/* 4. Cadre réglementaire wallon (PACE 2030, PEB 2026, Easy'Green, Déduction 40%) */}
        <Expert />

        {/* 5. Avantages économiques (PPA, Tiers-investissement, RSE) */}
        <Benefits />

        {/* 6. Filet de conversion secondaire (Lead nurturing) */}
        <WebinairePromo />

        {/* 7. FAQ */}
        <FaqHomeTeaser />
      </main>
      <Footer />

      {/* Barre d'action tactile flottante Mobile */}
      <MobileStickyCta
        targetId="simulateur"
        label="Calculer le ROI de mon site"
        sublabel="Toitures & parkings > 500 m² • 2 min"
      />
    </div>
  )
}
