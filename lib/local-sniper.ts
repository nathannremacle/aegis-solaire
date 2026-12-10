import { createServiceRoleClient } from "@/lib/supabase/admin"
import { estimateDistanceBetweenPostcodesKm } from "@/lib/belgium-postcodes-geo"
import {
  calculateLeadComplementFinancials,
} from "@/lib/credit-pricing"
import { calculateLeadCreditCost } from "@/lib/marketplace-pricing"
import { createExpressBuyToken } from "@/lib/express-buy-token"
import { loadGlobalEmailBlacklist } from "@/lib/email-blacklist"
import {
  buildShortOptoutUrl,
  checkSniperOutreachCooldown,
  normalizeOptoutEmail,
  normalizeOptoutPhone,
} from "@/lib/communication-optout"
import { isDevTestPartner } from "@/lib/lead-relance-engine"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import rescertInstallersRaw from "@/lib/data/rescert-wallonie-installateurs.json"

export interface SniperLeadInput {
  id: string
  segment: string
  province?: string | null
  city?: string | null
  postal_code?: string | null
  estimated_power_kwc?: number | null
  annual_bill_eur?: number | null
  estimated_savings?: number | null
  credit_cost?: number | null
  last_name?: string | null
  allocation_mode?: string | null
  roof_material?: string | null
}

export interface SniperPartnerCandidate {
  kind: "registered_partner" | "external_rescert"
  partnerId: string | null
  companyName: string
  certifiedPerson: string | null
  email: string
  phone: string | null
  postalCode: string | null
  city: string | null
  provinceKey: string | null
  distanceKm: number | null
  credits: number
  requiredCredits: number
  isHybridCheckout: boolean
  hybridBreakdownLabel: string
  priceHtvaEur: number
  expressBuyUrl: string
  optoutUrl: string
  cooldownAllowed: boolean
  lastContactedAt: string | null
  speedDialScript: string
}

export interface SniperComputationResult {
  leadId: string
  radiusKmUsed: number
  requiredCredits: number
  registeredPartners: SniperPartnerCandidate[]
  externalRescertCandidates: SniperPartnerCandidate[]
}

function getRescertArray(): any[] {
  if (Array.isArray(rescertInstallersRaw)) return rescertInstallersRaw
  return (
    (rescertInstallersRaw as any)?.installateurs ||
    (rescertInstallersRaw as any)?.items ||
    []
  )
}

function normalizeCompanyKey(name?: string | null): string {
  return String(name ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
}

export function buildSniperSpeedDialScript(params: {
  companyName: string
  leadCity?: string | null
  leadPostalCode?: string | null
  leadSegment: string
  powerKwc?: number | null
  distanceKm?: number | null
  maskedLastName?: string | null
  hybridBreakdownLabel: string
  expressBuyUrl: string
}): string {
  const sectorLabel = [params.leadCity, params.leadPostalCode ? `(${params.leadPostalCode})` : ""]
    .filter(Boolean)
    .join(" ") || "votre secteur"
  const distText =
    typeof params.distanceKm === "number"
      ? `à ~${params.distanceKm.toFixed(1).replace(".", ",")} km de chez vous`
      : "tout proche de votre base"
  const kwcText =
    typeof params.powerKwc === "number" && params.powerKwc > 0
      ? `${params.powerKwc.toFixed(1).replace(".", ",")} kWc`
      : "dimensionnement standard"
  const maskedName = params.maskedLastName
    ? `****** ${params.maskedLastName}`
    : "****** (propriétaire vérifié)"

  return [
    `Bonjour ${params.companyName}, ici l'équipe Partenaires Aegis Solaire.`,
    `Un propriétaire vérifié (${maskedName}, dossier ${params.leadSegment} ${kwcText}) vient de finaliser une demande à ${sectorLabel} (${distText}).`,
    `Le prospect est prévenu qu'il va recevoir des offres RESCERT et privilégie un 1er contact écrit clair.`,
    `Accès immédiat (${params.hybridBreakdownLabel}) sans abonnement : ${params.expressBuyUrl}`,
  ].join(" ")
}

export function computeSniperMatchesForLead(params: {
  lead: SniperLeadInput
  registeredPartners: Array<{
    id: string
    company_name: string
    email?: string | null
    phone?: string | null
    credits?: number | null
    segment?: string | null
    target_provinces?: string[] | null
    is_test?: boolean | null
    email_notifications_enabled?: boolean | null
  }>
  externalRescertList?: any[]
  blacklistedEmails?: Set<string>
  cooldownMap?: Map<string, { allowed: boolean; lastSentAt?: string }>
  siteBaseUrl?: string
  primaryRadiusKm?: number
  fallbackRadiusKm?: number
}): SniperComputationResult {
  const { lead } = params
  const siteBaseUrl = (
    params.siteBaseUrl ??
    process.env.NEXT_PUBLIC_SITE_URL ??
    "https://www.aegissolaire.com"
  ).replace(/\/$/, "")
  const primaryRadiusKm = params.primaryRadiusKm ?? 15
  const fallbackRadiusKm = params.fallbackRadiusKm ?? 25
  const requiredCredits = Number(lead.credit_cost) || calculateLeadCreditCost(lead as any)
  const blacklist = params.blacklistedEmails ?? new Set<string>()
  const cooldownMap = params.cooldownMap ?? new Map<string, { allowed: boolean; lastSentAt?: string }>()
  const rescertList = params.externalRescertList ?? getRescertArray()

  // Index RESCERT par e-mail et par nom normalisé pour retrouver le code postal des partenaires inscrits
  const rescertByEmail = new Map<string, any>()
  const rescertByCompany = new Map<string, any>()
  for (const item of rescertList) {
    const em = normalizeOptoutEmail(item.email)
    if (em) rescertByEmail.set(em, item)
    const compKey = normalizeCompanyKey(item.companyName || item.company_name || item.nom)
    if (compKey) rescertByCompany.set(compKey, item)
  }

  const registeredEmailSet = new Set<string>()
  const registeredAll: SniperPartnerCandidate[] = []

  for (const p of params.registeredPartners) {
    if (isDevTestPartner({ ...p, is_test: Boolean(p.is_test) })) continue
    if (p.email_notifications_enabled === false) continue
    const cleanEmail = normalizeOptoutEmail(p.email)
    if (!cleanEmail || blacklist.has(cleanEmail)) continue
    registeredEmailSet.add(cleanEmail)

    const seg = String(p.segment || "ALL").toUpperCase()
    if (seg !== "ALL" && seg !== String(lead.segment || "B2C").toUpperCase()) continue

    const rescertMatch =
      rescertByEmail.get(cleanEmail) ??
      rescertByCompany.get(normalizeCompanyKey(p.company_name))

    const partnerCp = rescertMatch
      ? String(rescertMatch.postalCode || rescertMatch.postal_code || rescertMatch.cp || "").trim()
      : null
    const partnerCity = rescertMatch
      ? String(rescertMatch.city || rescertMatch.commune || "").trim()
      : null
    const dist =
      lead.postal_code && partnerCp
        ? estimateDistanceBetweenPostcodesKm(lead.postal_code, partnerCp)
        : null

    const targetProvinces = Array.isArray(p.target_provinces) ? p.target_provinces : []
    const coversProvince =
      targetProvinces.length === 0 ||
      !lead.province ||
      targetProvinces.includes(lead.province)

    if (!coversProvince && (dist === null || dist > fallbackRadiusKm)) continue

    const availableCredits = Math.max(0, Number(p.credits) || 0)
    const hasExplicitCreditCost = typeof lead.credit_cost === "number" && lead.credit_cost > 0
    const financials = calculateLeadComplementFinancials({
      segment: lead.segment === "B2B" ? "B2B" : "B2C",
      creditCost: requiredCredits,
      exclusive: !hasExplicitCreditCost && lead.allocation_mode === "single_vetted",
      availableCredits,
    })

    const hybridBreakdownLabel =
      financials.remainingCreditsToPay <= 0
        ? `${financials.creditsToDebit} cr. portefeuille (0 € à régler)`
        : financials.creditsToDebit > 0
          ? `${financials.creditsToDebit} cr. + ${financials.remainingCreditsToPay} cr. à régler (${financials.priceHtva.toFixed(2).replace(".", ",")} € HTVA)`
          : `${financials.totalCredits} cr. (${financials.priceHtva.toFixed(2).replace(".", ",")} € HTVA)`

    const token = createExpressBuyToken({
      leadId: lead.id,
      partnerId: p.id,
      rescertEmail: cleanEmail,
      rescertCompany: p.company_name,
      rescertCity: partnerCity || null,
      distanceKm: dist,
    })
    const expressBuyUrl = `${siteBaseUrl}/partenaires/express/${encodeURIComponent(lead.id)}?t=${encodeURIComponent(token)}`
    const optoutUrl = buildShortOptoutUrl({
      baseUrl: siteBaseUrl,
      audience: "installer",
      channel: "all",
      email: cleanEmail,
      phone: p.phone,
      partnerId: p.id,
    })
    const cd = cooldownMap.get(cleanEmail)

    registeredAll.push({
      kind: "registered_partner",
      partnerId: p.id,
      companyName: p.company_name,
      certifiedPerson: null,
      email: cleanEmail,
      phone: p.phone || null,
      postalCode: partnerCp,
      city: partnerCity || (lead.province ? getProvinceDisplayLabel(lead.province) : null),
      provinceKey: lead.province || null,
      distanceKm: dist,
      credits: availableCredits,
      requiredCredits: financials.totalCredits,
      isHybridCheckout: financials.isHybrid,
      hybridBreakdownLabel,
      priceHtvaEur: financials.priceHtva,
      expressBuyUrl,
      optoutUrl,
      cooldownAllowed: cd?.allowed ?? true,
      lastContactedAt: cd?.lastSentAt ?? null,
      speedDialScript: buildSniperSpeedDialScript({
        companyName: p.company_name,
        leadCity: lead.city,
        leadPostalCode: lead.postal_code,
        leadSegment: lead.segment || "B2C",
        powerKwc: lead.estimated_power_kwc,
        distanceKm: dist,
        maskedLastName: lead.last_name,
        hybridBreakdownLabel,
        expressBuyUrl,
      }),
    })
  }

  registeredAll.sort((a, b) => {
    const dA = a.distanceKm ?? 40
    const dB = b.distanceKm ?? 40
    if (dA !== dB) return dA - dB
    return b.credits - a.credits
  })

  // Candidats externes RESCERT < 15 km (fallback 25 km si < 3 résultats)
  const buildExternalWithRadius = (radiusKm: number) => {
    const out: SniperPartnerCandidate[] = []
    for (const item of rescertList) {
      const cleanEmail = normalizeOptoutEmail(item.email)
      const phone = normalizeOptoutPhone(item.phone) || (item.phone ? String(item.phone).trim() : null)
      if (!cleanEmail || blacklist.has(cleanEmail) || registeredEmailSet.has(cleanEmail)) continue
      const cp = String(item.postalCode || item.postal_code || item.cp || "").trim()
      const dist = lead.postal_code && cp ? estimateDistanceBetweenPostcodesKm(lead.postal_code, cp) : null
      if (dist === null || dist > radiusKm) continue

      const hasExplicitCreditCost = typeof lead.credit_cost === "number" && lead.credit_cost > 0
      const financials = calculateLeadComplementFinancials({
        segment: lead.segment === "B2B" ? "B2B" : "B2C",
        creditCost: requiredCredits,
        exclusive: !hasExplicitCreditCost && lead.allocation_mode === "single_vetted",
        availableCredits: 0,
      })
      const companyName = String(
        item.companyName || item.company_name || item.entreprise || item.nom || "Installateur RESCERT"
      ).trim()
      const city = String(item.city || item.commune || "").trim() || null
      const vat = String(item.vat || item.bce || "").trim() || null
      const hybridBreakdownLabel = `${financials.totalCredits} cr. (${financials.priceHtva.toFixed(2).replace(".", ",")} € HTVA)`

      const token = createExpressBuyToken({
        leadId: lead.id,
        rescertEmail: cleanEmail,
        rescertCompany: companyName,
        rescertVat: vat,
        rescertCity: city,
        distanceKm: dist,
      })
      const expressBuyUrl = `${siteBaseUrl}/partenaires/express/${encodeURIComponent(lead.id)}?t=${encodeURIComponent(token)}`
      const optoutUrl = buildShortOptoutUrl({
        baseUrl: siteBaseUrl,
        audience: "installer",
        channel: "all",
        email: cleanEmail,
        phone,
      })
      const cd = cooldownMap.get(cleanEmail)

      out.push({
        kind: "external_rescert",
        partnerId: null,
        companyName,
        certifiedPerson: item.certifiedPerson ? String(item.certifiedPerson).trim() : null,
        email: cleanEmail,
        phone,
        postalCode: cp || null,
        city,
        provinceKey: item.provinceKey ? String(item.provinceKey) : null,
        distanceKm: dist,
        credits: 0,
        requiredCredits: financials.totalCredits,
        isHybridCheckout: false,
        hybridBreakdownLabel,
        priceHtvaEur: financials.priceHtva,
        expressBuyUrl,
        optoutUrl,
        cooldownAllowed: cd?.allowed ?? true,
        lastContactedAt: cd?.lastSentAt ?? null,
        speedDialScript: buildSniperSpeedDialScript({
          companyName,
          leadCity: lead.city,
          leadPostalCode: lead.postal_code,
          leadSegment: lead.segment || "B2C",
          powerKwc: lead.estimated_power_kwc,
          distanceKm: dist,
          maskedLastName: lead.last_name,
          hybridBreakdownLabel,
          expressBuyUrl,
        }),
      })
    }
    return out.sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
  }

  let radiusUsed = primaryRadiusKm
  let externalList = buildExternalWithRadius(primaryRadiusKm)
  if (externalList.length < 3 && fallbackRadiusKm > primaryRadiusKm) {
    radiusUsed = fallbackRadiusKm
    externalList = buildExternalWithRadius(fallbackRadiusKm)
  }

  return {
    leadId: lead.id,
    radiusKmUsed: radiusUsed,
    requiredCredits,
    registeredPartners: registeredAll.slice(0, 10),
    externalRescertCandidates: externalList.slice(0, 15),
  }
}

export async function loadSniperMatchesForLead(params: {
  lead: SniperLeadInput
  supabase?: ReturnType<typeof createServiceRoleClient>
}): Promise<SniperComputationResult> {
  const supabase = params.supabase ?? createServiceRoleClient()
  const [partnersRes, blacklist] = await Promise.all([
    supabase
      .from("partners")
      .select("id, company_name, email, phone, credits, segment, target_provinces, is_test, email_notifications_enabled")
      .order("credits", { ascending: false }),
    loadGlobalEmailBlacklist(supabase).catch(() => new Set<string>()),
  ])

  const initial = computeSniperMatchesForLead({
    lead: params.lead,
    registeredPartners: partnersRes.data ?? [],
    blacklistedEmails: blacklist,
  })

  // Enrichir le cooldown réel (21 jours) pour les candidats retournés
  const allCandidates = [
    ...initial.registeredPartners,
    ...initial.externalRescertCandidates,
  ]
  const cooldownMap = new Map<string, { allowed: boolean; lastSentAt?: string }>()
  await Promise.all(
    allCandidates.map(async (c) => {
      const check = await checkSniperOutreachCooldown({
        email: c.email,
        phoneE164: c.phone,
        cooldownDays: 21,
        supabase,
      })
      cooldownMap.set(c.email, {
        allowed: check.allowed,
        lastSentAt: check.lastSentAt,
      })
    })
  )

  return computeSniperMatchesForLead({
    lead: params.lead,
    registeredPartners: partnersRes.data ?? [],
    blacklistedEmails: blacklist,
    cooldownMap,
  })
}
