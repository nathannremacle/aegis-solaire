import crypto from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"
import { Resend } from "resend"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import { loadGlobalEmailBlacklist, safeSendResendEmail } from "@/lib/email-blacklist"
import { safeSendTransactionalSms } from "@/lib/twilio-sms"
import { getAdminAlertRecipients } from "@/lib/notify-admin-lead"
import { buildLeadDisputeResolutionEmail } from "@/lib/email-templates/installer-transactional"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"

export type ProspectDisputeVerdict = "contacted" | "no_contact" | "withdrawn" | "unclear"

export type ProspectDisputeCheckStatus =
  | "sent"
  | "responded_contacted"
  | "responded_no_contact"
  | "responded_withdrawn"
  | "responded_other"
  | "no_response"

export type ProspectDisputeResponseChannel = "sms" | "email_reply" | "email_click"

const INBOUND_DOMAIN = "inbound.aegissolaire.com"
const UUID_REGEX = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"

interface DisputeVerifyTokenPayload {
  did: string
  lid: string
  exp: number
}

function getDisputeVerifySecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.RESEND_API_KEY ||
    "aegis-solaire-dispute-verify-dev-secret-2026"
  )
}

function signTokenPayload(encoded: string): string {
  return crypto
    .createHmac("sha256", getDisputeVerifySecret())
    .update(`dispute_verify_v1:${encoded}`)
    .digest("hex")
    .slice(0, 16)
}

export function createDisputeVerifyToken(params: {
  disputeId: string
  leadId: string
  ttlDays?: number
}): string {
  const payload: DisputeVerifyTokenPayload = {
    did: String(params.disputeId).trim(),
    lid: String(params.leadId).trim(),
    exp: Date.now() + (params.ttlDays ?? 14) * 24 * 60 * 60 * 1000,
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  const sig = signTokenPayload(encoded)
  return `${encoded}.${sig}`
}

export function verifyDisputeVerifyToken(
  token: string | null | undefined
): { disputeId: string; leadId: string } | null {
  if (!token || typeof token !== "string") return null
  const idx = token.lastIndexOf(".")
  if (idx <= 0) return null
  const encoded = token.slice(0, idx).trim()
  const sig = token.slice(idx + 1).trim().toLowerCase()
  if (!encoded || sig.length !== 16) return null

  const expected = signTokenPayload(encoded)
  try {
    const ok = crypto.timingSafeEqual(
      Buffer.from(expected, "utf8"),
      Buffer.from(sig, "utf8")
    )
    if (!ok) return null
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<DisputeVerifyTokenPayload>
    if (!parsed?.did || !parsed?.lid) return null
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null
    return {
      disputeId: String(parsed.did),
      leadId: String(parsed.lid),
    }
  } catch {
    return null
  }
}

export function buildDisputeInboundReplyTo(disputeId: string): string {
  return `suivi+${String(disputeId).trim()}@${INBOUND_DOMAIN}`
}

export function normalizeEmailAddr(raw: string | null | undefined): string {
  const s = String(raw || "").trim()
  const match = s.match(/<([^>]+)>/)
  return (match ? match[1] : s).trim().toLowerCase()
}

export function extractDisputeIdFromInboundRecipients(
  recipients: string[] | string | undefined
): string | null {
  const list = Array.isArray(recipients) ? recipients : recipients ? [recipients] : []
  const re = new RegExp(`^suivi\\+(${UUID_REGEX})@${INBOUND_DOMAIN.replace(".", "\\.")}$`, "i")
  for (const entry of list) {
    const addr = normalizeEmailAddr(entry)
    const m = addr.match(re)
    if (m?.[1]) return m[1].toLowerCase()
  }
  return null
}

export function isDisputeInboundFallbackRecipient(
  recipients: string[] | string | undefined
): boolean {
  const list = Array.isArray(recipients) ? recipients : recipients ? [recipients] : []
  return list.some((entry) => normalizeEmailAddr(entry) === `suivi@${INBOUND_DOMAIN}`)
}

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim()
}

/**
 * Supprime les citations historiques d'une réponse e-mail (Gmail, Outlook, Apple Mail)
 * pour ne conserver que le message fraîchement rédigé par le prospect.
 */
export function stripEmailQuotedReply(rawText: string | null | undefined): string {
  const lines = String(rawText ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")

  const cutMarkers = [
    /^le\s+.+\s+a\s+ecrit\s*:?$/i,
    /^le\s+.+\s+a\s+écrit\s*:?$/i,
    /^on\s+.+\s+wrote\s*:?$/i,
    /^from:\s+/i,
    /^de\s*:\s+/i,
    /^envoy[eé]\s*:\s+/i,
    /^sent:\s+/i,
    /^-{2,}\s*(?:message d'origine|original message|forwarded message)/i,
    /^_{5,}$/,
    /^>+\s*/,
  ]

  const kept: string[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith(">")) break
    if (cutMarkers.some((re) => re.test(trimmed))) break
    kept.push(line)
  }

  return kept.join("\n").trim()
}

function normalizeClassificationText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

export function classifyProspectDisputeReply(rawText: string | null | undefined): {
  verdict: ProspectDisputeVerdict
  cleanedText: string
  matchedRule: string
} {
  const cleanedText = stripEmailQuotedReply(rawText)
  const norm = normalizeClassificationText(cleanedText)

  if (!norm) {
    return { verdict: "unclear", cleanedText, matchedRule: "empty" }
  }

  // 1. Choix numériques explicites (réponse rapide SMS / e-mail 1, 2, 3)
  if (/^(?:choix\s*)?1(?:\b|[.)\s-])/.test(norm)) {
    return { verdict: "contacted", cleanedText, matchedRule: "digit_1" }
  }
  if (/^(?:choix\s*)?2(?:\b|[.)\s-])/.test(norm)) {
    return { verdict: "no_contact", cleanedText, matchedRule: "digit_2" }
  }
  if (/^(?:choix\s*)?3(?:\b|[.)\s-])/.test(norm)) {
    return { verdict: "withdrawn", cleanedText, matchedRule: "digit_3" }
  }

  // 2. Abandon / changement d'avis / déjà équipé
  const withdrawnPatterns: Array<[RegExp, string]> = [
    [/\babandonn(?:e|ons|er)?\b/, "withdrawn_abandon"],
    [/\bannul(?:e|er|ons)?\b/, "withdrawn_annule"],
    [/\bplus\s+interesse(?:e|s)?\b/, "withdrawn_plus_interesse"],
    [/\bpas\s+interesse(?:e|s)?\b/, "withdrawn_pas_interesse"],
    [/\bchange\s+d\s+avis\b/, "withdrawn_change_avis"],
    [/\bne\s+souhaite\s+plus\b/, "withdrawn_ne_souhaite_plus"],
    [/\bdeja\s+equipe\b/, "withdrawn_deja_equipe"],
    [/\bdeja\s+signe\b/, "withdrawn_deja_signe"],
    [/\bautre\s+installateur\b/, "withdrawn_autre_installateur"],
    [/\bclotur(?:er|ez|e)\b/, "withdrawn_cloturer"],
    [/\blaissez\s+tomber\b/, "withdrawn_laissez_tomber"],
    [/\b(?:pas\s+de\s+suite|sans\s+suite|projet\s+arrete)\b/, "withdrawn_sans_suite"],
  ]
  for (const [re, rule] of withdrawnPatterns) {
    if (re.test(norm)) {
      return { verdict: "withdrawn", cleanedText, matchedRule: rule }
    }
  }

  // 3. Absence de contact (évalué avant `contacted` pour éviter les faux positifs sur négations)
  const noContactPatterns: Array<[RegExp, string]> = [
    [/^non\b/, "no_contact_non_start"],
    [/^no\b/, "no_contact_no_start"],
    [/\baucun\s+contact\b/, "no_contact_aucun_contact"],
    [/\baucune\s+nouvelle\b/, "no_contact_aucune_nouvelle"],
    [/\bpas\s+(?:eu\s+)?de\s+nouvelle(?:s)?\b/, "no_contact_pas_de_nouvelle"],
    [/\bpersonne\s+(?:ne\s+)?m\s+a\b/, "no_contact_personne_ma"],
    [/\bjamais\s+(?:appele|contacte|recu)\b/, "no_contact_jamais"],
    [/\brien\s+recu\b/, "no_contact_rien_recu"],
    [/\bpas\s+(?:ete\s+)?contacte\b/, "no_contact_pas_contacte"],
    [/\bpas\s+(?:ete\s+)?appele\b/, "no_contact_pas_appele"],
    [/\baucun\s+(?:appel|message|mail|email|sms|whatsapp)\b/, "no_contact_aucun_canal"],
    [/\btoujours\s+pas\b/, "no_contact_toujours_pas"],
    [/\bj\s+attends\s+toujours\b/, "no_contact_attends"],
    [/\bni\s+(?:appel|mail|sms|whatsapp)\b/, "no_contact_ni"],
  ]
  for (const [re, rule] of noContactPatterns) {
    if (re.test(norm)) {
      return { verdict: "no_contact", cleanedText, matchedRule: rule }
    }
  }

  // 4. Contact effectif confirmé par le prospect
  const contactedPatterns: Array<[RegExp, string]> = [
    [/^oui\b/, "contacted_oui_start"],
    [/^yes\b/, "contacted_yes_start"],
    [/^ok\b/, "contacted_ok_start"],
    [/\bbien\s+recu\b/, "contacted_bien_recu"],
    [/\bbien\s+ete\s+contacte\b/, "contacted_bien_ete_contacte"],
    [/\bdeja\s+contacte\b/, "contacted_deja_contacte"],
    [/\bj\s+ai\s+ete\s+contacte\b/, "contacted_jai_ete_contacte"],
    [/\b(?:on|il|ils)\s+m\s+(?:a|ont)\s+(?:appele|contacte|ecrit|envoye)\b/, "contacted_on_ma"],
    [/\bm\s+(?:a|ont)\s+(?:appele|contacte)\b/, "contacted_ma"],
    [/\bj\s+ai\s+eu\s+(?:un\s+appel|des\s+nouvelles|un\s+contact)\b/, "contacted_jai_eu"],
    [/\b(?:j\s+ai\s+recu|recu)\s+(?:le\s+|un\s+)?devis\b/, "contacted_devis_recu"],
    [/\bdevis\s+recu\b/, "contacted_devis_recu_2"],
    [/\btrop\s+cher\b/, "contacted_trop_cher"],
    [/\bon\s+s\s+est\s+parle\b/, "contacted_parle"],
    [/\b(?:rendez[\s-]vous|rdv|visite\s+technique)\b/, "contacted_rdv"],
    [/\beffectivement\b/, "contacted_effectivement"],
  ]
  for (const [re, rule] of contactedPatterns) {
    if (re.test(norm)) {
      return { verdict: "contacted", cleanedText, matchedRule: rule }
    }
  }

  return { verdict: "unclear", cleanedText, matchedRule: "fallback_unclear" }
}

export function buildDisputeProspectCheckSms(params: {
  city?: string | null
  province?: string | null
}): string {
  const place =
    params.city?.trim() ||
    (params.province ? getProvinceDisplayLabel(params.province) : "Wallonie")
  return `Aegis Solaire : nous veillons sur votre projet solaire a ${place}. Avez-vous ete contacte par l'installateur RESCERT ? Repondez 1 (Oui, contacte), 2 (Non, aucun contact) ou 3 (Projet arrete).`
}

export function buildDisputeProspectCheckEmail(params: {
  disputeId: string
  leadId: string
  firstName?: string | null
  city?: string | null
  province?: string | null
  partnerCompanyName?: string | null
  siteBaseUrl?: string
}): {
  subject: string
  text: string
  html: string
  replyTo: string
} {
  const baseUrl = (params.siteBaseUrl ?? getEmailSiteBaseUrl()).replace(/\/$/, "")
  const firstName = params.firstName?.trim() || "Bonjour"
  const cityLabel =
    params.city?.trim() ||
    (params.province ? getProvinceDisplayLabel(params.province) : "Wallonie")
  const leadRefCode = String(params.leadId).slice(0, 8).toUpperCase()
  const token = createDisputeVerifyToken({
    disputeId: params.disputeId,
    leadId: params.leadId,
  })
  const replyTo = buildDisputeInboundReplyTo(params.disputeId)
  const partnerLabel = params.partnerCompanyName?.trim()
    ? `l'installateur certifié RESCERT ${params.partnerCompanyName.trim()}`
    : "l'installateur certifié RESCERT sélectionné pour votre dossier"

  const buildChoiceUrl = (choice: "contacted" | "no_contact" | "withdrawn") =>
    `${baseUrl}/api/leads/dispute-verify?t=${encodeURIComponent(token)}&choice=${choice}`

  const urlContacted = buildChoiceUrl("contacted")
  const urlNoContact = buildChoiceUrl("no_contact")
  const urlWithdrawn = buildChoiceUrl("withdrawn")

  const subject = `${firstName}, suivi rapide de votre étude solaire à ${cityLabel}`

  const choices: Array<{
    href: string
    label: string
    bg: string
    color: string
  }> = [
    {
      href: urlContacted,
      label: "1. Oui, j'ai bien été contacté par l'installateur →",
      bg: "#E8F2ED",
      color: "#1D5D45",
    },
    {
      href: urlNoContact,
      label: "2. Non, je n'ai reçu aucun contact (je souhaite toujours une étude) →",
      bg: "#FFF5DF",
      color: "#684916",
    },
    {
      href: urlWithdrawn,
      label: "3. Je ne souhaite plus donner suite à ce projet →",
      bg: "#F6F8FA",
      color: "#4D6374",
    },
  ]

  const bodyHtml = `
    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Bonjour ${escapeEmailHtml(firstName)},
    </p>
    <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Rapide vérification sur votre demande solaire à <strong>${escapeEmailHtml(cityLabel)}</strong> : avez-vous bien été contacté par <strong>${escapeEmailHtml(partnerLabel)}</strong> ? Cliquez simplement sur votre situation :
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 8px; width: 100%; border-collapse: separate; border-spacing: 0 8px;">
      ${choices
        .map(
          (c) => `<tr>
            <td style="padding: 12px 14px; border: 1px solid #DCE5EB; border-radius: 8px; background-color: ${c.bg};">
              <a href="${escapeEmailHtml(c.href)}" style="display: block; font-size: 14px; font-weight: bold; color: ${c.color}; text-decoration: none;">
                ${escapeEmailHtml(c.label)}
              </a>
            </td>
          </tr>`
        )
        .join("")}
    </table>

    ${renderCalloutBox({
      label: "Réponse directe par e-mail également prise en compte",
      value:
        "Vous pouvez aussi répondre directement à cet e-mail en indiquant 1, 2, 3 ou quelques mots : votre retour est traité automatiquement.",
      tone: "info",
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `Suivi qualité Aegis Solaire (${cityLabel}) : avez-vous bien été contacté ?`,
    reference: `Dossier #${leadRefCode}`,
    context: "Aegis Solaire · Vérification rapide",
    contextColor: "#1d5d45",
    headline: "Avez-vous bien été contacté ?",
    subtitle: `${cityLabel} · Réponse en 1 clic`,
    bodyHtml,
    logoHref: baseUrl,
    footerLinks: [
      { label: "Contacter l'équipe", href: "mailto:contact@aegissolaire.com" },
      { label: "Vérifier un devis", href: `${baseUrl}/verifier-mon-devis` },
    ],
  })

  const text = `AEGIS SOLAIRE — VÉRIFICATION RAPIDE
Dossier #${leadRefCode} (${cityLabel})

Bonjour ${firstName},

Rapide vérification sur votre demande solaire à ${cityLabel} : avez-vous bien été contacté par ${partnerLabel} ?
Répondez en 1 clic ou en répondant directement à cet e-mail avec le chiffre 1, 2 ou 3 :

1. Oui, j'ai bien été contacté par l'installateur :
${urlContacted}

2. Non, je n'ai reçu aucun contact (je souhaite toujours une étude) :
${urlNoContact}

3. Je ne souhaite plus donner suite à ce projet :
${urlWithdrawn}

Service 100 % gratuit et sans engagement · Zéro centre d'appels.
L'équipe Support Aegis Solaire · contact@aegissolaire.com
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
`.trim()

  return { subject, text, html, replyTo }
}

export type AutoDisputeVerificationSkipReason =
  | "not_unreachable"
  | "test_partner"
  | "showcase_lead"
  | "already_active"
  | "no_reachable_channel"

/**
 * Détermine si une contre-vérification prospect (SMS et/ou e-mail) doit être
 * déclenchée automatiquement à l'ouverture d'un litige partenaire, et sur quels canaux.
 */
export function resolveAutoDisputeVerificationChannels(params: {
  reason: string
  partnerIsTest?: boolean | null
  hasActiveProspectCheck?: boolean
  lead?: {
    phone?: string | null
    email?: string | null
    phone_line_type?: string | null
    phone_verified?: boolean | null
    email_verified?: boolean | null
    email_bounced_at?: string | null
    qualification_metadata?: {
      is_showcase?: boolean | null
      twilioLookup?: {
        valid?: boolean | null
        lineType?: string | null
      } | null
      verifications?: {
        twilioLookup?: {
          valid?: boolean | null
          lineType?: string | null
        } | null
        emailMx?: {
          valid?: boolean | null
          isDisposable?: boolean | null
        } | null
      } | null
    } | null
  } | null
}): {
  shouldSend: boolean
  channels: Array<"sms" | "email">
  skipReason?: AutoDisputeVerificationSkipReason
} {
  if (params.reason !== "unreachable") {
    return { shouldSend: false, channels: [], skipReason: "not_unreachable" }
  }
  if (params.partnerIsTest === true) {
    return { shouldSend: false, channels: [], skipReason: "test_partner" }
  }
  if (params.lead?.qualification_metadata?.is_showcase === true) {
    return { shouldSend: false, channels: [], skipReason: "showcase_lead" }
  }
  if (params.hasActiveProspectCheck === true) {
    return { shouldSend: false, channels: [], skipReason: "already_active" }
  }

  const channels: Array<"sms" | "email"> = []
  const lead = params.lead
  const meta = lead?.qualification_metadata
  const lookup = meta?.verifications?.twilioLookup ?? meta?.twilioLookup ?? null
  const emailMx = meta?.verifications?.emailMx ?? null

  const rawPhone = typeof lead?.phone === "string" ? lead.phone.trim() : ""
  const lineType = String(lead?.phone_line_type || lookup?.lineType || "")
    .trim()
    .toLowerCase()
  const isLandline = lineType === "landline" || lineType === "fixed"
  const phoneLookupInvalid = lookup?.valid === false
  if (rawPhone && !phoneLookupInvalid && !isLandline) {
    channels.push("sms")
  }

  const rawEmail = typeof lead?.email === "string" ? lead.email.trim() : ""
  const hasBounced = Boolean(lead?.email_bounced_at)
  const emailInvalid = emailMx?.valid === false || emailMx?.isDisposable === true
  if (rawEmail && rawEmail.includes("@") && !hasBounced && !emailInvalid) {
    channels.push("email")
  }

  if (channels.length === 0) {
    return { shouldSend: false, channels: [], skipReason: "no_reachable_channel" }
  }

  return { shouldSend: true, channels }
}

export async function sendDisputeProspectVerification(params: {
  disputeId: string
  supabase?: SupabaseClient
  channels?: Array<"sms" | "email">
}): Promise<{
  ok: boolean
  sentChannels: Array<"sms" | "email">
  smsSid?: string | null
  smsSkippedReason?: string | null
  emailSent: boolean
  error?: string
}> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const channels = params.channels ?? ["sms", "email"]

  const { data: dispute, error: dErr } = await supabase
    .from("lead_disputes")
    .select(
      "id, lead_id, partner_id, status, leads(id, first_name, last_name, email, phone, city, province), partners(company_name)"
    )
    .eq("id", params.disputeId)
    .single()

  if (dErr || !dispute) {
    return { ok: false, sentChannels: [], emailSent: false, error: "Réclamation introuvable" }
  }

  const lead = (Array.isArray((dispute as any).leads)
    ? (dispute as any).leads[0]
    : (dispute as any).leads) as {
    id?: string
    first_name?: string | null
    last_name?: string | null
    email?: string | null
    phone?: string | null
    city?: string | null
    province?: string | null
  } | null

  const partner = (Array.isArray((dispute as any).partners)
    ? (dispute as any).partners[0]
    : (dispute as any).partners) as { company_name?: string | null } | null

  if (!lead) {
    return { ok: false, sentChannels: [], emailSent: false, error: "Prospect introuvable" }
  }

  const sentChannels: Array<"sms" | "email"> = []
  let smsSid: string | null = null
  let smsSkippedReason: string | null = null
  let emailSent = false

  if (channels.includes("sms") && lead.phone) {
    const smsBody = buildDisputeProspectCheckSms({
      city: lead.city,
      province: lead.province,
    })
    const smsRes = await safeSendTransactionalSms({
      toPhone: lead.phone,
      body: smsBody,
      audience: "prospect",
      email: lead.email,
      leadId: String(dispute.lead_id),
      context: "DISPUTE_PROSPECT_VERIFICATION",
      includeStopLink: false,
      supabase,
    })
    if (smsRes.sent) {
      sentChannels.push("sms")
      smsSid = smsRes.sid ?? null
    } else {
      smsSkippedReason = smsRes.skippedReason || smsRes.error || "SMS_NOT_SENT"
    }
  }

  const resendApiKey = (process.env.RESEND_API_KEY ?? "").trim()
  if (channels.includes("email") && lead.email && resendApiKey) {
    try {
      const resend = new Resend(resendApiKey)
      const blacklistSet = await loadGlobalEmailBlacklist(supabase)
      const fromAddr = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
      const built = buildDisputeProspectCheckEmail({
        disputeId: String(dispute.id),
        leadId: String(dispute.lead_id),
        firstName: lead.first_name,
        city: lead.city,
        province: lead.province,
        partnerCompanyName: partner?.company_name,
      })

      const emailRes = await safeSendResendEmail(
        resend,
        {
          from: `Aegis Solaire — Suivi Qualité <${fromAddr}>`,
          replyTo: built.replyTo,
          to: lead.email,
          subject: built.subject,
          text: built.text,
          html: built.html,
        },
        {
          supabase,
          blacklistSet,
          context: "DISPUTE_PROSPECT_VERIFICATION",
        }
      )

      if (!emailRes.blocked && !emailRes.error) {
        sentChannels.push("email")
        emailSent = true
      }
    } catch (err) {
      console.warn("[dispute-prospect-verification] email send failed:", err)
    }
  }

  const nowIso = new Date().toISOString()
  if (sentChannels.length > 0) {
    await supabase
      .from("lead_disputes")
      .update({
        prospect_check_status: "sent",
        prospect_check_sent_at: nowIso,
        prospect_check_channels: sentChannels,
      })
      .eq("id", dispute.id)

    try {
      await supabase.from("audit_log").insert({
        admin_email: "system@aegissolaire.com",
        action: "DISPUTE_PROSPECT_VERIFICATION_SENT",
        entity_type: "lead_disputes",
        entity_id: String(dispute.id),
        details: {
          lead_id: dispute.lead_id,
          channels: sentChannels,
          sms_sid: smsSid,
          email_sent: emailSent,
        },
      })
    } catch {
      /* silent */
    }
  }

  return {
    ok: sentChannels.length > 0,
    sentChannels,
    smsSid,
    smsSkippedReason,
    emailSent,
    ...(sentChannels.length === 0
      ? { error: smsSkippedReason || "Aucun canal prospect joignable ou envoyé" }
      : {}),
  }
}

function getChannelLabel(channel: ProspectDisputeResponseChannel): string {
  if (channel === "sms") return "SMS"
  if (channel === "email_click") return "clic e-mail"
  return "réponse e-mail"
}

function mapVerdictToStatus(verdict: ProspectDisputeVerdict): ProspectDisputeCheckStatus {
  if (verdict === "contacted") return "responded_contacted"
  if (verdict === "no_contact") return "responded_no_contact"
  if (verdict === "withdrawn") return "responded_withdrawn"
  return "responded_other"
}

function buildConfirmationMessageForProspect(verdict: ProspectDisputeVerdict): string {
  if (verdict === "contacted") {
    return "Aegis Solaire : merci pour votre confirmation. Nous restons de votre cote pour que votre projet soit etudie au meilleur prix sans compromis qualite."
  }
  if (verdict === "no_contact") {
    return "Aegis Solaire : merci pour votre retour. Nous alertons immediatement notre cellule qualite et l'installateur RESCERT pour vous recontacter par ecrit sous 24 h."
  }
  if (verdict === "withdrawn") {
    return "Aegis Solaire : bien note, nous cloturons votre suivi. Vous ne recevrez plus de relance pour ce dossier."
  }
  return "Aegis Solaire : merci pour votre message, notre cellule qualite l'a bien enregistre et veille sur votre dossier."
}

function buildPartnerReachableNoticeEmail(params: {
  leadId: string
  companyName: string
  prospectName: string | null
  prospectLocation: string | null
  contactPreference?: string | null
}): { subject: string; text: string; html: string } {
  const baseUrl = getEmailSiteBaseUrl()
  const leadUrl = `${baseUrl}/partenaires/dashboard?lead=${encodeURIComponent(params.leadId)}`
  const leadRefCode = params.leadId.slice(0, 8).toUpperCase()
  const prospectLabel = params.prospectName || `Dossier #${leadRefCode}`
  const isWrittenFirst = params.contactPreference !== "direct_call"

  const subject = `Suite de votre réclamation — ${prospectLabel} est joignable (retour prospect)`
  const bodyHtml = `
    ${renderCalloutBox({
      label: "Contrôle qualité Aegis Solaire",
      value: `Le prospect (${prospectLabel}) vient de répondre à notre contrôle automatique et indique n'avoir reçu aucun contact à ce stade tout en restant pleinement intéressé par une étude solaire.`,
      tone: "warning",
    })}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 14px; border-top: 1px solid #e4edf1;">
          ${renderSpecsTable([
            { label: "Dossier", value: prospectLabel },
            ...(params.prospectLocation ? [{ label: "Localisation", value: params.prospectLocation }] : []),
            {
              label: "Canal recommandé",
              value: isWrittenFirst
                ? "Approche écrite d'abord (SMS / WhatsApp / E-mail)"
                : "Appel téléphonique ou message écrit",
            },
          ])}
        </td>
      </tr>
    </table>
    ${renderActionBox({
      kicker: "Dossier toujours actif dans votre CRM",
      title: "Vous pouvez reprendre le contact dès maintenant",
      subtext: "En cas d'absence persistante malgré une nouvelle tentative écrite + appel, répondez à contact@aegissolaire.com.",
      ctaLabel: "Ouvrir le dossier dans le CRM →",
      ctaUrl: leadUrl,
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `${prospectLabel} a confirmé être joignable et attendre un contact.`,
    reference: `Dossier #${leadRefCode}`,
    context: "Garantie Lead Conforme · Contrôle Qualité",
    contextColor: "#89610e",
    headline: "Prospect joignable confirmé",
    subtitle: `${params.companyName} · ${prospectLabel}`,
    statusPill: { text: "Contact en attente côté prospect", tone: "warning" },
    bodyHtml,
    footerLinks: [
      { label: "Support Aegis Solaire", href: "mailto:contact@aegissolaire.com" },
      { label: "Ouvrir mon espace", href: leadUrl },
    ],
  })

  const text = `AEGIS SOLAIRE — CONTRÔLE QUALITÉ LITIGE
Dossier #${leadRefCode}

Bonjour ${params.companyName},

Suite à votre réclamation sur le dossier ${prospectLabel}, notre contrôle qualité automatique vient de recevoir une réponse directe du prospect.
Le prospect confirme être joignable et indique ne pas encore avoir reçu de prise de contact.

${isWrittenFirst ? "Rappel important : ce dossier mentionne « Approche écrite d'abord » (SMS, WhatsApp ou e-mail avant ou en complément des appels)." : ""}

Nous vous invitons à reprendre contact dès maintenant depuis votre CRM : ${leadUrl}

L'équipe Support Aegis Solaire · contact@aegissolaire.com
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
`.trim()

  return { subject, text, html }
}

export async function recordProspectDisputeVerificationReply(params: {
  disputeId: string
  channel: ProspectDisputeResponseChannel
  verdictOverride?: Exclude<ProspectDisputeVerdict, "unclear">
  rawText: string
  senderInfo?: string | null
  supabase?: SupabaseClient
}): Promise<{
  ok: boolean
  verdict: ProspectDisputeVerdict
  autoRejected: boolean
  prospectConfirmationMessage: string
  error?: string
}> {
  const supabase = params.supabase ?? createServiceRoleClient()

  const { data: dispute, error: dErr } = await supabase
    .from("lead_disputes")
    .select(
      "id, lead_id, partner_id, reason, status, admin_notes, prospect_check_status, prospect_check_responded_at, leads(id, first_name, last_name, company, segment, province, email, phone, contact_preference), partners(id, company_name, email)"
    )
    .eq("id", params.disputeId)
    .single()

  if (dErr || !dispute) {
    return {
      ok: false,
      verdict: "unclear",
      autoRejected: false,
      prospectConfirmationMessage: buildConfirmationMessageForProspect("unclear"),
      error: "Réclamation introuvable",
    }
  }

  const lead = (Array.isArray((dispute as any).leads)
    ? (dispute as any).leads[0]
    : (dispute as any).leads) as {
    id?: string
    first_name?: string | null
    last_name?: string | null
    company?: string | null
    segment?: string | null
    province?: string | null
    email?: string | null
    phone?: string | null
    contact_preference?: string | null
  } | null

  const partner = (Array.isArray((dispute as any).partners)
    ? (dispute as any).partners[0]
    : (dispute as any).partners) as {
    id?: string
    company_name?: string | null
    email?: string | null
  } | null

  const classified = params.verdictOverride
    ? {
        verdict: params.verdictOverride,
        cleanedText: params.rawText.trim(),
        matchedRule: "explicit_click",
      }
    : classifyProspectDisputeReply(params.rawText)

  const verdict = classified.verdict
  const checkStatus = mapVerdictToStatus(verdict)
  const channelLabel = getChannelLabel(params.channel)
  const nowIso = new Date().toISOString()
  const rawStored = (classified.cleanedText || params.rawText || "").trim().slice(0, 1000)

  const isStillOpen =
    dispute.status === "pending" || dispute.status === "info_requested"
  const shouldAutoReject =
    isStillOpen &&
    verdict === "contacted" &&
    (dispute.reason === "unreachable" || dispute.reason === "wrong_number")

  const fullName = [lead?.first_name, lead?.last_name].filter(Boolean).join(" ").trim()
  const leadCompany = lead?.company?.trim() || ""
  const prospectName =
    lead?.segment === "B2B" && leadCompany
      ? fullName
        ? `${leadCompany} (${fullName})`
        : leadCompany
      : fullName || leadCompany || null
  const prospectLocation = lead?.province ? getProvinceDisplayLabel(lead.province) : null

  const checkSummaryNote = `[Contrôle prospect ${channelLabel}] Verdict : ${verdict}${rawStored ? ` — « ${rawStored.slice(0, 180)} »` : ""}`
  const existingNotes = (dispute.admin_notes || "").trim()

  const autoRejectAdminNotes = `Rejet automatique (Art. 5.4 CGV) : suite au contrôle qualité Aegis Solaire, le prospect a confirmé par ${channelLabel} avoir bien été contacté. Un prospect joint ne relève pas du motif « Injoignable ».`

  const updatePayload: Record<string, unknown> = {
    prospect_check_status: checkStatus,
    prospect_check_responded_at: dispute.prospect_check_responded_at || nowIso,
    prospect_check_response_channel: params.channel,
    prospect_check_response_raw: rawStored || null,
    prospect_check_verdict: verdict,
  }

  if (shouldAutoReject) {
    updatePayload.status = "rejected"
    updatePayload.resolved_at = nowIso
    updatePayload.prospect_check_auto_resolved = true
    updatePayload.admin_notes = autoRejectAdminNotes
  } else if (isStillOpen) {
    updatePayload.admin_notes = existingNotes
      ? `${existingNotes}\n\n${checkSummaryNote}`
      : checkSummaryNote
  }

  await supabase.from("lead_disputes").update(updatePayload).eq("id", dispute.id)

  try {
    await supabase.from("audit_log").insert({
      admin_email: "system@aegissolaire.com",
      action: "DISPUTE_PROSPECT_VERIFICATION_RECEIVED",
      entity_type: "lead_disputes",
      entity_id: String(dispute.id),
      details: {
        lead_id: dispute.lead_id,
        partner_id: dispute.partner_id,
        channel: params.channel,
        verdict,
        matched_rule: classified.matchedRule,
        raw: rawStored,
        auto_rejected: shouldAutoReject,
        sender: params.senderInfo || null,
      },
    })
  } catch {
    /* silent */
  }

  const resendApiKey = (process.env.RESEND_API_KEY ?? "").trim()
  const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"

  if (resendApiKey) {
    const resend = new Resend(resendApiKey)

    // 1. Notifier l'installateur si rejet automatique ou si le prospect confirme être joignable
    if (shouldAutoReject && partner?.email) {
      try {
        const rendered = buildLeadDisputeResolutionEmail({
          leadId: String(dispute.lead_id),
          companyName: partner.company_name || "Partenaire Installateur",
          approved: false,
          adminNotes: autoRejectAdminNotes,
          reasonLabel: dispute.reason || null,
          prospectName,
          prospectLocation,
        })
        await resend.emails.send({
          from: fromEmail,
          replyTo: "contact@aegissolaire.com",
          to: partner.email,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
        })
      } catch {
        /* silent */
      }
    } else if (isStillOpen && verdict === "no_contact" && partner?.email) {
      try {
        const notice = buildPartnerReachableNoticeEmail({
          leadId: String(dispute.lead_id),
          companyName: partner.company_name || "Partenaire Installateur",
          prospectName,
          prospectLocation,
          contactPreference: lead?.contact_preference,
        })
        await resend.emails.send({
          from: fromEmail,
          replyTo: "contact@aegissolaire.com",
          to: partner.email,
          subject: notice.subject,
          text: notice.text,
          html: notice.html,
        })
      } catch {
        /* silent */
      }
    }

    // 2. Alerte admin immédiate avec le verbatim et l'action prise
    try {
      const baseUrl = getEmailSiteBaseUrl()
      const adminDisputesUrl = `${baseUrl}/admin/disputes`
      const leadRefCode = String(dispute.lead_id).slice(0, 8).toUpperCase()
      const verdictLabel =
        verdict === "contacted"
          ? "CONTACTÉ CONFIRMÉ (Rejet auto Art. 5.4 / Alerte Art. 5.6)"
          : verdict === "no_contact"
            ? "AUCUN CONTACT REÇU (Prospect joignable !)"
            : verdict === "withdrawn"
              ? "PROJET ARRÊTÉ / ABANDONNÉ"
              : "RÉPONSE LIBRE À LIRE (Prospect joignable !)"

      const adminSubject = `[Contrôle Prospect · ${verdict.toUpperCase()}] ${prospectName || `#${leadRefCode}`} vs ${partner?.company_name || "Partenaire"}`
      const adminText = [
        `Réponse prospect reçue automatiquement (${channelLabel}) sur le litige #${String(dispute.id).slice(0, 8).toUpperCase()} :`,
        "",
        `- Prospect : ${prospectName || `#${leadRefCode}`} (${prospectLocation || "Wallonie"})`,
        `- Installateur contestataire : ${partner?.company_name || "N/A"} (${partner?.email || "N/A"})`,
        `- Canal de réponse : ${channelLabel}`,
        `- Verdict automatique : ${verdictLabel}`,
        `- Statut du litige : ${shouldAutoReject ? "REJETÉ AUTOMATIQUEMENT" : dispute.status}`,
        `- Verbatim prospect : "${rawStored || "(clic 1-clic)"}"`,
        "",
        `Ouvrir l'arbitrage admin : ${adminDisputesUrl}`,
      ].join("\n")

      await resend.emails.send({
        from: fromEmail,
        to: getAdminAlertRecipients(),
        subject: adminSubject,
        text: adminText,
      })
    } catch {
      /* silent */
    }
  }

  try {
    const { revalidateTag, revalidatePath } = await import("next/cache")
    revalidateTag("admin-badges", "max")
    revalidateTag("admin-kpis", "max")
    revalidatePath("/admin", "layout")
    revalidatePath("/partenaires/dashboard")
  } catch {
    /* hors contexte Next route (ex. script CLI) */
  }

  return {
    ok: true,
    verdict,
    autoRejected: shouldAutoReject,
    prospectConfirmationMessage: buildConfirmationMessageForProspect(verdict),
  }
}
