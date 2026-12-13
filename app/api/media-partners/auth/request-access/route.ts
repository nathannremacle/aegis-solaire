import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { checkRateLimit } from "@/lib/rate-limit"
import { getSiteBaseUrl, sendInstallerEmail } from "@/lib/installer-welcome-emails"
import {
  buildMediaPartnerPasswordResetEmail,
  ensureMediaPartnerAuthAccount,
  generateMediaPartnerPasswordSetupUrl,
} from "@/lib/media-partner-auth-onboarding"

const requestAccessSchema = z.object({
  email: z.string().trim().email("Adresse e-mail invalide."),
})

const GENERIC_SUCCESS_MESSAGE =
  "Si un compte Partenaire Média actif correspond à cette adresse e-mail, un lien sécurisé pour définir votre mot de passe vient d'être envoyé."

export async function POST(request: NextRequest) {
  try {
    const allowed = await checkRateLimit(request)
    if (!allowed) {
      return NextResponse.json(
        { error: "Trop de tentatives. Veuillez réessayer dans quelques minutes." },
        { status: 429 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const parsed = requestAccessSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten().fieldErrors.email?.[0] ?? "Adresse e-mail invalide." },
        { status: 400 }
      )
    }

    const email = parsed.data.email.toLowerCase().trim()
    const supabase = createServiceRoleClient()

    const { data: partner } = await supabase
      .from("media_partners")
      .select("id, name, company_name, email, status")
      .eq("email", email)
      .eq("status", "active")
      .maybeSingle()

    if (!partner) {
      return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE })
    }

    const baseUrl = getSiteBaseUrl(request.nextUrl.origin)
    const { userId } = await ensureMediaPartnerAuthAccount(supabase, {
      email: partner.email,
      name: partner.name,
      companyName: partner.company_name || partner.name,
      mediaPartnerId: partner.id,
    })

    if (!userId) {
      return NextResponse.json(
        { error: "Impossible de préparer l'accès pour le moment. Contactez contact@aegissolaire.com." },
        { status: 500 }
      )
    }

    const setupUrl = await generateMediaPartnerPasswordSetupUrl(supabase, {
      email: partner.email,
      baseUrl,
    })

    if (!setupUrl) {
      return NextResponse.json(
        { error: "Impossible de générer le lien sécurisé. Contactez contact@aegissolaire.com." },
        { status: 500 }
      )
    }

    const emailPayload = buildMediaPartnerPasswordResetEmail({
      companyName: partner.company_name || partner.name,
      setupUrl,
      baseUrl,
    })

    const sendRes = await sendInstallerEmail({
      to: partner.email,
      subject: emailPayload.subject,
      html: emailPayload.html,
      text: emailPayload.text,
      tag: "media-partner-password-setup",
    })

    if (!sendRes.success) {
      return NextResponse.json(
        { error: "L'envoi de l'e-mail a échoué. Contactez contact@aegissolaire.com." },
        { status: 500 }
      )
    }

    return NextResponse.json({ ok: true, message: GENERIC_SUCCESS_MESSAGE })
  } catch (error) {
    console.error("[media-partners/auth/request-access] error:", error)
    return NextResponse.json(
      { error: "Une erreur est survenue. Veuillez réessayer." },
      { status: 500 }
    )
  }
}
