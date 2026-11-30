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

  // Contrôle d'accès : admin ou partenaire authentifié (le modèle est strictement anonymisé)
  const admin = await getAdminUser()
  if (!admin) {
    const partner = await getPartner()
    if (!partner) {
      return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
    }
  }

  const supabase = createServiceRoleClient()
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

  const jsonText = await fileBlob.text()
  return new NextResponse(jsonText, {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
