import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"
import {
  normalizeOptoutPhone,
  recordCommunicationOptout,
} from "@/lib/communication-optout"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { getAdminAlertRecipients } from "@/lib/notify-admin-lead"
import {
  buildTwimlXmlResponse,
  escapeTwimlText,
  validateTwilioSignature,
} from "@/lib/twilio-webhook-auth"
import { recordProspectDisputeVerificationReply } from "@/lib/dispute-prospect-verification"

export const dynamic = "force-dynamic"

const STRICT_STOP_KEYWORD_REGEX =
  /^(stop|stopall|arret|arreter|arretez|unsubscribe|cancel|end|quit|desinscription|desabonner|desabonnement)\b|\b(stop\s+sms|arreter\s+les\s+sms|arretez\s+les\s+sms|plus\s+de\s+sms|ne\s+plus\s+recevoir)\b/i

const STOP_KEYWORD_REGEX =
  /^(stop|stopall|arret|arreter|arretez|unsubscribe|cancel|end|quit|non|desinscription|desabonner|desabonnement)\b|\b(stop\s+sms|arreter\s+les\s+sms|arretez\s+les\s+sms|plus\s+de\s+sms|ne\s+plus\s+recevoir)\b/i

const START_KEYWORD_REGEX = /^(start|unstop|reprendre(\s+les)?\s*sms?)\b/i

function normalizeInboundSmsText(body: string | null | undefined): string {
  return String(body ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
}

export function isInboundSmsStopKeyword(body: string | null | undefined): boolean {
  const clean = normalizeInboundSmsText(body)
  if (!clean) return false
  return STOP_KEYWORD_REGEX.test(clean)
}

export function isStrictStopKeyword(body: string | null | undefined): boolean {
  const clean = normalizeInboundSmsText(body)
  if (!clean) return false
  return STRICT_STOP_KEYWORD_REGEX.test(clean)
}

export function isInboundSmsStartKeyword(body: string | null | undefined): boolean {
  const clean = normalizeInboundSmsText(body)
  if (!clean) return false
  return START_KEYWORD_REGEX.test(clean)
}

async function resolvePhoneEntities(
  phoneE164: string,
  supabase: ReturnType<typeof createServiceRoleClient>
): Promise<{
  matchingLeads: Array<{ id: string; email: string | null }>
  matchingPartners: Array<{ id: string; email: string | null }>
}> {
  try {
    const [leadsRes, partnersRes] = await Promise.all([
      supabase
        .from("leads")
        .select("id, email, phone")
        .not("phone", "is", null)
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("partners")
        .select("id, email, phone")
        .not("phone", "is", null)
        .limit(500),
    ])

    const matchingLeads = (leadsRes?.data || [])
      .filter((l) => normalizeOptoutPhone(l.phone) === phoneE164)
      .map((l) => ({ id: String(l.id), email: l.email ?? null }))

    const matchingPartners = (partnersRes?.data || [])
      .filter((p) => normalizeOptoutPhone(p.phone) === phoneE164)
      .map((p) => ({ id: String(p.id), email: p.email ?? null }))

    return { matchingLeads, matchingPartners }
  } catch {
    return { matchingLeads: [], matchingPartners: [] }
  }
}

function twimlResponse(message?: string): Response {
  const inner = message ? `<Message>${escapeTwimlText(message)}</Message>` : ""
  return buildTwimlXmlResponse(inner)
}

export async function POST(request: NextRequest) {
  try {
    const rawText = await request.text()
    const form = new URLSearchParams(rawText)
    const params: Record<string, string> = {}
    for (const [k, v] of form.entries()) {
      params[k] = v
    }

    if (!validateTwilioSignature(request, params)) {
      return NextResponse.json({ error: "Signature Twilio invalide" }, { status: 403 })
    }

    const fromRaw = params.From || ""
    const toRaw = params.To || ""
    const bodyText = params.Body || ""
    const optOutType = (params.OptOutType || "").trim().toUpperCase()
    const messageSid = params.MessageSid || params.SmsSid || null
    const phoneE164 = normalizeOptoutPhone(fromRaw)
    const isTwilioOptOutStop = optOutType === "STOP"
    const isTwilioOptOutStart = optOutType === "START"

    // 1. Priorité absolue : si l'expéditeur a une contre-vérification de litige active,
    //    traiter sa réponse AVANT le filtre générique (afin que "NON" soit interprété comme "aucun contact" et non STOP).
    if (
      phoneE164 &&
      bodyText.trim() &&
      !isTwilioOptOutStop &&
      !isStrictStopKeyword(bodyText)
    ) {
      try {
        const supabase = createServiceRoleClient()
        const { data: activeDisputes } = await supabase
          .from("lead_disputes")
          .select("id, created_at, leads(phone)")
          .in("status", ["pending", "info_requested"])
          .eq("prospect_check_status", "sent")
          .order("created_at", { ascending: false })
          .limit(50)

        const matchingDispute = (activeDisputes || []).find((row: any) => {
          const leadRel = Array.isArray(row.leads) ? row.leads[0] : row.leads
          return normalizeOptoutPhone(leadRel?.phone) === phoneE164
        })

        if (matchingDispute?.id) {
          const replyRes = await recordProspectDisputeVerificationReply({
            disputeId: String(matchingDispute.id),
            channel: "sms",
            rawText: bodyText,
            senderInfo: phoneE164,
            supabase,
          })
          return twimlResponse(replyRes.prospectConfirmationMessage)
        }
      } catch (disputeErr) {
        console.warn("[twilio-inbound] dispute verification match error:", disputeErr)
      }
    }

    if (phoneE164 && (isTwilioOptOutStop || isInboundSmsStopKeyword(bodyText))) {
      const supabase = createServiceRoleClient()
      const { matchingLeads, matchingPartners } = await resolvePhoneEntities(phoneE164, supabase)

      const tasks: Promise<unknown>[] = []
      if (matchingLeads.length > 0) {
        for (const lead of matchingLeads) {
          tasks.push(
            recordCommunicationOptout({
              audience: "prospect",
              channel: "sms",
              phone: phoneE164,
              email: lead.email,
              leadId: lead.id,
              source: "twilio_inbound_stop",
              reason: `sms_reply:${bodyText.slice(0, 40) || "STOP"}`,
              supabase,
            })
          )
        }
      } else {
        tasks.push(
          recordCommunicationOptout({
            audience: "prospect",
            channel: "sms",
            phone: phoneE164,
            source: "twilio_inbound_stop",
            reason: `sms_reply:${bodyText.slice(0, 40) || "STOP"}`,
            supabase,
          })
        )
      }

      if (matchingPartners.length > 0) {
        for (const partner of matchingPartners) {
          tasks.push(
            recordCommunicationOptout({
              audience: "installer",
              channel: "sms",
              phone: phoneE164,
              email: partner.email,
              partnerId: partner.id,
              source: "twilio_inbound_stop",
              reason: `sms_reply:${bodyText.slice(0, 40) || "STOP"}`,
              supabase,
            })
          )
        }
      } else {
        tasks.push(
          recordCommunicationOptout({
            audience: "installer",
            channel: "sms",
            phone: phoneE164,
            source: "twilio_inbound_stop",
            reason: `sms_reply:${bodyText.slice(0, 40) || "STOP"}`,
            supabase,
          })
        )
      }

      await Promise.allSettled(tasks)

      return twimlResponse(
        "Aegis Solaire : vos notifications par SMS sont desactivees immediatement. Repondez START pour les reactiver ou contact@aegissolaire.com"
      )
    }

    if (phoneE164 && (isTwilioOptOutStart || isInboundSmsStartKeyword(bodyText))) {
      const supabase = createServiceRoleClient()
      const { matchingLeads, matchingPartners } = await resolvePhoneEntities(phoneE164, supabase)
      const leadIds = matchingLeads.map((l) => l.id)
      const partnerIds = matchingPartners.map((p) => p.id)

      await Promise.allSettled([
        supabase
          .from("communication_optouts")
          .delete()
          .eq("channel", "sms")
          .eq("phone_e164", phoneE164),
        ...(leadIds.length > 0
          ? [
              supabase
                .from("communication_optouts")
                .delete()
                .eq("channel", "sms")
                .in("lead_id", leadIds),
            ]
          : []),
        supabase
          .from("audit_log")
          .delete()
          .eq("action", "SMS_OPTOUT")
          .contains("details", { phone_e164: phoneE164 }),
        ...(partnerIds.length > 0
          ? [
              supabase
                .from("partners")
                .update({ sms_alerts_opt_in: true, updated_at: new Date().toISOString() })
                .in("id", partnerIds),
            ]
          : []),
        supabase.from("audit_log").insert({
          admin_email: "system@aegissolaire.com",
          action: "TWILIO_INBOUND_START",
          entity_type: "sms_inbound",
          entity_id: phoneE164,
          details: { phone_e164: phoneE164, body: bodyText.slice(0, 100), lead_ids: leadIds },
        }),
      ])

      return twimlResponse(
        "Aegis Solaire : vos notifications par SMS sont reactivees. Support : contact@aegissolaire.com"
      )
    }

    // Journaliser et relayer à l'équipe support toute réponse SMS non-STOP afin qu'aucune question ne soit perdue
    const cleanBody = bodyText.trim()
    if (cleanBody && (phoneE164 || fromRaw)) {
      const senderDisplay = phoneE164 || fromRaw
      try {
        const supabase = createServiceRoleClient()
        await supabase.from("audit_log").insert({
          admin_email: "system@aegissolaire.com",
          action: "TWILIO_INBOUND_SMS",
          entity_type: "sms_inbound",
          entity_id: senderDisplay,
          details: {
            from: senderDisplay,
            to: toRaw || null,
            message_sid: messageSid,
            body: cleanBody.slice(0, 1000),
          },
        })
      } catch {
        // Non bloquant
      }

      const resendApiKey = (process.env.RESEND_API_KEY ?? "").trim()
      if (resendApiKey) {
        try {
          const resend = new Resend(resendApiKey)
          const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
          await resend.emails.send({
            from: `Aegis Solaire — Relais SMS <${fromEmail}>`,
            to: getAdminAlertRecipients(),
            subject: `[SMS entrant] Réponse reçue de ${senderDisplay}`,
            text: [
              `Un SMS entrant a été reçu sur ${toRaw || "le numéro Twilio Aegis Solaire"}.`,
              "",
              `Expéditeur : ${senderDisplay}`,
              messageSid ? `MessageSid : ${messageSid}` : "",
              "",
              "Message :",
              cleanBody,
            ]
              .filter(Boolean)
              .join("\n"),
          })
        } catch {
          // Non bloquant
        }
      }
    }

    return twimlResponse()
  } catch (err) {
    console.error("[twilio-inbound] error:", err)
    return twimlResponse()
  }
}
