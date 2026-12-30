import crypto from "node:crypto"
import { Resend } from "resend"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import { buildShortOptoutUrl } from "@/lib/communication-optout"
import { safeSendResendEmail } from "@/lib/email-blacklist"
import { buildAddressCompletionUrl } from "@/lib/address-completion-token"

const resendApiKey = process.env.RESEND_API_KEY
const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"

function getEmailVerifySecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "aegis-solaire-prospect-email-verify-dev-salt"
  )
}

export function createProspectEmailVerifyToken(leadId: string, email: string): string {
  const payload = `${leadId}:${email.toLowerCase().trim()}:email_verify`
  return crypto.createHmac("sha256", getEmailVerifySecret()).update(payload).digest("hex").slice(0, 32)
}

export function verifyProspectEmailVerifyToken(
  leadId: string,
  email: string,
  token: string
): boolean {
  if (!leadId || !email || !token) return false
  const expected = createProspectEmailVerifyToken(leadId, email)
  if (expected.length !== token.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
}

export type ProspectConfirmationPayload = {
  leadId?: string | null
  email: string
  firstName: string
  lastName?: string | null
  segment: "B2B" | "B2C"
  surfaceType?: string | null
  surfaceArea?: number | null
  annualElectricityBill?: number | null
  estimatedSavings?: number | null
  estimatedROIYears?: number | null
  province?: string | null
  siteAddress?: string | null
  allocationMode?: string | null
  contactPreference?: string | null
}

export function buildProspectConfirmationEmail(payload: ProspectConfirmationPayload): {
  subject: string
  text: string
  html: string
} {
  const isB2C = payload.segment === "B2C"
  const isSingleVetted = isB2C && payload.allocationMode === "single_vetted"
  const isBrussels = (payload.province || "").toLowerCase().trim() === "bruxelles"
  const rawName = payload.firstName?.trim() || "Bonjour"
  const isDirectCall = (payload.contactPreference || "").toLowerCase().trim() === "direct_call"
  const contactLineText = isDirectCall
    ? "Comme souhaité, ils vous joindront par téléphone en heures ouvrables (9 h – 18 h)."
    : "Comme demandé, ils vous écriront d'abord par e-mail ou SMS — aucun appel surprise."
  const contactLineHtml = isDirectCall
    ? "Comme souhaité, ils vous joindront <strong>par téléphone en heures ouvrables (9&nbsp;h&nbsp;–&nbsp;18&nbsp;h)</strong>."
    : "Comme demandé, ils vous écriront d'abord <strong>par e-mail ou SMS</strong> — aucun appel surprise."
  const baseUrl = getEmailSiteBaseUrl()
  const verifyQuoteUrl = `${baseUrl}/verifier-mon-devis`
  const stopSmsUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "sms",
    email: payload.email,
    leadId: payload.leadId,
  })
  const stopEmailUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: payload.email,
    leadId: payload.leadId,
  })
  const surface = payload.surfaceArea
    ? `${payload.surfaceArea.toLocaleString("fr-BE")} m²`
    : "Non spécifiée"
  const economies = payload.estimatedSavings
    ? `${payload.estimatedSavings.toLocaleString("fr-BE")} € / an`
    : "Étude en cours"
  const roi = payload.estimatedROIYears
    ? `~${payload.estimatedROIYears} ans`
    : "Selon autoconsommation"

  const subject = isB2C
    ? `Votre estimation solaire (${economies === "Étude en cours" ? "en cours" : economies}) — confirmez votre e-mail`
    : "Votre étude solaire B2B — confirmez votre e-mail pour lancer les propositions"
  const verifyUrl = payload.leadId
    ? `${baseUrl}/api/leads/verify-email?id=${encodeURIComponent(payload.leadId)}&token=${encodeURIComponent(
      createProspectEmailVerifyToken(payload.leadId, payload.email)
    )}`
    : null
  const completeAddressUrl =
    isB2C && payload.leadId && !payload.siteAddress?.trim()
      ? buildAddressCompletionUrl(baseUrl, payload.leadId, payload.email)
      : null

  const text = `Bonjour ${rawName},

Voici la synthèse de votre simulation photovoltaïque.

- Segment : ${isB2C ? "Résidentiel (Particulier)" : "Professionnel & Entreprise (B2B)"}
- Surface utile estimée : ${surface}
- Économies annuelles estimées : ${economies}
- Amortissement indicatif : ${roi}

${verifyUrl
      ? `Confirmez votre adresse e-mail en 1 clic pour lancer les propositions RESCERT :\n${verifyUrl}\n\n`
      : ""
    }${completeAddressUrl
      ? `Précisez la rue et le numéro de votre habitation (20 s) pour rattacher l'étude satellite de votre toiture :\n${completeAddressUrl}\n\n`
      : ""
    }Comment ça se passe ensuite :
${isB2C
      ? isSingleVetted
        ? `- 1 seul installateur certifié RESCERT de votre secteur prépare votre offre. ${contactLineText}`
        : `- Jusqu'à 3 installateurs certifiés RESCERT de votre région préparent chacun leur proposition sur le même cahier des charges. ${contactLineText}`
      : `- Des installateurs RESCERT tertiaires étudient votre dossier (toiture, raccordement, rentabilité). ${contactLineText}`
    }
- Matériel Tier-1, agrément RESCERT, conformité RGIE / Synergrid C10/11 et assurance décennale vérifiés.
- Gratuit pour vous, sans engagement.
- Repère Wallonie 2026 : 1 150 – 1 350 € HTVA/kWc hors batterie (+350 – 550 €/kWh LFP). Dès réception d'un devis, vous pouvez le faire relire gratuitement sur ${verifyQuoteUrl} avant tout acompte.
${isBrussels ? "- Bruxelles : installateurs RESCERT obligatoires pour vos Certificats Verts Brugel.\n" : ""}
Couper les SMS / Clôturer mon dossier en 1 clic : ${stopSmsUrl}
Se désinscrire des e-mails : ${stopEmailUrl}

L'équipe Aegis Solaire · contact@aegissolaire.com
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique`

  const bodyHtml = `
    <p style="margin: 14px 0 0 0; font-size: 15px; line-height: 1.55; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>, voici la synthèse de votre simulation. ${contactLineHtml}
    </p>

    ${renderFiguresBox(
    {
      label: "Économies estimées",
      value: economies,
      sublabel: `Surface projetée · ${surface}`,
    },
    {
      label: "Amortissement indicatif",
      value: roi,
      sublabel: isB2C
        ? isSingleVetted
          ? "1 partenaire RESCERT retenu"
          : "Jusqu'à 3 devis RESCERT comparés"
        : "Étude comparative B2B",
    }
  )}

    ${verifyUrl
      ? renderActionBox({
        kicker: "Dernière étape · 1 clic",
        title: "Confirmez votre adresse pour lancer les devis",
        subtext:
          "Les installateurs RESCERT de votre région sauront que votre demande est vérifiée et pourront chiffrer votre toiture rapidement.",
        ctaLabel: "Confirmer mon e-mail →",
        ctaUrl: verifyUrl,
      })
      : ""
    }

    ${completeAddressUrl
      ? renderActionBox({
        kicker: "Optionnel · Étude satellite (20 s)",
        title: "Ajoutez la rue et le numéro de votre toiture",
        subtext:
          "Permet d'estimer précisément l'ensoleillement de votre toit avant la première visite.",
        ctaLabel: "Préciser mon adresse →",
        ctaUrl: completeAddressUrl,
      })
      : ""
    }

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            La suite en bref
          </h2>
          ${renderSpecsTable([
    { label: "Segment", value: isB2C ? "Résidentiel (Particulier)" : "Professionnel (B2B)" },
    {
      label: "Sélection",
      value: isB2C
        ? isSingleVetted
          ? "1 installateur RESCERT retenu sur votre secteur (pas d'appels en cascade)"
          : "Jusqu'à 3 installateurs RESCERT locaux sur le même cahier des charges"
        : "Installateurs RESCERT tertiaires sur votre cahier des charges B2B",
    },
    {
      label: "Critères vérifiés",
      value: isBrussels
        ? "RESCERT (Certificats Verts Brugel), Tier-1, RGIE / Synergrid C10/11 & BCE"
        : "RESCERT, matériel Tier-1, RGIE / Synergrid C10/11 & BCE",
    },
    {
      label: "Votre préférence",
      value: isDirectCall ? "Téléphone (9 h – 18 h)" : "Écrit d'abord (e-mail ou SMS)",
    },
  ])}
        </td>
      </tr>
    </table>

    ${renderCalloutBox({
      label: isB2C ? "Repère tarifaire Belgique 2026 & relecture gratuite" : "Inclus gratuitement : Visa technique avant acompte (B2B)",
      value: isB2C
        ? `Hors batterie, comptez en moyenne 1 150 € à 1 350 € HTVA/kWc installé (+350 à +550 €/kWh LFP). Dès réception d'un devis, vous pouvez le déposer en 30 s sur ${verifyQuoteUrl} pour un regard neutre avant tout acompte.`
        : `Avant de verser un acompte, vous pouvez déposer votre offre sur ${verifyQuoteUrl} pour une relecture technique gratuite sous 24 h ouvrées (Tier-1, Synergrid C10/11, DPI 40 % & garanties).`,
      tone: "info",
    })}

    <p style="margin: 14px 0 0 0; font-size: 13px; line-height: 1.5; color: #4D6374;">
      Vous pouvez modifier vos préférences ou clôturer votre demande à tout moment :
      <a href="${escapeEmailHtml(stopSmsUrl)}" style="color: #194767; text-decoration: underline;">Couper les SMS / Clôturer mon dossier</a>.
    </p>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: isB2C
      ? `Synthèse de votre estimation (${economies}) — confirmez votre e-mail en 1 clic pour lancer vos devis RESCERT.`
      : `Synthèse de votre estimation B2B (${economies}) — confirmez votre e-mail en 1 clic.`,
    reference: isB2C ? "Résidentiel" : "B2B Expert",
    context: "Aegis Solaire · Wallonie & Bruxelles",
    headline: "Votre estimation solaire est prête",
    subtitle: isB2C
      ? `Étude résidentielle · ${isBrussels ? "Bruxelles-Capitale (Brugel)" : "Wallonie"}`
      : "Étude professionnelle B2B · Wallonie & Bruxelles",
    statusPill: {
      text: "100 % gratuit · Sans engagement",
      tone: "success",
    },
    bodyHtml,
    logoHref: baseUrl,
    footerLinks: [
      { label: "Vérifier un devis", href: verifyQuoteUrl },
      { label: "Couper les SMS / Clôturer", href: stopSmsUrl },
      { label: "Se désinscrire", href: stopEmailUrl },
    ],
  })

  return { subject, text, html }
}

export async function sendProspectConfirmationEmail(
  payload: ProspectConfirmationPayload
): Promise<{ success: boolean; emailId?: string | null; error?: string }> {
  if (!resendApiKey) {
    if (process.env.NODE_ENV === "development") {
      console.log("[Prospect confirmation] RESEND_API_KEY non configurée — envoi ignoré en dev pour:", payload.email)
    }
    return { success: true, emailId: null }
  }

  try {
    const resend = new Resend(resendApiKey)
    const { subject, text, html } = buildProspectConfirmationEmail(payload)
    const unsubscribeUrl = buildShortOptoutUrl({
      audience: "prospect",
      channel: "email",
      email: payload.email,
      leadId: payload.leadId,
    })

    const res = await safeSendResendEmail(
      resend,
      {
        from: fromEmail,
        to: payload.email,
        replyTo: replyToEmail,
        subject,
        text,
        html,
      },
      {
        context: "ProspectConfirmation",
        unsubscribeUrl,
      }
    )

    if (res.error) {
      const errMsg = res.error instanceof Error ? res.error.message : String(res.error)
      console.error("[Prospect confirmation] Erreur Resend:", errMsg)
      return { success: false, error: errMsg }
    }

    return { success: !res.blocked, emailId: res.data?.id ?? null }
  } catch (err) {
    console.error("[Prospect confirmation] Exception Resend:", err)
    return { success: false, error: err instanceof Error ? err.message : String(err) }
  }
}
