import { NextRequest, NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { z } from "zod"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { logAudit } from "@/lib/audit-log"
import {
  evaluateMediaPartnerLeadState,
  getLeadCommissionAmount,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"

export const dynamic = "force-dynamic"

const createPayoutSchema = z.object({
  media_partner_id: z.string().uuid(),
  period_label: z.string().trim().min(2).max(40),
  cutoff_iso: z.string().datetime().optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
})

export async function GET() {
  const user = await getAdminUser()
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const supabase = createServiceRoleClient()
  const { data, error } = await supabase
    .from("media_partner_payouts")
    .select("*, media_partners(name, company_name, email, tracking_code, country, vat_number, iban)")
    .order("created_at", { ascending: false })
    .limit(200)

  if (error) {
    console.error("[admin/media-partners/payouts] GET error:", error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}

export async function POST(request: NextRequest) {
  const user = await getAdminUser()
  if (!user?.email) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const body = await request.json().catch(() => null)
  const parsed = createPayoutSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: "Paramètres de lot invalides" }, { status: 400 })
  }

  const { media_partner_id, period_label, cutoff_iso, notes } = parsed.data
  const supabase = createServiceRoleClient()

  const { data: mp, error: mpErr } = await supabase
    .from("media_partners")
    .select("*")
    .eq("id", media_partner_id)
    .single()

  if (mpErr || !mp) {
    return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 })
  }

  if (mp.status !== "active") {
    return NextResponse.json(
      { error: `Clôture bloquée : le partenaire est en statut "${mp.status}".` },
      { status: 400 }
    )
  }

  if (!mp.iban || !mp.vat_number) {
    return NextResponse.json(
      {
        error:
          "Clôture bloquée (Art. 7.6 CGV) : IBAN SEPA ou numéro de TVA intracommunautaire manquant sur la fiche partenaire.",
      },
      { status: 400 }
    )
  }

  let leadsQuery = supabase
    .from("leads")
    .select("id, segment, status, marketplace_status, media_payout_id, qualification_metadata, created_at")
    .ilike("media_partner_code", mp.tracking_code)
    .is("media_payout_id", null)
    .neq("status", "draft_email_only")

  if (cutoff_iso) {
    leadsQuery = leadsQuery.lte("created_at", cutoff_iso)
  }

  const { data: candidateLeads, error: leadsErr } = await leadsQuery
  if (leadsErr) {
    return NextResponse.json({ error: leadsErr.message }, { status: 500 })
  }

  const candidates = candidateLeads ?? []
  const candidateIds = candidates.map((l) => l.id)

  let blockedLeadIds = new Set<string>()
  if (candidateIds.length > 0) {
    const { data: disputes } = await supabase
      .from("lead_disputes")
      .select("lead_id, status")
      .in("lead_id", candidateIds)
      .in("status", ["approved", "pending"])
    blockedLeadIds = new Set((disputes ?? []).map((d) => d.lead_id))
  }

  const eligibleLeads = candidates.filter((lead) => {
    if (blockedLeadIds.has(lead.id)) return false
    return evaluateMediaPartnerLeadState(lead) === "qualified"
  })

  if (eligibleLeads.length === 0) {
    return NextResponse.json(
      { error: "Aucun lead qualifié non payé (et sans litige en cours) pour ce lot." },
      { status: 400 }
    )
  }

  let b2bCount = 0
  let b2cCount = 0
  let amountHtva = 0

  for (const lead of eligibleLeads) {
    const amount = getLeadCommissionAmount(lead.segment, mp)
    amountHtva += amount
    if (lead.segment === "B2C") b2cCount += 1
    else b2bCount += 1
  }

  const tax = resolveMediaPartnerTaxRegime({
    country: mp.country,
    vatNumber: mp.vat_number,
  })
  const amountTtc = Math.round(amountHtva * (1 + tax.vatRate / 100) * 100) / 100

  const { data: payout, error: insertErr } = await supabase
    .from("media_partner_payouts")
    .insert({
      media_partner_id: mp.id,
      period_label,
      leads_count: eligibleLeads.length,
      b2b_count: b2bCount,
      b2c_count: b2cCount,
      amount_htva: amountHtva,
      vat_rate: tax.vatRate,
      amount_ttc: amountTtc,
      tax_regime: tax.taxRegime,
      iban_snapshot: mp.iban || null,
      vat_number_snapshot: mp.vat_number || null,
      status: "pending",
      notes: notes || null,
    })
    .select("*")
    .single()

  if (insertErr || !payout) {
    console.error("[media-partners/payouts] insert error:", insertErr)
    return NextResponse.json({ error: insertErr?.message ?? "Erreur création lot" }, { status: 500 })
  }

  const eligibleIds = eligibleLeads.map((l) => l.id)
  const { error: linkErr } = await supabase
    .from("leads")
    .update({ media_payout_id: payout.id })
    .in("id", eligibleIds)
    .is("media_payout_id", null)

  if (linkErr) {
    await supabase.from("media_partner_payouts").delete().eq("id", payout.id)
    return NextResponse.json({ error: linkErr.message }, { status: 500 })
  }

  await logAudit({
    adminEmail: user.email,
    action: "media_partner_payout_created",
    entityType: "media_partner_payout",
    entityId: payout.id,
    details: {
      media_partner_id: mp.id,
      tracking_code: mp.tracking_code,
      period_label,
      leads_count: eligibleLeads.length,
      amount_htva: amountHtva,
      amount_ttc: amountTtc,
      tax_regime: tax.taxRegime,
    },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json(payout, { status: 201 })
}
