import { NextRequest, NextResponse } from "next/server"
import { getMediaPartner } from "@/lib/media-partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  evaluatePartnerAttributedLeads,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"
import { fetchLeadQualificationSets } from "@/lib/media-partner-server-eval"

export async function GET(request: NextRequest) {
  const partner = await getMediaPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const period = searchParams.get("period") ?? "all"

  const supabase = createServiceRoleClient()

  let dateFilter: string | null = null
  const now = new Date()
  if (period === "week") {
    const weekAgo = new Date(now)
    weekAgo.setDate(weekAgo.getDate() - 7)
    dateFilter = weekAgo.toISOString()
  } else if (period === "month") {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    dateFilter = monthStart.toISOString()
  }

  // On récupère tous les leads attribués pour calculer exactement le rang de Cap mensuel
  const [leadsRes, payoutsRes] = await Promise.all([
    supabase
      .from("leads")
      .select("id, segment, status, marketplace_status, media_payout_id, qualification_metadata, created_at")
      .ilike("media_partner_code", partner.tracking_code)
      .neq("status", "draft_email_only"),
    supabase
      .from("media_partner_payouts")
      .select("*")
      .eq("media_partner_id", partner.id)
      .order("created_at", { ascending: false })
      .limit(24),
  ])

  const allRows = leadsRes.data ?? []
  const { approvedDisputeLeadIds, purchasedLeadIds } = await fetchLeadQualificationSets(
    supabase,
    allRows.map((l) => l.id)
  )

  const payoutById = new Map<string, { status: string }>()
  for (const p of payoutsRes.data ?? []) {
    payoutById.set(p.id, { status: p.status })
  }

  const fullEval = evaluatePartnerAttributedLeads(allRows, {
    commission_b2b: partner.commission_b2b,
    commission_b2c: partner.commission_b2c,
    payout_trigger: partner.payout_trigger,
    monthly_qualified_cap: partner.monthly_qualified_cap,
    approvedDisputedLeadIds: approvedDisputeLeadIds,
    purchasedLeadIds,
    payoutStatusById: payoutById,
    now,
  })

  // Filtrage sur la période sélectionnée en conservant les états & rangs du Cap mensuel exacts
  const filteredItems = dateFilter
    ? fullEval.items.filter((item) => (item.lead.created_at || "") >= dateFilter)
    : fullEval.items

  let qualifiedB2B = 0
  let qualifiedB2C = 0
  let pendingLeads = 0
  let awaitingSaleLeads = 0
  let capExceededLeads = 0
  let rejected = 0
  let commissionDueB2B = 0
  let commissionDueB2C = 0
  let commissionPaidB2B = 0
  let commissionPaidB2C = 0

  for (const item of filteredItems) {
    if (item.state === "qualified") {
      if (item.lead.segment === "B2C") {
        qualifiedB2C++
        commissionDueB2C += item.commission
      } else {
        qualifiedB2B++
        commissionDueB2B += item.commission
      }
    } else if (item.state === "paid") {
      const payout = item.lead.media_payout_id ? payoutById.get(item.lead.media_payout_id) : null
      const isActuallyPaid = payout ? payout.status === "paid" : true
      if (item.lead.segment === "B2C") {
        qualifiedB2C++
        if (isActuallyPaid) commissionPaidB2C += item.commission
        else commissionDueB2C += item.commission
      } else {
        qualifiedB2B++
        if (isActuallyPaid) commissionPaidB2B += item.commission
        else commissionDueB2B += item.commission
      }
    } else if (item.state === "awaiting_sale") {
      awaitingSaleLeads++
    } else if (item.state === "cap_exceeded") {
      capExceededLeads++
    } else if (item.state === "rejected") {
      rejected++
    } else {
      pendingLeads++
    }
  }

  const totalLeads = filteredItems.length
  const totalQualified = qualifiedB2B + qualifiedB2C
  const commissionDue = commissionDueB2B + commissionDueB2C
  const commissionPaid = commissionPaidB2B + commissionPaidB2C
  const commissionB2B = commissionDueB2B + commissionPaidB2B
  const commissionB2C = commissionDueB2C + commissionPaidB2C
  const totalCommission = commissionDue + commissionPaid
  const qualificationRate = totalLeads > 0 ? Math.round((totalQualified / totalLeads) * 100) : 0

  const taxInfo = resolveMediaPartnerTaxRegime({
    country: partner.country,
    vatNumber: partner.vat_number,
  })

  return NextResponse.json({
    totalLeads,
    pendingLeads,
    awaitingSaleLeads,
    capExceededLeads,
    qualifiedB2B,
    qualifiedB2C,
    totalQualified,
    rejected,
    qualificationRate,
    commissionB2B,
    commissionB2C,
    commissionDue,
    commissionPaid,
    totalCommission,
    trackingCode: partner.tracking_code,
    commissionRateB2B: partner.commission_b2b,
    commissionRateB2C: partner.commission_b2c,
    payoutTrigger: fullEval.payoutTrigger,
    monthlyCap: fullEval.monthlyCap,
    currentMonthQualifiedCount: fullEval.currentMonthQualifiedCount,
    remainingCapThisMonth: fullEval.remainingCapThisMonth,
    capReachedThisMonth: fullEval.capReachedThisMonth,
    profile: {
      name: partner.name,
      email: partner.email,
      company_name: partner.company_name ?? partner.name,
      country: partner.country ?? "BE",
      vat_number: partner.vat_number ?? "",
      iban: partner.iban ?? "",
      bic: partner.bic ?? "",
      billing_address: partner.billing_address ?? "",
      website_url: partner.website_url ?? "",
      tax_regime_label: taxInfo.label,
      vat_rate: taxInfo.vatRate,
    },
    payouts: payoutsRes.data ?? [],
  })
}
