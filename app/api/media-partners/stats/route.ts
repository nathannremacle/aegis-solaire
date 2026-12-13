import { NextRequest, NextResponse } from "next/server"
import { getMediaPartner } from "@/lib/media-partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  evaluateMediaPartnerLeadState,
  getLeadCommissionAmount,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"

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

  let baseQuery = supabase
    .from("leads")
    .select("id, segment, status, marketplace_status, media_payout_id, qualification_metadata, created_at")
    .ilike("media_partner_code", partner.tracking_code)
    .neq("status", "draft_email_only")

  if (dateFilter) {
    baseQuery = baseQuery.gte("created_at", dateFilter)
  }

  const [leadsRes, payoutsRes] = await Promise.all([
    baseQuery,
    supabase
      .from("media_partner_payouts")
      .select("*")
      .eq("media_partner_id", partner.id)
      .order("created_at", { ascending: false })
      .limit(24),
  ])

  const rows = leadsRes.data ?? []
  const leadIds = rows.map((l) => l.id)
  let approvedDisputeLeadIds = new Set<string>()
  if (leadIds.length > 0) {
    const { data: disputes } = await supabase
      .from("lead_disputes")
      .select("lead_id")
      .in("lead_id", leadIds)
      .eq("status", "approved")
    approvedDisputeLeadIds = new Set((disputes ?? []).map((d) => d.lead_id))
  }

  const payoutById = new Map<string, { status: string }>()
  for (const p of payoutsRes.data ?? []) {
    payoutById.set(p.id, { status: p.status })
  }

  let qualifiedB2B = 0
  let qualifiedB2C = 0
  let pendingLeads = 0
  let rejected = 0
  let commissionDueB2B = 0
  let commissionDueB2C = 0
  let commissionPaidB2B = 0
  let commissionPaidB2C = 0

  for (const lead of rows) {
    const state = evaluateMediaPartnerLeadState(lead, approvedDisputeLeadIds)
    const amount = getLeadCommissionAmount(lead.segment, partner)
    if (state === "qualified") {
      if (lead.segment === "B2C") {
        qualifiedB2C++
        commissionDueB2C += amount
      } else {
        qualifiedB2B++
        commissionDueB2B += amount
      }
    } else if (state === "paid") {
      const payout = lead.media_payout_id ? payoutById.get(lead.media_payout_id) : null
      if (lead.segment === "B2C") {
        qualifiedB2C++
        if (payout?.status === "paid") commissionPaidB2C += amount
        else commissionDueB2C += amount
      } else {
        qualifiedB2B++
        if (payout?.status === "paid") commissionPaidB2B += amount
        else commissionDueB2B += amount
      }
    } else if (state === "rejected") {
      rejected++
    } else {
      pendingLeads++
    }
  }

  const totalLeads = rows.length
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
