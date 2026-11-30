import { NextRequest, NextResponse } from "next/server"
import { getAdminUser } from "@/lib/admin-auth"
import { getPartner } from "@/lib/partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { extractGoogleSolarFromMetadata } from "@/lib/google-solar"

export const dynamic = "force-dynamic"

const MODEL_BUCKET = "lead-solar-models"

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ leadId: string }> }
) {
  const { leadId } = await params
  if (!leadId) {
    return NextResponse.json({ error: "Identifiant manquant" }, { status: 400 })
  }

  const supabase = createServiceRoleClient()

  // Contrôle d'accès : admin ou partenaire authentifié (l'accès aux coordonnées exactes est réservé aux admins et acheteurs)
  let canAccessPrivate = false
  const admin = await getAdminUser()
  if (admin) {
    canAccessPrivate = true
  } else {
    const partner = await getPartner()
    if (!partner) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }

    const { data: purchase } = await supabase
      .from("lead_purchases")
      .select("id")
      .eq("lead_id", leadId)
      .eq("partner_id", partner.id)
      .limit(1)
      .maybeSingle()

    canAccessPrivate = Boolean(purchase)
  }

  const { data: lead, error: leadErr } = await supabase
    .from("leads")
    .select("id, qualification_metadata")
    .eq("id", leadId)
    .single()

  if (leadErr || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const solar = extractGoogleSolarFromMetadata(lead)
  const modelPath = solar?.visuals?.modelPath
  if (!modelPath) {
    return NextResponse.json({ error: "Maquette 3D indisponible" }, { status: 404 })
  }

  const { data: fileBlob, error: downloadErr } = await supabase.storage
    .from(MODEL_BUCKET)
    .download(modelPath)

  if (downloadErr || !fileBlob) {
    console.error("[solar model proxy] download error:", downloadErr)
    return NextResponse.json(
      { error: "Impossible de charger la maquette 3D" },
      { status: 404 }
    )
  }

  const rawText = await fileBlob.text()
  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(rawText) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: "Modèle 3D corrompu" }, { status: 500 })
  }

  if (canAccessPrivate) {
    const meta = lead.qualification_metadata as Record<string, any> | null
    const coords = meta?.verifications?.walloniaAddress?.coordinates as
      | { lat?: unknown; lng?: unknown }
      | undefined
    if (
      coords &&
      typeof coords.lat === "number" &&
      typeof coords.lng === "number" &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng)
    ) {
      payload.unlockedCoordinates = { lat: coords.lat, lng: coords.lng }
    }

    const privateGeoPath = solar?.visuals?.privateGeoPath
    if (privateGeoPath) {
      const { data: geoBlob } = await supabase.storage.from(MODEL_BUCKET).download(privateGeoPath)
      if (geoBlob) {
        try {
          payload.unlockedGeo = JSON.parse(await geoBlob.text())
        } catch {
          // Non-blocking: fallback sur les coordonnées simples
        }
      }
    }
  } else {
    delete payload.unlockedCoordinates
    delete payload.unlockedGeo
  }

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
