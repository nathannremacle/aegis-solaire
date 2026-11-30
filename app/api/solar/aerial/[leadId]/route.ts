import { NextRequest, NextResponse } from "next/server"
import { getAdminUser } from "@/lib/admin-auth"
import { getPartner } from "@/lib/partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { extractGoogleSolarFromMetadata } from "@/lib/google-solar"

export const dynamic = "force-dynamic"

const PRIVATE_BUCKET = "lead-solar-private"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ leadId: string }> }
) {
  const { leadId } = await params
  if (!leadId) {
    return NextResponse.json({ error: "Identifiant manquant" }, { status: 400 })
  }

  const mode = request.nextUrl.searchParams.get("mode")
  const supabase = createServiceRoleClient()

  // Contrôle d'accès strict : admin OU partenaire ayant effectivement acheté ce lead
  const admin = await getAdminUser()
  if (!admin) {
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

    if (!purchase) {
      return NextResponse.json(
        { error: "Vue aérienne réservée aux dossiers débloqués." },
        { status: 403 }
      )
    }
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
  const aerialPath =
    mode === "texture" ? solar?.visuals?.aerialTexturePath : solar?.visuals?.aerialPrivatePath
  if (!aerialPath) {
    return NextResponse.json({ error: "Vue aérienne 3D indisponible" }, { status: 404 })
  }

  const { data: fileBlob, error: downloadErr } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .download(aerialPath)

  if (downloadErr || !fileBlob) {
    console.error("[solar aerial proxy] download error:", downloadErr)
    return NextResponse.json(
      { error: "Impossible de charger la vue aérienne" },
      { status: 404 }
    )
  }

  const arrayBuffer = await fileBlob.arrayBuffer()
  return new NextResponse(Buffer.from(arrayBuffer), {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
