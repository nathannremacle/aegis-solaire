import crypto from "node:crypto"

function getAddressCompletionSecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "aegis-solaire-address-complete-dev-salt"
  )
}

/**
 * Génère un jeton HMAC-SHA256 liant un dossier lead et son adresse e-mail
 * pour l'enrichissement d'adresse chantier en 1 clic (/completer-adresse).
 */
export function createAddressCompletionToken(leadId: string, email: string): string {
  const payload = `${leadId}:${email.toLowerCase().trim()}:complete_address`
  return crypto
    .createHmac("sha256", getAddressCompletionSecret())
    .update(payload)
    .digest("hex")
    .slice(0, 32)
}

export function verifyAddressCompletionToken(
  leadId: string,
  email: string,
  token: string
): boolean {
  if (!leadId || !email || !token) return false
  const expected = createAddressCompletionToken(leadId, email)
  if (expected.length !== token.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token))
}

export function buildAddressCompletionUrl(
  baseUrl: string,
  leadId: string,
  email: string
): string {
  const cleanBase = baseUrl.replace(/\/$/, "")
  const token = createAddressCompletionToken(leadId, email)
  return `${cleanBase}/completer-adresse?id=${encodeURIComponent(leadId)}&token=${encodeURIComponent(token)}`
}
