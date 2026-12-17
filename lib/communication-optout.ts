import crypto from "node:crypto"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { normalizeBelgianPhoneToE164 } from "@/lib/partner-notification-prefs"

export type OptoutAudience = "prospect" | "installer"
export type OptoutChannel = "sms" | "email" | "all"

export interface CommunicationOptoutTokenPayload {
  /** audience: prospect | installer */
  a: "p" | "i"
  /** channel: sms | email | all */
  c: OptoutChannel
  /** email (optional) */
  e?: string
  /** phone E.164 (optional) */
  ph?: string
  /** leadId (optional) */
  lid?: string
  /** partnerId (optional) */
  pid?: string
}

export interface DecodedOptoutToken {
  audience: OptoutAudience
  channel: OptoutChannel
  email: string | null
  phoneE164: string | null
  leadId: string | null
  partnerId: string | null
}

function getOptoutSigningSecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.RESEND_API_KEY ||
    "aegis-solaire-comm-optout-dev-secret-2026"
  )
}

export function normalizeOptoutEmail(email?: string | null): string | null {
  const clean = String(email ?? "").toLowerCase().trim()
  return clean && clean.includes("@") ? clean : null
}

export function normalizeOptoutPhone(phone?: string | null): string | null {
  return normalizeBelgianPhoneToE164(phone)
}

function signPayload(encodedPayload: string): string {
  return crypto
    .createHmac("sha256", getOptoutSigningSecret())
    .update(`comm_optout_v1:${encodedPayload}`)
    .digest("hex")
    .slice(0, 16)
}

/**
 * Génère un jeton URL-safe compact (compatible SMS et liens e-mails 1-clic)
 * permettant à tout prospect ou installateur de stopper SMS, e-mails ou dossier sans login.
 */
export function createCommunicationOptoutToken(params: {
  audience: OptoutAudience
  channel?: OptoutChannel
  email?: string | null
  phone?: string | null
  leadId?: string | null
  partnerId?: string | null
}): string {
  const cleanEmail = normalizeOptoutEmail(params.email)
  const cleanPhone = normalizeOptoutPhone(params.phone)
  const payload: CommunicationOptoutTokenPayload = {
    a: params.audience === "installer" ? "i" : "p",
    c: params.channel ?? "sms",
    ...(cleanEmail ? { e: cleanEmail } : {}),
    ...(cleanPhone ? { ph: cleanPhone } : {}),
    ...(params.leadId ? { lid: String(params.leadId).trim() } : {}),
    ...(params.partnerId ? { pid: String(params.partnerId).trim() } : {}),
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  const sig = signPayload(encoded)
  return `${encoded}.${sig}`
}

export function verifyCommunicationOptoutToken(token: string): DecodedOptoutToken | null {
  if (!token || typeof token !== "string") return null
  const dotIdx = token.lastIndexOf(".")
  if (dotIdx <= 0) return null
  const encoded = token.slice(0, dotIdx).trim()
  const sig = token.slice(dotIdx + 1).trim().toLowerCase()
  if (!encoded || !sig || sig.length !== 16) return null

  const expected = signPayload(encoded)
  try {
    const ok = crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(sig, "utf8"))
    if (!ok) return null
    const raw = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<CommunicationOptoutTokenPayload>
    const audience: OptoutAudience = raw.a === "i" ? "installer" : "prospect"
    const channel: OptoutChannel =
      raw.c === "email" || raw.c === "all" || raw.c === "sms" ? raw.c : "sms"
    const email = normalizeOptoutEmail(raw.e)
    const phoneE164 = normalizeOptoutPhone(raw.ph)
    const leadId = typeof raw.lid === "string" && raw.lid.trim() ? raw.lid.trim() : null
    const partnerId = typeof raw.pid === "string" && raw.pid.trim() ? raw.pid.trim() : null
    if (!email && !phoneE164 && !leadId && !partnerId) return null
    return { audience, channel, email, phoneE164, leadId, partnerId }
  } catch {
    return null
  }
}

export function buildShortOptoutUrl(params: {
  baseUrl?: string
  audience: OptoutAudience
  channel?: OptoutChannel
  email?: string | null
  phone?: string | null
  leadId?: string | null
  partnerId?: string | null
}): string {
  const base = (
    params.baseUrl ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://www.aegissolaire.com"
  ).replace(/\/$/, "")
  const token = createCommunicationOptoutToken(params)
  return `${base}/stop/${token}`
}

function isMissingRelationError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  return (
    err.code === "42P01" ||
    Boolean(err.message && /communication_optouts.*does not exist|relation .* does not exist/i.test(err.message))
  )
}

/**
 * Enregistre un désengagement (SMS, e-mail, pause 30j ou clôture dossier prospect)
 * de manière idempotente dans communication_optouts, audit_log et tables associées.
 */
export async function recordCommunicationOptout(params: {
  audience: OptoutAudience
  channel: OptoutChannel
  email?: string | null
  phone?: string | null
  leadId?: string | null
  partnerId?: string | null
  pauseDays?: number | null
  closeLead?: boolean
  reason?: string | null
  source?: string
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<{ ok: boolean; closedLead: boolean }> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const cleanEmail = normalizeOptoutEmail(params.email)
  const cleanPhone = normalizeOptoutPhone(params.phone)
  const pauseUntil =
    typeof params.pauseDays === "number" && params.pauseDays > 0
      ? new Date(Date.now() + params.pauseDays * 24 * 60 * 60 * 1000).toISOString()
      : null

  // 1. Insertion dans communication_optouts (tolérante si migration en attente)
  try {
    const { error: insertErr } = await supabase.from("communication_optouts").insert({
      audience: params.audience,
      channel: params.channel,
      email_normalized: cleanEmail,
      phone_e164: cleanPhone,
      lead_id: params.leadId ?? null,
      partner_id: params.partnerId ?? null,
      pause_until: pauseUntil,
      reason: params.reason ? String(params.reason).slice(0, 300) : null,
      source: params.source || "one_click_link",
      updated_at: new Date().toISOString(),
    })
    if (insertErr && !isMissingRelationError(insertErr)) {
      console.error("[communication-optout] insert warning:", insertErr.message)
    }
  } catch (err) {
    console.warn("[communication-optout] table insert skipped:", err)
  }

  // 2. Journalisation audit_log (sert aussi de fallback immédiat fail-closed si la migration SQL n'est pas encore appliquée)
  const auditEntity = cleanEmail || cleanPhone || params.leadId || params.partnerId || "unknown"
  try {
    await supabase.from("audit_log").insert({
      admin_email: "system@aegissolaire.com",
      action:
        params.channel === "sms"
          ? "SMS_OPTOUT"
          : params.audience === "installer" && (params.channel === "all" || params.channel === "email")
            ? "RESCERT_OUTREACH_OPTOUT"
            : "EMAIL_BLACKLISTED",
      entity_type: params.audience,
      entity_id: cleanEmail || auditEntity,
      details: {
        audience: params.audience,
        channel: params.channel,
        email: cleanEmail,
        phone_e164: cleanPhone,
        lead_id: params.leadId ?? null,
        partner_id: params.partnerId ?? null,
        pause_until: pauseUntil,
        close_lead: Boolean(params.closeLead),
        source: params.source || "one_click_link",
      },
    })
  } catch (err) {
    console.warn("[communication-optout] audit_log warning:", err)
  }

  // 3. Synchronisation directe sur partners si installateur inscrit (y compris lors d'un STOP par téléphone uniquement)
  if (params.audience === "installer" && (params.partnerId || cleanEmail || cleanPhone)) {
    const partnerUpdate: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    if (params.channel === "sms" || params.channel === "all") {
      partnerUpdate.sms_alerts_opt_in = false
    }
    if (params.channel === "email" || params.channel === "all") {
      partnerUpdate.email_notifications_enabled = false
      partnerUpdate.email_relances_enabled = false
    }
    try {
      if (params.partnerId) {
        await supabase.from("partners").update(partnerUpdate).eq("id", params.partnerId)
      } else if (cleanEmail) {
        await supabase.from("partners").update(partnerUpdate).ilike("email", cleanEmail)
      } else if (cleanPhone) {
        const { data: phonePartners } = await supabase
          .from("partners")
          .select("id, phone")
          .not("phone", "is", null)
        const matchingIds = (phonePartners || [])
          .filter((p) => normalizeOptoutPhone(p.phone) === cleanPhone)
          .map((p) => p.id)
        if (matchingIds.length > 0) {
          await supabase.from("partners").update(partnerUpdate).in("id", matchingIds)
        }
      }
    } catch (err) {
      console.warn("[communication-optout] partners sync warning:", err)
    }
  }

  // 4. Clôture volontaire du dossier prospect (anti-harcèlement : aucun nouvel installateur ne pourra débloquer ce lead)
  let closedLead = false
  if (params.audience === "prospect" && params.closeLead && params.leadId) {
    try {
      const { data: existingLead } = await supabase
        .from("leads")
        .select("id, admin_notes, marketplace_status")
        .eq("id", params.leadId)
        .maybeSingle()

      if (existingLead) {
        const { count: purchaseCount } = await supabase
          .from("lead_purchases")
          .select("id", { count: "exact", head: true })
          .eq("lead_id", params.leadId)

        const nextMpStatus = (purchaseCount ?? 0) > 0 ? "sold_out" : "rejected"
        const stamp = new Date().toISOString().slice(0, 16).replace("T", " ")
        const prevNotes = existingLead.admin_notes ? `${existingLead.admin_notes}\n` : ""
        const noteLine = `[${stamp}] Dossier clôturé par le prospect en 1 clic (/stop).`

        await supabase
          .from("leads")
          .update({
            marketplace_status: nextMpStatus,
            admin_notes: `${prevNotes}${noteLine}`.slice(0, 4000),
            updated_at: new Date().toISOString(),
          })
          .eq("id", params.leadId)

        closedLead = true
      }
    } catch (err) {
      console.warn("[communication-optout] closeLead warning:", err)
    }
  }

  return { ok: true, closedLead }
}

export interface CommunicationPreferencesState {
  smsEnabled: boolean
  emailEnabled: boolean
}

/**
 * Lecture seule (sans aucune mutation) de l'état actuel SMS / e-mail pour un jeton /stop/[token].
 */
export async function getCommunicationPreferencesState(params: {
  audience: OptoutAudience
  email?: string | null
  phoneE164?: string | null
  leadId?: string | null
  partnerId?: string | null
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<CommunicationPreferencesState> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const cleanEmail = normalizeOptoutEmail(params.email)
  const cleanPhone = normalizeOptoutPhone(params.phoneE164)

  let smsOptedOut = false
  let emailOptedOut = false

  try {
    if (params.audience === "installer" && (params.partnerId || cleanEmail)) {
      const partnerQuery = params.partnerId
        ? supabase
            .from("partners")
            .select("sms_alerts_opt_in, email_notifications_enabled")
            .eq("id", params.partnerId)
            .maybeSingle()
        : supabase
            .from("partners")
            .select("sms_alerts_opt_in, email_notifications_enabled")
            .ilike("email", cleanEmail!)
            .maybeSingle()

      const { data: partnerRow } = await partnerQuery
      if (partnerRow) {
        if (partnerRow.sms_alerts_opt_in === false) smsOptedOut = true
        if (partnerRow.email_notifications_enabled === false) emailOptedOut = true
      }
    }

    const orClauses: string[] = []
    if (cleanPhone) orClauses.push(`phone_e164.eq.${cleanPhone}`)
    if (cleanEmail) orClauses.push(`email_normalized.eq.${cleanEmail}`)
    if (params.leadId) orClauses.push(`lead_id.eq.${params.leadId}`)
    if (params.partnerId) orClauses.push(`partner_id.eq.${params.partnerId}`)

    if (orClauses.length > 0) {
      const { data: optRows, error: optErr } = await supabase
        .from("communication_optouts")
        .select("channel, pause_until")
        .eq("audience", params.audience)
        .or(orClauses.join(","))
        .limit(20)

      if (!optErr && optRows) {
        const now = Date.now()
        for (const row of optRows) {
          const isActive = !row.pause_until || new Date(row.pause_until).getTime() > now
          if (!isActive) continue
          if (row.channel === "sms" || row.channel === "all") smsOptedOut = true
          if (row.channel === "email" || row.channel === "all") emailOptedOut = true
        }
      }
    }

    if (!smsOptedOut && cleanPhone) {
      const { data: smsAudit } = await supabase
        .from("audit_log")
        .select("id")
        .eq("action", "SMS_OPTOUT")
        .contains("details", { phone_e164: cleanPhone })
        .limit(1)
      if (smsAudit && smsAudit.length > 0) smsOptedOut = true
    }

    if (!emailOptedOut && cleanEmail) {
      const { data: emailAudit } = await supabase
        .from("audit_log")
        .select("id")
        .in("action", ["EMAIL_BLACKLISTED", "RESCERT_OUTREACH_OPTOUT", "PARTNER_OPTOUT_ALL"])
        .eq("entity_id", cleanEmail)
        .limit(1)
      if (emailAudit && emailAudit.length > 0) emailOptedOut = true
    }
  } catch {
    // Tolérant en lecture : ne bloque pas l'affichage de la page
  }

  return {
    smsEnabled: !smsOptedOut,
    emailEnabled: !emailOptedOut,
  }
}

/**
 * Réactive explicitement les communications (SMS uniquement, e-mails uniquement, ou tout)
 * suite à un clic volontaire de l'utilisateur (POST).
 */
export async function reactivateCommunicationOptout(params: {
  audience: OptoutAudience
  channel: OptoutChannel
  email?: string | null
  phone?: string | null
  leadId?: string | null
  partnerId?: string | null
  source?: string
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<CommunicationPreferencesState> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const cleanEmail = normalizeOptoutEmail(params.email)
  const cleanPhone = normalizeOptoutPhone(params.phone)

  const channelsToClear: string[] =
    params.channel === "all"
      ? ["sms", "email", "all"]
      : [params.channel, "all"]

  const orClauses: string[] = []
  if (cleanPhone) orClauses.push(`phone_e164.eq.${cleanPhone}`)
  if (cleanEmail) orClauses.push(`email_normalized.eq.${cleanEmail}`)
  if (params.leadId) orClauses.push(`lead_id.eq.${params.leadId}`)
  if (params.partnerId) orClauses.push(`partner_id.eq.${params.partnerId}`)

  const tasks: PromiseLike<unknown>[] = []

  if (orClauses.length > 0) {
    tasks.push(
      supabase
        .from("communication_optouts")
        .delete()
        .eq("audience", params.audience)
        .in("channel", channelsToClear)
        .or(orClauses.join(","))
    )
  }

  if (params.channel === "sms" || params.channel === "all") {
    if (cleanPhone) {
      tasks.push(
        supabase
          .from("audit_log")
          .delete()
          .eq("action", "SMS_OPTOUT")
          .contains("details", { phone_e164: cleanPhone })
      )
    }
    if (params.leadId) {
      tasks.push(
        supabase
          .from("audit_log")
          .delete()
          .eq("action", "SMS_OPTOUT")
          .contains("details", { lead_id: params.leadId })
      )
    }
  }

  if ((params.channel === "email" || params.channel === "all") && cleanEmail) {
    tasks.push(
      supabase
        .from("audit_log")
        .delete()
        .in("action", ["EMAIL_BLACKLISTED", "RESCERT_OUTREACH_OPTOUT", "PARTNER_OPTOUT_ALL"])
        .eq("entity_id", cleanEmail)
    )
  }

  if (params.audience === "installer" && (params.partnerId || cleanEmail || cleanPhone)) {
    const partnerUpdate: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    if (params.channel === "sms" || params.channel === "all") {
      partnerUpdate.sms_alerts_opt_in = true
    }
    if (params.channel === "email" || params.channel === "all") {
      partnerUpdate.email_notifications_enabled = true
      partnerUpdate.email_relances_enabled = true
    }

    if (params.partnerId) {
      tasks.push(supabase.from("partners").update(partnerUpdate).eq("id", params.partnerId))
    } else if (cleanEmail) {
      tasks.push(supabase.from("partners").update(partnerUpdate).ilike("email", cleanEmail))
    }
  }

  await Promise.allSettled(tasks)

  try {
    await supabase.from("audit_log").insert({
      admin_email: "system@aegissolaire.com",
      action: "COMMUNICATION_REACTIVATED",
      entity_type: params.audience,
      entity_id: cleanEmail || cleanPhone || params.leadId || params.partnerId || "unknown",
      details: {
        audience: params.audience,
        channel: params.channel,
        email: cleanEmail,
        phone_e164: cleanPhone,
        lead_id: params.leadId ?? null,
        partner_id: params.partnerId ?? null,
        source: params.source || "stop_page_user_click",
      },
    })
  } catch {
    // Non bloquant
  }

  return getCommunicationPreferencesState({
    audience: params.audience,
    email: cleanEmail,
    phoneE164: cleanPhone,
    leadId: params.leadId,
    partnerId: params.partnerId,
    supabase,
  })
}

/**
 * Vérification FAIL-CLOSED avant tout envoi SMS non-OTP.
 * Bloque si le numéro, l'e-mail, le lead ou le partenaire est désinscrit SMS ou ALL.
 */
export async function isSmsOptedOut(params: {
  phoneE164?: string | null
  email?: string | null
  leadId?: string | null
  partnerId?: string | null
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<boolean> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const cleanPhone = normalizeOptoutPhone(params.phoneE164)
  const cleanEmail = normalizeOptoutEmail(params.email)

  if (!cleanPhone && !cleanEmail && !params.leadId && !params.partnerId) {
    return true
  }

  try {
    // 1. Vérifier partners.sms_alerts_opt_in si partenaire identifié
    if (params.partnerId) {
      const { data: partnerRow } = await supabase
        .from("partners")
        .select("sms_alerts_opt_in")
        .eq("id", params.partnerId)
        .maybeSingle()
      if (partnerRow && partnerRow.sms_alerts_opt_in === false) {
        return true
      }
    }

    // 2. Vérifier communication_optouts (si table déployée)
    const orClauses: string[] = []
    if (cleanPhone) orClauses.push(`phone_e164.eq.${cleanPhone}`)
    if (cleanEmail) orClauses.push(`email_normalized.eq.${cleanEmail}`)
    if (params.leadId) orClauses.push(`lead_id.eq.${params.leadId}`)
    if (params.partnerId) orClauses.push(`partner_id.eq.${params.partnerId}`)

    if (orClauses.length > 0) {
      const { data: optRows, error: optErr } = await supabase
        .from("communication_optouts")
        .select("id, channel, pause_until")
        .in("channel", ["sms", "all"])
        .or(orClauses.join(","))
        .limit(10)

      if (optErr) {
        if (!isMissingRelationError(optErr)) {
          // Fail-closed sur erreur DB inattendue
          return true
        }
      } else if (optRows && optRows.length > 0) {
        const now = Date.now()
        const activeBlock = optRows.some(
          (row) => !row.pause_until || new Date(row.pause_until).getTime() > now
        )
        if (activeBlock) return true
      }
    }

    // 3. Fallback audit_log (SMS_OPTOUT par téléphone dans details ou entity_id)
    if (cleanPhone) {
      const { data: auditRows, error: auditErr } = await supabase
        .from("audit_log")
        .select("id")
        .eq("action", "SMS_OPTOUT")
        .contains("details", { phone_e164: cleanPhone })
        .limit(1)
      if (auditErr) return true
      if (auditRows && auditRows.length > 0) return true
    }

    return false
  } catch {
    return true
  }
}

/**
 * Garde-fou anti-harcèlement pour le Sniper Local :
 * interdit de recontacter un artisan non-inscrit déjà sollicité dans les N derniers jours.
 */
export async function checkSniperOutreachCooldown(params: {
  email?: string | null
  phoneE164?: string | null
  cooldownDays?: number
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<{ allowed: boolean; reason?: "cooldown_21d" | "check_error"; lastSentAt?: string }> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const cooldownDays = params.cooldownDays ?? 21
  const cleanEmail = normalizeOptoutEmail(params.email)
  const cleanPhone = normalizeOptoutPhone(params.phoneE164)
  if (!cleanEmail && !cleanPhone) {
    return { allowed: false, reason: "check_error" }
  }

  const sinceIso = new Date(Date.now() - cooldownDays * 24 * 60 * 60 * 1000).toISOString()

  try {
    if (cleanEmail) {
      const { data, error } = await supabase
        .from("audit_log")
        .select("created_at")
        .in("action", ["LOCAL_SNIPER_SENT", "RESCERT_OUTREACH_SENT"])
        .eq("entity_id", cleanEmail)
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(1)

      if (error) return { allowed: false, reason: "check_error" }
      if (data && data.length > 0) {
        return { allowed: false, reason: "cooldown_21d", lastSentAt: data[0].created_at }
      }
    }

    if (cleanPhone) {
      const { data, error } = await supabase
        .from("audit_log")
        .select("created_at")
        .eq("action", "LOCAL_SNIPER_SENT")
        .contains("details", { phone_e164: cleanPhone })
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(1)

      if (error) return { allowed: false, reason: "check_error" }
      if (data && data.length > 0) {
        return { allowed: false, reason: "cooldown_21d", lastSentAt: data[0].created_at }
      }
    }

    return { allowed: true }
  } catch {
    return { allowed: false, reason: "check_error" }
  }
}
