/**
 * Source unique de vérité pour la rémunération, la qualification, les plafonds mensuels (Cap),
 * le déclencheur anti-invendus (on_sale vs on_validation) et la fiscalité
 * des Partenaires Média (Media Buyers / Apporteurs d'affaires) Aegis Solaire.
 */

export const DEFAULT_MP_COMMISSION_B2B = 30
export const DEFAULT_MP_COMMISSION_B2C = 10
export const DEFAULT_MP_MONTHLY_CAP = 10
export const DEFAULT_MP_PAYOUT_TRIGGER: MediaPartnerPayoutTrigger = "on_sale"

export const MEDIA_PARTNER_REF_COOKIE = "aegis_mp_ref"
export const MEDIA_PARTNER_REF_MAX_AGE_SECONDS = 30 * 24 * 60 * 60 // 30 jours

export type MediaPartnerPayoutTrigger = "on_sale" | "on_validation"

export type MediaPartnerLeadDecisionState =
  | "pending"
  | "awaiting_sale"
  | "qualified"
  | "paid"
  | "cap_exceeded"
  | "rejected"

export interface CommissionLeadCandidate {
  id: string
  segment?: string | null
  status?: string | null
  marketplace_status?: string | null
  media_payout_id?: string | null
  created_at?: string | null
  qualification_metadata?: Record<string, unknown> | null
}

/**
 * Évalue un lead isolé (hors contrainte de plafond mensuel) pour savoir
 * s'il est rejeté, en attente de validation, en attente d'achat (mode on_sale),
 * déjà payé, ou éligible à commission.
 *
 * IMPORTANT : Le statut interne `HOT_LEAD` (attribué automatiquement par le scoring
 * à la soumission) ne déclenche JAMAIS une commission tant que l'admin n'a pas publié le dossier.
 */
export function evaluateMediaPartnerLeadState(
  lead: Omit<CommissionLeadCandidate, "id"> & { id?: string },
  approvedDisputedLeadIds?: ReadonlySet<string>,
  options?: {
    payoutTrigger?: MediaPartnerPayoutTrigger | string | null
    purchasedLeadIds?: ReadonlySet<string>
  }
): Exclude<MediaPartnerLeadDecisionState, "cap_exceeded"> {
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

  const trigger: MediaPartnerPayoutTrigger =
    options?.payoutTrigger === "on_validation" ? "on_validation" : "on_sale"

  if (trigger === "on_sale") {
    const isPurchased = Boolean(lead.id && options?.purchasedLeadIds?.has(lead.id))
    if (!isPurchased) {
      return "awaiting_sale"
    }
  }

  return "qualified"
}

export function getBrusselsMonthKey(isoOrDate?: string | Date | null): string {
  const d = isoOrDate ? new Date(isoOrDate) : new Date()
  if (Number.isNaN(d.getTime())) {
    const now = new Date()
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`
  }
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Brussels",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(d)
  const year = parts.find((p) => p.type === "year")?.value ?? String(d.getUTCFullYear())
  const month = parts.find((p) => p.type === "month")?.value ?? String(d.getUTCMonth() + 1).padStart(2, "0")
  return `${year}-${month}`
}

export function resolveMonthlyCap(rawCap?: number | null): number {
  if (typeof rawCap === "number" && Number.isFinite(rawCap) && rawCap >= 0) {
    return Math.floor(rawCap)
  }
  return DEFAULT_MP_MONTHLY_CAP
}

export function resolvePayoutTrigger(raw?: string | null): MediaPartnerPayoutTrigger {
  return raw === "on_validation" ? "on_validation" : "on_sale"
}

export interface EvaluatedLeadItem<T extends CommissionLeadCandidate = CommissionLeadCandidate> {
  lead: T
  state: MediaPartnerLeadDecisionState
  commission: number
  monthKey: string
}

export interface PartnerPortfolioEvaluation<T extends CommissionLeadCandidate = CommissionLeadCandidate> {
  items: Array<EvaluatedLeadItem<T>>
  byLeadId: Map<string, EvaluatedLeadItem<T>>
  payoutTrigger: MediaPartnerPayoutTrigger
  monthlyCap: number
  currentMonthKey: string
  currentMonthQualifiedCount: number
  remainingCapThisMonth: number
  capReachedThisMonth: boolean
  totalLeads: number
  pendingLeads: number
  awaitingSaleLeads: number
  qualifiedB2B: number
  qualifiedB2C: number
  totalQualified: number
  unpaidQualifiedCount: number
  capExceededLeads: number
  rejectedLeads: number
  commissionDue: number
  commissionDueB2B: number
  commissionDueB2C: number
  commissionPaid: number
  commissionPaidB2B: number
  commissionPaidB2C: number
  totalCommission: number
}

/**
 * Évalue de façon déterministe et chronologique l'ensemble des leads d'un Media Partner
 * en appliquant :
 * 1. Le filtre qualité strict (publication marketplace, non retiré, sans litige approuvé)
 * 2. Le déclencheur `payout_trigger` (`on_sale` = achat installateur réel requis, ou `on_validation`)
 * 3. Le plafond mensuel `monthly_qualified_cap` par mois calendrier (Europe/Brussels).
 */
export function evaluatePartnerAttributedLeads<T extends CommissionLeadCandidate>(
  leads: T[],
  options: {
    commission_b2b?: number | null
    commission_b2c?: number | null
    payout_trigger?: string | null
    monthly_qualified_cap?: number | null
    approvedDisputedLeadIds?: ReadonlySet<string>
    purchasedLeadIds?: ReadonlySet<string>
    payoutStatusById?: ReadonlyMap<string, { status: string }>
    now?: Date
  }
): PartnerPortfolioEvaluation<T> {
  const payoutTrigger = resolvePayoutTrigger(options.payout_trigger)
  const monthlyCap = resolveMonthlyCap(options.monthly_qualified_cap)
  const currentMonthKey = getBrusselsMonthKey(options.now ?? new Date())

  const sorted = [...leads].sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0
    if (ta !== tb) return ta - tb
    return a.id.localeCompare(b.id)
  })

  const monthAcceptedCount = new Map<string, number>()
  const byLeadId = new Map<string, EvaluatedLeadItem<T>>()
  const items: Array<EvaluatedLeadItem<T>> = []

  let pendingLeads = 0
  let awaitingSaleLeads = 0
  let qualifiedB2B = 0
  let qualifiedB2C = 0
  let unpaidQualifiedCount = 0
  let capExceededLeads = 0
  let rejectedLeads = 0
  let commissionDueB2B = 0
  let commissionDueB2C = 0
  let commissionPaidB2B = 0
  let commissionPaidB2C = 0

  for (const lead of sorted) {
    const monthKey = getBrusselsMonthKey(lead.created_at)
    const baseState = evaluateMediaPartnerLeadState(lead, options.approvedDisputedLeadIds, {
      payoutTrigger,
      purchasedLeadIds: options.purchasedLeadIds,
    })

    let finalState: MediaPartnerLeadDecisionState = baseState
    let commission = 0

    if (baseState === "qualified" || baseState === "paid") {
      const usedInMonth = monthAcceptedCount.get(monthKey) ?? 0
      // Un lead déjà rattaché à un payout existant reste compté dans le quota du mois,
      // tout dépassement sur des leads non payés passe en `cap_exceeded`.
      if (baseState === "paid" || usedInMonth < monthlyCap) {
        monthAcceptedCount.set(monthKey, usedInMonth + 1)
        const amount = getLeadCommissionAmount(lead.segment, options)
        commission = amount

        if (baseState === "paid") {
          const payout = lead.media_payout_id ? options.payoutStatusById?.get(lead.media_payout_id) : null
          const isActuallyPaid = payout ? payout.status === "paid" : true
          if (lead.segment === "B2C") {
            qualifiedB2C += 1
            if (isActuallyPaid) commissionPaidB2C += amount
            else commissionDueB2C += amount
          } else {
            qualifiedB2B += 1
            if (isActuallyPaid) commissionPaidB2B += amount
            else commissionDueB2B += amount
          }
        } else {
          unpaidQualifiedCount += 1
          if (lead.segment === "B2C") {
            qualifiedB2C += 1
            commissionDueB2C += amount
          } else {
            qualifiedB2B += 1
            commissionDueB2B += amount
          }
        }
      } else {
        finalState = "cap_exceeded"
        capExceededLeads += 1
      }
    } else if (baseState === "awaiting_sale") {
      awaitingSaleLeads += 1
    } else if (baseState === "rejected") {
      rejectedLeads += 1
    } else {
      pendingLeads += 1
    }

    const evaluated: EvaluatedLeadItem<T> = {
      lead,
      state: finalState,
      commission,
      monthKey,
    }
    items.push(evaluated)
    byLeadId.set(lead.id, evaluated)
  }

  const currentMonthQualifiedCount = monthAcceptedCount.get(currentMonthKey) ?? 0
  const remainingCapThisMonth = Math.max(0, monthlyCap - currentMonthQualifiedCount)
  const capReachedThisMonth = remainingCapThisMonth === 0

  const commissionDue = commissionDueB2B + commissionDueB2C
  const commissionPaid = commissionPaidB2B + commissionPaidB2C

  return {
    items,
    byLeadId,
    payoutTrigger,
    monthlyCap,
    currentMonthKey,
    currentMonthQualifiedCount,
    remainingCapThisMonth,
    capReachedThisMonth,
    totalLeads: leads.length,
    pendingLeads,
    awaitingSaleLeads,
    qualifiedB2B,
    qualifiedB2C,
    totalQualified: qualifiedB2B + qualifiedB2C,
    unpaidQualifiedCount,
    capExceededLeads,
    rejectedLeads,
    commissionDue,
    commissionDueB2B,
    commissionDueB2C,
    commissionPaid,
    commissionPaidB2B,
    commissionPaidB2C,
    totalCommission: commissionDue + commissionPaid,
  }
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
