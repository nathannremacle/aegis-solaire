import { Suspense } from "react"
import type { Metadata } from "next"
import { CompleteAddressClient } from "./complete-address-client"

export const metadata: Metadata = {
  title: "Préciser l'adresse de votre toiture | Aegis Solaire",
  description:
    "Ajoutez votre rue et numéro pour attacher l'étude satellite de votre toiture à votre mise en concurrence RESCERT gratuite.",
  robots: {
    index: false,
    follow: false,
  },
}

export default function CompleteAddressPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <CompleteAddressClient />
    </Suspense>
  )
}
