import { NextRequest, NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { verifyWalloniaAddressSpw } from "@/lib/lead-verification-engine"
import { analyzeRoofWithGoogleSolar } from "@/lib/google-solar"
import { logAudit } from "@/lib/audit-log"
import type { AddressCoordinatesPrecision } from "@/lib/address-spw"

export const maxDuration = 30

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id } = await params
  if (!id) {
    return NextResponse.json({ error: "Identifiant du lead manquant" }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const { data: lead, error: fetchError } = await supabase
    .from("leads")
    .select(
      "id, segment, postal_code, city, site_address, surface_type, surface_area, roof_material, qualification_metadata"
    )
    .eq("id", id)
    .single()

  if (fetchError || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const existingMeta =
    lead.qualification_metadata && typeof lead.qualification_metadata === "object"
      ? (lead.qualification_metadata as Record<string, unknown>)
      : {}
  const existingVerifs =
    existingMeta.verifications && typeof existingMeta.verifications === "object"
      ? (existingMeta.verifications as Record<string, unknown>)
      : {}

  let spwVerif =
    existingVerifs.walloniaAddress && typeof existingVerifs.walloniaAddress === "object"
      ? (existingVerifs.walloniaAddress as {
          coordinates?: { lat: number; lng: number } | null
          coordinatesPrecision?: AddressCoordinatesPrecision | null
          [key: string]: unknown
        })
      : null

  const needsSpwRefresh =
    !spwVerif?.coordinates ||
    spwVerif.coordinatesPrecision === "street" ||
    spwVerif.coordinatesPrecision === "locality" ||
    spwVerif.coordinatesPrecision === "none"

  let refreshedSpw = false
  if (needsSpwRefresh && (lead.postal_code || lead.site_address)) {
    spwVerif = (await verifyWalloniaAddressSpw({
      postalCode: lead.postal_code,
      city: lead.city,
      streetAddress: lead.site_address,
    })) as unknown as {
      coordinates?: { lat: number; lng: number } | null
      coordinatesPrecision?: AddressCoordinatesPrecision | null
      [key: string]: unknown
    }
    refreshedSpw = true
  }

  const existingVisuals =
    (existingVerifs.googleSolar as { visuals?: any } | undefined)?.visuals ?? null

  const googleSolar = await analyzeRoofWithGoogleSolar({
    coordinates: spwVerif?.coordinates ?? null,
    coordinatesPrecision: spwVerif?.coordinatesPrecision ?? null,
    surfaceType: lead.surface_type,
    surfaceArea: lead.surface_area,
    roofMaterial: lead.roof_material,
    segment: lead.segment,
    timeoutMs: 6000,
    existingVisuals,
  })

  const nextVerifs: Record<string, unknown> = {
    ...existingVerifs,
    ...(refreshedSpw && spwVerif ? { walloniaAddress: spwVerif } : {}),
    googleSolar,
  }

  const nextMeta: Record<string, unknown> = {
    ...existingMeta,
    verifications: nextVerifs,
  }

  const { data: updated, error: updateError } = await supabase
    .from("leads")
    .update({
      qualification_metadata: nextMeta,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("id, qualification_metadata")
    .single()

  if (updateError || !updated) {
    console.error("[admin lead solar] update error:", updateError)
    return NextResponse.json(
      { error: "Erreur lors de la sauvegarde de l'analyse Google Solar" },
      { status: 500 }
    )
  }

  revalidateTag("marketplace-feed", "max")
  revalidatePath("/admin/leads")
  revalidatePath("/partenaires/dashboard")

  try {
    await logAudit({
      adminEmail: user.email!,
      action: "lead_google_solar_analyzed",
      entityType: "lead",
      entityId: id,
      details: {
        status: googleSolar.status,
        imageryQuality: googleSolar.imageryQuality,
        existingArraysStatus: googleSolar.existingArrays.status,
        wholeRoofAreaM2: googleSolar.wholeRoofAreaM2,
        refreshedSpw,
      },
    })
  } catch (auditErr) {
    console.error("[admin lead solar] audit log failed:", auditErr)
  }

  return NextResponse.json({
    ok: true,
    googleSolar,
    qualification_metadata: updated.qualification_metadata,
  })
}
