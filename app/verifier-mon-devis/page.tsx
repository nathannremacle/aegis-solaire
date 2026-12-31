import type { Metadata } from "next"
import { PageStructuredData } from "@/components/StructuredData"
import { VerifyQuoteClient } from "@/components/quote-audit/verify-quote-client"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")
const pageTitle = "Vérifier mon devis solaire gratuitement en 24h | Aegis Solaire"
const pageDescription =
  "Vous avez déjà reçu un devis panneaux solaires en Wallonie ou à Bruxelles ? Faites contrôler gratuitement le prix €/kWc, les composants Tier-1, l'agrément RESCERT et la conformité RGIE avant de verser un acompte."

export const metadata: Metadata = {
  title: pageTitle,
  description: pageDescription,
  alternates: {
    canonical: `${baseUrl}/verifier-mon-devis`,
  },
  openGraph: {
    type: "website",
    locale: "fr_BE",
    url: `${baseUrl}/verifier-mon-devis`,
    siteName: "Aegis Solaire",
    title: pageTitle,
    description: pageDescription,
    images: [
      {
        url: "/og/featured_02_verifier_devis_1200x627.png",
        width: 1200,
        height: 627,
        alt: "Aegis Solaire — Vérifiez votre devis solaire gratuitement avant de signer",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: pageDescription,
    images: ["/og/featured_02_verifier_devis_1200x627.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function VerifyQuotePage() {
  return (
    <>
      <PageStructuredData
        path="/verifier-mon-devis"
        title={pageTitle}
        description={pageDescription}
        breadcrumbs={[
          { name: "Accueil", path: "/" },
          { name: "Vérifier mon devis solaire", path: "/verifier-mon-devis" },
        ]}
        service={{
          name: "Vérification gratuite de devis solaire sous 24 h ouvrées",
          description: pageDescription,
          serviceType: "Audit indépendant de devis photovoltaïque",
          path: "/verifier-mon-devis",
          isFree: true,
        }}
        faq={[
          {
            question: "Mon devis est-il transmis à d'autres installateurs ?",
            answer:
              "Non, jamais. Votre document reste strictement confidentiel et sert uniquement à établir votre diagnostic écrit indépendant.",
          },
          {
            question: "Que vérifie la Cellule Technique Aegis Solaire sur mon devis ?",
            answer:
              "Le prix HTVA par kWc face aux repères belges 2026 (1 150 – 1 350 € HTVA/kWc), le prix de la batterie LFP éventuelle, les références Tier-1, la conformité Synergrid C10/11 et RGIE, l'agrément RESCERT et l'échéancier d'acompte.",
          },
        ]}
      />
      <VerifyQuoteClient />
    </>
  )
}
