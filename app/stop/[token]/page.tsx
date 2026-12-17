import Link from "next/link"
import type { Metadata } from "next"
import {
  getCommunicationPreferencesState,
  verifyCommunicationOptoutToken,
} from "@/lib/communication-optout"
import { CommunicationOptoutClient } from "@/components/optout/communication-optout-client"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Préférences de communication | Aegis Solaire",
  robots: { index: false, follow: false },
}

function maskTargetForDisplay(email: string | null, phoneE164: string | null): string {
  if (phoneE164) {
    return `${phoneE164.slice(0, 6)} •• •• ${phoneE164.slice(-2)}`
  }
  if (email) {
    const [local, domain] = email.split("@")
    if (!domain) return email
    return `${local.slice(0, 2)}***@${domain}`
  }
  return ""
}

export default async function StopCommunicationPage({
  params,
}: {
  params: Promise<{ token: string }>
}) {
  const { token } = await params
  const decoded = verifyCommunicationOptoutToken(token)

  if (!decoded) {
    return (
      <div className="min-h-dvh bg-background text-foreground flex flex-col justify-between">
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col gap-4">
            <h1 className="text-xl font-bold text-foreground font-heading">
              Lien de désinscription invalide ou expiré
            </h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Pour stopper immédiatement tout SMS ou e-mail, répondez simplement{" "}
              <strong className="text-foreground">STOP</strong> par SMS ou écrivez-nous à{" "}
              <a
                href="mailto:contact@aegissolaire.com"
                className="underline underline-offset-4 font-semibold text-foreground"
              >
                contact@aegissolaire.com
              </a>
              .
            </p>
            <Link
              href="/"
              className="text-xs font-semibold text-foreground underline underline-offset-4 w-fit"
            >
              Retour à l&apos;accueil
            </Link>
          </div>
        </main>
        <footer className="w-full max-w-4xl mx-auto px-4 py-4 text-center text-[11px] text-muted-foreground font-mono">
          Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
        </footer>
      </div>
    )
  }

  // Ne jamais muter l'état lors d'un GET (protège contre le pré-chargement et les clics accidentels).
  // Lecture seule de l'état actuel + confirmation explicite par clic utilisateur (POST).
  const initialStatus = await getCommunicationPreferencesState({
    audience: decoded.audience,
    email: decoded.email,
    phoneE164: decoded.phoneE164,
    leadId: decoded.leadId,
    partnerId: decoded.partnerId,
  })

  return (
    <CommunicationOptoutClient
      token={token}
      audience={decoded.audience}
      initialChannel={decoded.channel}
      maskedTarget={maskTargetForDisplay(decoded.email, decoded.phoneE164)}
      hasLeadId={Boolean(decoded.leadId)}
      initialStatus={initialStatus}
    />
  )
}
