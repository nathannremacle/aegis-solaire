import { Resend } from "resend"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import { getGrdLabel } from "@/lib/lead-display-helpers"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import { buildShortOptoutUrl } from "@/lib/communication-optout"
import { safeSendResendEmail } from "@/lib/email-blacklist"

const resendApiKey = process.env.RESEND_API_KEY
const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"

export interface ProspectExclusiveMatchPayload {
  email: string
  firstName?: string | null
  leadId?: string | null
  city?: string | null
  province?: string | null
  estimatedPowerKwc?: number | null
  surfaceArea?: number | null
  grd?: string | null
  contactPreference?: string | null
  allocationMode?: string | null
  partnerCompany: string
  partnerEmail?: string | null
  partnerPhone?: string | null
  partnerRescertRef?: string | null
  partnerCity?: string | null
}

function sanitizePartnerEmail(email?: string | null): string | null {
  const clean = email?.trim()
  if (!clean || !clean.includes("@")) return null
  if (clean.toLowerCase().endsWith("@aegissolaire.com")) return null
  return clean
}

function sanitizeRescertRef(ref?: string | null): string | null {
  const clean = ref?.trim()
  if (!clean) return null
  if (/^(0123456789\d*|test|none|na|n\/a)$/i.test(clean)) return null
  return clean
}

function resolveContactPreferenceCopy(pref?: string | null): {
  specLabel: string
  stepClauseHtml: string
  stepClauseText: string
} {
  const clean = (pref || "").toLowerCase().trim()
  if (
    clean === "written_first" ||
    clean.includes("écrit") ||
    clean.includes("ecrit") ||
    clean.includes("sms") ||
    clean.includes("email")
  ) {
    return {
      specLabel: "Par écrit d'abord (e-mail ou SMS) — consigne transmise",
      stepClauseHtml:
        "<strong>par écrit (e-mail ou SMS)</strong>, conformément à votre préférence, avant tout appel ou visite",
      stepClauseText:
        "par écrit (e-mail ou SMS), conformément à votre préférence, avant tout appel ou visite",
    }
  }
  if (clean === "direct_call" || clean.includes("appel")) {
    return {
      specLabel: "Appel téléphonique autorisé (9 h – 18 h) — consigne transmise",
      stepClauseHtml:
        "<strong>par téléphone en heures ouvrables (9&nbsp;h&nbsp;–&nbsp;18&nbsp;h)</strong>, selon votre préférence",
      stepClauseText:
        "par téléphone en heures ouvrables (9 h – 18 h), selon votre préférence",
    }
  }
  return {
    specLabel: "À votre rythme, sans démarchage abusif",
    stepClauseHtml: "à votre rythme et <strong>sans démarchage intrusif</strong>",
    stepClauseText: "à votre rythme et sans démarchage intrusif",
  }
}

function renderStepRow(
  stepNumber: string,
  title: string,
  descriptionHtml: string,
  isLast = false
): string {
  const borderStyle = isLast ? "border-bottom: 0;" : "border-bottom: 1px solid #E6EDF1;"
  return `<tr>
    <td style="padding: 10px 0; ${borderStyle} vertical-align: top;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
        <tr>
          <td width="38" style="width: 38px; padding: 2px 10px 0 0; vertical-align: top;">
            <span class="tabular" style="display: inline-block; padding: 3px 7px; border-radius: 5px; background-color: #E8F2ED; color: #1D5D45; font-size: 12px; font-weight: bold; line-height: 1.25; font-variant-numeric: tabular-nums;">${escapeEmailHtml(stepNumber)}</span>
          </td>
          <td style="vertical-align: top;">
            <strong style="display: block; font-size: 14px; line-height: 1.35; color: #142D42;">${escapeEmailHtml(title)}</strong>
            <p style="margin: 3px 0 0 0; font-size: 14px; line-height: 1.5; color: #4D6374;">${descriptionHtml}</p>
          </td>
        </tr>
      </table>
    </td>
  </tr>`
}

/**
 * Construit l'e-mail envoyé au prospect B2C lorsqu'un installateur réserve
 * l'exclusivité totale de son dossier : positionnement assertif de tri comparatif
 * (3 solutions étudiées -> 2 écartées manuellement -> 1 retenue), transparence
 * sur la rémunération par le réseau partenaire (zéro surcoût client) et
 * protection stricte de l'exclusivité acquise par l'installateur.
 */
export function buildProspectExclusiveMatchEmail(
  payload: ProspectExclusiveMatchPayload
): {
  subject: string
  html: string
  text: string
} {
  const rawName = (payload.firstName || "").trim() || "Madame, Monsieur"
  const rawCity = (payload.city || "").trim()
  const rawProvince = (payload.province || "").trim()
  const provinceDisplay = rawProvince ? getProvinceDisplayLabel(rawProvince) : ""
  const cityLabel = rawCity || provinceDisplay || "Wallonie"
  const locationDisplay =
    rawCity &&
    provinceDisplay &&
    provinceDisplay.toLowerCase() !== rawCity.toLowerCase() &&
    !rawCity.toLowerCase().includes(provinceDisplay.toLowerCase())
      ? `${rawCity} (${provinceDisplay})`
      : cityLabel

  const baseUrl = getEmailSiteBaseUrl()
  const leadRefCode = payload.leadId ? String(payload.leadId).slice(0, 8).toUpperCase() : null

  const kwcLabel =
    payload.estimatedPowerKwc && payload.estimatedPowerKwc > 0
      ? `${payload.estimatedPowerKwc.toString().replace(".", ",")} kWc`
      : "Sur mesure"

  const surfaceText =
    payload.surfaceArea && payload.surfaceArea > 0
      ? `${Math.round(payload.surfaceArea).toLocaleString("fr-BE")} m²`
      : null

  const rawGrd = (payload.grd || "").trim()
  const rawGrdDisplay =
    rawGrd && rawGrd.toLowerCase() !== "unknown" ? getGrdLabel(rawGrd) : null
  const grdLabel =
    rawGrdDisplay === "Ores"
      ? "ORES"
      : rawGrdDisplay === "Resa"
        ? "RESA"
        : rawGrdDisplay

  const projectSublabelParts = [
    surfaceText ? `Toiture ${surfaceText}` : null,
    cityLabel,
    grdLabel,
  ].filter(Boolean)
  const projectSublabel = projectSublabelParts.join(" · ") || `Projet à ${cityLabel}`

  const kwcDetail =
    payload.estimatedPowerKwc && payload.estimatedPowerKwc > 0
      ? surfaceText
        ? `${kwcLabel} · Toiture ${surfaceText}`
        : kwcLabel
      : surfaceText
        ? `À affiner sur site · Toiture ${surfaceText}`
        : "À confirmer sur site avec vous"

  const cleanPhone = payload.partnerPhone?.trim() || null
  const cleanPartnerEmail = sanitizePartnerEmail(payload.partnerEmail)
  const partnerContact = [cleanPhone, cleanPartnerEmail].filter(Boolean).join(" · ")
  const cleanRescert = sanitizeRescertRef(payload.partnerRescertRef)
  const partnerCitySuffix =
    payload.partnerCity?.trim() &&
    !payload.partnerCompany.toLowerCase().includes(payload.partnerCity.trim().toLowerCase())
      ? ` (${payload.partnerCity.trim()})`
      : ""

  const isSingleVetted = payload.allocationMode === "single_vetted"
  const contactPref = resolveContactPreferenceCopy(payload.contactPreference)
  const escapedPartner = escapeEmailHtml(payload.partnerCompany)
  const escapedCity = escapeEmailHtml(cityLabel)
  const verifyQuoteUrl = `${baseUrl}/verifier-mon-devis`
  const stopSmsUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "sms",
    email: payload.email,
    leadId: payload.leadId,
  })
  const stopAllUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: payload.email,
    leadId: payload.leadId,
  })
  const mailtoSubject = encodeURIComponent(
    `Suivi de mon projet solaire à ${cityLabel}${leadRefCode ? ` (#${leadRefCode})` : ""}`
  )
  const mailtoHref = `mailto:contact@aegissolaire.com?subject=${mailtoSubject}`

  const subject = isSingleVetted
    ? `Votre installateur RESCERT à ${cityLabel} : ${payload.partnerCompany}`
    : `Votre installateur RESCERT retenu à ${cityLabel} : ${payload.partnerCompany}`
  const preheader = `${payload.partnerCompany} (RESCERT) est le seul partenaire retenu pour votre dossier à ${cityLabel} — contact serein et relecture gratuite du devis.`

  const introParagraphHtml = isSingleVetted
    ? `Pour votre projet à <strong>${escapedCity}</strong>, un seul installateur certifié <strong>RESCERT</strong> a été retenu pour vous contacter : <strong>${escapedPartner}</strong>. Vous évitez les appels en cascade tout en gardant la possibilité de faire vérifier son devis gratuitement avant signature.`
    : `Parmi les installateurs certifiés <strong>RESCERT</strong> de votre secteur à <strong>${escapedCity}</strong>, un seul partenaire a été retenu pour votre dossier : <strong>${escapedPartner}</strong>. Vous n&apos;avez ainsi qu&apos;un seul interlocuteur à recevoir — pas de rendez-vous répétés ni de démarchage multiple.`

  const selectionCalloutHtml = isSingleVetted
    ? `
          <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: bold; color: #1D5D45; line-height: 1.35;">
            Un seul interlocuteur, un devis vérifiable avant signature
          </p>
          <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #142D42;">
            <strong>${escapedPartner}</strong> respecte nos critères techniques (agrément <strong>RESCERT</strong>, matériel <strong>Tier-1</strong>, conformité <strong>RGIE</strong> et BCE vérifiés). Et dès que vous recevez son devis, déposez-le sur <strong>/verifier-mon-devis</strong> : nous le comparons gratuitement au barème belge <span class="tabular" style="font-variant-numeric: tabular-nums;">2026</span> (<span class="tabular" style="font-variant-numeric: tabular-nums;">1&nbsp;150&nbsp;&ndash;&nbsp;1&nbsp;350&nbsp;&euro;</span>&nbsp;HTVA/kWc hors batterie).
          </p>`
    : `
          <p style="margin: 0 0 6px 0; font-size: 13px; font-weight: bold; color: #1D5D45; line-height: 1.35;">
            Pourquoi un seul partenaire retenu
          </p>
          <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #142D42;">
            Plutôt que de transmettre vos coordonnées à trois sociétés différentes, nous avons sélectionné <strong>${escapedPartner}</strong> sur nos critères <strong>RESCERT / Tier-1 / RGIE / BCE</strong>. Une fois son devis reçu, vous pouvez le faire relire gratuitement sur <strong>/verifier-mon-devis</strong> face aux repères belges <span class="tabular" style="font-variant-numeric: tabular-nums;">2026</span> (<span class="tabular" style="font-variant-numeric: tabular-nums;">1&nbsp;150&nbsp;&ndash;&nbsp;1&nbsp;350&nbsp;&euro;</span>&nbsp;HTVA/kWc hors batterie).
          </p>`

  const selectionSpecValue = `1 seul partenaire RESCERT retenu à ${cityLabel}`

  const step1Html = isSingleVetted
    ? `<strong>${escapedPartner}</strong> dispose déjà de votre dossier (<span class="tabular" style="font-variant-numeric: tabular-nums;">${escapeEmailHtml(kwcLabel)}</span>) et prendra contact avec vous ${contactPref.stepClauseHtml}. Conformément à votre choix, aucun autre installateur ne vous contactera.`
    : `<strong>${escapedPartner}</strong> dispose déjà de votre dossier (<span class="tabular" style="font-variant-numeric: tabular-nums;">${escapeEmailHtml(kwcLabel)}</span>) et prendra contact avec vous ${contactPref.stepClauseHtml}. Vous évitez d'avoir à répéter votre projet à trois sociétés.`

  const bodyHtml = `
    <p style="margin: 16px 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>,
    </p>

    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
      ${introParagraphHtml}
    </p>

    <!-- Bloc sélection & protection budget -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 14px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 14px 16px; background-color: #F0F5F8; border-left: 3px solid #1D5D45; border-radius: 0 6px 6px 0;">
          ${selectionCalloutHtml}
        </td>
      </tr>
    </table>

    ${renderFiguresBox(
      {
        label: "Interlocuteur retenu",
        value: "1 partenaire unique",
        sublabel: "Pas de démarchage en cascade",
        width: "50%",
      },
      {
        label: "Pré-dimensionnement",
        value: kwcLabel,
        sublabel: projectSublabel,
        width: "50%",
      }
    )}

    <!-- Bloc transparence sobre -->
    <p style="margin: 14px 0 0 0; font-size: 13px; line-height: 1.5; color: #4D6374;">
      Service gratuit pour vous (financé par les installateurs du réseau, sans frais ajoutés à votre devis) et sans engagement. Seul <strong>${escapedPartner}</strong> dispose de votre dossier.
    </p>

    <!-- Section 1 : Fiche partenaire et préférences -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 22px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            Votre partenaire retenu et vos paramètres
          </h2>
          ${renderSpecsTable([
            { label: "Installateur retenu", value: `${payload.partnerCompany}${partnerCitySuffix}` },
            {
              label: "Sélection technique",
              value: selectionSpecValue,
            },
            {
              label: "Agrément & conformité",
              value: cleanRescert
                ? `Certifié RESCERT PV (${cleanRescert}) · Normes RGIE`
                : "Certifié RESCERT Photovoltaïque · Normes RGIE",
            },
            { label: "Zone d'intervention", value: locationDisplay },
            { label: "Pré-dimensionnement", value: kwcDetail },
            ...(grdLabel ? [{ label: "Gestionnaire de réseau", value: grdLabel }] : []),
            { label: "Premier contact souhaité", value: contactPref.specLabel },
            ...(partnerContact
              ? [{ label: "Coordonnées directes", value: partnerContact }]
              : []),
            { label: "Étude & devis", value: "Sans frais et sans engagement" },
          ])}
        </td>
      </tr>
    </table>

    <!-- Section 2 : Déroulement étape par étape -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 22px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 8px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            Comment se déroule la suite ?
          </h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
            ${renderStepRow(
              "01",
              "Prise de contact sereine",
              step1Html
            )}
            ${renderStepRow(
              "02",
              "Étude technique & devis détaillé",
              `L'installateur valide votre toiture, le dimensionnement optimal et le raccordement ${grdLabel ? `(${escapeEmailHtml(grdLabel)})` : "au réseau"}, puis vous remet une offre chiffrée transparente avec matériel et garanties.`
            )}
            ${renderStepRow(
              "03",
              "Décision sereine à votre rythme",
              `Vous étudiez l'offre tranquillement chez vous, sans aucune obligation de signer. Si l'installateur tardait à vous joindre ou si vous aviez une question technique sur votre dossier, notre équipe reste joignable à tout moment.`,
              true
            )}
          </table>
        </td>
      </tr>
    </table>

    <!-- Section 3 : Suivi & assistance dossier -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 18px; width: 100%; background-color: #F0F5F8; border: 1px solid #DCE5EB; border-radius: 8px; border-collapse: separate; border-spacing: 0;">
      <tr>
        <td style="padding: 14px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
            <tr>
              <td class="actions-td" style="vertical-align: middle;">
                <span style="display: block; color: #305A76; font-size: 13px; font-weight: bold; line-height: 1.35;">
                  Suivi de votre dossier
                </span>
                <strong style="display: block; margin: 3px 0 4px 0; font-size: 16px; font-weight: bold; line-height: 1.3; color: #142D42;">
                  Une question ou un délai de réponse inhabituel ?
                </strong>
                <span style="display: block; color: #4D6374; font-size: 13px; line-height: 1.45;">
                  Si <strong>${escapedPartner}</strong> tardait à vous recontacter ou si vous souhaitez une précision sur votre dossier, écrivez directement à notre équipe.
                </span>
              </td>
              <td class="actions-td action-cell" width="42%" style="width: 42%; padding-left: 14px; text-align: center; vertical-align: middle;">
                <a href="${escapeEmailHtml(verifyQuoteUrl)}" target="_blank" style="display: block; padding: 10px 12px; border: 1px solid #142D42; border-radius: 6px; background-color: #142D42; color: #FFFFFF; font-size: 14px; font-weight: bold; text-decoration: none; text-align: center;">Contrôle gratuit du devis →</a>
                <a href="${escapeEmailHtml(mailtoHref)}" style="display: inline-block; margin-top: 6px; font-size: 12px; color: #194767; text-decoration: underline;">Écrire à Aegis Solaire (24 h)</a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: leadRefCode ? `Dossier #${leadRefCode}` : `Suivi · ${cityLabel}`,
    context: "Aegis Solaire · Sélection RESCERT",
    contextColor: "#1D5D45",
    headline: `Votre interlocuteur : ${payload.partnerCompany}`,
    subtitle: `1 seul partenaire RESCERT retenu à ${cityLabel}`,
    statusPill: {
      text: "Étude gratuite et sans engagement",
      tone: "success",
    },
    bodyHtml,
    logoHref: baseUrl,
    footerNote:
      "Vous recevez cet e-mail suite à votre demande d'étude photovoltaïque sur Aegis Solaire. Aucun paiement ni engagement n'est lié à ce message.",
    footerLinks: [
      { label: "Contrôler un devis", href: verifyQuoteUrl },
      { label: "Couper les SMS / Clôturer", href: stopSmsUrl },
      { label: "Se désinscrire", href: stopAllUrl },
    ],
  })

  const text = [
    `Bonjour ${rawName},`,
    "",
    `Pour votre projet à ${cityLabel}, un seul installateur certifié RESCERT a été retenu pour vous contacter : ${payload.partnerCompany}${partnerCitySuffix}. Vous évitez les rendez-vous répétés et les appels en cascade.`,
    "",
    "REPÈRE & VÉRIFICATION GRATUITE :",
    `- ${payload.partnerCompany} respecte nos critères techniques (RESCERT, matériel Tier-1, conformité RGIE & BCE vérifiés).`,
    `- Dès réception de son devis, vous pouvez le déposer en 30 s sur ${verifyQuoteUrl} pour le comparer aux repères belges 2026 (1 150 – 1 350 € HTVA/kWc hors batterie).`,
    "- Service gratuit pour vous (financé par les installateurs du réseau, sans frais ajoutés à votre devis) et sans engagement.",
    "",
    "RÉCAPITULATIF DE VOTRE DOSSIER :",
    `- Installateur retenu : ${payload.partnerCompany}${partnerCitySuffix}`,
    `- Agrément : ${cleanRescert ? `Certifié RESCERT PV (${cleanRescert}) · Normes RGIE` : "Certifié RESCERT Photovoltaïque · Normes RGIE"}`,
    `- Zone d'intervention : ${locationDisplay}`,
    `- Pré-dimensionnement : ${kwcDetail}`,
    grdLabel ? `- Gestionnaire de réseau : ${grdLabel}` : "",
    `- Premier contact souhaité : ${contactPref.specLabel}`,
    partnerContact ? `- Coordonnées directes : ${partnerContact}` : "",
    "",
    "COMMENT SE DÉROULE LA SUITE ?",
    `01. Prise de contact sereine : ${payload.partnerCompany} dispose déjà de votre dossier (${kwcLabel}) et vous contactera ${contactPref.stepClauseText}.`,
    "02. Étude technique & devis détaillé : vérification de votre toiture et remise d'une offre chiffrée avec matériel et garanties.",
    `03. Relecture avant signature : déposez le devis sur ${verifyQuoteUrl} si vous souhaitez un regard neutre avant de décider.`,
    "",
    `Couper les SMS / Clôturer votre dossier en 1 clic : ${stopSmsUrl}`,
    `Se désinscrire des e-mails : ${stopAllUrl}`,
    "",
    "L'équipe Aegis Solaire · contact@aegissolaire.com",
    "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  ]
    .filter(Boolean)
    .join("\n")

  return {
    subject,
    html,
    text,
  }
}

export async function sendProspectExclusiveMatchEmail(
  payload: ProspectExclusiveMatchPayload
): Promise<{ sent: boolean; error?: string }> {
  if (!payload.email) {
    return { sent: false, error: "MISSING_PROSPECT_EMAIL" }
  }

  if (!resendApiKey) {
    console.log(
      "[Prospect Exclusive Email] RESEND_API_KEY non configurée — envoi ignoré en dev pour:",
      payload.email
    )
    return { sent: false, error: "MISSING_RESEND_KEY" }
  }

  try {
    const resend = new Resend(resendApiKey)
    const { subject, html, text } = buildProspectExclusiveMatchEmail(payload)
    const unsubscribeUrl = buildShortOptoutUrl({
      audience: "prospect",
      channel: "email",
      email: payload.email,
      leadId: payload.leadId,
    })
    const res = await safeSendResendEmail(
      resend,
      {
        from: `Aegis Solaire — Cellule Technique <${fromEmail}>`,
        to: payload.email,
        replyTo: replyToEmail,
        subject,
        html,
        text,
      },
      {
        context: "ProspectExclusiveMatch",
        unsubscribeUrl,
      }
    )

    if (res.error) {
      const errMsg = res.error instanceof Error ? res.error.message : String(res.error)
      console.error("[Prospect Exclusive Email] Erreur Resend:", errMsg)
      return { sent: false, error: errMsg }
    }

    return { sent: !res.blocked }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "UNKNOWN_ERROR"
    console.error("[Prospect Exclusive Email] Exception Resend:", msg)
    return { sent: false, error: msg }
  }
}
