import { NextResponse } from "next/server"
import { getPartner } from "@/lib/partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { calculateMarketplaceFinancials } from "@/lib/marketplace-pricing"
import { evaluateLeadPublishability } from "@/lib/lead-quality"
import { isShowcaseOnlyLeadId } from "@/lib/regional-leads-catalog"
import { getLeadImages } from "@/lib/lead-images"

export const dynamic = "force-dynamic"

export async function GET() {
  const partner = await getPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const admin = createServiceRoleClient()

  let leads: Array<Record<string, any>> | null = null
  const canonicalSelect =
    "id, province, city, segment, surface_type, surface_area, annual_electricity_bill, credit_cost, max_slots, marketplace_status, created_at, grd, estimated_roi_years, estimated_savings, autoconsumption_rate, estimated_power_kwc, project_timeline, project_details, message, wants_irve, lead_score, first_name, last_name, email, phone, site_address, company, company_vat, postal_code, roof_material, ownership_status, project_driver, timeframe, contact_preference, phone_verified, phone_verification_method, phone_carrier, phone_line_type, email_verified, email_delivery_status, qualification_metadata"
  const legacySelect =
    "id, province, segment, surface_type, surface_area, annual_electricity_bill, credit_cost, marketplace_status, created_at, grd, estimated_roi_years, estimated_savings, autoconsumption_rate, project_timeline, project_details, message, wants_irve, lead_score, first_name, last_name, company"

  const q1 = await admin
    .from("leads")
    .select(canonicalSelect)
    .eq("marketplace_status", "available")
    .order("created_at", { ascending: false })
    .limit(60)

  if (q1.error && (q1.error.message?.includes("column") || q1.error.code === "42703")) {
    const q2 = await admin
      .from("leads")
      .select(legacySelect)
      .eq("marketplace_status", "available")
      .order("created_at", { ascending: false })
      .limit(60)

    if (q2.error) {
      console.error("[marketplace] leads query error (fallback):", q2.error)
      return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
    }
    leads = q2.data
  } else if (q1.error) {
    console.error("[marketplace] leads query error:", q1.error)
    return NextResponse.json({ error: "Erreur serveur" }, { status: 500 })
  } else {
    leads = q1.data
  }

  const leadIds = (leads ?? []).map((l) => l.id)

  let purchases: Array<{
    lead_id: string
    partner_id: string
    partners: { company_name: string } | null
  }> = []

  if (leadIds.length > 0) {
    const { data: purchaseData } = await admin
      .from("lead_purchases")
      .select("lead_id, partner_id, partners(company_name)")
      .in("lead_id", leadIds)

    if (purchaseData) {
      purchases = (purchaseData as unknown as Array<{
        lead_id: string
        partner_id: string
        partners: { company_name: string } | Array<{ company_name: string }> | null
      }>).map((p) => ({
        lead_id: p.lead_id,
        partner_id: p.partner_id,
        partners: Array.isArray(p.partners)
          ? p.partners[0] ?? null
          : p.partners ?? null,
      }))
    }
  }

  const { data: myPurchases } = await admin
    .from("lead_purchases")
    .select("lead_id")
    .eq("partner_id", partner.id)

  const myPurchasedIds = new Set((myPurchases ?? []).map((p) => p.lead_id))
  const myPurchasesCount = (myPurchases ?? []).length

  // Ne retenir que les leads viables, complets et non déjà achetés par ce partenaire (jamais les dossiers vitrines)
  const validLeads = (leads ?? []).filter((lead) => {
    if (isShowcaseOnlyLeadId(lead.id) || lead.qualification_metadata?.is_showcase === true) {
      return false
    }
    // Exclure strictement les leads déjà achetés par ce partenaire (aligné sur get_partner_dashboard_init)
    if (myPurchasedIds.has(lead.id)) return false
    // Sinon, on s'assure qu'il est propre et qualifié
    return evaluateLeadPublishability(lead).isPublishable
  })

  const enrichedLeads = validLeads.map((lead) => {
    const lp = purchases.filter((p) => p.lead_id === lead.id)
    const isB2C = lead.segment === "B2C"
    const maxSlots =
      typeof lead.max_slots === "number" ? lead.max_slots : isB2C ? 3 : 2
    const cost = lead.credit_cost ?? (isB2C ? 3 : 9)

    // Calculs de valorisation financière rigoureux et crédibles
    const financials = calculateMarketplaceFinancials({
      segment: lead.segment,
      surfaceArea: lead.surface_area,
      surfaceType: lead.surface_type,
      roofMaterial: lead.roof_material,
      annualBill: lead.annual_electricity_bill,
      creditCost: cost,
      estimatedPowerKwc: lead.estimated_power_kwc,
      projectDetails: lead.project_details ?? lead.message,
      qualificationMetadata: lead.qualification_metadata,
    })

    // Badges d'opportunité calculés sur données réelles
    const isUrgent = lead.project_timeline === "immediate" || lead.project_timeline === "within_3_months"
    const isFastRoi = financials.estimatedRoiYears <= 5.5
    const isHighVolume = financials.normalizedSurfaceAreaM2 >= 400 || financials.estimatedPowerKwc >= 65
    const hasIrve = Boolean(lead.wants_irve) || financials.includesEv
    const leadImages = getLeadImages(lead)

    return {
      id: lead.id,
      province: lead.province,
      city: lead.city ?? null,
      segment: lead.segment,
      surfaceType: lead.surface_type,
      surfaceArea: financials.normalizedSurfaceAreaM2,
      annualBill: financials.normalizedAnnualBill,
      estimatedPowerKwc: financials.estimatedPowerKwc,
      estimatedPanelCount: financials.estimatedPanelCount,
      annualProductionKwh: financials.annualProductionKwh,
      autoconsumptionRate: financials.autoconsumptionRate,
      estimatedRevenue: financials.revenueEstimatePerYear,
      estimatedContractValue: financials.estimatedContractValue,
      estimatedContractValueRange: financials.estimatedContractValueRange,
      estimatedInstallerMargin: financials.estimatedInstallerMargin,
      roiMultiplier: financials.roiMultiplier,
      roiDescription: financials.roiDescription,
      dataQuality: financials.dataQuality,
      creditCost: cost,
      creditCostEur: financials.creditCostEur,
      createdAt: lead.created_at,
      grd: lead.grd,
      projectTimeline: lead.project_timeline,
      estimatedRoiYears: financials.estimatedRoiYears,
      postalCode: lead.postal_code ?? null,
      hasExactAddress: Boolean(lead.site_address && lead.site_address.trim()),
      roofMaterial: lead.roof_material ?? null,
      ownershipStatus: lead.ownership_status ?? null,
      projectDriver: lead.project_driver ?? null,
      timeframe: lead.timeframe ?? null,
      contact_preference: lead.contact_preference ?? null,
      phone_verified: Boolean(lead.phone_verified),
      phone_verification_method: lead.phone_verification_method ?? null,
      phone_carrier: lead.phone_carrier ?? null,
      phone_line_type: lead.phone_line_type ?? null,
      email_verified: Boolean(lead.email_verified),
      email_delivery_status: lead.email_delivery_status ?? null,
      qualificationMetadata: lead.qualification_metadata ?? null,
      qualification_metadata: lead.qualification_metadata ?? null,
      roof_image_url: leadImages[0] ?? null,
      roof_images: leadImages,
      roof_image_meta:
        (lead.qualification_metadata as Record<string, unknown> | null)?.roof_image_meta ?? null,
      reconfirmed_at:
        lead.reconfirmed_at ||
        ((lead.qualification_metadata as Record<string, unknown> | null)?.reconfirmed_at as string | null) ||
        null,
      wantsIrve: hasIrve,
      badges: {
        isTopDeal: isFastRoi || (isHighVolume && !isB2C),
        isUrgent,
        isHighVolume,
        hasIrve,
      },
      slots: {
        max: maxSlots,
        taken: lp.length,
        buyers: lp.map((p) => ({
          name: p.partner_id === partner.id ? (partner.company_name || "Votre entreprise") : "Installateur certifié",
          isMe: p.partner_id === partner.id,
        })),
      },
      alreadyPurchased: myPurchasedIds.has(lead.id),
    }
  })

  return NextResponse.json({
    leads: enrichedLeads,
    partner: {
      id: partner.id,
      credits: partner.credits,
      companyName: partner.company_name,
      purchasesCount: myPurchasesCount,
    },
  })
}
