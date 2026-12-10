import crypto from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import {
  normalizeOptoutPhone,
  recordCommunicationOptout,
} from "@/lib/communication-optout"

export const dynamic = "force-dynamic"

const STOP_KEYWORD_REGEX =
  /^(stop|stopall|arret|arrêt|unsubscribe|cancel|end|quit|non|desinscription|désinscription)\b/i

export function isInboundSmsStopKeyword(body: string | null | undefined): boolean {
  const clean = String(body ?? "").trim()
  if (!clean) return false
  return STOP_KEYWORD_REGEX.test(clean)
}

function validateTwilioSignature(
  request: NextRequest,
  params: Record<string, string>
): boolean {
  const authToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim()
  const signature = request.headers.get("x-twilio-signature")
  if (!authToken || !signature) {
    // Si Twilio signature absente en local, on refuse uniquement si un token prod est exigé et un header bidon est envoyé
    return !authToken
  }

  const proto = request.headers.get("x-forwarded-proto") || "https"
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || ""
  const urlObj = new URL(request.url)
  const fullUrl = host ? `${proto}://${host}${urlObj.pathname}${urlObj.search}` : request.url

  const sortedKeys = Object.keys(params).sort()
  let dataToSign = fullUrl
  for (const key of sortedKeys) {
    dataToSign += key + params[key]
  }

  const expected = crypto
    .createHmac("sha1", authToken)
    .update(dataToSign, "utf8")
    .digest("base64")

  try {
    const a = Buffer.from(expected, "utf8")
    const b = Buffer.from(signature, "utf8")
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

function twimlResponse(message?: string): NextResponse {
  const body = message
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${message
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</Message></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`
  return new NextResponse(body, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  })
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
    const bodyText = params.Body || ""
    const phoneE164 = normalizeOptoutPhone(fromRaw)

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

    return twimlResponse()
  } catch (err) {
    console.error("[twilio-inbound] error:", err)
    return twimlResponse()
  }
}
