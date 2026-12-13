/**
 * Source unique de vérité pour la rémunération, la qualification et la fiscalité
 * des Partenaires Média (Media Buyers / Apporteurs d'affaires) Aegis Solaire.
 */

export const DEFAULT_MP_COMMISSION_B2B = 30
export const DEFAULT_MP_COMMISSION_B2C = 10

export const MEDIA_PARTNER_REF_COOKIE = "aegis_mp_ref"
export const MEDIA_PARTNER_REF_MAX_AGE_SECONDS = 30 * 24 * 60 * 60 // 30 jours

export type MediaPartnerLeadDecisionState =
  | "pending"
  | "qualified"
  | "paid"
  | "rejected"

export interface CommissionLeadCandidate {
  id?: string
  segment?: string | null
  status?: string | null
  marketplace_status?: string | null
  media_payout_id?: string | null
  qualification_metadata?: Record<string, unknown> | null
}

/**
 * Un lead n'ouvre droit à commission que s'il a été formellement validé et publié
 * sur la marketplace (`available` ou `sold_out`), qu'il n'est pas retiré (`withdrawn_from_marketplace`),
 * qu'il n'est pas marqué `lost`/`rejected`, et qu'il n'a pas de litige approuvé.
 *
 * IMPORTANT : Le statut interne `HOT_LEAD` (attribué automatiquement par le scoring
 * à la soumission) ne déclenche JAMAIS une commission tant que l'admin n'a pas publié le dossier.
 */
export function evaluateMediaPartnerLeadState(
  lead: CommissionLeadCandidate,
  approvedDisputedLeadIds?: ReadonlySet<string>
): MediaPartnerLeadDecisionState {
  const meta =
    lead.qualification_metadata && typeof lead.qualification_metadata === "object"
      ? lead.qualification_metadata
      : null
  const isWithdrawn = meta?.withdrawn_from_marketplace === true
  const hasApprovedDispute = Boolean(lead.id && approvedDisputedLeadIds?.has(lead.id))

  if (
    hasApprovedDispute ||
    lead.status === "lost" ||
    lead.marketplace_status === "rejected"
  ) {
    return "rejected"
  }

  const isPublished =
    (lead.marketplace_status === "available" || lead.marketplace_status === "sold_out") &&
    !isWithdrawn

  if (!isPublished) {
    return "pending"
  }

  if (lead.media_payout_id) {
    return "paid"
  }

  return "qualified"
}

export function getLeadCommissionAmount(
  segment: string | null | undefined,
  rates: { commission_b2b?: number | null; commission_b2c?: number | null }
): number {
  const b2b =
    typeof rates.commission_b2b === "number" && Number.isFinite(rates.commission_b2b)
      ? rates.commission_b2b
      : DEFAULT_MP_COMMISSION_B2B
  const b2c =
    typeof rates.commission_b2c === "number" && Number.isFinite(rates.commission_b2c)
      ? rates.commission_b2c
      : DEFAULT_MP_COMMISSION_B2C
  return segment === "B2C" ? b2c : b2b
}

export type MediaPartnerTaxRegime = "be_21" | "eu_reverse_charge" | "non_vat"

/**
 * Détermine le régime TVA applicable à une commission versée à un Media Partner :
 * - Belgique (`BE`) avec n° de TVA valide : TVA belge 21 %
 * - Autre pays UE avec n° de TVA intracommunautaire renseigné : Autoliquidation B2B 0 %
 * - Sans n° de TVA ou hors UE : 0 % (hors champ / note d'honoraires soumise à justification)
 */
export function resolveMediaPartnerTaxRegime(params: {
  country?: string | null
  vatNumber?: string | null
}): {
  taxRegime: MediaPartnerTaxRegime
  vatRate: number
  label: string
} {
  const country = (params.country || "BE").trim().toUpperCase()
  const vat = (params.vatNumber || "").replace(/[^A-Z0-9]/gi, "").toUpperCase()

  if (country === "BE") {
    if (vat.length >= 10) {
      return {
        taxRegime: "be_21",
        vatRate: 21,
        label: "TVA belge 21 % (facture B2B BE)",
      }
    }
    return {
      taxRegime: "non_vat",
      vatRate: 0,
      label: "Sans TVA (régime franchise / non assujetti)",
    }
  }

  const EU_COUNTRIES = new Set([
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "EL", "GR", "ES", "FI",
    "FR", "HR", "HU", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PL", "PT",
    "RO", "SE", "SI", "SK",
  ])

  if (EU_COUNTRIES.has(country) && vat.length >= 6) {
    return {
      taxRegime: "eu_reverse_charge",
      vatRate: 0,
      label: `Autoliquidation B2B UE 0 % (${country})`,
    }
  }

  return {
    taxRegime: "non_vat",
    vatRate: 0,
    label: `Hors TVA / justificatif requis (${country})`,
  }
}

/** Validation basique d'un IBAN SEPA (longueur 15-34 et modulo 97). */
export function normalizeIban(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase()
}

export function isValidIban(raw: string): boolean {
  const iban = normalizeIban(raw)
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(iban)) {
    return false
  }
  const rearranged = iban.slice(4) + iban.slice(0, 4)
  let remainder = 0
  for (let i = 0; i < rearranged.length; i++) {
    const ch = rearranged.charCodeAt(i)
    const expanded = ch >= 65 && ch <= 90 ? String(ch - 55) : rearranged[i]
    for (let j = 0; j < expanded.length; j++) {
      remainder = (remainder * 10 + Number(expanded[j])) % 97
    }
  }
  return remainder === 1
}

/** Valide et assainit un code de tracking Media Partner depuis l'URL/cookie. */
export function sanitizeMediaPartnerCode(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null
  const cleaned = raw.trim().slice(0, 50)
  if (!/^[A-Za-z0-9_-]{3,50}$/.test(cleaned)) return null
  return cleaned
}
