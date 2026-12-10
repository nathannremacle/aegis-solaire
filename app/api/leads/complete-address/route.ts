import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  detectCityPostalContradiction,
  getBelgianAddressError,
} from "@/lib/leads-validation"
import { verifyWalloniaAddressSpw } from "@/lib/lead-verification-engine"
import { analyzeRoofWithGoogleSolar, isGoogleSolarConfigured } from "@/lib/google-solar"
import { calculateMarketplaceFinancials } from "@/lib/marketplace-pricing"

export const dynamic = "force-dynamic"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Étape 6B post-sauvegarde : permet d'ajouter la rue et le n° après création du lead en 6A,
 * puis lance la vérification SPW + l'étude satellite Google Solar en temps réel.
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const leadId = typeof body.leadId === "string" ? body.leadId.trim() : ""
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : ""
    const siteAddress = typeof body.siteAddress === "string" ? body.siteAddress.trim().slice(0, 255) : ""
    const city = typeof body.city === "string" ? body.city.trim().slice(0, 100) : ""

    if (!leadId || !UUID_REGEX.test(leadId) || !sessionId || sessionId.length < 6) {
      return NextResponse.json({ error: "Paramètres de dossier invalides." }, { status: 400 })
    }

    const addrErr = getBelgianAddressError(siteAddress, {
      required: true,
      requireHouseNumber: true,
    })
    if (addrErr) {
      return NextResponse.json({ error: addrErr }, { status: 400 })
    }

    const supabase = createServiceRoleClient()
    const { data: existing, error: fetchErr } = await supabase
      .from("leads")
      .select(
        "id, session_id, created_at, segment, province, postal_code, city, site_address, surface_type, surface_area, roof_material, annual_electricity_bill, credit_cost, wants_irve, timeframe, project_details, qualification_metadata"
      )
      .eq("id", leadId)
      .maybeSingle()

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 })
    }

    if (existing.session_id !== sessionId) {
      return NextResponse.json({ error: "Session non autorisée pour ce dossier." }, { status: 403 })
    }

    const ageMs = Date.now() - new Date(existing.created_at).getTime()
    if (ageMs > 24 * 60 * 60 * 1000) {
      return NextResponse.json({ error: "Délai de modification expiré." }, { status: 403 })
    }

    const nextCity = city || existing.city || ""
    const geoErr = detectCityPostalContradiction({
      postalCode: existing.postal_code,
      city: nextCity,
      siteAddress,
      walloniaOnly: existing.segment === "B2C",
      allowBrussels: existing.segment === "B2C" || existing.province === "bruxelles",
    })
    if (geoErr) {
      return NextResponse.json({ error: geoErr }, { status: 400 })
    }

    const spwVerification = await verifyWalloniaAddressSpw({
      postalCode: existing.postal_code,
      city: nextCity || null,
      streetAddress: siteAddress,
    })

    const existingMeta =
      (existing.qualification_metadata as Record<string, unknown> | null) ?? {}
    const existingVerifs =
      (existingMeta.verifications as Record<string, unknown> | undefined) ?? {}

    const nextVerifs: Record<string, unknown> = {
      ...existingVerifs,
      walloniaAddress: spwVerification,
      addressCompletedPostSaveAt: new Date().toISOString(),
    }

    if (isGoogleSolarConfigured()) {
      nextVerifs.googleSolar = await analyzeRoofWithGoogleSolar({
        coordinates: spwVerification.coordinates ?? null,
        coordinatesPrecision: spwVerification.coordinatesPrecision ?? null,
        surfaceType: existing.surface_type,
        surfaceArea: existing.surface_area,
        roofMaterial: existing.roof_material,
        segment: existing.segment,
        timeoutMs: 4500,
      })
    }

    const nextMeta = {
      ...existingMeta,
      verifications: nextVerifs,
    }

    const refined = calculateMarketplaceFinancials({
      segment: existing.segment,
      surfaceArea: existing.surface_area,
      surfaceType: existing.surface_type,
      roofMaterial: existing.roof_material,
      annualBill: existing.annual_electricity_bill,
      creditCost: existing.credit_cost,
      wantsIrve: existing.wants_irve,
      timeframe: existing.timeframe,
      projectDetails: existing.project_details,
      qualificationMetadata: nextMeta,
    })

    const resolvedCity =
      nextCity || spwVerification.officialSection || spwVerification.officialCity || existing.city || null

    const { error: updErr } = await supabase
      .from("leads")
      .update({
        site_address: siteAddress,
        city: resolvedCity,
        estimated_power_kwc: refined.estimatedPowerKwc,
        estimated_roi_years: refined.estimatedRoiYears,
        autoconsumption_rate: refined.autoconsumptionRate,
        estimated_savings: refined.revenueEstimatePerYear,
        qualification_metadata: nextMeta,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)

    if (updErr) {
      return NextResponse.json({ error: "Impossible d'enregistrer l'adresse." }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      city: resolvedCity,
      siteAddress,
      estimatedPowerKwc: refined.estimatedPowerKwc,
      googleSolarRefined: Boolean(refined.googleSolarRefined),
    })
  } catch (err) {
    console.error("[complete-address] error:", err)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}
