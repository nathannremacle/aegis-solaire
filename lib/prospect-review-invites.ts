import { Resend } from "resend"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { loadGlobalEmailBlacklist } from "@/lib/email-blacklist"
import { getEmailSiteBaseUrl } from "@/lib/email-templates/installer-email-layout"
import { renderProspectReviewInviteEmail } from "@/lib/email-templates/prospect-review-invite-email"

const ELIGIBLE_STATUSES = [
  "report_sent",
  "archived_fair_price",
  "published_counter_offer",
] as const

const MIN_DELAY_MS = 48 * 60 * 60 * 1000 // J+2 après envoi du rapport d'audit
const MAX_LOOKBACK_MS = 60 * 24 * 60 * 60 * 1000 // Ne pas solliciter de vieux dossiers > 60 jours

export interface ReviewPlatformConfig {
  configured: boolean
  platformName: string
  reviewUrl: string | null
}

export interface ReviewInviteRunResult {
  action: "prospect_review_invites"
  status:
    | "ok"
    | "skipped_missing_review_url"
    | "skipped_missing_columns"
    | "skipped_missing_resend_key"
    | "skipped_blacklist_unavailable"
  platformName: string
  dryRun: boolean
  eligibleCount: number
  sentCount: number
  skippedCount: number
  previews: Array<{
    email: string
    auditIds: string[]
    quoteCount: number
    subject: string
    detail: string
  }>
}

/**
 * Résout la plateforme d'avis active (Google Business Profile recommandé par défaut).
 * Configurable sans redévelopper via GOOGLE_REVIEW_URL / NEXT_PUBLIC_GOOGLE_REVIEW_URL / REVIEW_PLATFORM_URL.
 */
export function resolveReviewPlatformConfig(): ReviewPlatformConfig {
  const rawUrl = (
    process.env.GOOGLE_REVIEW_URL ||
    process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL ||
    process.env.REVIEW_PLATFORM_URL ||
    ""
  ).trim()

  const platformName = (process.env.REVIEW_PLATFORM_NAME || "Google").trim() || "Google"

  if (!rawUrl) {
    return { configured: false, platformName, reviewUrl: null }
  }

  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { configured: false, platformName, reviewUrl: null }
    }
    return { configured: true, platformName, reviewUrl: parsed.toString() }
  } catch {
    return { configured: false, platformName, reviewUrl: null }
  }
}

interface PendingAuditRow {
  id: string
  lead_id: string | null
  email: string
  phone: string | null
  postal_code: string | null
  city: string | null
  status: string
  report_sent_at: string
}

/**
 * Invitations d'avis publiques 100 % conformes (ZÉRO review gating) :
 * - Envoie la même invitation neutre à 100 % des prospects ayant reçu un audit de devis >= 48 h,
 *   quel que soit le verdict (`archived_fair_price`, `report_sent`, `published_counter_offer`).
 * - Déduplication stricte par e-mail (1 seule invitation max par personne, même si plusieurs devis déposés).
 * - Respecte la blacklist / opt-out globale.
 */
export async function runProspectReviewInvites(options?: {
  dryRun?: boolean
  maxEmails?: number
}): Promise<ReviewInviteRunResult> {
  const dryRun = options?.dryRun === true
  const maxEmails = options?.maxEmails ?? 20
  const config = resolveReviewPlatformConfig()

  if (!config.configured || !config.reviewUrl) {
    return {
      action: "prospect_review_invites",
      status: "skipped_missing_review_url",
      platformName: config.platformName,
      dryRun,
      eligibleCount: 0,
      sentCount: 0,
      skippedCount: 0,
      previews: [],
    }
  }

  const resendApiKey = process.env.RESEND_API_KEY
  if (!dryRun && !resendApiKey) {
    return {
      action: "prospect_review_invites",
      status: "skipped_missing_resend_key",
      platformName: config.platformName,
      dryRun,
      eligibleCount: 0,
      sentCount: 0,
      skippedCount: 0,
      previews: [],
    }
  }

  const supabase = createServiceRoleClient()
  const siteBaseUrl = getEmailSiteBaseUrl()
  const fromEmail = process.env.RESEND_FROM_EMAIL || "contact@aegissolaire.com"
  const replyToEmail = "contact@aegissolaire.com"
  const resend = resendApiKey ? new Resend(resendApiKey) : null

  const nowMs = Date.now()
  const maxSentAtIso = new Date(nowMs - MIN_DELAY_MS).toISOString()
  const minSentAtIso = new Date(nowMs - MAX_LOOKBACK_MS).toISOString()

  const auditsRes = await supabase
    .from("quote_audits")
    .select("id, lead_id, email, phone, postal_code, city, status, report_sent_at")
    .in("status", [...ELIGIBLE_STATUSES])
    .is("review_invite_sent_at", null)
    .not("report_sent_at", "is", null)
    .lte("report_sent_at", maxSentAtIso)
    .gte("report_sent_at", minSentAtIso)
    .order("report_sent_at", { ascending: true })
    .limit(100)

  if (auditsRes.error) {
    if (String(auditsRes.error.code || "") === "42703") {
      return {
        action: "prospect_review_invites",
        status: "skipped_missing_columns",
        platformName: config.platformName,
        dryRun,
        eligibleCount: 0,
        sentCount: 0,
        skippedCount: 0,
        previews: [],
      }
    }
    throw new Error(auditsRes.error.message)
  }

  const rows = (auditsRes.data || []) as PendingAuditRow[]
  if (rows.length === 0) {
    return {
      action: "prospect_review_invites",
      status: "ok",
      platformName: config.platformName,
      dryRun,
      eligibleCount: 0,
      sentCount: 0,
      skippedCount: 0,
      previews: [],
    }
  }

  let blacklistSet: Set<string>
  try {
    blacklistSet = await loadGlobalEmailBlacklist(supabase)
  } catch (err) {
    console.error("[review-invite] Fail-closed: blacklist unavailable:", err)
    return {
      action: "prospect_review_invites",
      status: "skipped_blacklist_unavailable",
      platformName: config.platformName,
      dryRun,
      eligibleCount: 0,
      sentCount: 0,
      skippedCount: rows.length,
      previews: [],
    }
  }

  // Regrouper par e-mail normalisé : 1 seule invitation même si le prospect a déposé 2+ devis
  const grouped = new Map<string, PendingAuditRow[]>()
  for (const row of rows) {
    const emailNorm = String(row.email || "").trim().toLowerCase()
    if (!emailNorm || !emailNorm.includes("@")) continue
    const list = grouped.get(emailNorm) || []
    list.push(row)
    grouped.set(emailNorm, list)
  }

  const candidateEmails = Array.from(grouped.keys())
  const alreadyInvitedEmails = new Set<string>()

  // Déduplication historique : vérifier si un audit ou lead précédent de ce même e-mail a déjà été invité
  if (candidateEmails.length > 0) {
    const [priorAuditsRes, priorLeadsRes] = await Promise.all([
      supabase
        .from("quote_audits")
        .select("email")
        .in("email", candidateEmails)
        .not("review_invite_sent_at", "is", null),
      supabase
        .from("leads")
        .select("email")
        .in("email", candidateEmails)
        .not("review_invite_sent_at", "is", null),
    ])

    for (const r of (priorAuditsRes.data || []) as Array<{ email?: string | null }>) {
      if (r.email) alreadyInvitedEmails.add(r.email.trim().toLowerCase())
    }
    for (const r of (priorLeadsRes.data || []) as Array<{ email?: string | null }>) {
      if (r.email) alreadyInvitedEmails.add(r.email.trim().toLowerCase())
    }
  }

  let eligibleCount = 0
  let sentCount = 0
  let skippedCount = 0
  const previews: ReviewInviteRunResult["previews"] = []

  for (const [emailNorm, groupRows] of grouped.entries()) {
    if (blacklistSet.has(emailNorm) || alreadyInvitedEmails.has(emailNorm)) {
      skippedCount++
      continue
    }

    eligibleCount++
    if (sentCount >= maxEmails && !dryRun) {
      skippedCount++
      continue
    }

    const primary = groupRows[0]
    const auditIds = groupRows.map((r) => r.id)
    const leadIds = Array.from(new Set(groupRows.map((r) => r.lead_id).filter(Boolean) as string[]))
    const rendered = renderProspectReviewInviteEmail({
      email: emailNorm,
      phone: primary.phone,
      leadId: primary.lead_id,
      auditRef: primary.id.slice(0, 8).toUpperCase(),
      postalCode: primary.postal_code,
      city: primary.city,
      quoteCount: groupRows.length,
      platformName: config.platformName,
      reviewUrl: config.reviewUrl,
      baseUrl: siteBaseUrl,
    })

    previews.push({
      email: emailNorm,
      auditIds,
      quoteCount: groupRows.length,
      subject: rendered.subject,
      detail: `statut=${primary.status} · report_sent_at=${primary.report_sent_at}`,
    })

    if (dryRun || !resend) continue

    try {
      const sendRes = await resend.emails.send({
        from: fromEmail,
        to: emailNorm,
        replyTo: replyToEmail,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
      })

      const emailId = sendRes.data?.id || null
      if (!emailId && sendRes.error) {
        console.error(`[review-invite] Resend error for ${emailNorm}:`, sendRes.error)
        skippedCount++
        continue
      }

      const nowIso = new Date().toISOString()

      await supabase
        .from("quote_audits")
        .update({
          review_invite_sent_at: nowIso,
          review_invite_email_id: emailId,
        })
        .in("id", auditIds)

      if (leadIds.length > 0) {
        await supabase
          .from("leads")
          .update({ review_invite_sent_at: nowIso })
          .in("id", leadIds)
          .is("review_invite_sent_at", null)
      }

      try {
        await supabase.from("audit_log").insert({
          admin_email: "system@aegissolaire.com",
          action: "QUOTE_AUDIT_REVIEW_INVITE_SENT",
          entity_type: "quote_audits",
          entity_id: primary.id,
          details: {
            recipient: emailNorm,
            audit_ids: auditIds,
            lead_ids: leadIds,
            quote_count: groupRows.length,
            platform_name: config.platformName,
            resend_email_id: emailId,
          },
          created_at: nowIso,
        })
      } catch {
        // non-blocking
      }

      sentCount++
    } catch (err) {
      console.error(`[review-invite] Failed for ${emailNorm}:`, err)
      skippedCount++
    }
  }

  return {
    action: "prospect_review_invites",
    status: "ok",
    platformName: config.platformName,
    dryRun,
    eligibleCount,
    sentCount,
    skippedCount,
    previews,
  }
}
