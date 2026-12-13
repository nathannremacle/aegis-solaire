import { NextRequest, NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { z } from "zod"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { logAudit } from "@/lib/audit-log"
import {
  evaluatePartnerAttributedLeads,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"
import { fetchLeadQualificationSets } from "@/lib/media-partner-server-eval"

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

  // On lit tous les leads attribués pour respecter strictement le Cap mensuel chronologique
  const { data: allPartnerLeads, error: leadsErr } = await supabase
    .from("leads")
    .select("id, segment, status, marketplace_status, media_payout_id, qualification_metadata, created_at")
    .ilike("media_partner_code", mp.tracking_code)
    .neq("status", "draft_email_only")

  if (leadsErr) {
    return NextResponse.json({ error: leadsErr.message }, { status: 500 })
  }

  const allRows = allPartnerLeads ?? []
  const allIds = allRows.map((l) => l.id)

  const [{ approvedDisputeLeadIds, purchasedLeadIds }, pendingDisputesRes] = await Promise.all([
    fetchLeadQualificationSets(supabase, allIds),
    allIds.length > 0
      ? supabase
          .from("lead_disputes")
          .select("lead_id")
          .in("lead_id", allIds)
          .eq("status", "pending")
      : Promise.resolve({ data: [] as any[] }),
  ])

  const pendingDisputeLeadIds = new Set(
    (pendingDisputesRes.data ?? []).map((d: any) => d.lead_id).filter(Boolean)
  )

  const evaluation = evaluatePartnerAttributedLeads(allRows, {
    commission_b2b: mp.commission_b2b,
    commission_b2c: mp.commission_b2c,
    payout_trigger: mp.payout_trigger,
    monthly_qualified_cap: mp.monthly_qualified_cap,
    approvedDisputedLeadIds: approvedDisputeLeadIds,
    purchasedLeadIds,
  })

  const eligibleItems = evaluation.items.filter((item) => {
    if (item.state !== "qualified") return false
    if (item.lead.media_payout_id) return false
    if (pendingDisputeLeadIds.has(item.lead.id)) return false
    if (cutoff_iso && (item.lead.created_at || "") > cutoff_iso) return false
    return true
  })

  if (eligibleItems.length === 0) {
    return NextResponse.json(
      { error: "Aucun lead éligible (dans le plafond mensuel et sans litige en cours) pour ce lot." },
      { status: 400 }
    )
  }

  let b2bCount = 0
  let b2cCount = 0
  let amountHtva = 0

  for (const item of eligibleItems) {
    amountHtva += item.commission
    if (item.lead.segment === "B2C") b2cCount += 1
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
      leads_count: eligibleItems.length,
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

  const eligibleIds = eligibleItems.map((i) => i.lead.id)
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
      leads_count: eligibleItems.length,
      amount_htva: amountHtva,
      amount_ttc: amountTtc,
      tax_regime: tax.taxRegime,
    },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json(payout, { status: 201 })
}
