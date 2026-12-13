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
  evaluateMediaPartnerLeadState,
  getLeadCommissionAmount,
  resolveMediaPartnerTaxRegime,
} from "@/lib/media-partner-commission"
import { provisionAndNotifyMediaPartner } from "@/lib/media-partner-auth-onboarding"
import { getSiteBaseUrl } from "@/lib/installer-welcome-emails"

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
        "id, media_partner_code, segment, status, marketplace_status, media_payout_id, qualification_metadata, created_at"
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
  const approvedDisputeLeadIds = new Set(
    (disputesRes.data ?? []).map((d) => d.lead_id).filter(Boolean)
  )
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

    let pendingLeads = 0
    let qualifiedLeads = 0
    let b2bQualified = 0
    let b2cQualified = 0
    let rejectedLeads = 0
    let commissionDue = 0
    let commissionPaid = 0
    let unpaidQualifiedCount = 0

    for (const lead of myLeads) {
      const state = evaluateMediaPartnerLeadState(lead, approvedDisputeLeadIds)
      const amount = getLeadCommissionAmount(lead.segment, mp)

      if (state === "qualified") {
        qualifiedLeads += 1
        unpaidQualifiedCount += 1
        if (lead.segment === "B2C") b2cQualified += 1
        else b2bQualified += 1
        commissionDue += amount
      } else if (state === "paid") {
        qualifiedLeads += 1
        if (lead.segment === "B2C") b2cQualified += 1
        else b2bQualified += 1
        const payout = lead.media_payout_id ? payoutById.get(lead.media_payout_id) : null
        if (payout?.status === "paid") {
          commissionPaid += amount
        } else {
          commissionDue += amount
        }
      } else if (state === "rejected") {
        rejectedLeads += 1
      } else {
        pendingLeads += 1
      }
    }

    const taxInfo = resolveMediaPartnerTaxRegime({
      country: mp.country,
      vatNumber: mp.vat_number,
    })

    return {
      ...mp,
      tax_regime: taxInfo,
      payouts: payouts.filter((p) => p.media_partner_id === mp.id),
      stats: {
        totalLeads: myLeads.length,
        pendingLeads,
        qualifiedLeads,
        unpaidQualifiedCount,
        rejectedLeads,
        b2bQualified,
        b2cQualified,
        commissionDue,
        commissionPaid,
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
      welcome_email_sent: onboarding.emailSent,
    },
  })

  revalidateTag("admin-kpis", "max")
  return NextResponse.json({ ...created, onboarding }, { status: 201 })
}
