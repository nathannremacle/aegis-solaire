import { createClient } from "@/lib/supabase/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"

export type MediaPartnerRow = {
  id: string
  name: string
  email: string
  tracking_code: string
  commission_b2b: number
  commission_b2c: number
  monthly_qualified_cap?: number | null
  payout_trigger?: string | null
  status: string
  auth_user_id: string | null
  company_name?: string | null
  country?: string | null
  vat_number?: string | null
  iban?: string | null
  bic?: string | null
  billing_address?: string | null
  website_url?: string | null
  created_at: string
  updated_at: string
}

/**
 * Vérifie que la requête actuelle a une session Supabase
 * et que l'utilisateur correspond à un media_partner actif (par auth_user_id ou e-mail).
 */
export async function getMediaPartner(): Promise<MediaPartnerRow | null> {
  const supabase = await createClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()
  if (error || !user?.email) return null

  const admin = createServiceRoleClient()
  const cleanEmail = user.email.toLowerCase().trim()

  const { data: byAuth } = await admin
    .from("media_partners")
    .select("*")
    .eq("auth_user_id", user.id)
    .eq("status", "active")
    .maybeSingle()

  if (byAuth) {
    return byAuth as MediaPartnerRow
  }

  const { data: byEmail } = await admin
    .from("media_partners")
    .select("*")
    .eq("email", cleanEmail)
    .eq("status", "active")
    .maybeSingle()

  if (byEmail && !byEmail.auth_user_id) {
    await admin
      .from("media_partners")
      .update({ auth_user_id: user.id })
      .eq("id", byEmail.id)
  }

  return (byEmail as MediaPartnerRow) ?? null
}
