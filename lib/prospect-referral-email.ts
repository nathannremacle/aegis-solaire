import { Resend } from "resend"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"

export interface ProspectReferralEmailPayload {
  email: string
  firstName?: string | null
  lastName?: string | null
  leadId?: string | null
  city?: string | null
  province?: string | null
  segment?: "B2B" | "B2C" | string | null
  estimatedPowerKwc?: number | null
  partnerCompany?: string | null
}

function buildCityLabel(city?: string | null, province?: string | null): string {
  const cleanCity = (city || "").trim()
  if (cleanCity) return cleanCity
  const cleanProv = (province || "").trim()
  if (cleanProv) {
    const label = getProvinceDisplayLabel(cleanProv)
    if (label) return label
  }
  return "Wallonie"
}

export function buildProspectReferralEmail(payload: ProspectReferralEmailPayload): {
  subject: string
  html: string
  text: string
  shareUrl: string
  whatsappUrl: string
  mailtoFriendUrl: string
} {
  const rawName = (payload.firstName || "").trim() || "Madame, Monsieur"
  const cityLabel = buildCityLabel(payload.city, payload.province)
  const isB2B = (payload.segment || "").toUpperCase() === "B2B"
  const baseUrl = getEmailSiteBaseUrl()
  const shareUrl = `${baseUrl}/astuce`

  const cleanPartner = (payload.partnerCompany || "").trim()
  const kwcLabel =
    payload.estimatedPowerKwc && payload.estimatedPowerKwc > 0
      ? `${payload.estimatedPowerKwc.toString().replace(".", ",")} kWc`
      : null

  const partnerClauseHtml = cleanPartner
    ? `avec notre partenaire certifié <strong>RESCERT</strong> (<strong>${escapeEmailHtml(cleanPartner)}</strong>)`
    : `avec votre installateur certifié <strong>RESCERT</strong>`
  const partnerClauseText = cleanPartner
    ? `avec notre partenaire certifié RESCERT (${cleanPartner})`
    : `avec votre installateur certifié RESCERT`

  const kwcClauseHtml = kwcLabel
    ? ` (<span class="tabular" style="font-variant-numeric: tabular-nums;">${escapeEmailHtml(kwcLabel)}</span>)`
    : ""
  const kwcClauseText = kwcLabel ? ` (${kwcLabel})` : ""

  const shareMessageText = [
    `Si tu penses mettre des panneaux solaires, je suis passé par Aegis Solaire : tu as jusqu'à 3 devis d'installateurs RESCERT du coin sans te faire harceler au téléphone, et ils vérifient même tes devis gratuitement avant de signer.`,
    `C'est ici : ${shareUrl}`,
  ].join("\n\n")

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareMessageText)}`
  const friendMailtoSubject =
    "Un bon plan si tu envisages des panneaux solaires"
  const mailtoFriendUrl = `mailto:?subject=${encodeURIComponent(friendMailtoSubject)}&body=${encodeURIComponent(shareMessageText)}`

  const subject = `Félicitations pour votre projet solaire à ${cityLabel}`
  const preheader = `Votre projet à ${cityLabel} est lancé — un lien simple si un proche envisage aussi le solaire.`

  const escapedCity = escapeEmailHtml(cityLabel)
  const escapedShareUrl = escapeEmailHtml(shareUrl)

  const bodyHtml = `
    <p style="margin: 16px 0 12px 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>,
    </p>

    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Toutes nos félicitations pour la validation de votre projet photovoltaïque${isB2B ? " professionnel" : ""} à <strong>${escapedCity}</strong>${kwcClauseHtml} ${partnerClauseHtml}.
    </p>

    <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Si un voisin, un ami ou un collègue envisage aussi des panneaux solaires, voici un lien simple à lui envoyer — ça lui évitera de tomber sur des démarcheurs et il pourra même faire relire ses devis gratuitement avant de signer.
    </p>

    ${renderFiguresBox(
      {
        label: "Économie moyenne constatée",
        value: "-18 % dès le 1er devis",
        sublabel: "Jusqu'à 1 850 € d'écart à matériel égal",
        width: "50%",
      },
      {
        label: "Le lien court à partager",
        value: "aegissolaire.com/astuce",
        sublabel: "100 % gratuit · Zéro centre d'appels",
        width: "50%",
      }
    )}

    ${renderActionBox({
      kicker: "Partage rapide en 1 clic · Sans inscription",
      title: "Faites économiser un voisin, un ami ou un collègue",
      subtext:
        "Le message est déjà pré-rédigé avec le lien de l'astuce : il vous suffit de choisir votre contact.",
      ctaLabel: "Partager l'astuce sur WhatsApp →",
      ctaUrl: whatsappUrl,
      secondaryLabel: "Envoyer l'astuce par e-mail à un proche",
      secondaryUrl: mailtoFriendUrl,
    })}

    <!-- Encadré message prêt à copier-coller (SMS, WhatsApp ou Messenger) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; margin-top: 16px; border-collapse: collapse;">
      <tr>
        <td style="padding: 12px 14px; background-color: #FFF5DF; border-left: 3px solid #D69729; border-radius: 0 6px 6px 0;">
          <span style="display: block; font-size: 13px; font-weight: bold; color: #684916; line-height: 1.35;">
            Le message prêt à copier-coller (SMS, WhatsApp ou Messenger)
          </span>
          <p style="margin: 8px 0 0 0; font-size: 14px; line-height: 1.5; color: #142D42;">
            «&nbsp;Si tu penses mettre des panneaux solaires, je suis passé par Aegis Solaire : tu as jusqu'à <span class="tabular" style="font-variant-numeric: tabular-nums;">3</span> devis d'installateurs RESCERT du coin sans te faire harceler au téléphone, et ils vérifient même tes devis gratuitement avant de signer. C'est ici :
            <a href="${escapedShareUrl}" target="_blank" style="color: #194767; font-weight: bold; text-decoration: underline;">${escapedShareUrl}</a>&nbsp;»
          </p>
        </td>
      </tr>
    </table>

    <!-- Section garanties pour leurs proches -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            Ce que vos proches obtiennent grâce à votre astuce
          </h2>
          ${renderSpecsTable([
            {
              label: "Mécanisme de prix",
              value:
                "Jusqu'à 3 installateurs RESCERT mis en concurrence (ils réduisent leur marge d'office)",
            },
            {
              label: "Qualité verrouillée",
              value:
                "Zéro compromis : agrément RESCERT, matériel Tier-1 et conformité RGIE vérifiés",
            },
            {
              label: "Tranquillité garantie",
              value:
                "Zéro centre d'appels, contact par écrit d'abord respecté et 0 € de frais",
            },
          ])}
        </td>
      </tr>
    </table>

    ${renderCalloutBox({
      label: "Bonne suite pour votre installation",
      value:
        "Un devis d'un proche à faire relire ou une question technique ? Rendez-vous sur aegissolaire.com/verifier-mon-devis.",
      tone: "info",
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: `Dossier validé · ${cityLabel}`,
    context: "Aegis Solaire · Wallonie & Bruxelles",
    contextColor: "#1D5D45",
    headline: "Votre devis est validé",
    subtitle: "Un lien simple si un proche envisage aussi le solaire",
    statusPill: {
      text: "Projet lancé",
      tone: "success",
    },
    bodyHtml,
    logoHref: baseUrl,
    footerNote:
      "Vous recevez cet e-mail suite à la confirmation de votre projet photovoltaïque suivi via Aegis Solaire. Service 100 % gratuit, sans engagement et sans revente de vos coordonnées.",
    footerLinks: [
      { label: "Partager l'astuce", href: shareUrl },
      { label: "Assistance technique", href: "mailto:contact@aegissolaire.com" },
      { label: "Confidentialité & RGPD", href: `${baseUrl}/politique-confidentialite` },
    ],
  })

  const text = [
    `Bonjour ${rawName},`,
    "",
    `Toutes nos félicitations pour la validation de votre projet photovoltaïque${isB2B ? " professionnel" : ""} à ${cityLabel}${kwcClauseText} ${partnerClauseText}.`,
    "",
    "Si un voisin, un ami ou un collègue envisage aussi des panneaux solaires, voici un lien simple à lui envoyer :",
    "",
    `MESSAGE PRÊT À COPIER-COLLER (SMS, WHATSAPP OU MESSENGER) :`,
    `« ${shareMessageText} »`,
    "",
    "L'équipe Aegis Solaire · contact@aegissolaire.com",
    "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  ].join("\n")

  return {
    subject,
    html,
    text,
    shareUrl,
    whatsappUrl,
    mailtoFriendUrl,
  }
}

export async function sendProspectReferralEmail(
  payload: ProspectReferralEmailPayload
): Promise<{ sent: boolean; emailId?: string | null; error?: string }> {
  if (!payload.email) {
    return { sent: false, error: "MISSING_PROSPECT_EMAIL" }
  }

  const resendApiKey = process.env.RESEND_API_KEY
  if (!resendApiKey) {
    console.log(
      "[Prospect Referral Email] RESEND_API_KEY non configurée — envoi ignoré en dev pour:",
      payload.email
    )
    return { sent: false, error: "MISSING_RESEND_KEY" }
  }

  const rawFromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
  const fromHeader = rawFromEmail.includes("<")
    ? rawFromEmail
    : `Aegis Solaire — Cellule Technique <${rawFromEmail}>`
  const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"

  try {
    const resend = new Resend(resendApiKey)
    const { subject, html, text } = buildProspectReferralEmail(payload)
    const res = await resend.emails.send({
      from: fromHeader,
      to: payload.email,
      replyTo: replyToEmail,
      subject,
      html,
      text,
    })

    if (res.error) {
      console.error("[Prospect Referral Email] Erreur Resend:", res.error)
      return { sent: false, error: res.error.message }
    }

    return { sent: true, emailId: res.data?.id ?? null }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "UNKNOWN_ERROR"
    console.error("[Prospect Referral Email] Exception Resend:", msg)
    return { sent: false, error: msg }
  }
}
