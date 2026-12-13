import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import {
  CURRENT_MP_TERMS_VERSION,
  mediaPartnerRegistrationSchema,
} from "@/lib/media-partner-registration-schema"
import { checkRateLimit } from "@/lib/rate-limit"

const MIN_FORM_FILL_TIME_MS = 4000

function extractClientIp(request: NextRequest): string {
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const realIp = request.headers.get("x-real-ip")?.trim()
  return forwardedIp || realIp || "unknown"
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    if (body.fax_number != null && String(body.fax_number).trim() !== "") {
      return NextResponse.json({
        success: true,
        message: "Candidature reçue. Notre équipe vous recontactera sous 48h.",
      })
    }

    if (!(await checkRateLimit(request))) {
      return NextResponse.json(
        { error: "Trop de demandes. Veuillez réessayer dans une heure." },
        { status: 429 }
      )
    }

    const formOpenedAt = body.form_opened_at
    if (formOpenedAt) {
      const opened = new Date(formOpenedAt).getTime()
      const now = Date.now()
      if (Number.isNaN(opened) || now - opened < MIN_FORM_FILL_TIME_MS) {
        return NextResponse.json(
          { error: "Une erreur est survenue. Veuillez réessayer." },
          { status: 400 }
        )
      }
    }

    const parseResult = mediaPartnerRegistrationSchema.safeParse({
      name: body.name,
      email: body.email,
      companyName: body.companyName,
      country: body.country,
      vatNumber: body.vatNumber,
      websiteUrl: body.websiteUrl,
      acquisitionChannel: body.acquisitionChannel,
      experienceDescription: body.experienceDescription,
      expectedLeadsPerMonth: body.expectedLeadsPerMonth,
      b2bStatusCertified: body.b2bStatusCertified,
      rgpdOptinCertified: body.rgpdOptinCertified,
      termsAccepted: body.termsAccepted,
    })

    if (!parseResult.success) {
      const fe = parseResult.error.flatten().fieldErrors
      const message =
        fe.name?.[0] ??
        fe.email?.[0] ??
        fe.companyName?.[0] ??
        fe.country?.[0] ??
        fe.vatNumber?.[0] ??
        fe.websiteUrl?.[0] ??
        fe.acquisitionChannel?.[0] ??
        fe.experienceDescription?.[0] ??
        fe.expectedLeadsPerMonth?.[0] ??
        fe.b2bStatusCertified?.[0] ??
        fe.rgpdOptinCertified?.[0] ??
        fe.termsAccepted?.[0] ??
        "Données invalides. Vérifiez les champs."
      return NextResponse.json({ error: message }, { status: 400 })
    }

    const data = parseResult.data
    const email = data.email.toLowerCase().trim()
    const supabase = createServiceRoleClient()
    const nowIso = new Date().toISOString()
    const acceptedIp = extractClientIp(request)
    const acceptedUserAgent = (request.headers.get("user-agent") || "").slice(0, 500) || null

    const { error } = await supabase.from("media_partner_applications").insert({
      name: data.name,
      email,
      company_name: data.companyName,
      country: data.country,
      vat_number: data.vatNumber,
      website_url: data.websiteUrl ?? null,
      acquisition_channel: data.acquisitionChannel,
      experience_description: data.experienceDescription,
      expected_leads_per_month: data.expectedLeadsPerMonth,
      rgpd_optin_certified: true,
      terms_accepted: true,
      terms_version: CURRENT_MP_TERMS_VERSION,
      terms_accepted_at: nowIso,
      accepted_ip: acceptedIp,
      accepted_user_agent: acceptedUserAgent,
      status: "pending",
    })

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Une candidature avec cette adresse e-mail existe déjà." },
          { status: 409 }
        )
      }
      console.error("[media-partners/register] DB error:", error)
      return NextResponse.json(
        { error: "Une erreur est survenue. Veuillez réessayer." },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: "Candidature reçue. Notre équipe vous recontactera sous 48h.",
    })
  } catch (e) {
    console.error("[media-partners/register]", e)
    return NextResponse.json(
      { error: "Une erreur est survenue. Veuillez réessayer." },
      { status: 500 }
    )
  }
}
