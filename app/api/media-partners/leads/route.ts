import { NextRequest, NextResponse } from "next/server"
import { getMediaPartner } from "@/lib/media-partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  evaluateMediaPartnerLeadState,
  getLeadCommissionAmount,
} from "@/lib/media-partner-commission"

export async function GET(request: NextRequest) {
  const partner = await getMediaPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10))
  const limit = Math.min(50, Math.max(10, parseInt(searchParams.get("limit") ?? "20", 10)))
  const period = searchParams.get("period") ?? "all"
  const from = (page - 1) * limit

  const supabase = createServiceRoleClient()

  let query = supabase
    .from("leads")
    .select(
      "id, segment, province, surface_area, status, marketplace_status, media_payout_id, qualification_metadata, created_at",
      { count: "exact" }
    )
    .ilike("media_partner_code", partner.tracking_code)
    .neq("status", "draft_email_only")
    .order("created_at", { ascending: false })
    .range(from, from + limit - 1)

  if (period === "week") {
    const weekAgo = new Date()
    weekAgo.setDate(weekAgo.getDate() - 7)
    query = query.gte("created_at", weekAgo.toISOString())
  } else if (period === "month") {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    query = query.gte("created_at", monthStart.toISOString())
  }

  const { data, error, count } = await query

  if (error) {
    console.error("Media partner leads error:", error)
    return NextResponse.json({ error: "Erreur lors de la récupération" }, { status: 500 })
  }

  const rows = data ?? []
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

  const payoutIds = Array.from(
    new Set(rows.map((l) => l.media_payout_id).filter((x): x is string => Boolean(x)))
  )
  const payoutStatusMap = new Map<string, { status: string; period_label: string }>()
  if (payoutIds.length > 0) {
    const { data: payouts } = await supabase
      .from("media_partner_payouts")
      .select("id, status, period_label")
      .in("id", payoutIds)
    for (const p of payouts ?? []) {
      payoutStatusMap.set(p.id, { status: p.status, period_label: p.period_label })
    }
  }

  const leads = rows.map((lead) => {
    const decisionState = evaluateMediaPartnerLeadState(lead, approvedDisputeLeadIds)
    const commission =
      decisionState === "qualified" || decisionState === "paid"
        ? getLeadCommissionAmount(lead.segment, partner)
        : 0
    const payoutInfo = lead.media_payout_id ? payoutStatusMap.get(lead.media_payout_id) : null

    return {
      id: lead.id,
      segment: lead.segment,
      province: lead.province,
      surface_area: lead.surface_area,
      status: decisionState,
      payout_status: payoutInfo?.status ?? null,
      payout_period: payoutInfo?.period_label ?? null,
      commission,
      created_at: lead.created_at,
    }
  })

  return NextResponse.json({
    leads,
    total: count ?? 0,
    page,
    limit,
  })
}
