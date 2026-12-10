import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { loadSniperMatchesForLead } from "@/lib/local-sniper"
import { safeSendResendEmail } from "@/lib/email-blacklist"
import {
  buildShortOptoutUrl,
  checkSniperOutreachCooldown,
  normalizeOptoutEmail,
  normalizeOptoutPhone,
} from "@/lib/communication-optout"
import { createExpressBuyToken } from "@/lib/express-buy-token"
import {
  calculateLeadComplementFinancials,
} from "@/lib/credit-pricing"
import { calculateLeadCreditCost } from "@/lib/marketplace-pricing"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"

const resend = process.env.RESEND_API_KEY
  ? new Resend(process.env.RESEND_API_KEY)
  : null

function buildSniperOutreachEmailHtml(params: {
  lead: any
  companyName: string
  expressUrl: string
  optoutUrl: string
  distanceKm: number | null
  hybridBreakdownLabel: string
  powerLabel: string
  annualSavingsLabel: string
}) {
  const baseUrl = getEmailSiteBaseUrl()
  const sectorLabel = [params.lead.city, params.lead.postal_code ? `(${params.lead.postal_code})` : ""]
    .filter(Boolean)
    .join(" ") || getProvinceDisplayLabel(params.lead.province || "wallonie")
  const distText =
    typeof params.distanceKm === "number"
      ? `à ~${params.distanceKm.toFixed(1).replace(".", ",")} km de vos équipes`
      : "dans votre zone d'intervention prioritaire"
  const maskedProspect = params.lead.last_name
    ? `****** ${String(params.lead.last_name).trim()}`
    : "****** (propriétaire vérifié)"

  const bodyHtml = `
    <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Bonjour <strong>${escapeEmailHtml(params.companyName)}</strong>,
    </p>
    <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Un propriétaire vérifié (${escapeEmailHtml(maskedProspect)}) vient de soumettre un dossier photovoltaïque à <strong>${escapeEmailHtml(sectorLabel)}</strong>, situé <strong>${escapeEmailHtml(distText)}</strong>.
    </p>
    ${renderFiguresBox(
      {
        label: "Puissance estimée",
        value: params.powerLabel,
        sublabel: `Secteur ${sectorLabel}`,
        width: "46%",
      },
      {
        label: "Économies estimées",
        value: params.annualSavingsLabel,
        sublabel: "Cahier des charges Tier-1",
        width: "54%",
      }
    )}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 14px;">
      <tr>
        <td>
          ${renderSpecsTable([
            { label: "Dossier client", value: maskedProspect },
            { label: "Segment", value: params.lead.segment || "B2C" },
            { label: "Localité", value: sectorLabel },
            { label: "Accès direct", value: params.hybridBreakdownLabel },
          ])}
        </td>
      </tr>
    </table>
    ${renderCalloutBox({
      label: "Pré-conditionnement client actif",
      value: "Le propriétaire attend votre prise de contact écrite structurée sous bannière Aegis Solaire (0 appel à froid non sollicité).",
      tone: "info",
    })}
    ${renderActionBox({
      kicker: "Déblocage direct sans abonnement",
      title: params.hybridBreakdownLabel,
      subtext: "Accès immédiat aux coordonnées complètes (Bancontact / Carte ou déduction crédits)",
      ctaLabel: "Voir et débloquer le chantier →",
      ctaUrl: params.expressUrl,
      secondaryLabel: "Ne plus recevoir d'opportunités locales",
      secondaryUrl: params.optoutUrl,
    })}
  `

  return renderInstallerEmailShell({
    subject: `Chantier solaire vérifié à ${sectorLabel} (${params.powerLabel}) — Aegis Solaire`,
    preheader: `Opportunité locale ${distText} · Déblocage 1-clic sans abonnement`,
    reference: `SNIPER-${String(params.lead.id).slice(0, 8).toUpperCase()}`,
    context: "Cellule Dispatch Local",
    headline: `Chantier vérifié à ${sectorLabel}`,
    subtitle: `${params.powerLabel} · ${distText}`,
    statusPill: { text: "Opportunité locale disponible", tone: "success" },
    bodyHtml,
    footerLinks: [
      { label: "Débloquer ce dossier", href: params.expressUrl },
      { label: "Stopper ces envois en 1 clic", href: params.optoutUrl },
      { label: "Espace partenaire", href: `${baseUrl}/partenaires/dashboard` },
    ],
    footerLegalText: "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  })
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id } = await params
  const supabase = createServiceRoleClient()

  const { data: lead, error } = await supabase
    .from("leads")
    .select(
      "id, segment, province, city, postal_code, estimated_power_kwc, annual_bill_eur, estimated_savings, credit_cost, last_name, allocation_mode, max_slots, marketplace_status, roof_material"
    )
    .eq("id", id)
    .single()

  if (error || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const { data: purchases } = await supabase
    .from("lead_purchases")
    .select("id, partners(is_test, company_name)")
    .eq("lead_id", id)
  const realTaken = (purchases || []).filter((r: any) => {
    const pRel = Array.isArray(r.partners) ? r.partners[0] : r.partners
    return !pRel?.is_test && !pRel?.company_name?.toLowerCase().includes("test")
  }).length
  const maxSlots =
    typeof lead.max_slots === "number" && lead.max_slots > 0
      ? lead.max_slots
      : lead.allocation_mode === "single_vetted"
        ? 1
        : lead.segment === "B2B"
          ? 2
          : 3
  if (lead.marketplace_status === "sold_out" || realTaken >= maxSlots) {
    return NextResponse.json({
      ok: true,
      blockedReason: "sold_out",
      leadId: id,
      radiusKmUsed: 15,
      requiredCredits: Number(lead.credit_cost) || calculateLeadCreditCost(lead as any),
      registeredPartners: [],
      externalRescertCandidates: [],
    })
  }

  const result = await loadSniperMatchesForLead({ lead, supabase })
  return NextResponse.json({ ok: true, ...result })
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const action = body?.action === "log_call" ? "log_call" : "send_email"

  const supabase = createServiceRoleClient()
  const { data: lead, error } = await supabase
    .from("leads")
    .select(
      "id, segment, province, city, postal_code, estimated_power_kwc, annual_bill_eur, estimated_savings, credit_cost, last_name, allocation_mode, max_slots, marketplace_status"
    )
    .eq("id", id)
    .single()

  if (error || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const { data: purchases } = await supabase
    .from("lead_purchases")
    .select("id, partners(is_test, company_name)")
    .eq("lead_id", id)
  const realTaken = (purchases || []).filter((r: any) => {
    const pRel = Array.isArray(r.partners) ? r.partners[0] : r.partners
    return !pRel?.is_test && !pRel?.company_name?.toLowerCase().includes("test")
  }).length
  const maxSlots =
    typeof lead.max_slots === "number" && lead.max_slots > 0
      ? lead.max_slots
      : lead.allocation_mode === "single_vetted"
        ? 1
        : lead.segment === "B2B"
          ? 2
          : 3
  if (lead.marketplace_status === "sold_out" || realTaken >= maxSlots) {
    return NextResponse.json(
      {
        error:
          "Dossier clôturé (exclusivité ou quota maximal déjà atteint) : impossible d'envoyer un lien Express à un autre installateur.",
      },
      { status: 409 }
    )
  }

  const cleanEmail = normalizeOptoutEmail(body?.recipientEmail)
  const cleanPhone = normalizeOptoutPhone(body?.recipientPhone)
  const companyName = String(body?.companyName || "Installateur RESCERT").trim()

  if (!cleanEmail && !cleanPhone) {
    return NextResponse.json(
      { error: "Adresse e-mail ou téléphone destinataire requis." },
      { status: 400 }
    )
  }

  // Respecter le cooldown 21 jours pour les installateurs externes non-inscrits
  if (!body?.partnerId && !body?.force) {
    const cd = await checkSniperOutreachCooldown({
      email: cleanEmail,
      phoneE164: cleanPhone,
      cooldownDays: 21,
      supabase,
    })
    if (!cd.allowed) {
      return NextResponse.json(
        {
          error:
            cd.reason === "cooldown_21d"
              ? `Installateur déjà sollicité récemment (${cd.lastSentAt ? new Date(cd.lastSentAt).toLocaleDateString("fr-BE") : "< 21 jours"}).`
              : "Vérification anti-harcèlement indisponible.",
        },
        { status: 429 }
      )
    }
  }

  if (action === "log_call") {
    await supabase.from("audit_log").insert({
      admin_email: user.email || "admin@aegissolaire.com",
      action: "LOCAL_SNIPER_SENT",
      entity_type: "installer_outreach",
      entity_id: cleanEmail || cleanPhone || id,
      details: {
        channel: "gsm_call",
        lead_id: id,
        partner_id: body?.partnerId || null,
        company_name: companyName,
        phone_e164: cleanPhone,
        notes: body?.notes ? String(body.notes).slice(0, 300) : null,
      },
    })
    return NextResponse.json({ ok: true, action: "log_call" })
  }

  if (!cleanEmail) {
    return NextResponse.json({ error: "E-mail destinataire manquant." }, { status: 400 })
  }
  if (!resend) {
    return NextResponse.json(
      { error: "RESEND_API_KEY non configuré sur le serveur." },
      { status: 500 }
    )
  }

  let availableCredits = 0
  if (body?.partnerId) {
    const { data: partnerRow } = await supabase
      .from("partners")
      .select("credits")
      .eq("id", String(body.partnerId))
      .maybeSingle()
    availableCredits = Math.max(0, Number(partnerRow?.credits) || 0)
  }

  const requiredCredits = Number(lead.credit_cost) || calculateLeadCreditCost(lead as any)
  const hasExplicitCreditCost = typeof lead.credit_cost === "number" && lead.credit_cost > 0
  const financials = calculateLeadComplementFinancials({
    segment: lead.segment === "B2B" ? "B2B" : "B2C",
    creditCost: requiredCredits,
    exclusive: !hasExplicitCreditCost && lead.allocation_mode === "single_vetted",
    availableCredits,
  })
  const hybridBreakdownLabel =
    financials.remainingCreditsToPay <= 0
      ? `${financials.creditsToDebit} cr. portefeuille (0 € à régler)`
      : financials.creditsToDebit > 0
        ? `${financials.creditsToDebit} cr. + ${financials.remainingCreditsToPay} cr. (${financials.priceHtva.toFixed(2).replace(".", ",")} € HTVA)`
        : `${financials.totalCredits} cr. (${financials.priceHtva.toFixed(2).replace(".", ",")} € HTVA)`

  const baseUrl = getEmailSiteBaseUrl()
  const distanceKm =
    typeof body?.distanceKm === "number" ? body.distanceKm : null
  const token = createExpressBuyToken({
    leadId: lead.id,
    partnerId: body?.partnerId ? String(body.partnerId) : null,
    rescertEmail: cleanEmail,
    rescertCompany: companyName,
    rescertVat: body?.rescertVat ? String(body.rescertVat) : null,
    rescertCity: body?.rescertCity ? String(body.rescertCity) : null,
    distanceKm,
  })
  const expressUrl = `${baseUrl}/partenaires/express/${encodeURIComponent(lead.id)}?t=${encodeURIComponent(token)}`
  const optoutUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "installer",
    channel: "all",
    email: cleanEmail,
    phone: cleanPhone,
    partnerId: body?.partnerId ? String(body.partnerId) : null,
  })

  const powerLabel = lead.estimated_power_kwc
    ? `${Number(lead.estimated_power_kwc).toFixed(1).replace(".", ",")} kWc`
    : "À dimensionner"
  const annualSavingsLabel = lead.estimated_savings
    ? `~${Math.round(Number(lead.estimated_savings)).toLocaleString("fr-BE")} € / an`
    : "Sur devis"
  const sectorLabel = [lead.city, lead.postal_code ? `(${lead.postal_code})` : ""]
    .filter(Boolean)
    .join(" ") || "Wallonie & Bruxelles"

  const html = buildSniperOutreachEmailHtml({
    lead,
    companyName,
    expressUrl,
    optoutUrl,
    distanceKm,
    hybridBreakdownLabel,
    powerLabel,
    annualSavingsLabel,
  })

  const fromEmail =
    process.env.RESEND_FROM_EMAIL || "Aegis Solaire <noreply@aegissolaire.com>"
  const sendRes = await safeSendResendEmail(
    resend,
    {
      from: fromEmail,
      to: cleanEmail,
      replyTo: "contact@aegissolaire.com",
      subject: `Chantier solaire vérifié à ${sectorLabel} (${powerLabel})`,
      html,
    },
    {
      supabase,
      context: `local-sniper:${id}`,
      unsubscribeUrl: optoutUrl,
    }
  )

  if (sendRes.blocked) {
    return NextResponse.json(
      { error: "Destinataire en liste noire / désinscrit." },
      { status: 400 }
    )
  }
  if (sendRes.error) {
    return NextResponse.json(
      { error: "Échec d'envoi e-mail Resend." },
      { status: 500 }
    )
  }

  await supabase.from("audit_log").insert({
    admin_email: user.email || "admin@aegissolaire.com",
    action: "LOCAL_SNIPER_SENT",
    entity_type: "installer_outreach",
    entity_id: cleanEmail,
    details: {
      channel: "email",
      lead_id: id,
      partner_id: body?.partnerId || null,
      company_name: companyName,
      phone_e164: cleanPhone,
      distance_km: distanceKm,
    },
  })

  return NextResponse.json({
    ok: true,
    action: "send_email",
    emailId: sendRes.data?.id || null,
  })
}
