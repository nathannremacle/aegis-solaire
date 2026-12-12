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
    ? "Votre étude solaire — Mise en concurrence RESCERT activée pour vous obtenir le meilleur prix"
    : "Votre étude solaire B2B — Sélection du meilleur tarif RESCERT sans compromis qualité"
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

Votre dossier est entre de bonnes mains. Chez Aegis Solaire, notre rôle est d'agir de votre côté : nous mettons en concurrence les installateurs certifiés RESCERT de votre région pour vous obtenir le meilleur prix du marché, sans aucune contrepartie sur la qualité de votre future installation.

Synthèse de votre modélisation :
- Segment : ${isB2C ? "Résidentiel (Particulier)" : "Professionnel & Entreprise (B2B)"}
- Surface utile estimée : ${surface}
- Économies annuelles potentielles : ${economies}
- Retour sur investissement estimé : ${roi}

${verifyUrl
      ? `Confirmez votre adresse e-mail en 1 clic pour lancer vos devis en priorité :\n${verifyUrl}\n\n`
      : ""
    }${completeAddressUrl
      ? `Précisez la rue et le numéro de votre habitation (20 s) pour attacher l'étude satellite de votre toiture et obtenir des devis RESCERT plus précis :\n${completeAddressUrl}\n\n`
      : ""
    }Prochaines étapes & protection de votre budget :
${isB2C
      ? isSingleVetted
        ? "- Sélection comparative RESCERT : votre demande est confiée à 1 seul installateur certifié RESCERT retenu parmi 3 profils comparés (zéro démarchage multiple), avec contrôle technique et barème juste €/kWc à votre disposition."
        : "- Mise en concurrence directe : jusqu'à 3 installateurs certifiés RESCERT locaux sont mis en compétition sur votre dossier. Sachant qu'ils sont comparés via Aegis Solaire, ils ajustent d'eux-mêmes leur marge commerciale dès le premier devis (en moyenne -18 % constatés en Wallonie)."
      : "- Sélection comparative RESCERT : votre dossier technique est confié à l'opérateur tertiaire certifié RESCERT le plus compétitif sur votre cahier des charges (toiture, cabine HT, raccordement ORES/RESA) pour maximiser votre rentabilité."
    }
- Zéro compromis sur la qualité : agrément RESCERT obligatoire, matériel Tier-1, assurance décennale et conformité RGIE / Synergrid C10/11 vérifiés.
- Protection & liberté : service 100 % gratuit, zéro surcoût ajouté à vos devis et aucune obligation de signer.
- Contrôle gratuit avant acompte : dès réception d'un devis, notre Cellule Technique le relit gratuitement (${verifyQuoteUrl}) pour valider le prix au kWc et les références Tier-1 / RGIE avant signature.
${isBrussels ? "- Spécial Bruxelles-Capitale : nous sélectionnons uniquement des installateurs certifiés RESCERT, obligatoires depuis 2026 pour percevoir vos Certificats Verts Brugel.\n" : ""}
Pourquoi Aegis Solaire vous obtient un meilleur prix à qualité égale ?
Lorsqu'un installateur répond via Aegis Solaire, il sait qu'il est comparé à armes égales sur un cahier des charges strict. Il ne peut ni rogner sur la qualité, ni gonfler ses prix : c'est vous qui gardez le pouvoir de négociation, en toute sérénité.

Besoin d'une précision ? Répondez directement à cet e-mail ou écrivez à contact@aegissolaire.com.
Couper les SMS / Clôturer mon dossier en 1 clic : ${stopSmsUrl}
Se désinscrire des e-mails : ${stopEmailUrl}

Conformément au RGPD, vous disposez d'un droit d'accès, d'opposition et de rectification de vos données personnelles (dpo@aegissolaire.com).
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique`

  const bodyHtml = `
    <p style="margin: 14px 0 0 0; font-size: 15px; line-height: 1.5; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>, votre dossier est entre de bonnes mains. Notre rôle chez Aegis Solaire est d'agir <strong>de votre côté</strong> : nous mettons en concurrence les installateurs certifiés <strong>RESCERT</strong> de votre région pour vous obtenir <strong>le meilleur prix du marché, sans aucune contrepartie sur la qualité</strong> de votre future installation.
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
          ? "1 partenaire RESCERT retenu (tri sur 3 profils)"
          : "3 devis mis en concurrence (-18 % moy.)"
        : "Sélection au meilleur rapport qualité/prix B2B",
    }
  )}

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            Prochaines étapes &amp; protection de votre budget
          </h2>
          ${renderSpecsTable([
    { label: "Segment", value: isB2C ? "Résidentiel (Particulier)" : "Professionnel (B2B)" },
    {
      label: "Mécanisme de prix",
      value: isB2C
        ? isSingleVetted
          ? "1 seul installateur RESCERT retenu après tri comparatif sur 3 profils locaux (zéro démarchage multiple)"
          : "Jusqu'à 3 installateurs RESCERT mis en concurrence directe (baisse des marges commerciales dès le 1er devis)"
        : "Sélection comparative parmi nos installateurs RESCERT tertiaires pour retenir l'offre la plus compétitive",
    },
    {
      label: "Exigence qualité verrouillée",
      value: "Zéro compromis : agrément RESCERT obligatoire, panneaux Tier-1, conformité RGIE & Synergrid C10/11",
    },
    {
      label: "Protection & liberté",
      value: "100 % gratuit, zéro surcoût sur vos devis et sans aucun engagement de votre part",
    },
  ])}
        </td>
      </tr>
    </table>

    ${verifyUrl
      ? renderActionBox({
        kicker: "Priorisation de votre appel d'offres",
        title: "Confirmez votre e-mail en 1 clic pour lancer vos devis",
        subtext:
          "En certifiant votre adresse, vous activez l'envoi prioritaire de vos offres chiffrées. Les installateurs savent que votre dossier est vérifié et qu'ils sont mis en concurrence : ils vous proposent d'emblée leur meilleur tarif.",
        ctaLabel: "Activer ma mise en concurrence en 1 clic →",
        ctaUrl: verifyUrl,
      })
      : ""
    }

    ${completeAddressUrl
      ? renderActionBox({
        kicker: "Optionnel · Étude satellite 3D (20 s)",
        title: "Précisez l'adresse exacte de votre toiture",
        subtext:
          "Vous n'avez pas encore indiqué votre rue et numéro : ajoutez-les en 20 secondes pour permettre aux installateurs RESCERT d'analyser l'ensoleillement exact de votre toit et affiner leur meilleur tarif.",
        ctaLabel: "Ajouter mon adresse pour l'étude satellite →",
        ctaUrl: completeAddressUrl,
      })
      : ""
    }

    ${renderCalloutBox({
      label: isSingleVetted
        ? "Barème Officiel €/kWc 2026 & Contrôle Gratuit Avant Acompte"
        : !isB2C
          ? "Inclus gratuitement : Visa de Conformité Avant Acompte (B2B)"
          : "Inclus gratuitement : Contrôle Technique de Vos Devis Avant Acompte",
      value: isSingleVetted
        ? `Votre étude est confiée à 1 seul installateur RESCERT sélectionné (zéro démarchage multiple). Pour contrôler son offre en toute sérénité : un tarif juste Tier-1 hors batterie se situe entre 1 150 € et 1 350 € HTVA/kWc installé (comptez +350 à +550 €/kWh pour une batterie LFP)${isBrussels ? " et donne droit aux Certificats Verts Brugel grâce à la certification RESCERT obligatoire" : ""}. Transmettez votre devis sur ${verifyQuoteUrl} avant tout acompte pour notre validation gratuite.`
        : !isB2C
          ? "Dès que vous retenez une proposition finale, transmettez le bon de commande à notre Cellule Technique (contact@aegissolaire.com) avant versement de l'acompte pour obtenir sous 24 h votre Visa Gratuit de Conformité Cahier des Charges (Tier-1, Synergrid C10/11, DPI 40 % & garanties décennales)."
          : `Lorsqu'un installateur répond via Aegis Solaire, il sait qu'il est comparé à armes égales sur un cahier des charges strict (RESCERT, Tier-1, RGIE)${isBrussels ? ", condition indispensable en 2026 pour obtenir vos Certificats Verts Brugel à Bruxelles" : ""}. Et avant de verser le moindre acompte, transmettez-nous votre offre sur ${verifyQuoteUrl} pour une vérification gratuite du tarif et du matériel.`,
      tone: "info",
    })}

    <p style="margin: 14px 0 0 0; font-size: 14px; line-height: 1.5; color: #4D6374;">
      Une question ou une précision à apporter ? Répondez directement à cet e-mail ou écrivez à <a href="mailto:contact@aegissolaire.com" style="color: #194767; text-decoration: underline;">contact@aegissolaire.com</a> : notre équipe veille sur votre dossier. ·
      <a href="${escapeEmailHtml(stopSmsUrl)}" style="color: #194767; text-decoration: underline;">Couper les SMS / Clôturer mon dossier</a>
    </p>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: isB2C
      ? `Aegis Solaire met en concurrence les installateurs RESCERT de votre région pour vous obtenir le meilleur prix, sans compromis qualité · Économies estimées : ${economies}.`
      : `Aegis Solaire sélectionne le meilleur tarif RESCERT B2B sans compromis sur la qualité · Économies estimées : ${economies}.`,
    reference: isB2C ? "Résidentiel" : "B2B Expert",
    context: "Dossier pris en charge · Tiers de confiance de votre côté",
    headline: "Votre estimation solaire & mise en concurrence",
    subtitle: isB2C
      ? `Étude résidentielle · ${isBrussels ? "Bruxelles-Capitale (Brugel)" : "Wallonie"}`
      : "Étude professionnelle B2B · Wallonie & Bruxelles",
    statusPill: {
      text: isB2C
        ? "Mise en concurrence RESCERT activée · Zéro compromis qualité"
        : "Sélection comparative RESCERT activée · Cahier des charges Tier-1",
      tone: "success",
    },
    bodyHtml,
    logoHref: baseUrl,
    footerLinks: [
      { label: "Contrôler un devis", href: verifyQuoteUrl },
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
