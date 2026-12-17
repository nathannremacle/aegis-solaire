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

const STOP_KEYWORD_REGEX =
  /^(stop|stopall|arret|arrêt|unsubscribe|cancel|end|quit|non|desinscription|désinscription)\b/i

const STRICT_STOP_KEYWORD_REGEX =
  /^(stop|stopall|arret|arrêt|unsubscribe|cancel|end|quit|desinscription|désinscription)\b/i

export function isInboundSmsStopKeyword(body: string | null | undefined): boolean {
  const clean = String(body ?? "").trim()
  if (!clean) return false
  return STOP_KEYWORD_REGEX.test(clean)
}

export function isStrictStopKeyword(body: string | null | undefined): boolean {
  const clean = String(body ?? "").trim()
  if (!clean) return false
  return STRICT_STOP_KEYWORD_REGEX.test(clean)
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
    const messageSid = params.MessageSid || params.SmsSid || null
    const phoneE164 = normalizeOptoutPhone(fromRaw)

    // 1. Priorité absolue : si l'expéditeur a une contre-vérification de litige active,
    //    traiter sa réponse AVANT le filtre générique (afin que "NON" soit interprété comme "aucun contact" et non STOP).
    if (phoneE164 && bodyText.trim() && !isStrictStopKeyword(bodyText)) {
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

    if (phoneE164 && isInboundSmsStopKeyword(bodyText)) {
      // Enregistrer en prospect ET en installer par sécurité pour garantir 0 SMS futur
      await Promise.allSettled([
        recordCommunicationOptout({
          audience: "prospect",
          channel: "sms",
          phone: phoneE164,
          source: "twilio_inbound_stop",
          reason: `sms_reply:${bodyText.slice(0, 40)}`,
        }),
        recordCommunicationOptout({
          audience: "installer",
          channel: "sms",
          phone: phoneE164,
          source: "twilio_inbound_stop",
          reason: `sms_reply:${bodyText.slice(0, 40)}`,
        }),
      ])

      return twimlResponse(
        "Aegis Solaire : vos notifications par SMS sont desactivees immediatement. Support : contact@aegissolaire.com"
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
