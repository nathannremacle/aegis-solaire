import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getMediaPartner } from "@/lib/media-partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { isValidIban, normalizeIban, resolveMediaPartnerTaxRegime } from "@/lib/media-partner-commission"

const profileSchema = z.object({
  company_name: z.string().trim().min(2, "Raison sociale requise").max(255),
  country: z.string().trim().length(2, "Code pays ISO à 2 lettres requis (ex: BE, ES, FR)").transform((s) => s.toUpperCase()),
  vat_number: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((s) => (s ? s.replace(/\s+/g, "").toUpperCase() : null)),
  iban: z
    .string()
    .trim()
    .min(15, "IBAN invalide")
    .max(42)
    .transform((s) => normalizeIban(s))
    .refine((s) => isValidIban(s), { message: "Numéro IBAN SEPA invalide (vérifiez la clé)." }),
  bic: z
    .string()
    .trim()
    .max(16)
    .optional()
    .transform((s) => (s ? s.replace(/\s+/g, "").toUpperCase() : null)),
  billing_address: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((s) => (s ? s : null)),
  website_url: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => !s || /^https?:\/\/.+/i.test(s), { message: "URL invalide (https://...)" }),
})

export async function PATCH(request: NextRequest) {
  const partner = await getMediaPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  const parsed = profileSchema.safeParse(body)
  if (!parsed.success) {
    const fe = parsed.error.flatten().fieldErrors
    const msg =
      fe.company_name?.[0] ??
      fe.country?.[0] ??
      fe.vat_number?.[0] ??
      fe.iban?.[0] ??
      fe.bic?.[0] ??
      fe.billing_address?.[0] ??
      fe.website_url?.[0] ??
      "Données invalides"
    return NextResponse.json({ error: msg }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const data = parsed.data

  const { data: updated, error } = await supabase
    .from("media_partners")
    .update({
      company_name: data.company_name,
      country: data.country,
      vat_number: data.vat_number,
      iban: data.iban,
      bic: data.bic,
      billing_address: data.billing_address,
      website_url: data.website_url,
    })
    .eq("id", partner.id)
    .select("*")
    .single()

  if (error || !updated) {
    console.error("[media-partners/profile] update error:", error)
    return NextResponse.json({ error: "Erreur lors de la mise à jour du profil." }, { status: 500 })
  }

  const taxInfo = resolveMediaPartnerTaxRegime({
    country: updated.country,
    vatNumber: updated.vat_number,
  })

  return NextResponse.json({
    ok: true,
    profile: {
      company_name: updated.company_name,
      country: updated.country,
      vat_number: updated.vat_number ?? "",
      iban: updated.iban ?? "",
      bic: updated.bic ?? "",
      billing_address: updated.billing_address ?? "",
      website_url: updated.website_url ?? "",
      tax_regime_label: taxInfo.label,
      vat_rate: taxInfo.vatRate,
    },
  })
}
