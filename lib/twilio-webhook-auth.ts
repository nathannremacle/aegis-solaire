import crypto from "node:crypto"
import type { NextRequest } from "next/server"

/**
 * Vérifie l'authenticité d'un webhook entrant Twilio via l'en-tête `x-twilio-signature`
 * (HMAC-SHA1 sur l'URL publique complète + paramètres triés par clé).
 */
export function validateTwilioSignature(
  request: NextRequest,
  params: Record<string, string>
): boolean {
  const authToken = (process.env.TWILIO_AUTH_TOKEN ?? "").trim()
  const signature = request.headers.get("x-twilio-signature")
  if (!authToken || !signature) {
    // En dev local sans TWILIO_AUTH_TOKEN configuré, autorise les tests locaux ; en prod (token présent), refuse toute requête non signée.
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

export function buildTwimlXmlResponse(innerXml = ""): Response {
  const body = innerXml
    ? `<?xml version="1.0" encoding="UTF-8"?><Response>${innerXml}</Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  })
}

export function escapeTwimlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}
