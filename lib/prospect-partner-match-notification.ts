import { Resend } from "resend"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import { getGrdLabel } from "@/lib/lead-display-helpers"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import {
  buildShortOptoutUrl,
  normalizeOptoutPhone,
} from "@/lib/communication-optout"
import { safeSendResendEmail } from "@/lib/email-blacklist"
import { safeSendTransactionalSms } from "@/lib/twilio-sms"
import { sendProspectExclusiveMatchEmail } from "@/lib/prospect-exclusive-match-email"

const resendApiKey = process.env.RESEND_API_KEY
const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"

export interface ProspectPartnerMatchPayload {
  leadId: string
  email?: string | null
  phone?: string | null
  firstName?: string | null
  city?: string | null
  province?: string | null
  segment?: string | null
  estimatedPowerKwc?: number | null
  surfaceArea?: number | null
  grd?: string | null
  contactPreference?: string | null
  allocationMode?: string | null
  partnerId?: string | null
  partnerCompany: string
  partnerEmail?: string | null
  partnerPhone?: string | null
  partnerRescertRef?: string | null
  partnerCity?: string | null
  isExclusive: boolean
  slotIndex: number
  maxSlots: number
  supabase?: ReturnType<typeof createServiceRoleClient>
}

/**
 * Extrait la préférence de contact et le mode d'allocation (shared_3 vs single_vetted)
 * depuis la ligne lead ou son objet qualification_metadata.
 */
export function resolveLeadProspectPreferences(lead: {
  contact_preference?: string | null
  allocation_mode?: string | null
  qualification_metadata?: unknown
}): { contactPreference: string | null; allocationMode: string | null } {
  const meta =
    lead.qualification_metadata && typeof lead.qualification_metadata === "object"
      ? (lead.qualification_metadata as Record<string, unknown>)
      : null
  const contactPreference =
    (typeof lead.contact_preference === "string" && lead.contact_preference.trim()) ||
    (typeof meta?.contactPreference === "string" && meta.contactPreference.trim()) ||
    null
  const allocationMode =
    (typeof lead.allocation_mode === "string" && lead.allocation_mode.trim()) ||
    (typeof meta?.allocation_mode === "string" && meta.allocation_mode.trim()) ||
    null
  return { contactPreference, allocationMode }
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
        "<strong>par écrit (e-mail ou SMS)</strong>, conformément à votre consigne, avant tout appel téléphonique",
      stepClauseText:
        "par écrit (e-mail ou SMS), conformément à votre consigne, avant tout appel téléphonique",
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

export function buildProspectSharedMatchEmail(
  payload: ProspectPartnerMatchPayload
): {
  subject: string
  html: string
  text: string
  unsubscribeUrl: string
} {
  const rawName = (payload.firstName || "").trim() || "Madame, Monsieur"
  const rawCity = (payload.city || "").trim()
  const rawProvince = (payload.province || "").trim()
  const provinceDisplay = rawProvince ? getProvinceDisplayLabel(rawProvince) : ""
  const cityLabel = rawCity || provinceDisplay || "Belgique"
  const locationDisplay =
    rawCity &&
    provinceDisplay &&
    provinceDisplay.toLowerCase() !== rawCity.toLowerCase() &&
    !rawCity.toLowerCase().includes(provinceDisplay.toLowerCase())
      ? `${rawCity} (${provinceDisplay})`
      : cityLabel

  const baseUrl = getEmailSiteBaseUrl()
  const leadRefCode = payload.leadId ? String(payload.leadId).slice(0, 8).toUpperCase() : "AEGIS"
  const safeSlot = Math.max(1, payload.slotIndex || 1)
  const safeMax = Math.max(safeSlot, payload.maxSlots || 3)
  const isB2B = (payload.segment || "").toUpperCase() === "B2B"
  const isBrussels = rawProvince.toLowerCase() === "bruxelles"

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

  const cleanPhone = payload.partnerPhone?.trim() || null
  const cleanPartnerEmail = sanitizePartnerEmail(payload.partnerEmail)
  const partnerContact = [cleanPhone, cleanPartnerEmail].filter(Boolean).join(" · ")
  const cleanRescert = sanitizeRescertRef(payload.partnerRescertRef)
  const partnerCitySuffix =
    payload.partnerCity?.trim() &&
    !payload.partnerCompany.toLowerCase().includes(payload.partnerCity.trim().toLowerCase())
      ? ` (${payload.partnerCity.trim()})`
      : ""

  const contactPref = resolveContactPreferenceCopy(payload.contactPreference)
  const escapedPartner = escapeEmailHtml(payload.partnerCompany)
  const escapedCity = escapeEmailHtml(cityLabel)
  const verifyQuoteUrl = `${baseUrl}/verifier-mon-devis`
  const stopUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: payload.email,
    phone: payload.phone,
    leadId: payload.leadId,
  })
  const stopSmsUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "sms",
    email: payload.email,
    phone: payload.phone,
    leadId: payload.leadId,
  })

  const subject = `Partenaire RESCERT ${safeSlot}/${safeMax} habilité sur votre dossier à ${cityLabel} — ${payload.partnerCompany}`
  const preheader = `${payload.partnerCompany} (RESCERT) vient d'être habilité en mise en concurrence (${safeSlot}/${safeMax}) sur ${cityLabel} : tarif encadré dès la 1re offre.`

  const bodyHtml = `
    <p style="margin: 16px 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
      Bonjour <strong>${escapeEmailHtml(rawName)}</strong>,
    </p>

    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
      Bonne nouvelle pour votre projet à <strong>${escapedCity}</strong> : notre Cellule Technique vient d&apos;habiliter <strong>${escapedPartner}</strong> comme <strong>finaliste <span class="tabular" style="font-variant-numeric: tabular-nums;">${safeSlot}/${safeMax}</span></strong> pour étudier votre toiture et vous remettre une proposition chiffrée.
    </p>

    <!-- Bloc Pré-Suasion : Protection Budget & Raison du meilleur prix -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 14px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding: 14px 16px; background-color: #F0F5F8; border-left: 3px solid #1D5D45; border-radius: 0 6px 6px 0;">
          <p style="margin: 0 0 8px 0; font-size: 13px; font-weight: bold; color: #1D5D45; line-height: 1.35;">
            Pourquoi cette habilitation protège votre budget (<span class="tabular" style="font-variant-numeric: tabular-nums;">-18&nbsp;%</span> en moyenne)
          </p>
          <p style="margin: 0 0 8px 0; font-size: 14px; line-height: 1.5; color: #142D42;">
            &bull; <strong>Sélection préalable sans complaisance :</strong> nous avons écarté de la mise en concurrence les structures sans agrément <strong>RESCERT</strong> vérifié ou réputées pour des tarifs excessifs, afin de ne vous présenter que des acteurs fiables de votre région.
          </p>
          <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #142D42;">
            &bull; <strong>Marge commerciale déjà compressée :</strong> <strong>${escapedPartner}</strong> sait officiellement qu&apos;il est comparé à armes égales sur un cahier des charges <strong>Tier-1</strong> identique (jusqu&apos;à <span class="tabular" style="font-variant-numeric: tabular-nums;">${safeMax}</span> candidats max, zéro vente à la découpe). Pour remporter votre projet, il ajuste d&apos;emblée son prix au plus juste.
          </p>
        </td>
      </tr>
    </table>

    ${renderFiguresBox(
      {
        label: "Finaliste habilité",
        value: `${safeSlot} sur ${safeMax} max`,
        sublabel: "Mise en concurrence encadrée",
        width: "50%",
      },
      {
        label: "Pré-dimensionnement",
        value: kwcLabel,
        sublabel: [surfaceText ? `Toiture ${surfaceText}` : null, cityLabel, grdLabel]
          .filter(Boolean)
          .join(" · "),
        width: "50%",
      }
    )}

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #E6EDF1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
            Coordonnées du partenaire à reconnaître
          </h2>
          ${renderSpecsTable([
            { label: "Installateur habilité", value: `${payload.partnerCompany}${partnerCitySuffix}` },
            {
              label: "Certification contrôlée",
              value: cleanRescert
                ? `RESCERT Photovoltaïque (${cleanRescert}) · RGIE`
                : isBrussels
                  ? "RESCERT obligatoire (Certificats Verts Brugel) · RGIE"
                  : "RESCERT Photovoltaïque · Normes RGIE",
            },
            { label: "Zone d'intervention", value: locationDisplay },
            ...(partnerContact
              ? [{ label: "Numéro / E-mail à reconnaître", value: partnerContact }]
              : []),
            { label: "Consigne transmise", value: contactPref.specLabel },
            { label: "Tarif & engagement", value: "Service 100 % gratuit, zéro surcoût et sans obligation" },
          ])}
        </td>
      </tr>
    </table>

    <!-- Filet de sécurité : Contrôle gratuit du devis avant acompte -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 18px; width: 100%; background-color: #F6F8FA; border: 1px solid #DCE5EB; border-radius: 8px; border-collapse: separate; border-spacing: 0;">
      <tr>
        <td style="padding: 14px 16px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
            <tr>
              <td class="actions-td" style="vertical-align: middle;">
                <span style="display: block; color: #1D5D45; font-size: 13px; font-weight: bold; line-height: 1.35;">
                  Bouclier Aegis Solaire · Zéro risque avant signature
                </span>
                <strong style="display: block; margin: 3px 0 4px 0; font-size: 16px; font-weight: bold; line-height: 1.3; color: #142D42;">
                  Contrôle gratuit de votre devis avant tout acompte
                </strong>
                <span style="display: block; color: #4D6374; font-size: 13px; line-height: 1.45;">
                  Dès réception d&apos;une proposition de <strong>${escapedPartner}</strong>${isB2B ? " (ou de votre bureau d'études)" : ""}, notre Cellule Technique vérifie gratuitement le prix au kWc, le matériel Tier-1 et les garanties avant que vous ne signiez.
                </span>
              </td>
              <td class="actions-td action-cell" width="42%" style="width: 42%; padding-left: 14px; text-align: center; vertical-align: middle;">
                <a href="${escapeEmailHtml(verifyQuoteUrl)}" target="_blank" style="display: block; padding: 10px 12px; border: 1px solid #142D42; border-radius: 6px; background-color: #142D42; color: #FFFFFF; font-size: 14px; font-weight: bold; text-decoration: none; text-align: center;">Faire vérifier un devis →</a>
                <span style="display: inline-block; margin-top: 6px; font-size: 12px; color: #4D6374;">100 % gratuit · Réponse sous 24 h</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 14px 0 0 0; font-size: 13px; line-height: 1.5; color: #4D6374;">
      Prochaine étape : <strong>${escapedPartner}</strong> prendra contact avec vous ${contactPref.stepClauseHtml}. Si vous souhaitez ajuster vos alertes ou clôturer votre dossier à tout moment, cliquez simplement ici :
      <a href="${escapeEmailHtml(stopSmsUrl)}" style="color: #194767; text-decoration: underline;">Couper les SMS / Clôturer mon dossier en 1 clic</a>.
    </p>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: `Dossier #${leadRefCode}`,
    context: "Mise en concurrence protégée · RESCERT",
    contextColor: "#1D5D45",
    headline: `${payload.partnerCompany} habilité (${safeSlot}/${safeMax})`,
    subtitle: `Mise en concurrence active sur ${cityLabel} · Tarif encadré`,
    statusPill: { text: "Partenaire vérifié RESCERT · Sans engagement", tone: "success" },
    bodyHtml,
    logoHref: baseUrl,
    footerNote:
      "Aegis Solaire agit de votre côté sans frais et sans surcoût sur vos devis. Vous pouvez stopper les SMS ou clôturer votre demande en 1 clic ci-dessous.",
    footerLinks: [
      { label: "Contrôler un devis", href: verifyQuoteUrl },
      { label: "Couper les SMS / Clôturer", href: stopSmsUrl },
      { label: "Se désinscrire", href: stopUrl },
    ],
  })

  const text = [
    `Bonjour ${rawName},`,
    "",
    `Suite à votre demande à ${cityLabel}, notre Cellule Technique vient d'habiliter ${payload.partnerCompany}${partnerCitySuffix} comme finaliste ${safeSlot}/${safeMax} sur votre dossier.`,
    "",
    "POURQUOI CETTE HABILITATION PROTÈGE VOTRE BUDGET :",
    "- Les structures hors charte ou aux tarifs excessifs ont été écartées en amont.",
    `- ${payload.partnerCompany} sait qu'il est mis en concurrence sur un cahier des charges Tier-1 identique (${safeMax} partenaires max) : il ajuste d'emblée sa marge pour vous proposer son meilleur prix (-18 % en moyenne).`,
    "",
    "COORDONNÉES À RECONNAÎTRE :",
    `- Installateur : ${payload.partnerCompany}${partnerCitySuffix}`,
    partnerContact ? `- Contact direct : ${partnerContact}` : "",
    `- Consigne transmise : ${contactPref.specLabel}`,
    `- Pré-dimensionnement : ${kwcLabel}`,
    "",
    `CONTRÔLE GRATUIT AVANT ACOMPTE : dès réception de votre devis, envoyez-le sur ${verifyQuoteUrl} (ou à contact@aegissolaire.com) pour une relecture technique gratuite par La Cellule Technique Aegis Solaire.`,
    "",
    `Couper les SMS ou clôturer votre dossier en 1 clic : ${stopSmsUrl}`,
    `Se désinscrire des e-mails : ${stopUrl}`,
    "",
    "La Cellule Technique Aegis Solaire · contact@aegissolaire.com",
    "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  ]
    .filter(Boolean)
    .join("\n")

  return { subject, html, text, unsubscribeUrl: stopUrl }
}

/**
 * Protocole Warm Handshake Universel (100 % des déblocages B2C et B2B, partagés ou exclusifs) :
 * - Envoie l'e-mail de pré-suasion & identification au prospect
 * - Envoie un SMS court Twilio fail-closed avec nom + téléphone de l'installateur + lien /stop/<token>
 */
export async function sendProspectPartnerMatchNotification(
  payload: ProspectPartnerMatchPayload
): Promise<{ emailSent: boolean; smsSent: boolean }> {
  let emailSent = false
  let smsSent = false
  const cityLabel = (payload.city || "").trim() || getProvinceDisplayLabel(payload.province || "") || "Wallonie"
  const safeSlot = Math.max(1, payload.slotIndex || 1)
  const safeMax = Math.max(safeSlot, payload.maxSlots || (payload.isExclusive ? 1 : 3))
  const cleanPhone = normalizeOptoutPhone(payload.partnerPhone) || payload.partnerPhone?.trim() || ""

  // 1. E-mail Warm Handshake (exclusif ou partagé)
  if (payload.email) {
    try {
      if (payload.isExclusive) {
        const res = await sendProspectExclusiveMatchEmail({
          email: payload.email,
          firstName: payload.firstName,
          leadId: payload.leadId,
          city: payload.city,
          province: payload.province,
          estimatedPowerKwc: payload.estimatedPowerKwc,
          surfaceArea: payload.surfaceArea,
          grd: payload.grd,
          contactPreference: payload.contactPreference,
          allocationMode: payload.allocationMode ?? null,
          partnerCompany: payload.partnerCompany,
          partnerEmail: payload.partnerEmail,
          partnerPhone: payload.partnerPhone,
          partnerRescertRef: payload.partnerRescertRef,
          partnerCity: payload.partnerCity,
        })
        emailSent = res.sent
      } else if (resendApiKey) {
        const resend = new Resend(resendApiKey)
        const rendered = buildProspectSharedMatchEmail(payload)
        const res = await safeSendResendEmail(
          resend,
          {
            from: `Aegis Solaire — Cellule Technique <${fromEmail}>`,
            to: payload.email,
            replyTo: replyToEmail,
            subject: rendered.subject,
            html: rendered.html,
            text: rendered.text,
          },
          {
            supabase: payload.supabase,
            context: "ProspectSharedMatch",
            unsubscribeUrl: rendered.unsubscribeUrl,
          }
        )
        emailSent = !res.blocked && !res.error
      }
    } catch (err) {
      console.warn("[WarmHandshake] Email error:", err)
    }
  }

  // 2. SMS transactionnel court (fail-closed contre communication_optouts)
  if (payload.phone) {
    try {
      const prefClean = (payload.contactPreference || "").toLowerCase()
      const contactHint =
        prefClean === "written_first"
          ? "Il respecte votre choix d'un 1er contact ecrit."
          : "Vous pouvez enregistrer son numero."
      const telDisplay = cleanPhone ? ` (${cleanPhone})` : ""
      const isSingleVetted = payload.allocationMode === "single_vetted"
      const slotText = payload.isExclusive
        ? isSingleVetted
          ? "interlocuteur unique RESCERT"
          : "seul partenaire retenu sur 3"
        : `finaliste ${safeSlot}/${safeMax}`
      const smsBody = `Aegis Solaire (${cityLabel}) : l'installateur certifie RESCERT ${payload.partnerCompany}${telDisplay} a ete retenu (${slotText}) sur votre dossier. ${contactHint}`

      const smsRes = await safeSendTransactionalSms({
        toPhone: payload.phone,
        body: smsBody,
        audience: "prospect",
        email: payload.email,
        leadId: payload.leadId,
        context: payload.isExclusive ? "warm_handshake_exclusive" : "warm_handshake_shared",
        supabase: payload.supabase,
      })
      smsSent = smsRes.sent
    } catch (err) {
      console.warn("[WarmHandshake] SMS error:", err)
    }
  }

  return { emailSent, smsSent }
}
