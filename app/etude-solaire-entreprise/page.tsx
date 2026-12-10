import { Suspense } from "react"
import type { Metadata } from "next"
import { MediaPartnerRefTracker } from "@/components/media-partner-ref-tracker"
import { B2BDirectLandingClient } from "@/components/b2b-direct-landing-client"

export const metadata: Metadata = {
  title: "Étude Solaire Entreprise & PME en Wallonie et à Bruxelles | Aegis Solaire",
  description:
    "Comparez gratuitement des bureaux d'études et installateurs RESCERT tertiaires sur votre toiture professionnelle (ORES, RESA, AIEG, Sibelga). Calcul TRI, DPI et audit gratuit avant acompte.",
  alternates: {
    canonical: "/etude-solaire-entreprise",
  },
  openGraph: {
    title: "Étude Solaire Entreprise & PME | Aegis Solaire",
    description:
      "Mise en concurrence technique B2B sur cahier des charges Tier-1 et conformité Synergrid C10/11 en Belgique.",
    url: "/etude-solaire-entreprise",
    type: "website",
  },
}

export default function EtudeSolaireEntreprisePage() {
  return (
    <>
      <Suspense fallback={null}>
        <MediaPartnerRefTracker />
      </Suspense>
      <Suspense fallback={null}>
        <B2BDirectLandingClient />
      </Suspense>
    </>
  )
}
