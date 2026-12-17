import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  recordProspectDisputeVerificationReply,
  verifyDisputeVerifyToken,
} from "@/lib/dispute-prospect-verification"

export const dynamic = "force-dynamic"

type ClickChoice = "contacted" | "no_contact" | "withdrawn"

const VALID_CHOICES: Record<ClickChoice, string> = {
  contacted: "1. Oui, j'ai bien été contacté par l'installateur",
  no_contact: "2. Non, je n'ai reçu aucun contact (je souhaite toujours une étude)",
  withdrawn: "3. Je ne souhaite plus donner suite à ce projet",
}

function renderResultHtml(params: {
  title: string
  message: string
  badge: string
  ctaHref?: string
  ctaLabel?: string
}) {
  const safeTitle = params.title.replace(/</g, "&lt;")
  const safeMessage = params.message.replace(/</g, "&lt;")
  const safeBadge = params.badge.replace(/</g, "&lt;")
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Aegis Solaire</title>
</head>
<body style="margin:0;padding:24px;background:#EEF2F4;font-family:Arial,Helvetica,sans-serif;color:#142D42;">
  <div style="max-width:540px;margin:40px auto;background:#FFFFFF;border:1px solid #DCE5EB;border-radius:12px;padding:28px;">
    <div style="font-size:12px;font-weight:bold;color:#1D5D45;text-transform:uppercase;letter-spacing:0.06em;">${safeBadge}</div>
    <h1 style="margin:10px 0 12px 0;font-size:22px;line-height:1.25;color:#142D42;">${safeTitle}</h1>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:1.5;color:#4D6374;">${safeMessage}</p>
    ${
      params.ctaHref && params.ctaLabel
        ? `<a href="${params.ctaHref}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#142D42;color:#FFFFFF;font-size:14px;font-weight:bold;text-decoration:none;">${params.ctaLabel}</a>`
        : ""
    }
    <p style="margin:24px 0 0 0;font-size:12px;color:#4D6374;border-top:1px solid #E6EDF1;padding-top:14px;">
      Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
    </p>
  </div>
</body>
</html>`
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token = searchParams.get("t") || ""
  const choiceRaw = (searchParams.get("choice") || "") as ClickChoice

  const verified = verifyDisputeVerifyToken(token)
  if (!verified || !(choiceRaw in VALID_CHOICES)) {
    return new NextResponse(
      renderResultHtml({
        badge: "Aegis Solaire · Bouclier Prospect",
        title: "Lien expiré ou invalide",
        message:
          "Ce lien de suivi n'est plus valide ou a déjà expiré. Notre équipe reste à votre disposition à contact@aegissolaire.com.",
        ctaHref: "/",
        ctaLabel: "Retour au site Aegis Solaire",
      }),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  const supabase = createServiceRoleClient()
  const result = await recordProspectDisputeVerificationReply({
    disputeId: verified.disputeId,
    channel: "email_click",
    verdictOverride: choiceRaw,
    rawText: VALID_CHOICES[choiceRaw],
    supabase,
  })

  if (!result.ok) {
    return new NextResponse(
      renderResultHtml({
        badge: "Aegis Solaire · Bouclier Prospect",
        title: "Dossier introuvable",
        message:
          "Nous n'avons pas pu retrouver ce suivi de dossier. Contactez notre équipe à contact@aegissolaire.com si besoin.",
        ctaHref: "/",
        ctaLabel: "Retour au site",
      }),
      { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  if (choiceRaw === "contacted") {
    return new NextResponse(
      renderResultHtml({
        badge: "Aegis Solaire · Bouclier Prospect",
        title: "Merci pour votre confirmation",
        message:
          "Votre retour a bien été enregistré. Nous restons de votre côté pour que vous obteniez un devis juste et compétitif sans aucun compromis sur la qualité RESCERT. Vous pouvez également faire vérifier gratuitement tout devis reçu avant de verser un acompte.",
        ctaHref: "/verifier-mon-devis",
        ctaLabel: "Faire contrôler un devis gratuitement →",
      }),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  if (choiceRaw === "no_contact") {
    return new NextResponse(
      renderResultHtml({
        badge: "Aegis Solaire · Bouclier Prospect",
        title: "Alerte transmise à notre Cellule Qualité",
        message:
          "Merci pour votre retour. Nous venons de notifier l'installateur certifié RESCERT de votre dossier (en rappelant votre préférence de contact écrit) et veillons à ce que vous receviez une proposition sérieuse dans les plus brefs délais — 100 % gratuit et sans engagement.",
        ctaHref: "/",
        ctaLabel: "Retour à l'accueil Aegis Solaire",
      }),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  return new NextResponse(
    renderResultHtml({
      badge: "Aegis Solaire · Bouclier Prospect",
      title: "Votre demande d'arrêt a bien été enregistrée",
      message:
        "Merci de nous avoir informés. Notre équipe clôture le suivi de ce dossier afin que vous ne soyez plus sollicité inutilement.",
      ctaHref: "/",
      ctaLabel: "Retour à l'accueil Aegis Solaire",
    }),
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  )
}
