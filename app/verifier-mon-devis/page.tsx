import type { Metadata } from "next"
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
    images: [{ url: "/logo.png", width: 1200, height: 630, alt: "Aegis Solaire" }],
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: pageDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function VerifyQuotePage() {
  return <VerifyQuoteClient />
}
