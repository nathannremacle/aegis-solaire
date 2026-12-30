import crypto from "node:crypto"
import { Resend } from "resend"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
} from "@/lib/email-templates/installer-email-layout"

const resendApiKey = process.env.RESEND_API_KEY
const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"

function getReconfirmSecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "aegis-solaire-lead-reconfirm-dev-fallback"
  )
}

export function createLeadReconfirmToken(leadId: string, email: string): string {
  const secret = getReconfirmSecret()
  const payload = `${leadId}:${email.toLowerCase().trim()}:reconfirm`
  return crypto.createHmac("sha256", secret).update(payload).digest("hex").slice(0, 32)
}

export function verifyLeadReconfirmToken(
  leadId: string,
  email: string,
  token: string
): boolean {
  if (!leadId || !email || !token) return false
  const expected = createLeadReconfirmToken(leadId, email)
  if (expected.length !== token.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
}

export interface ProspectReconfirmPayload {
  leadId: string
  email: string
  firstName?: string | null
  city?: string | null
  province?: string | null
}

export function buildProspectReconfirmEmail(payload: ProspectReconfirmPayload): {
  subject: string
  html: string
  text: string
  confirmUrl: string
} {
  const rawName = (payload.firstName || "").trim() || "Madame, Monsieur"
  const cityLabel = (payload.city || payload.province || "Wallonie").trim()
  const baseUrl = getEmailSiteBaseUrl()
  const token = createLeadReconfirmToken(payload.leadId, payload.email)
  const confirmUrl = `${baseUrl}/api/leads/reconfirm?leadId=${encodeURIComponent(payload.leadId)}&token=${encodeURIComponent(token)}`
  const subject = `Votre projet solaire à ${cityLabel} est-il toujours d'actualité ?`

  const bodyHtml = `
    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>,<br /><br />
      Vous avez réalisé une simulation photovoltaïque pour <strong>${escapeEmailHtml(cityLabel)}</strong> il y a quelques jours.
    </p>

    <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Si votre projet est toujours d&apos;actualité, confirmez-le en <strong>1 clic</strong> ci-dessous pour que des installateurs certifiés <strong>RESCERT</strong> de votre région puissent vous envoyer leurs propositions. Sinon, ignorez simplement ce message.
    </p>

    ${renderActionBox({
      kicker: "Confirmation rapide · 1 clic",
      title: "Oui, mon projet est toujours actif",
      subtext:
        "Gratuit, sans engagement et priorité à votre préférence de contact.",
      ctaLabel: "Confirmer mon projet →",
      ctaUrl: confirmUrl,
    })}

    <div style="margin-top: 16px;">
      ${renderCalloutBox({
        label: "Projet déjà signé ou mis en pause ?",
        value:
          "Vous n'avez rien à faire : votre demande se clôturera automatiquement sans nouvelle relance.",
        tone: "info",
      })}
    </div>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `Si votre projet à ${cityLabel} est toujours actif, confirmez-le en 1 clic.`,
    reference: "Suivi 72 h",
    context: "Aegis Solaire · Wallonie & Bruxelles",
    headline: `Votre projet à ${cityLabel} est-il toujours actif ?`,
    subtitle: "Confirmation en 1 clic · Gratuit & sans engagement",
    bodyHtml,
    logoHref: baseUrl,
    footerNote: "E-mail automatique de suivi envoyé 72 h après votre demande d'étude sur Aegis Solaire.",
    footerLinks: [
      { label: "Confirmer mon projet", href: confirmUrl },
      { label: "Assistance technique", href: "mailto:contact@aegissolaire.com" },
    ],
  })

  const text = [
    `Bonjour ${rawName},`,
    "",
    `Vous avez réalisé une simulation photovoltaïque pour ${cityLabel} il y a quelques jours.`,
    "Si votre projet est toujours d'actualité, confirmez-le en 1 clic pour que des installateurs RESCERT de votre région puissent vous envoyer leurs propositions :",
    confirmUrl,
    "",
    "Gratuit et sans engagement. Si votre projet est déjà signé ou en pause, ignorez simplement cet e-mail.",
    "",
    "L'équipe Aegis Solaire",
    "contact@aegissolaire.com",
  ].join("\n")

  return {
    subject,
    html,
    text,
    confirmUrl,
  }
}

export async function sendProspectReconfirmEmail(
  payload: ProspectReconfirmPayload
): Promise<{ sent: boolean; error?: string }> {
  if (!payload.email) return { sent: false, error: "MISSING_PROSPECT_EMAIL" }
  if (!resendApiKey) {
    console.log(
      "[Prospect Reconfirm Email] RESEND_API_KEY non configurée — envoi ignoré en dev pour:",
      payload.email
    )
    return { sent: false, error: "MISSING_RESEND_KEY" }
  }

  try {
    const resend = new Resend(resendApiKey)
    const { subject, html, text } = buildProspectReconfirmEmail(payload)
    const res = await resend.emails.send({
      from: `Aegis Solaire — Cellule Technique <${fromEmail}>`,
      to: payload.email,
      replyTo: replyToEmail,
      subject,
      html,
      text,
    })

    if (res.error) {
      console.error("[Prospect Reconfirm Email] Erreur Resend:", res.error)
      return { sent: false, error: res.error.message }
    }
    return { sent: true }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "UNKNOWN_ERROR"
    console.error("[Prospect Reconfirm Email] Exception Resend:", msg)
    return { sent: false, error: msg }
  }
}
