import type { SupabaseClient } from "@supabase/supabase-js"
import {
  DISPUTE_ABUSE_ROLLING_DAYS,
  computePartnerDisputeStats30d,
  type DisputeAttemptEntry,
  type DisputeStatus,
  type PartnerDisputeStats30d,
} from "@/lib/disputes-policy"
import { fetchPartnersDisputePrivilegeMap } from "@/lib/partner-dispute-privilege"

export type AdminDisputeRecord = {
  id: string
  purchase_id: string
  lead_id: string
  partner_id: string
  reason: "unreachable" | "wrong_number" | "out_of_scope" | "already_equipped" | "duplicate" | "other"
  details: string
  attempts_log?: DisputeAttemptEntry[] | null
  status: DisputeStatus
  admin_notes?: string | null
  info_requested_at?: string | null
  info_request_deadline_at?: string | null
  prospect_check_status?: string | null
  prospect_check_sent_at?: string | null
  prospect_check_channels?: string[] | null
  prospect_check_responded_at?: string | null
  prospect_check_response_channel?: string | null
  prospect_check_response_raw?: string | null
  prospect_check_verdict?: string | null
  prospect_check_auto_resolved?: boolean
  credits_refunded: number
  created_at: string
  resolved_at?: string | null
  partners?: {
    id: string
    company_name: string
    email: string
    phone?: string | null
    disputes_suspended?: boolean
    disputes_suspended_at?: string | null
    disputes_suspended_reason?: string | null
  } | null
  leads?: {
    id: string
    first_name: string
    last_name?: string
    company?: string
    segment: string
    province?: string
    surface_type?: string
    surface_area?: number
    contact_preference?: string | null
    phone_verified?: boolean | null
    email_verified?: boolean | null
  } | null
  lead_purchases?: {
    credits_spent: number
    purchased_at?: string
  } | null
  partnerStats30d?: PartnerDisputeStats30d
}

export async function fetchAdminDisputesWithStats(
  supabase: SupabaseClient,
  limit = 100
): Promise<AdminDisputeRecord[]> {
  const cutoffIso = new Date(
    Date.now() - DISPUTE_ABUSE_ROLLING_DAYS * 24 * 60 * 60 * 1000
  ).toISOString()

  const [{ data: disputesData, error }, { data: recentPurchases }, { data: recentDisputes }] =
    await Promise.all([
      supabase
        .from("lead_disputes")
        .select(`
          id,
          purchase_id,
          lead_id,
          partner_id,
          reason,
          details,
          attempts_log,
          status,
          admin_notes,
          info_requested_at,
          info_request_deadline_at,
          prospect_check_status,
          prospect_check_sent_at,
          prospect_check_channels,
          prospect_check_responded_at,
          prospect_check_response_channel,
          prospect_check_response_raw,
          prospect_check_verdict,
          prospect_check_auto_resolved,
          credits_refunded,
          created_at,
          resolved_at,
          partners (
            id,
            company_name,
            email,
            phone
          ),
          leads (
            id,
            first_name,
            last_name,
            company,
            segment,
            province,
            surface_type,
            surface_area,
            contact_preference,
            phone_verified,
            email_verified
          ),
          lead_purchases (
            credits_spent,
            purchased_at
          )
        `)
        .order("created_at", { ascending: false })
        .limit(limit),
      supabase
        .from("lead_purchases")
        .select("partner_id, purchased_at")
        .gte("purchased_at", cutoffIso),
      supabase
        .from("lead_disputes")
        .select("partner_id, status, created_at")
        .gte("created_at", cutoffIso),
    ])

  if (error || !disputesData) {
    return []
  }

  const statsMap = computePartnerDisputeStats30d({
    purchases: recentPurchases ?? [],
    disputes: recentDisputes ?? [],
  })

  const partnerIds = (disputesData as any[]).map((d) => d.partner_id).filter(Boolean)
  const privilegeMap = await fetchPartnersDisputePrivilegeMap(supabase, partnerIds)

  return (disputesData as any[]).map((d) => {
    const privilege = privilegeMap.get(d.partner_id)
    return {
      id: d.id,
      purchase_id: d.purchase_id,
      lead_id: d.lead_id,
      partner_id: d.partner_id,
      reason: d.reason,
      details: d.details || "",
      attempts_log: Array.isArray(d.attempts_log) ? d.attempts_log : null,
      status: d.status,
      admin_notes: d.admin_notes,
      info_requested_at: d.info_requested_at ?? null,
      info_request_deadline_at: d.info_request_deadline_at ?? null,
      prospect_check_status: d.prospect_check_status ?? null,
      prospect_check_sent_at: d.prospect_check_sent_at ?? null,
      prospect_check_channels: Array.isArray(d.prospect_check_channels) ? d.prospect_check_channels : null,
      prospect_check_responded_at: d.prospect_check_responded_at ?? null,
      prospect_check_response_channel: d.prospect_check_response_channel ?? null,
      prospect_check_response_raw: d.prospect_check_response_raw ?? null,
      prospect_check_verdict: d.prospect_check_verdict ?? null,
      prospect_check_auto_resolved: Boolean(d.prospect_check_auto_resolved),
      credits_refunded: d.credits_refunded || 0,
      created_at: d.created_at,
      resolved_at: d.resolved_at,
      partners: d.partners
        ? {
            ...d.partners,
            disputes_suspended: privilege?.disputes_suspended ?? false,
            disputes_suspended_at: privilege?.disputes_suspended_at ?? null,
            disputes_suspended_reason: privilege?.disputes_suspended_reason ?? null,
          }
        : null,
      leads: d.leads || null,
      lead_purchases: d.lead_purchases || null,
      partnerStats30d: statsMap.get(d.partner_id) ?? {
        purchases30d: 0,
        disputes30d: 0,
        approved30d: 0,
        rejected30d: 0,
        disputeRatePct: 0,
        exceedsAbuseThreshold: false,
      },
    }
  })
}
