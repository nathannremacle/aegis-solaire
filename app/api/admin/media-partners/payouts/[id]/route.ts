import { NextRequest, NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { z } from "zod"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { logAudit } from "@/lib/audit-log"

const patchPayoutSchema = z.object({
  action: z.enum(["mark_paid", "cancel"]),
  sepa_reference: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
})

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user?.email) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const { id } = await params
  const body = await request.json().catch(() => null)
  const parsed = patchPayoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Action invalide" }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const { data: existing, error: fetchErr } = await supabase
    .from("media_partner_payouts")
    .select("*")
    .eq("id", id)
    .single()

  if (fetchErr || !existing) {
    return NextResponse.json({ error: "Lot introuvable" }, { status: 404 })
  }

  if (parsed.data.action === "mark_paid") {
    if (existing.status !== "pending") {
      return NextResponse.json({ error: "Seul un lot en attente peut être marqué payé." }, { status: 400 })
    }

    const { data: updated, error: updErr } = await supabase
      .from("media_partner_payouts")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        sepa_reference: parsed.data.sepa_reference || existing.sepa_reference || null,
        notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
      })
      .eq("id", id)
      .select("*")
      .single()

    if (updErr || !updated) {
      return NextResponse.json({ error: updErr?.message ?? "Erreur mise à jour" }, { status: 500 })
    }

    await logAudit({
      adminEmail: user.email,
      action: "media_partner_payout_paid",
      entityType: "media_partner_payout",
      entityId: id,
      details: {
        media_partner_id: existing.media_partner_id,
        period_label: existing.period_label,
        amount_htva: existing.amount_htva,
        sepa_reference: updated.sepa_reference,
      },
    })

    revalidateTag("admin-kpis", "max")
    return NextResponse.json(updated)
  }

  if (existing.status === "paid") {
    return NextResponse.json({ error: "Un lot déjà payé ne peut pas être annulé." }, { status: 400 })
  }

  // Annulation : délie les leads pour qu'ils redeviennent éligibles ultérieurement
  await supabase
    .from("leads")
    .update({ media_payout_id: null })
    .eq("media_payout_id", id)

  const { data: cancelled, error: cancelErr } = await supabase
    .from("media_partner_payouts")
    .update({
      status: "cancelled",
      notes: parsed.data.notes !== undefined ? parsed.data.notes : existing.notes,
    })
    .eq("id", id)
    .select("*")
    .single()

  if (cancelErr || !cancelled) {
    return NextResponse.json({ error: cancelErr?.message ?? "Erreur annulation" }, { status: 500 })
  }

  await logAudit({
    adminEmail: user.email,
    action: "media_partner_payout_cancelled",
    entityType: "media_partner_payout",
    entityId: id,
    details: {
      media_partner_id: existing.media_partner_id,
      period_label: existing.period_label,
    },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json(cancelled)
}
