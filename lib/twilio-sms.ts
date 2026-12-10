import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  buildShortOptoutUrl,
  isSmsOptedOut,
  normalizeOptoutPhone,
  type OptoutAudience,
} from "@/lib/communication-optout"

export interface SendTransactionalSmsParams {
  toPhone: string | null | undefined
  body: string
  audience: OptoutAudience
  email?: string | null
  leadId?: string | null
  partnerId?: string | null
  context: string
  includeStopLink?: boolean
  supabase?: ReturnType<typeof createServiceRoleClient>
}

export interface SendTransactionalSmsResult {
  sent: boolean
  blocked?: boolean
  skippedReason?: string
  sid?: string
  error?: string
}

/**
 * Wrapper transactionnel SMS Twilio fail-closed :
 * - Vérifie systématiquement communication_optouts + partners.sms_alerts_opt_in avant tout envoi
 * - Ajoute un lien court de désengagement 1-clic (/stop/<token>)
 * - Journalise l'envoi ou le blocage dans audit_log
 */
export async function safeSendTransactionalSms(
  params: SendTransactionalSmsParams
): Promise<SendTransactionalSmsResult> {
  const toE164 = normalizeOptoutPhone(params.toPhone)
  if (!toE164) {
    return { sent: false, skippedReason: "INVALID_OR_MISSING_PHONE" }
  }

  const supabase = params.supabase ?? createServiceRoleClient()

  // 1. Contrôle anti-harcèlement fail-closed
  const optedOut = await isSmsOptedOut({
    phoneE164: toE164,
    email: params.email,
    leadId: params.leadId,
    partnerId: params.partnerId,
    supabase,
  })
  if (optedOut) {
    return { sent: false, blocked: true, skippedReason: "OPTOUT_ACTIVE" }
  }

  const accountSid = (process.env.TWILIO_ACCOUNT_SID ?? "").trim()
  const authToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim()
  const fromNumber = (process.env.TWILIO_FROM_NUMBER ?? "").trim()

  const includeStopLink = params.includeStopLink !== false
  const stopUrl = includeStopLink
    ? buildShortOptoutUrl({
        audience: params.audience,
        channel: "sms",
        email: params.email,
        phone: toE164,
        leadId: params.leadId,
        partnerId: params.partnerId,
      })
    : null

  const fullBody = stopUrl
    ? `${params.body.trim()}\nStop SMS : ${stopUrl}`
    : params.body.trim()

  if (!accountSid || !authToken || !fromNumber) {
    if (process.env.NODE_ENV !== "production") {
      console.log(`[Twilio SMS dev-mock] (${params.context}) -> ${toE164}: ${fullBody}`)
    }
    return { sent: false, skippedReason: "TWILIO_SMS_NOT_CONFIGURED" }
  }

  try {
    const form = new URLSearchParams({
      To: toE164,
      From: fromNumber,
      Body: fullBody,
    })

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(6000),
      }
    )

    const json = (await res.json().catch(() => ({}))) as {
      sid?: string
      message?: string
      code?: number
    }

    if (!res.ok) {
      console.warn(`[Twilio SMS] (${params.context}) HTTP ${res.status}:`, json.message || json.code)
      return {
        sent: false,
        error: json.message || `HTTP_${res.status}`,
      }
    }

    try {
      await supabase.from("audit_log").insert({
        admin_email: "system@aegissolaire.com",
        action: "TRANSACTIONAL_SMS_SENT",
        entity_type: params.audience,
        entity_id: params.leadId || params.partnerId || toE164,
        details: {
          context: params.context,
          phone_e164: toE164,
          sid: json.sid || null,
          lead_id: params.leadId || null,
          partner_id: params.partnerId || null,
        },
      })
    } catch {
      // Non bloquant
    }

    return { sent: true, sid: json.sid }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "NETWORK_ERROR"
    console.warn(`[Twilio SMS] (${params.context}) Exception:`, msg)
    return { sent: false, error: msg }
  }
}
