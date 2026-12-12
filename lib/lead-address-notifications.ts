import { Resend } from "resend"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { renderInstallerLeadAddressUpdateEmail } from "@/lib/email-templates/installer-lead-address-update"
import { isDevTestPartner, isUnreachableMockEmail } from "@/lib/lead-relance-engine"
import { getPartnerNotificationMode } from "@/lib/partner-notification-prefs"
import { buildPartnerNotificationUrls } from "@/lib/partner-notification-tokens"
import { getEmailSiteBaseUrl } from "@/lib/email-templates/installer-email-layout"
import { safeSendResendEmail } from "@/lib/email-blacklist"

export interface NotifyAddressAddedResult {
  skipped: boolean
  reason?: string
  buyersNotified: number
  teaserPartnersNotified: number
}

/**
 * Notifie par e-mail les installateurs concernés lorsqu'une adresse chantier exacte
 * est ajoutée sur un dossier déjà publié, attribué ou acheté sans rue :
 * - Acheteurs / assignés existants : reçoivent l'adresse exacte, les liens Maps/Earth/WalOnMap et Google Solar 3D.
 * - Installateurs déjà alertés (si dossier encore disponible) : reçoivent une mise à jour sans divulgation pré-achat de la rue.
 */
export async function notifyInstallersLeadAddressAdded(
  leadId: string
): Promise<NotifyAddressAddedResult> {
  const supabase = createServiceRoleClient()

  const { data: lead, error: leadErr } = await supabase
    .from("leads")
    .select(
      "id, first_name, last_name, email, phone, company, segment, province, postal_code, city, site_address, surface_area, estimated_power_kwc, credit_cost, max_slots, marketplace_status, installateur_id, qualification_metadata"
    )
    .eq("id", leadId)
    .maybeSingle()

  if (leadErr || !lead) {
    return { skipped: true, reason: "lead_not_found", buyersNotified: 0, teaserPartnersNotified: 0 }
  }

  const trimmedAddr = (lead.site_address ?? "").trim()
  if (!trimmedAddr) {
    return { skipped: true, reason: "no_address", buyersNotified: 0, teaserPartnersNotified: 0 }
  }

  const meta =
    lead.qualification_metadata && typeof lead.qualification_metadata === "object"
      ? (lead.qualification_metadata as Record<string, unknown>)
      : {}
  const prevNotifiedFor =
    typeof meta.address_update_notified_for === "string"
      ? meta.address_update_notified_for.trim().toLowerCase()
      : ""
  if (prevNotifiedFor && prevNotifiedFor === trimmedAddr.toLowerCase()) {
    return { skipped: true, reason: "already_notified_for_address", buyersNotified: 0, teaserPartnersNotified: 0 }
  }

  // 1. Récupérer les acheteurs existants (lead_purchases) et l'éventuel installateur legacy assigné
  const { data: purchaseRows } = await supabase
    .from("lead_purchases")
    .select(
      "partner_id, partners(id, company_name, email, credits, is_test, email_notifications_enabled, notification_preferences)"
    )
    .eq("lead_id", leadId)

  const buyerPartnerMap = new Map<
    string,
    {
      id: string
      company_name: string
      email: string
      credits: number | null
      is_test?: boolean | null
      email_notifications_enabled?: boolean | null
      notification_preferences?: unknown
    }
  >()
  let realTakenSlots = 0

  for (const row of purchaseRows ?? []) {
    const p = Array.isArray((row as any).partners) ? (row as any).partners[0] : (row as any).partners
    if (!p?.id || !p?.email) continue
    const isTest = isDevTestPartner(p) || isUnreachableMockEmail(p.email)
    if (!isTest) {
      realTakenSlots += 1
    }
    if (!isTest && !buyerPartnerMap.has(p.id)) {
      buyerPartnerMap.set(p.id, p)
    }
  }

  // Fallback éventuel si installateur_id legacy est défini hors lead_purchases
  let legacyInstaller: { id: string; email: string } | null = null
  if (lead.installateur_id) {
    const { data: inst } = await supabase
      .from("installateurs")
      .select("id, email")
      .eq("id", lead.installateur_id)
      .maybeSingle()
    if (inst?.email && !isUnreachableMockEmail(inst.email)) {
      const alreadyInBuyers = Array.from(buyerPartnerMap.values()).some(
        (b) => b.email.toLowerCase() === inst.email.toLowerCase()
      )
      if (!alreadyInBuyers) {
        legacyInstaller = inst
      }
    }
  }

  // 2. Récupérer les partenaires déjà notifiés sur ce dossier (lead_relance_dispatches)
  const { data: dispatchRows } = await supabase
    .from("lead_relance_dispatches")
    .select("partner_id")
    .eq("lead_id", leadId)

  const dispatchedPartnerIds = Array.from(
    new Set(
      (dispatchRows ?? [])
        .map((r: { partner_id?: string | null }) => r.partner_id)
        .filter((pid): pid is string => Boolean(pid) && !buyerPartnerMap.has(pid!))
    )
  )

  const hasAnyAudience =
    buyerPartnerMap.size > 0 ||
    Boolean(legacyInstaller) ||
    dispatchedPartnerIds.length > 0 ||
    lead.marketplace_status === "available"

  if (!hasAnyAudience) {
    return {
      skipped: true,
      reason: "not_published_or_notified_yet",
      buyersNotified: 0,
      teaserPartnersNotified: 0,
    }
  }

  const isB2B = lead.segment === "B2B"
  const maxSlots =
    typeof lead.max_slots === "number" ? lead.max_slots : isB2B ? 1 : 3
  const remainingSlots = Math.max(0, maxSlots - realTakenSlots)

  let teaserPartners: Array<{
    id: string
    company_name: string
    email: string
    credits: number | null
    is_test?: boolean | null
    email_notifications_enabled?: boolean | null
    notification_preferences?: unknown
  }> = []

  if (
    lead.marketplace_status === "available" &&
    remainingSlots > 0 &&
    dispatchedPartnerIds.length > 0
  ) {
    const { data: partnersData } = await supabase
      .from("partners")
      .select(
        "id, company_name, email, credits, is_test, email_notifications_enabled, notification_preferences"
      )
      .in("id", dispatchedPartnerIds)

    teaserPartners = (partnersData ?? []).filter(
      (p) =>
        p.email &&
        p.email.includes("@") &&
        !isUnreachableMockEmail(p.email) &&
        !isDevTestPartner(p) &&
        getPartnerNotificationMode(p) !== "none"
    )
  }

  const resendApiKey = process.env.RESEND_API_KEY
  const resend = resendApiKey ? new Resend(resendApiKey) : null
  const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
  const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"
  const baseUrl = getEmailSiteBaseUrl()

  let buyersNotified = 0
  let teaserPartnersNotified = 0

  const sendPayloadLead = {
    id: lead.id,
    segment: lead.segment || "B2C",
    firstName: lead.first_name || "Prospect",
    lastName: lead.last_name ?? null,
    email: lead.email ?? null,
    phone: lead.phone ?? null,
    company: lead.company ?? null,
    province: lead.province ?? null,
    postalCode: lead.postal_code ?? null,
    city: lead.city ?? null,
    siteAddress: trimmedAddr,
    surfaceArea: lead.surface_area ?? null,
    estimatedPowerKwc: lead.estimated_power_kwc ?? null,
    creditCost: lead.credit_cost ?? null,
    remainingSlots,
    maxSlots,
    qualificationMetadata: meta,
  }

  // Envoi aux acheteurs débloqués (+ éventuel installateur legacy)
  const buyerTargets = [
    ...Array.from(buyerPartnerMap.values()),
    ...(legacyInstaller
      ? [{ id: legacyInstaller.id, company_name: "Installateur assigné", email: legacyInstaller.email, credits: 0 }]
      : []),
  ]

  for (const buyer of buyerTargets) {
    const rendered = renderInstallerLeadAddressUpdateEmail({
      mode: "unlocked_buyer",
      partner: {
        id: buyer.id,
        companyName: buyer.company_name || "Partenaire Installateur",
        email: buyer.email,
        credits: buyer.credits,
      },
      lead: sendPayloadLead,
    })

    if (!resend) {
      buyersNotified += 1
      continue
    }

    try {
      const res = await safeSendResendEmail(
        resend,
        {
          from: fromEmail,
          to: buyer.email,
          replyTo: replyToEmail,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
        },
        { supabase, context: "LEAD_ADDRESS_BUYER_UPDATE" }
      )
      if (!res.blocked && !res.error) {
        buyersNotified += 1
      }
    } catch (err) {
      console.error(`[AddressUpdate] Échec acheteur ${buyer.email}:`, err)
    }
  }

  // Envoi aux installateurs déjà notifiés n'ayant pas encore acheté (si places disponibles)
  for (const partner of teaserPartners) {
    const rendered = renderInstallerLeadAddressUpdateEmail({
      mode: "marketplace_teaser",
      partner: {
        id: partner.id,
        companyName: partner.company_name || "Partenaire Installateur",
        email: partner.email,
        credits: partner.credits,
      },
      lead: sendPayloadLead,
    })
    const notifUrls = buildPartnerNotificationUrls(baseUrl, partner.id, partner.email)

    if (!resend) {
      teaserPartnersNotified += 1
      continue
    }

    try {
      const res = await safeSendResendEmail(
        resend,
        {
          from: fromEmail,
          to: partner.email,
          replyTo: replyToEmail,
          subject: rendered.subject,
          text: rendered.text,
          html: rendered.html,
          headers: {
            "List-Unsubscribe": `<${notifUrls.muteAllUrl}>, <mailto:contact@aegissolaire.com?subject=Desabonnement%20alertes>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        },
        { supabase, context: "LEAD_ADDRESS_TEASER_UPDATE" }
      )
      if (!res.blocked && !res.error) {
        teaserPartnersNotified += 1
      }
    } catch (err) {
      console.error(`[AddressUpdate] Échec teaser ${partner.email}:`, err)
    }
  }

  // Mémoriser que la notification pour cette adresse a été traitée
  try {
    await supabase
      .from("leads")
      .update({
        qualification_metadata: {
          ...meta,
          address_update_notified_at: new Date().toISOString(),
          address_update_notified_for: trimmedAddr.toLowerCase(),
        },
      })
      .eq("id", leadId)
  } catch (metaErr) {
    console.warn("[AddressUpdate] Impossible de journaliser address_update_notified_for:", metaErr)
  }

  return {
    skipped: false,
    buyersNotified,
    teaserPartnersNotified,
  }
}
