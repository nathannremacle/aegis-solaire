import { NextRequest, NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  detectCityPostalContradiction,
  getBelgianAddressError,
  hasBelgianHouseNumber,
} from "@/lib/leads-validation"
import { verifyWalloniaAddressSpw } from "@/lib/lead-verification-engine"
import { analyzeRoofWithGoogleSolar, isGoogleSolarConfigured } from "@/lib/google-solar"
import { calculateMarketplaceFinancials } from "@/lib/marketplace-pricing"
import { verifyAddressCompletionToken } from "@/lib/address-completion-token"
import { notifyInstallersLeadAddressAdded } from "@/lib/lead-address-notifications"

export const dynamic = "force-dynamic"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000

/**
 * Permet de charger le contexte d'un dossier depuis un lien e-mail signé (/completer-adresse).
 */
export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams
    const leadId = (sp.get("id") ?? "").trim()
    const token = (sp.get("token") ?? "").trim()

    if (!leadId || !UUID_REGEX.test(leadId) || !token) {
      return NextResponse.json({ error: "Lien de dossier invalide ou incomplet." }, { status: 400 })
    }

    const supabase = createServiceRoleClient()
    const { data: existing, error } = await supabase
      .from("leads")
      .select("id, created_at, first_name, email, postal_code, city, site_address, province")
      .eq("id", leadId)
      .maybeSingle()

    if (error || !existing || !existing.email) {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 })
    }

    if (!verifyAddressCompletionToken(existing.id, existing.email, token)) {
      return NextResponse.json({ error: "Lien non autorisé ou signature invalide." }, { status: 403 })
    }

    const ageMs = Date.now() - new Date(existing.created_at).getTime()
    if (ageMs > EMAIL_TOKEN_MAX_AGE_MS) {
      return NextResponse.json({ error: "Ce lien de mise à jour a expiré." }, { status: 403 })
    }

    return NextResponse.json({
      ok: true,
      firstName: existing.first_name || "",
      postalCode: existing.postal_code || "",
      city: existing.city || "",
      province: existing.province || "",
      siteAddress: existing.site_address || "",
      alreadyCompleted: Boolean(
        existing.site_address &&
          existing.site_address.trim() &&
          hasBelgianHouseNumber(existing.site_address)
      ),
    })
  } catch (err) {
    console.error("[complete-address GET] error:", err)
    return NextResponse.json({ error: "Erreur serveur." }, { status: 500 })
  }
}

/**
 * Étape 6B post-sauvegarde OU lien e-mail signé : permet d'ajouter la rue et le n°
 * après création du lead en 6A, puis lance la vérification SPW + l'étude satellite Google Solar.
 */
export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const leadId = typeof body.leadId === "string" ? body.leadId.trim() : ""
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : ""
    const token = typeof body.token === "string" ? body.token.trim() : ""
    const siteAddress = typeof body.siteAddress === "string" ? body.siteAddress.trim().slice(0, 255) : ""
    const city = typeof body.city === "string" ? body.city.trim().slice(0, 100) : ""

    if (!leadId || !UUID_REGEX.test(leadId) || (!token && (!sessionId || sessionId.length < 6))) {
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
        "id, session_id, email, email_verified, created_at, segment, province, postal_code, city, site_address, surface_type, surface_area, roof_material, annual_electricity_bill, credit_cost, wants_irve, timeframe, project_details, qualification_metadata"
      )
      .eq("id", leadId)
      .maybeSingle()

    if (fetchErr || !existing) {
      return NextResponse.json({ error: "Dossier introuvable." }, { status: 404 })
    }

    let authMode: "session" | "email_token" | null = null
    if (token && existing.email && verifyAddressCompletionToken(existing.id, existing.email, token)) {
      authMode = "email_token"
    } else if (sessionId && existing.session_id === sessionId) {
      authMode = "session"
    }

    if (!authMode) {
      return NextResponse.json({ error: "Session ou lien non autorisé pour ce dossier." }, { status: 403 })
    }

    const ageMs = Date.now() - new Date(existing.created_at).getTime()
    const maxAgeMs = authMode === "email_token" ? EMAIL_TOKEN_MAX_AGE_MS : SESSION_MAX_AGE_MS
    if (ageMs > maxAgeMs) {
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

    const nowIso = new Date().toISOString()
    const nextVerifs: Record<string, unknown> = {
      ...existingVerifs,
      walloniaAddress: spwVerification,
      addressCompletedPostSaveAt: nowIso,
      addressCompletedVia: authMode,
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

    const updatePayload: Record<string, unknown> = {
      site_address: siteAddress,
      city: resolvedCity,
      estimated_power_kwc: refined.estimatedPowerKwc,
      estimated_roi_years: refined.estimatedRoiYears,
      autoconsumption_rate: refined.autoconsumptionRate,
      estimated_savings: refined.revenueEstimatePerYear,
      qualification_metadata: nextMeta,
      updated_at: nowIso,
    }

    if (authMode === "email_token" && !existing.email_verified) {
      updatePayload.email_verified = true
      updatePayload.email_verified_at = nowIso
    }

    const { error: updErr } = await supabase
      .from("leads")
      .update(updatePayload)
      .eq("id", existing.id)

    if (updErr) {
      return NextResponse.json({ error: "Impossible d'enregistrer l'adresse." }, { status: 500 })
    }

    // Revalidation des caches marketplace & admin + notification des installateurs si le lead était déjà publié/acheté
    try {
      revalidateTag("marketplace-feed", "max")
      revalidatePath("/partenaires/dashboard")
      revalidatePath("/admin/leads")
    } catch {
      // Non bloquant hors contexte Next App Router
    }

    try {
      await notifyInstallersLeadAddressAdded(existing.id)
    } catch (notifyErr) {
      console.warn("[complete-address] Erreur notification mise à jour installateurs:", notifyErr)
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
