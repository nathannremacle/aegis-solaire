import { Suspense } from "react"
import type { Metadata } from "next"
import { MediaPartnerRefTracker } from "@/components/media-partner-ref-tracker"
import { B2BDirectLandingClient } from "@/components/b2b-direct-landing-client"
import { PageStructuredData } from "@/components/StructuredData"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

export const metadata: Metadata = {
  title: "Étude Solaire Entreprise & PME en Wallonie et à Bruxelles | Aegis Solaire",
  description:
    "Comparez gratuitement des bureaux d'études et installateurs RESCERT tertiaires sur votre toiture professionnelle (ORES, RESA, AIEG, Sibelga). Calcul TRI, DPI et audit gratuit avant acompte.",
  alternates: {
    canonical: `${baseUrl}/etude-solaire-entreprise`,
  },
  openGraph: {
    title: "Étude Solaire Entreprise & PME | Aegis Solaire",
    description:
      "Mise en concurrence technique B2B sur cahier des charges Tier-1 et conformité Synergrid C10/11 en Belgique.",
    url: `${baseUrl}/etude-solaire-entreprise`,
    type: "website",
  },
}

export default function EtudeSolaireEntreprisePage() {
  return (
    <>
      <PageStructuredData
        path="/etude-solaire-entreprise"
        title="Étude Solaire Entreprise & PME en Wallonie et à Bruxelles | Aegis Solaire"
        description="Comparez gratuitement des bureaux d'études et installateurs RESCERT tertiaires sur votre toiture professionnelle (ORES, RESA, AIEG, Sibelga). Calcul TRI, DPI 40 % et audit gratuit avant acompte."
        breadcrumbs={[
          { name: "Accueil", path: "/" },
          { name: "Étude solaire entreprise", path: "/etude-solaire-entreprise" },
        ]}
        service={{
          name: "Étude photovoltaïque B2B & mise en concurrence RESCERT",
          description:
            "Accompagnement technique et mise en concurrence de bureaux d'études et installateurs tertiaires RESCERT en Wallonie et à Bruxelles (DPI 40 %, Certificats Verts CWaPE / BRUGEL, PPA et tiers-investissement).",
          serviceType: "Étude solaire photovoltaïque B2B",
          path: "/etude-solaire-entreprise",
          isFree: true,
        }}
      />
      <Suspense fallback={null}>
        <MediaPartnerRefTracker />
      </Suspense>
      <Suspense fallback={null}>
        <B2BDirectLandingClient />
      </Suspense>
    </>
  )
}
