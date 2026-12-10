import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  verifyWatchdogFeedbackToken,
  type WatchdogChoice,
} from "@/lib/prospect-watchdog-checkin-email"
import { recordCommunicationOptout } from "@/lib/communication-optout"

const VALID_CHOICES: WatchdogChoice[] = [
  "good_contact",
  "no_news",
  "need_quote_check",
  "signed_partner",
  "stop_followups",
]

function renderFeedbackHtml(title: string, message: string, ctaHref?: string, ctaLabel?: string) {
  const safeTitle = title.replace(/</g, "&lt;")
  const safeMessage = message.replace(/</g, "&lt;")
  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — Aegis Solaire</title>
</head>
<body style="margin:0;padding:24px;background:#EEF2F4;font-family:Arial,Helvetica,sans-serif;color:#142D42;">
  <div style="max-width:540px;margin:40px auto;background:#FFFFFF;border:1px solid #DCE5EB;border-radius:12px;padding:28px;">
    <div style="font-size:12px;font-weight:bold;color:#1D5D45;text-transform:uppercase;letter-spacing:0.06em;">Aegis Solaire · Bouclier Prospect</div>
    <h1 style="margin:10px 0 12px 0;font-size:22px;line-height:1.25;color:#142D42;">${safeTitle}</h1>
    <p style="margin:0 0 20px 0;font-size:15px;line-height:1.5;color:#4D6374;">${safeMessage}</p>
    ${
      ctaHref && ctaLabel
        ? `<a href="${ctaHref}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#142D42;color:#FFFFFF;font-size:14px;font-weight:bold;text-decoration:none;">${ctaLabel}</a>`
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
  const choiceRaw = (searchParams.get("choice") || "") as WatchdogChoice

  const verified = verifyWatchdogFeedbackToken(token)
  if (!verified || !VALID_CHOICES.includes(choiceRaw)) {
    return new NextResponse(
      renderFeedbackHtml(
        "Lien expiré ou invalide",
        "Ce lien de suivi n'est plus valide. Vous pouvez toutefois contacter notre équipe à contact@aegissolaire.com.",
        "/",
        "Retour au site"
      ),
      { status: 400, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  const supabase = createServiceRoleClient()

  // Récupérer et enrichir les métadonnées du lead
  const { data: lead } = await supabase
    .from("leads")
    .select("id, email, phone, qualification_metadata")
    .eq("id", verified.leadId)
    .maybeSingle()

  if (lead) {
    const prevMeta =
      lead.qualification_metadata && typeof lead.qualification_metadata === "object"
        ? (lead.qualification_metadata as Record<string, unknown>)
        : {}
    await supabase
      .from("leads")
      .update({
        qualification_metadata: {
          ...prevMeta,
          watchdog_feedback: {
            milestone: verified.milestone,
            choice: choiceRaw,
            recorded_at: new Date().toISOString(),
          },
        },
      })
      .eq("id", lead.id)
  }

  await supabase.from("audit_log").insert({
    admin_email: "system@aegissolaire.com",
    action: "PROSPECT_WATCHDOG_FEEDBACK",
    entity_type: "lead",
    entity_id: verified.leadId,
    details: {
      milestone: verified.milestone,
      choice: choiceRaw,
    },
  })

  if (choiceRaw === "stop_followups") {
    await recordCommunicationOptout({
      audience: "prospect",
      channel: "all",
      email: lead?.email || verified.email,
      phone: lead?.phone || verified.phone,
      leadId: verified.leadId,
      closeLead: true,
      reason: `watchdog_${verified.milestone}_stop`,
      source: "watchdog_1click",
      supabase,
    })

    return new NextResponse(
      renderFeedbackHtml(
        "Suivi arrêté et dossier clôturé",
        "Conformément à votre demande en 1 clic, vous ne recevrez plus aucun SMS ni e-mail de relance concernant ce dossier.",
        "/",
        "Retour à l'accueil Aegis Solaire"
      ),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  if (choiceRaw === "need_quote_check") {
    const siteBase = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.aegissolaire.com").replace(/\/$/, "")
    return NextResponse.redirect(`${siteBase}/verifier-mon-devis`, { status: 302 })
  }

  if (choiceRaw === "signed_partner") {
    await recordCommunicationOptout({
      audience: "prospect",
      channel: "all",
      email: lead?.email || verified.email,
      phone: lead?.phone || verified.phone,
      leadId: verified.leadId,
      closeLead: true,
      reason: "signed_partner_watchdog",
      source: "watchdog_1click",
      supabase,
    })

    return new NextResponse(
      renderFeedbackHtml(
        "Félicitations pour votre installation !",
        "Merci de nous avoir confirmé votre choix. Votre dossier est désormais clôturé afin de ne plus recevoir de relances.",
        "/verifier-mon-devis",
        "Vérifier un dernier point technique"
      ),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  if (choiceRaw === "no_news") {
    return new NextResponse(
      renderFeedbackHtml(
        "Alerte transmise à la Cellule Qualité",
        "Nous relançons immédiatement les installateurs RESCERT affectés à votre dossier ou réouvrons votre mise en concurrence pour garantir votre réponse sous 24 h.",
        "/verifier-mon-devis",
        "Faire contrôler un devis existant"
      ),
      { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }

  return new NextResponse(
    renderFeedbackHtml(
      "Merci pour votre retour",
      "Nous restons à votre disposition à tout moment. Avant de verser le moindre acompte, pensez à notre contrôle gratuit de devis.",
      "/verifier-mon-devis",
      "Contrôler un devis gratuitement →"
    ),
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  )
}
