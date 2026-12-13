import { NextRequest, NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { logAudit } from "@/lib/audit-log"
import { provisionAndNotifyMediaPartner } from "@/lib/media-partner-auth-onboarding"
import { getSiteBaseUrl } from "@/lib/installer-welcome-emails"
import { isValidIban, normalizeIban } from "@/lib/media-partner-commission"

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user?.email) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const { id } = await params
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Corps JSON invalide" }, { status: 400 })
  }

  const supabase = createServiceRoleClient()

  if (body.resend_access_email === true) {
    const { data: mp, error: mpErr } = await supabase
      .from("media_partners")
      .select("*")
      .eq("id", id)
      .single()
    if (mpErr || !mp) {
      return NextResponse.json({ error: "Partenaire introuvable" }, { status: 404 })
    }
    const onboarding = await provisionAndNotifyMediaPartner(supabase, {
      mediaPartnerId: mp.id,
      email: mp.email,
      name: mp.name,
      companyName: mp.company_name || mp.name,
      trackingCode: mp.tracking_code,
      commissionB2B: mp.commission_b2b,
      commissionB2C: mp.commission_b2c,
      baseUrl: getSiteBaseUrl(request.nextUrl.origin),
    })
    return NextResponse.json({ ok: true, onboarding })
  }

  const allowed = [
    "name",
    "email",
    "company_name",
    "country",
    "vat_number",
    "iban",
    "bic",
    "billing_address",
    "website_url",
    "notes",
    "tracking_code",
    "commission_b2b",
    "commission_b2c",
    "monthly_qualified_cap",
    "payout_trigger",
    "status",
  ]
  const updates: Record<string, unknown> = {}
  for (const key of allowed) {
    if (body[key] !== undefined) updates[key] = body[key]
  }

  if (typeof updates.email === "string") {
    updates.email = updates.email.toLowerCase().trim()
  }
  if (typeof updates.country === "string") {
    updates.country = updates.country.trim().toUpperCase().slice(0, 2)
  }
  if (typeof updates.vat_number === "string") {
    updates.vat_number = updates.vat_number.replace(/\s+/g, "").toUpperCase() || null
  }
  if (typeof updates.iban === "string") {
    const trimmedIban = updates.iban.trim()
    if (trimmedIban === "") {
      updates.iban = null
    } else {
      const normalized = normalizeIban(trimmedIban)
      if (!isValidIban(normalized)) {
        return NextResponse.json({ error: "Numéro IBAN SEPA invalide." }, { status: 400 })
      }
      updates.iban = normalized
    }
  }
  if (typeof updates.bic === "string") {
    updates.bic = updates.bic.replace(/\s+/g, "").toUpperCase() || null
  }
  if (updates.monthly_qualified_cap !== undefined) {
    const parsedCap = Math.floor(Number(updates.monthly_qualified_cap))
    if (!Number.isFinite(parsedCap) || parsedCap < 0) {
      return NextResponse.json({ error: "Plafond mensuel invalide (>= 0)." }, { status: 400 })
    }
    updates.monthly_qualified_cap = parsedCap
  }
  if (updates.payout_trigger !== undefined) {
    if (updates.payout_trigger !== "on_sale" && updates.payout_trigger !== "on_validation") {
      return NextResponse.json({ error: "Mode de déclenchement invalide." }, { status: 400 })
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Rien à mettre à jour" }, { status: 400 })
  }

  const { data, error } = await supabase
    .from("media_partners")
    .update(updates)
    .eq("id", id)
    .select()
    .single()

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  await logAudit({
    adminEmail: user.email,
    action: "media_partner_updated",
    entityType: "media_partner",
    entityId: id,
    details: { updated_fields: Object.keys(updates) },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json(data)
}
