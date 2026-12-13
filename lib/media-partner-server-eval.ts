import type { SupabaseClient } from "@supabase/supabase-js"
import { isTestPartnerAccount } from "@/lib/admin/partner-purchases"

/**
 * Récupère en un minimum de requêtes les ensembles d'exclusion/qualification
 * nécessaires à l'évaluation d'un portefeuille Media Partner :
 * - `approvedDisputeLeadIds`: leads avec au moins un litige approuvé
 * - `purchasedLeadIds`: leads achetés par au moins un installateur réel (non test)
 */
export async function fetchLeadQualificationSets(
  supabase: SupabaseClient<any, "public", any>,
  leadIds: string[]
): Promise<{
  approvedDisputeLeadIds: Set<string>
  purchasedLeadIds: Set<string>
}> {
  if (leadIds.length === 0) {
    return {
      approvedDisputeLeadIds: new Set<string>(),
      purchasedLeadIds: new Set<string>(),
    }
  }

  const [disputesRes, purchasesRes] = await Promise.all([
    supabase
      .from("lead_disputes")
      .select("lead_id")
      .in("lead_id", leadIds)
      .eq("status", "approved"),
    supabase
      .from("lead_purchases")
      .select("lead_id, partners(id, company_name, email, is_test)")
      .in("lead_id", leadIds),
  ])

  const approvedDisputeLeadIds = new Set(
    (disputesRes.data ?? []).map((d: any) => d.lead_id).filter(Boolean)
  )

  const purchasedLeadIds = new Set<string>()
  for (const row of purchasesRes.data ?? []) {
    const partner = (row as any).partners
    if (partner && isTestPartnerAccount(partner)) continue
    if (row.lead_id) purchasedLeadIds.add(row.lead_id)
  }

  return { approvedDisputeLeadIds, purchasedLeadIds }
}
