/**
 * Source unique de vérité pour la valorisation financière, le dimensionnement physique
 * et les calculs de rentabilité des leads sur la marketplace Aegis Solaire.
 * Garantit la cohérence entre l'API, les fiches projets, le back-office admin et l'espace partenaire.
 */

import {
  CREDIT_UNIT_PRICE_EUR,
  CREDIT_UNIT_PRICE_CENTIMES,
  B2C_CREDIT_COST,
  B2B_CREDIT_COST,
  B2C_QUOTE_AUDIT_CREDIT_COST,
  getExclusiveCreditCost,
  calculateOrderFinancials,
} from "./credit-pricing"
import {
  calculateB2BSolarROI,
  calculateB2CSolarROI,
  SOLAR_CONSTANTS,
} from "./solar-assumptions"
import { resolveLeadBatteryInterest } from "./lead-display-helpers"
import { extractGoogleSolarFromMetadata, isGoogleSolarUsable } from "./google-solar"

// Prix de référence unitaire moyen constaté sur les recharges installateurs (3 crédits = 29,50 € HTVA)
export const REFERENCE_CREDIT_PRICE_EUR = CREDIT_UNIT_PRICE_EUR

export interface FinancialEstimates {
  estimatedPowerKwc: number
  estimatedPanelCount: number
  usableSurfaceM2: number
  normalizedSurfaceAreaM2: number
  normalizedAnnualBill: number
  estimatedAnnualConsumptionKwh: number
  annualProductionKwh: number
  autoconsumptionRate: number // en % (ex: 36 pour 36 %)
  selfConsumedKwh: number
  injectedKwh: number
  estimatedRoiYears: number
  estimatedGainLongTerm: number // Gain net sur 25 ans (B2C) ou 20 ans (B2B)
  co2AvoidedTonsPerYear: number
  inverterType: string
  sizingRationale: string
  sizingLimiter: "roof" | "consumption" | "balanced"
  installerMarginPercent: number
  estimatedContractValue: number
  estimatedContractValueRange: { min: number; max: number }
  estimatedInstallerMargin: number
  roiMultiplier: number
  roiDescription: string
  leadCostEuros: number
  creditCostEur: number
  revenueEstimatePerYear: number
  dataQuality: "complete" | "partial"
  includesBattery: boolean
  includesEv: boolean
  googleSolarRefined?: boolean
  specificYieldKwhPerKwc?: number
  measuredRoofAreaM2?: number | null
  measuredFavorableAreaM2?: number | null
  measuredOrientationLabel?: string | null
  measuredPitchDegrees?: number | null
}

/**
 * Tarification dynamique basée sur la valeur intrinsèque du chantier (Value-Based Pricing).
 */
export type LeadPricingTier = "eco" | "standard" | "premium"

/**
 * Aucun rabais temporel (anti-attentisme). Tarif figé à la création/publication :
 * - B2C Éco (2 cr. / 19,50 €) | Standard (3 cr. / 29,50 €) | Premium (4 cr. / 39,00 €)
 * - B2B PME (6 cr. / 59,00 €) | Standard (9 cr. / 88,50 €) | Grand Compte (12 cr. / 118,00 €)
 */
export function calculateLeadCreditCost(lead: {
  segment: "B2B" | "B2C" | string
  allocationMode?: string | null
  surfaceArea?: number | null
  surfaceType?: string | null
  annualBill?: number | null
  timeframe?: string | null
  projectTimeline?: string | null
  wantsIrve?: boolean | null
  projectDetails?: string | null
  qualificationMetadata?: Record<string, unknown> | null
}): number {
  const area = Number(lead.surfaceArea) || 0
  const bill = Number(lead.annualBill) || 0
  const surface = (lead.surfaceType || "").toLowerCase()
  const horizon = `${lead.timeframe || ""} ${lead.projectTimeline || ""}`.toLowerCase()
  const details = (lead.projectDetails || "").toLowerCase()
  const wantsBattery =
    resolveLeadBatteryInterest({
      qualificationMetadata: lead.qualificationMetadata,
      projectDetails: lead.projectDetails,
    }) === "oui"
  const wantsIrve =
    Boolean(lead.wantsIrve) ||
    lead.qualificationMetadata?.wants_irve === true ||
    details.includes("borne")

  if (lead.segment === "B2C") {
    if (lead.qualificationMetadata?.lead_intent_type === "quote_audit_ready") {
      return B2C_QUOTE_AUDIT_CREDIT_COST // 5 crédits Contre-Offre Prêt-à-Signer (49,00 € HTVA)
    }
    const isUrgent =
      horizon.includes("immediat") ||
      horizon.includes("asap") ||
      horizon.includes("lt_3") ||
      horizon.includes("urgent") ||
      horizon.includes("3 mois")
    const isExploring =
      horizon.includes("explor") ||
      horizon.includes("plus_6") ||
      horizon.includes("gt_6") ||
      horizon.includes("long") ||
      horizon.includes("renseigne")

    const isSingleVetted =
      lead.allocationMode === "single_vetted" ||
      lead.qualificationMetadata?.allocation_mode === "single_vetted"

    let baseTier = B2C_CREDIT_COST // 3 crédits Standard (29,50 € HTVA)
    if (
      (wantsBattery || (wantsIrve && bill >= 1800)) ||
      area >= 75 ||
      bill >= 2500 ||
      (isUrgent && bill >= 1600)
    ) {
      baseTier = 4 // B2C Premium (39,00 € HTVA)
    } else if (
      (bill > 0 && bill < 1100 && !wantsIrve) ||
      (area > 0 && area <= 25) ||
      (isExploring && !wantsBattery && !wantsIrve)
    ) {
      baseTier = 2 // B2C Éco (19,50 € HTVA)
    }

    return isSingleVetted
      ? getExclusiveCreditCost({ segment: "B2C", credit_cost: baseTier })
      : baseTier
  }

  // Segment B2B Appel d'Offres Restreint (2 slots)
  const isGroundOrBrownfield =
    surface === "friche" || surface === "terrain" || surface === "sol"
  if (isGroundOrBrownfield || area >= 1200 || bill >= 30000) {
    return 20 // B2B Grand Compte (195,00 € HTVA / slot)
  }
  if ((bill > 0 && bill < 8500) || (area > 0 && area < 400 && bill < 12000)) {
    return 8 // B2B PME (79,00 € HTVA / slot)
  }
  return B2B_CREDIT_COST // 13 crédits Standard (129,00 € HTVA / slot)
}

export function getLeadPricingTierMeta(lead: {
  segment: "B2B" | "B2C" | string
  credit_cost?: number | null
  creditCost?: number | null
  pricing_tier?: string | null
  pricingTier?: string | null
  surfaceArea?: number | null
  surfaceType?: string | null
  annualBill?: number | null
  timeframe?: string | null
  projectTimeline?: string | null
  wantsIrve?: boolean | null
  projectDetails?: string | null
  qualificationMetadata?: Record<string, unknown> | null
}) {
  const credits =
    Number(lead.credit_cost ?? lead.creditCost) ||
    calculateLeadCreditCost(lead)
  const fin = calculateOrderFinancials(credits)

  let tier: LeadPricingTier = "standard"
  let label = lead.segment === "B2B" ? "B2B Standard" : "B2C Standard"

  const rawTier = (lead.pricing_tier ?? lead.pricingTier ?? "").toLowerCase()
  if (lead.segment === "B2B") {
    if (credits <= 8 || rawTier === "eco") {
      tier = "eco"
      label = "B2B PME"
    } else if (credits >= 20 || rawTier === "premium") {
      tier = "premium"
      label = "B2B Grand Compte"
    }
  } else {
    if (credits === B2C_QUOTE_AUDIT_CREDIT_COST) {
      tier = "premium"
      label = "Contre-Offre Prêt-à-Signer"
    } else if (credits <= 2 || rawTier === "eco") {
      tier = "eco"
      label = "B2C Éco"
    } else if (credits >= 4 || rawTier === "premium") {
      tier = "premium"
      label = "B2C Premium"
    }
  }

  const exclusiveCredits = getExclusiveCreditCost({
    segment: lead.segment,
    credit_cost: credits,
  })
  const exclusiveFin = calculateOrderFinancials(exclusiveCredits)

  return {
    tier,
    label,
    credits,
    directPriceHtva: fin.priceHtva,
    exclusiveCreditCost: exclusiveCredits,
    exclusivePriceHtva: exclusiveFin.priceHtva,
  }
}

const B2C_CONSUMPTION_BRACKET_MAP: Record<string, { kwh: number; bill: number }> = {
  lt_3000: { kwh: 2400, bill: 820 },
  "3000_4000": { kwh: 3500, bill: 1150 },
  "4000_5000": { kwh: 4500, bill: 1480 },
  "5000_6000": { kwh: 5500, bill: 1820 },
  gt_6000: { kwh: 7000, bill: 2300 },
}

const B2C_ROOF_SURFACE_MAP: Record<string, number> = {
  small: 22,
  medium: 42,
  large: 65,
  xlarge: 90,
}

const B2B_SURFACE_RANGE_MAP: Record<string, number> = {
  lt_500: 280,
  m500_1500: 850,
  gt_1500: 1800,
}

interface ParsedLeadSignals {
  consumptionBracket?: string
  consumptionKwh?: number
  roofSurfaceBracket?: string
  b2bSurfaceBracket?: string
  roofMaterial?: string
  orientation?: string
  propertyType?: string
  householdSize?: string
  hasBattery: boolean
  hasEv: boolean
}

function parseProjectSignals(lead: {
  hasBattery?: boolean | string | null
  roofMaterial?: string | null
  surfaceType?: string | null
  projectDetails?: string | string[] | null
  qualificationMetadata?: Record<string, unknown> | null
}): ParsedLeadSignals {
  const meta =
    lead.qualificationMetadata && typeof lead.qualificationMetadata === "object"
      ? lead.qualificationMetadata
      : {}

  const detailsText = Array.isArray(lead.projectDetails)
    ? lead.projectDetails.join(" | ")
    : typeof lead.projectDetails === "string"
      ? lead.projectDetails
      : ""

  // 1. Tranche de consommation B2C
  let consumptionBracket =
    typeof meta.consumptionKwh === "string" ? meta.consumptionKwh.trim().toLowerCase() : undefined
  if (!consumptionBracket && detailsText) {
    const rawMatch = detailsText.match(/Consommation annuelle:\s*(lt_3000|3000_4000|4000_5000|5000_6000|gt_6000)/i)
    if (rawMatch) {
      consumptionBracket = rawMatch[1].toLowerCase()
    } else {
      const labelMatch = detailsText.match(/Consommation annuelle:\s*([^|\n]+)/i)
      if (labelMatch) {
        const val = labelMatch[1].toLowerCase()
        if (val.includes("3 000") && (val.includes("<") || val.includes("moins"))) consumptionBracket = "lt_3000"
        else if (val.includes("3 000") && val.includes("4 000")) consumptionBracket = "3000_4000"
        else if (val.includes("4 000") && val.includes("5 000")) consumptionBracket = "4000_5000"
        else if (val.includes("5 000") && val.includes("6 000")) consumptionBracket = "5000_6000"
        else if (val.includes("6 000") && (val.includes(">") || val.includes("plus"))) consumptionBracket = "gt_6000"
      }
    }
  }

  let consumptionKwh =
    typeof meta.annualConsumptionKwh === "number" && meta.annualConsumptionKwh > 0
      ? meta.annualConsumptionKwh
      : undefined
  if (!consumptionKwh && consumptionBracket && B2C_CONSUMPTION_BRACKET_MAP[consumptionBracket]) {
    consumptionKwh = B2C_CONSUMPTION_BRACKET_MAP[consumptionBracket].kwh
  }

  // 2. Tranche de surface B2C / B2B
  let roofSurfaceBracket =
    typeof meta.roofSurface === "string"
      ? meta.roofSurface.trim().toLowerCase()
      : typeof meta.roofSize === "string"
        ? meta.roofSize.trim().toLowerCase()
        : undefined
  if (!roofSurfaceBracket && detailsText) {
    const rawMatch = detailsText.match(/(?:Surface|Taille)\s+toiture:\s*(small|medium|large|xlarge)/i)
    if (rawMatch) {
      roofSurfaceBracket = rawMatch[1].toLowerCase()
    } else {
      const labelMatch = detailsText.match(/(?:Surface|Taille)\s+toiture:\s*([^|\n]+)/i)
      if (labelMatch) {
        const val = labelMatch[1].toLowerCase()
        if (val.includes("petite")) roofSurfaceBracket = "small"
        else if (val.includes("moyenne")) roofSurfaceBracket = "medium"
        else if (val.includes("très grande") || val.includes("tres grande")) roofSurfaceBracket = "xlarge"
        else if (val.includes("grande")) roofSurfaceBracket = "large"
      }
    }
  }

  let b2bSurfaceBracket =
    typeof meta.b2b_surface_range === "string"
      ? meta.b2b_surface_range.trim()
      : undefined

  // 3. Matériau / type de toiture
  let roofMaterial =
    lead.roofMaterial ||
    (typeof meta.roofType === "string" ? meta.roofType : undefined) ||
    (typeof meta.roofMaterial === "string" ? meta.roofMaterial : undefined)
  if (!roofMaterial && detailsText) {
    const match = detailsText.match(/Couverture(?:\s+toiture)?:\s*([^|\n]+)/i)
    if (match) {
      const val = match[1].trim().toLowerCase()
      if (val.includes("tuile")) roofMaterial = "tuiles"
      else if (val.includes("ardoise")) roofMaterial = "ardoises"
      else if (val.includes("plat") || val.includes("epdm") || val.includes("roofing")) roofMaterial = "plat_epdm"
      else if (val.includes("acier")) roofMaterial = "bac_acier"
      else if (val.includes("zinc")) roofMaterial = "zinc_autre"
      else if (val.includes("fibrociment")) roofMaterial = "fibrociment_amiante"
      else roofMaterial = val
    }
  }

  // 4. Orientation
  let orientation = typeof meta.orientation === "string" ? meta.orientation : undefined
  if (!orientation && detailsText) {
    const match = detailsText.match(/Orientation(?:\s+toiture)?\s*:\s*([^|,;\n]+)/i)
    if (match) orientation = match[1].trim()
  }

  // 5. Type de bien & Foyer
  let propertyType = typeof meta.propertyType === "string" ? meta.propertyType : undefined
  if (!propertyType && detailsText) {
    if (/2\s*fa[çc]ades|mitoyen/i.test(detailsText)) propertyType = "house_2f"
    else if (/3\s*fa[çc]ades|semi-mitoyen/i.test(detailsText)) propertyType = "house_3f"
    else if (/4\s*fa[çc]ades/i.test(detailsText)) propertyType = "house_4f"
  }

  let householdSize = typeof meta.householdSize === "string" ? meta.householdSize : undefined
  if (!householdSize && detailsText) {
    const match = detailsText.match(/Foyer:\s*([0-9+]+)/i)
    if (match) householdSize = match[1]
  }

  // 6. Batterie (uniquement "oui" explicite — exclure "hesite" et "non")
  const resolvedBattery = resolveLeadBatteryInterest({
    hasBattery: lead.hasBattery,
    qualificationMetadata: meta,
    projectDetails: detailsText,
  })
  const hasBattery = resolvedBattery === "oui"

  // 7. Véhicule électrique / Borne
  let hasEv = false
  if (
    meta.hasEv === "oui" ||
    meta.hasEv === "prevu" ||
    meta.hasEv === true ||
    meta.evInterest === "oui" ||
    meta.evInterest === "prevu" ||
    meta.b2c_ev_interest === "oui" ||
    meta.b2c_ev_interest === "prevu"
  ) {
    hasEv = true
  } else if (detailsText) {
    hasEv =
      /(?:Borne(?:\s+de\s+recharge|\s+VE)?|VE)\s*:\s*(?:oui|prevu|prévu)/i.test(detailsText) ||
      /Intérêt borne VE:\s*(?:oui|prevu|prévu)/i.test(detailsText)
  }

  return {
    consumptionBracket,
    consumptionKwh,
    roofSurfaceBracket,
    b2bSurfaceBracket,
    roofMaterial,
    orientation,
    propertyType,
    householdSize,
    hasBattery,
    hasEv,
  }
}

/**
 * Calcule des estimations d'ingénierie et de marché réalistes, non sur-évaluées,
 * pour un installateur photovoltaïque agréé en Wallonie (marché 2026).
 */
export function calculateMarketplaceFinancials(lead: {
  segment: "B2B" | "B2C" | string
  surfaceArea: number | null | undefined
  surfaceType?: string | null | undefined
  roofMaterial?: string | null | undefined
  annualBill?: number | null | undefined
  creditCost?: number | null | undefined
  estimatedPowerKwc?: number | null | undefined
  hasBattery?: boolean | string | null | undefined
  wantsIrve?: boolean | null | undefined
  timeframe?: string | null | undefined
  projectTimeline?: string | null | undefined
  projectDetails?: string | string[] | null | undefined
  qualificationMetadata?: Record<string, unknown> | null | undefined
}): FinancialEstimates {
  const isB2C = lead.segment === "B2C"
  const rawArea = Math.max(0, Number(lead.surfaceArea) || 0)
  const rawAnnualBill = Math.max(0, Number(lead.annualBill) || 0)

  const signals = parseProjectSignals(lead)

  // Normalisation de la surface (corrige aussi les anciennes valeurs de paliers 30/50/80 ou 350/1000/2000)
  let normalizedSurfaceAreaM2 = rawArea
  if (isB2C) {
    if (signals.roofSurfaceBracket && B2C_ROOF_SURFACE_MAP[signals.roofSurfaceBracket]) {
      normalizedSurfaceAreaM2 = B2C_ROOF_SURFACE_MAP[signals.roofSurfaceBracket]
    } else if (rawArea === 30) {
      normalizedSurfaceAreaM2 = 22
    } else if (rawArea === 50) {
      normalizedSurfaceAreaM2 = 42
    } else if (rawArea === 80) {
      normalizedSurfaceAreaM2 = 65
    } else if (rawArea > 150) {
      normalizedSurfaceAreaM2 = 65
    } else if (rawArea <= 0) {
      normalizedSurfaceAreaM2 = 42
    }
  } else {
    if (signals.b2bSurfaceBracket && B2B_SURFACE_RANGE_MAP[signals.b2bSurfaceBracket]) {
      normalizedSurfaceAreaM2 = B2B_SURFACE_RANGE_MAP[signals.b2bSurfaceBracket]
    } else if (rawArea === 350) {
      normalizedSurfaceAreaM2 = 280
    } else if (rawArea === 1000) {
      normalizedSurfaceAreaM2 = 850
    } else if (rawArea === 2000) {
      normalizedSurfaceAreaM2 = 1800
    } else if (rawArea <= 0) {
      normalizedSurfaceAreaM2 = 450
    }
  }

  // Normalisation de la facture annuelle (corrige le bug historique de sur-évaluation dans devis-landing-client)
  let normalizedAnnualBill = rawAnnualBill
  if (isB2C) {
    if (signals.consumptionBracket && B2C_CONSUMPTION_BRACKET_MAP[signals.consumptionBracket]) {
      const mapped = B2C_CONSUMPTION_BRACKET_MAP[signals.consumptionBracket]
      // Si la facture stockée correspond aux anciennes valeurs gonflées (1000, 1800, 2400, 3100, 4500) ou est absente
      if (
        rawAnnualBill <= 0 ||
        [1000, 1800, 2400, 3100, 4500].includes(Math.round(rawAnnualBill))
      ) {
        normalizedAnnualBill = mapped.bill
      }
    } else if (rawAnnualBill <= 0) {
      normalizedAnnualBill = 1350
    }
  } else {
    if (rawAnnualBill <= 0) {
      normalizedAnnualBill = 12000
    }
  }

  // Coût d'acquisition du dossier en crédits et en euros
  const serializedProjectDetails = Array.isArray(lead.projectDetails)
    ? lead.projectDetails.join(" | ")
    : lead.projectDetails || undefined
  const credits =
    lead.creditCost ??
    calculateLeadCreditCost({
      segment: lead.segment,
      surfaceArea: normalizedSurfaceAreaM2,
      surfaceType: lead.surfaceType,
      annualBill: normalizedAnnualBill,
      timeframe: lead.timeframe,
      projectTimeline: lead.projectTimeline,
      wantsIrve: lead.wantsIrve,
      projectDetails: serializedProjectDetails,
      qualificationMetadata: lead.qualificationMetadata ?? undefined,
    })
  const leadCostEuros = calculateOrderFinancials(credits).priceHtva

  const dataQuality: "complete" | "partial" =
    rawArea > 0 && rawAnnualBill > 0 ? "complete" : "partial"

  const googleSolar = extractGoogleSolarFromMetadata({
    qualification_metadata: lead.qualificationMetadata,
  })
  const normSurfaceType = (lead.surfaceType || "").trim().toLowerCase()
  const useGoogleSolar =
    isGoogleSolarUsable(googleSolar) && (!normSurfaceType || normSurfaceType === "toiture")

  const measuredWholeRoofAreaM2 =
    useGoogleSolar && googleSolar?.wholeRoofAreaM2 && googleSolar.wholeRoofAreaM2 > 0
      ? Math.round(googleSolar.wholeRoofAreaM2)
      : null
  const measuredFavorableAreaM2 =
    useGoogleSolar && googleSolar?.favorableRoofAreaM2 && googleSolar.favorableRoofAreaM2 > 0
      ? Math.round(googleSolar.favorableRoofAreaM2)
      : null
  const measuredMaxPowerKwc =
    useGoogleSolar && googleSolar
      ? googleSolar.estimatedFavorablePowerKwc && googleSolar.estimatedFavorablePowerKwc > 0
        ? googleSolar.estimatedFavorablePowerKwc
        : googleSolar.estimatedMaxPowerKwc && googleSolar.estimatedMaxPowerKwc > 0
          ? googleSolar.estimatedMaxPowerKwc
          : undefined
      : undefined
  const measuredSpecificYield =
    useGoogleSolar &&
    googleSolar?.estimatedAnnualAcKwhPerKwc &&
    googleSolar.estimatedAnnualAcKwhPerKwc > 0
      ? googleSolar.estimatedAnnualAcKwhPerKwc
      : undefined

  if (useGoogleSolar) {
    normalizedSurfaceAreaM2 =
      measuredFavorableAreaM2 ?? measuredWholeRoofAreaM2 ?? normalizedSurfaceAreaM2
  }

  const googleSolarSummaryFields = {
    googleSolarRefined: Boolean(useGoogleSolar),
    measuredRoofAreaM2: measuredWholeRoofAreaM2,
    measuredFavorableAreaM2,
    measuredOrientationLabel: useGoogleSolar ? (googleSolar?.dominantOrientationLabel ?? null) : null,
    measuredPitchDegrees: useGoogleSolar ? (googleSolar?.dominantPitchDegrees ?? null) : null,
  }

  if (isB2C) {
    const b2cCalc = calculateB2CSolarROI({
      annualBill: normalizedAnnualBill,
      consumptionKwh: signals.consumptionKwh,
      surfaceAreaM2: normalizedSurfaceAreaM2,
      roofMaterial: signals.roofMaterial,
      orientation: signals.orientation,
      propertyType: signals.propertyType,
      householdSize: signals.householdSize,
      hasBattery: signals.hasBattery,
      hasEv: signals.hasEv,
      ...(useGoogleSolar
        ? {
            googleSolarMaxPowerKwc: measuredMaxPowerKwc,
            googleSolarSpecificYieldKwhPerKwc: measuredSpecificYield,
            googleSolarFavorableAreaM2: measuredFavorableAreaM2 ?? undefined,
            googleSolarIsFlatRoof: googleSolar?.isFlatRoofDetected ?? false,
          }
        : {}),
    })

    // Marge nette chantier installateur résidentiel en Wallonie (~34 % sur devis HTVA, coûts directs inclus)
    const installerMarginPercent = 34
    const avgContract = b2cCalc.totalNetCostHT
    const estimatedInstallerMargin = Math.round(avgContract * (installerMarginPercent / 100))
    const roiMultiplier = Math.max(1, Math.round(estimatedInstallerMargin / (leadCostEuros || 1)))

    return {
      estimatedPowerKwc: b2cCalc.installedPowerKwc,
      estimatedPanelCount: b2cCalc.estimatedPanelCount,
      usableSurfaceM2: b2cCalc.usableSurfaceM2,
      normalizedSurfaceAreaM2,
      normalizedAnnualBill,
      estimatedAnnualConsumptionKwh: b2cCalc.estimatedConsumptionKwh,
      annualProductionKwh: b2cCalc.annualProductionKwh,
      specificYieldKwhPerKwc: b2cCalc.specificYieldKwhPerKwc,
      autoconsumptionRate: b2cCalc.autoconsumptionRate,
      selfConsumedKwh: b2cCalc.selfConsumedKwh,
      injectedKwh: b2cCalc.injectedKwh,
      estimatedRoiYears: b2cCalc.roiYears,
      estimatedGainLongTerm: b2cCalc.gain25Years,
      co2AvoidedTonsPerYear: b2cCalc.co2AvoidedTons,
      inverterType: b2cCalc.inverterType,
      sizingRationale: b2cCalc.sizingRationale,
      sizingLimiter: b2cCalc.sizingLimiter,
      installerMarginPercent,
      estimatedContractValue: avgContract,
      estimatedContractValueRange: {
        min: b2cCalc.contractRangeHT.min,
        max: b2cCalc.contractRangeHT.max,
      },
      estimatedInstallerMargin,
      roiMultiplier,
      roiDescription: `Marge nette estimée ≈ ${roiMultiplier}× le coût du lead`,
      leadCostEuros,
      creditCostEur: leadCostEuros,
      revenueEstimatePerYear: b2cCalc.annualSavings,
      dataQuality,
      includesBattery: signals.hasBattery,
      includesEv: signals.hasEv,
      ...googleSolarSummaryFields,
    }
  } else {
    const b2bCalc = calculateB2BSolarROI({
      surfaceAreaM2: normalizedSurfaceAreaM2,
      surfaceType: (lead.surfaceType as "toiture" | "parking" | "friche") || "toiture",
      roofMaterial: signals.roofMaterial,
      annualElectricityBill: normalizedAnnualBill,
      ...(useGoogleSolar
        ? {
            googleSolarMaxPowerKwc: measuredMaxPowerKwc,
            googleSolarSpecificYieldKwhPerKwc: measuredSpecificYield,
            googleSolarFavorableAreaM2: measuredFavorableAreaM2 ?? undefined,
            googleSolarIsFlatRoof: googleSolar?.isFlatRoofDetected ?? false,
          }
        : {}),
    })

    // Marge nette chantier installateur B2B dégressive selon la taille (calibrée sur cas réels : 30–33 %)
    const installerMarginPercent =
      b2bCalc.installedPowerKwc > 100 ? 30 : b2bCalc.installedPowerKwc > 35 ? 32 : 33
    const avgContract = b2bCalc.totalCapexEstimate
    const estimatedInstallerMargin = Math.round(avgContract * (installerMarginPercent / 100))
    const roiMultiplier = Math.max(1, Math.round(estimatedInstallerMargin / (leadCostEuros || 1)))

    return {
      estimatedPowerKwc: b2bCalc.installedPowerKwc,
      estimatedPanelCount: b2bCalc.estimatedPanelCount,
      usableSurfaceM2: b2bCalc.usableSurfaceM2,
      normalizedSurfaceAreaM2,
      normalizedAnnualBill,
      estimatedAnnualConsumptionKwh: b2bCalc.estimatedConsumptionKwh,
      annualProductionKwh: b2bCalc.annualProductionKwh,
      specificYieldKwhPerKwc: b2bCalc.specificYieldKwhPerKwc,
      autoconsumptionRate: b2bCalc.autoconsumptionRate,
      selfConsumedKwh: b2bCalc.selfConsumedKwh,
      injectedKwh: b2bCalc.injectedKwh,
      estimatedRoiYears: b2bCalc.estimatedRoiYears,
      estimatedGainLongTerm: b2bCalc.gain20Years,
      co2AvoidedTonsPerYear: b2bCalc.co2AvoidedTons,
      inverterType: b2bCalc.inverterType,
      sizingRationale: b2bCalc.sizingRationale,
      sizingLimiter: b2bCalc.sizingLimiter,
      installerMarginPercent,
      estimatedContractValue: avgContract,
      estimatedContractValueRange: {
        min: b2bCalc.capexRangeHT.min,
        max: b2bCalc.capexRangeHT.max,
      },
      estimatedInstallerMargin,
      roiMultiplier,
      roiDescription: `Marge nette estimée ≈ ${roiMultiplier}× le coût du lead`,
      leadCostEuros,
      creditCostEur: leadCostEuros,
      revenueEstimatePerYear: b2bCalc.estimatedAnnualSavings,
      dataQuality,
      includesBattery: false,
      includesEv: signals.hasEv,
      ...googleSolarSummaryFields,
    }
  }
}
