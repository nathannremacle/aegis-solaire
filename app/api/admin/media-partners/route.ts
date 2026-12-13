import { NextRequest, NextResponse } from "next/server"
import { revalidateTag } from "next/cache"
import { z } from "zod"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { logAudit } from "@/lib/audit-log"
import { ensureUniqueTrackingCode } from "@/lib/media-partner-tracking-code"
import {
  DEFAULT_MP_COMMISSION_B2B,
  DEFAULT_MP_COMMISSION_B2C,
  DEFAULT_MP_MONTHLY_CAP,
  DEFAULT_MP_PAYOUT_TRIGGER,
  evaluatePartnerAttributedLeads,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"
import { provisionAndNotifyMediaPartner } from "@/lib/media-partner-auth-onboarding"
import { getSiteBaseUrl } from "@/lib/installer-welcome-emails"
import {
  computeLeadPurchaseFinancials,
  isTestPartnerAccount,
} from "@/lib/admin/partner-purchases"

export const dynamic = "force-dynamic"

const createMediaPartnerSchema = z.object({
  name: z.string().trim().min(2, "Nom requis").max(255),
  email: z.string().trim().email("E-mail invalide"),
  company_name: z.string().trim().min(2, "Raison sociale requise").max(255),
  country: z.string().trim().length(2).default("BE").transform((s) => s.toUpperCase()),
  vat_number: z.string().trim().max(40).optional().nullable(),
  website_url: z.string().trim().max(500).optional().nullable(),
  commission_b2b: z.coerce.number().int().min(0).default(DEFAULT_MP_COMMISSION_B2B),
  commission_b2c: z.coerce.number().int().min(0).default(DEFAULT_MP_COMMISSION_B2C),
  monthly_qualified_cap: z.coerce.number().int().min(0).default(DEFAULT_MP_MONTHLY_CAP),
  payout_trigger: z.enum(["on_sale", "on_validation"]).default(DEFAULT_MP_PAYOUT_TRIGGER),
  send_welcome_email: z.boolean().default(true),
})

export async function GET() {
  const user = await getAdminUser()
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const supabase = createServiceRoleClient()

  const [mpRes, leadsRes, disputesRes, payoutsRes] = await Promise.all([
    supabase.from("media_partners").select("*").order("created_at", { ascending: false }),
    supabase
      .from("leads")
      .select(
        "id, media_partner_code, segment, status, marketplace_status, media_payout_id, pricing_version, qualification_metadata, created_at"
      )
      .not("media_partner_code", "is", null)
      .neq("status", "draft_email_only"),
    supabase.from("lead_disputes").select("lead_id").eq("status", "approved"),
    supabase
      .from("media_partner_payouts")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200),
  ])

  const partners = mpRes.data ?? []
  const attributedLeads = leadsRes.data ?? []
  const attributedLeadIds = attributedLeads.map((l) => l.id)
  const approvedDisputeLeadIds = new Set(
    (disputesRes.data ?? []).map((d) => d.lead_id).filter(Boolean)
  )

  const purchasedLeadIds = new Set<string>()
  const revenueByLeadId = new Map<string, number>()

  if (attributedLeadIds.length > 0) {
    const { data: purchases } = await supabase
      .from("lead_purchases")
      .select("lead_id, credits_spent, notes, purchased_at, partners(id, company_name, email, is_test)")
      .in("lead_id", attributedLeadIds)

    const pricingVersionByLead = new Map(
      attributedLeads.map((l) => [l.id, l.pricing_version as string | null])
    )

    for (const p of purchases ?? []) {
      const partner = (p as any).partners
      if (partner && isTestPartnerAccount(partner)) continue
      if (!p.lead_id) continue
      purchasedLeadIds.add(p.lead_id)
      const fin = computeLeadPurchaseFinancials({
        creditsSpent: p.credits_spent,
        notes: p.notes,
        purchasedAt: p.purchased_at,
        leadPricingVersion: pricingVersionByLead.get(p.lead_id) ?? "v4",
      })
      revenueByLeadId.set(
        p.lead_id,
        (revenueByLeadId.get(p.lead_id) ?? 0) + fin.amountHtva
      )
    }
  }

  const payouts = payoutsRes.data ?? []
  const payoutById = new Map<string, { status: string }>()
  for (const p of payouts) {
    payoutById.set(p.id, { status: p.status })
  }

  const enriched = partners.map((mp) => {
    const code = String(mp.tracking_code || "").toLowerCase()
    const myLeads = attributedLeads.filter(
      (l) => String(l.media_partner_code || "").toLowerCase() === code
    )

    const evaluation = evaluatePartnerAttributedLeads(myLeads, {
      commission_b2b: mp.commission_b2b,
      commission_b2c: mp.commission_b2c,
      payout_trigger: mp.payout_trigger,
      monthly_qualified_cap: mp.monthly_qualified_cap,
      approvedDisputedLeadIds: approvedDisputeLeadIds,
      purchasedLeadIds,
      payoutStatusById: payoutById,
    })

    let soldLeadsCount = 0
    let revenueHtva = 0
    for (const lead of myLeads) {
      if (purchasedLeadIds.has(lead.id)) {
        soldLeadsCount += 1
        revenueHtva += revenueByLeadId.get(lead.id) ?? 0
      }
    }
    const roundedRevenue = Math.round(revenueHtva * 100) / 100
    const netMarginHtva = Math.round((roundedRevenue - evaluation.totalCommission) * 100) / 100

    const taxInfo = resolveMediaPartnerTaxRegime({
      country: mp.country,
      vatNumber: mp.vat_number,
    })

    return {
      ...mp,
      payout_trigger: evaluation.payoutTrigger,
      monthly_qualified_cap: evaluation.monthlyCap,
      tax_regime: taxInfo,
      payouts: payouts.filter((p) => p.media_partner_id === mp.id),
      stats: {
        totalLeads: evaluation.totalLeads,
        pendingLeads: evaluation.pendingLeads,
        awaitingSaleLeads: evaluation.awaitingSaleLeads,
        qualifiedLeads: evaluation.totalQualified,
        unpaidQualifiedCount: evaluation.unpaidQualifiedCount,
        capExceededLeads: evaluation.capExceededLeads,
        currentMonthQualifiedCount: evaluation.currentMonthQualifiedCount,
        remainingCapThisMonth: evaluation.remainingCapThisMonth,
        capReachedThisMonth: evaluation.capReachedThisMonth,
        rejectedLeads: evaluation.rejectedLeads,
        b2bQualified: evaluation.qualifiedB2B,
        b2cQualified: evaluation.qualifiedB2C,
        commissionDue: evaluation.commissionDue,
        commissionPaid: evaluation.commissionPaid,
        soldLeadsCount,
        revenueHtva: roundedRevenue,
        netMarginHtva,
      },
    }
  })

  return NextResponse.json(enriched)
}

export async function POST(request: NextRequest) {
  const user = await getAdminUser()
  if (!user?.email) return NextResponse.json({ error: "Non autorisé" }, { status: 401 })

  const body = await request.json().catch(() => null)
  const parsed = createMediaPartnerSchema.safeParse(body)
  if (!parsed.success) {
    const fe = parsed.error.flatten().fieldErrors
    const msg =
      fe.name?.[0] ??
      fe.email?.[0] ??
      fe.company_name?.[0] ??
      fe.country?.[0] ??
      "Données invalides"
    return NextResponse.json({ error: msg }, { status: 400 })
  }

  const data = parsed.data
  const email = data.email.toLowerCase().trim()
  const supabase = createServiceRoleClient()

  const { data: existing } = await supabase
    .from("media_partners")
    .select("id")
    .eq("email", email)
    .maybeSingle()

  if (existing?.id) {
    return NextResponse.json(
      { error: "Un Media Partner avec cet e-mail existe déjà." },
      { status: 409 }
    )
  }

  const tracking_code = await ensureUniqueTrackingCode(supabase, data.company_name)

  const { data: created, error } = await supabase
    .from("media_partners")
    .insert({
      name: data.name,
      email,
      company_name: data.company_name,
      country: data.country,
      vat_number: data.vat_number || null,
      website_url: data.website_url || null,
      tracking_code,
      commission_b2b: data.commission_b2b,
      commission_b2c: data.commission_b2c,
      monthly_qualified_cap: data.monthly_qualified_cap,
      payout_trigger: data.payout_trigger,
      status: "active",
    })
    .select("*")
    .single()

  if (error || !created) {
    console.error("[admin/media-partners] create error:", error)
    return NextResponse.json({ error: error?.message ?? "Erreur création" }, { status: 500 })
  }

  let onboarding: { authUserId: string | null; emailSent: boolean; emailError?: string } = {
    authUserId: null,
    emailSent: false,
  }
  if (data.send_welcome_email) {
    onboarding = await provisionAndNotifyMediaPartner(supabase, {
      mediaPartnerId: created.id,
      email,
      name: data.name,
      companyName: data.company_name,
      trackingCode: tracking_code,
      commissionB2B: data.commission_b2b,
      commissionB2C: data.commission_b2c,
      baseUrl: getSiteBaseUrl(request.nextUrl.origin),
    })
  }

  await logAudit({
    adminEmail: user.email,
    action: "media_partner_created",
    entityType: "media_partner",
    entityId: created.id,
    details: {
      email,
      company_name: data.company_name,
      tracking_code,
      commission_b2b: data.commission_b2b,
      commission_b2c: data.commission_b2c,
      monthly_qualified_cap: data.monthly_qualified_cap,
      payout_trigger: data.payout_trigger,
      welcome_email_sent: onboarding.emailSent,
    },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json({ ...created, onboarding }, { status: 201 })
}
