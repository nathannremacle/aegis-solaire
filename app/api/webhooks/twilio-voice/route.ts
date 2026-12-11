import { NextRequest, NextResponse } from "next/server"
import {
  buildTwimlXmlResponse,
  escapeTwimlText,
  validateTwilioSignature,
} from "@/lib/twilio-webhook-auth"

export const dynamic = "force-dynamic"

const VOICE_GREETING_FR =
  "Bonjour, vous êtes bien chez Aegis Solaire. Ce numéro est exclusivement dédié à l'envoi et à la réception de notifications par SMS. Pour toute question sur votre dossier solaire ou pour contacter notre Cellule Technique, veuillez répondre à votre dernier e-mail ou nous écrire à contact@aegissolaire.com. Merci et à bientôt."

/**
 * Répondeur vocal TwiML pour le numéro belge +32 460 23 81 09.
 * Évite le message système anglais par défaut de Twilio si un prospect ou installateur rappelle le numéro SMS.
 */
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

    return buildTwimlXmlResponse(
      `<Say language="fr-FR">${escapeTwimlText(VOICE_GREETING_FR)}</Say><Hangup/>`
    )
  } catch (err) {
    console.error("[twilio-voice] error:", err)
    return buildTwimlXmlResponse(
      `<Say language="fr-FR">${escapeTwimlText(VOICE_GREETING_FR)}</Say><Hangup/>`
    )
  }
}
