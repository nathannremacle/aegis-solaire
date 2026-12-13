import { NextRequest, NextResponse } from "next/server"
import { getMediaPartner } from "@/lib/media-partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { evaluatePartnerAttributedLeads } from "@/lib/media-partner-commission"
import { fetchLeadQualificationSets } from "@/lib/media-partner-server-eval"

export async function GET(request: NextRequest) {
  const partner = await getMediaPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10))
  const limit = Math.min(50, Math.max(10, parseInt(searchParams.get("limit") ?? "20", 10)))
  const period = searchParams.get("period") ?? "all"

  const supabase = createServiceRoleClient()

  const { data: allLeads, error } = await supabase
    .from("leads")
    .select(
      "id, segment, province, surface_area, status, marketplace_status, media_payout_id, qualification_metadata, created_at"
    )
    .ilike("media_partner_code", partner.tracking_code)
    .neq("status", "draft_email_only")
    .order("created_at", { ascending: false })

  if (error) {
    console.error("Media partner leads error:", error)
    return NextResponse.json({ error: "Erreur lors de la récupération" }, { status: 500 })
  }

  const rows = allLeads ?? []
  const [{ approvedDisputeLeadIds, purchasedLeadIds }, payoutsRes] = await Promise.all([
    fetchLeadQualificationSets(
      supabase,
      rows.map((l) => l.id)
    ),
    supabase
      .from("media_partner_payouts")
      .select("id, status, period_label")
      .eq("media_partner_id", partner.id),
  ])

  const payoutStatusMap = new Map<string, { status: string; period_label: string }>()
  for (const p of payoutsRes.data ?? []) {
    payoutStatusMap.set(p.id, { status: p.status, period_label: p.period_label })
  }

  const evaluation = evaluatePartnerAttributedLeads(rows, {
    commission_b2b: partner.commission_b2b,
    commission_b2c: partner.commission_b2c,
    payout_trigger: partner.payout_trigger,
    monthly_qualified_cap: partner.monthly_qualified_cap,
    approvedDisputedLeadIds: approvedDisputeLeadIds,
    purchasedLeadIds,
    payoutStatusById: payoutStatusMap,
  })

  let dateFilter: string | null = null
  if (period === "week") {
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 7)
    dateFilter = weekAgo.toISOString()
  } else if (period === "month") {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    dateFilter = monthStart.toISOString()
  }

  const filteredRows = dateFilter
    ? rows.filter((l) => (l.created_at || "") >= dateFilter)
    : rows
  const total = filteredRows.length
  const from = (page - 1) * limit
  const pagedRows = filteredRows.slice(from, from + limit)

  const leads = pagedRows.map((lead) => {
    const evaluated = evaluation.byLeadId.get(lead.id)
    const payoutInfo = lead.media_payout_id ? payoutStatusMap.get(lead.media_payout_id) : null

    return {
      id: lead.id,
      segment: lead.segment,
      province: lead.province,
      surface_area: lead.surface_area,
      status: evaluated?.state ?? "pending",
      payout_status: payoutInfo?.status ?? null,
      payout_period: payoutInfo?.period_label ?? null,
      commission: evaluated?.commission ?? 0,
      created_at: lead.created_at,
    }
  })

  return NextResponse.json({
    leads,
    total,
    page,
    limit,
  })
}
