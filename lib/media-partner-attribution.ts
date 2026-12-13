import type { NextRequest } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import {
  MEDIA_PARTNER_REF_COOKIE,
  sanitizeMediaPartnerCode,
} from "@/lib/media-partner-commission"

/**
 * Résout et valide un code d'attribution Media Partner depuis le payload client
 * ou le cookie First-Party `aegis_mp_ref`.
 * Retourne `tracking_code` canonique uniquement si le partenaire existe et est `active`.
 */
export async function resolveActiveMediaPartnerCode(params: {
  supabase: SupabaseClient<any, "public", any>
  request: NextRequest
  bodyCode?: string | null
}): Promise<string | null> {
  const candidate =
    sanitizeMediaPartnerCode(params.bodyCode) ??
    sanitizeMediaPartnerCode(params.request.cookies.get(MEDIA_PARTNER_REF_COOKIE)?.value)

  if (!candidate) return null

  const { data } = await params.supabase
    .from("media_partners")
    .select("tracking_code, status")
    .ilike("tracking_code", candidate)
    .eq("status", "active")
    .maybeSingle()

  return data?.tracking_code ?? null
}
