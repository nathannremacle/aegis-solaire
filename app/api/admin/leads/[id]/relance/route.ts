import { NextRequest, NextResponse } from "next/server"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { dispatchLeadWave, dispatchLeadToSpecificPartners, MAX_SLOTS_B2C, MAX_SLOTS_B2B, isDevTestPartner } from "@/lib/lead-relance-engine"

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

  // 1. Récupérer le lead
  const { data: lead, error: leadErr } = await supabase
    .from("leads")
    .select("id, segment, marketplace_status, max_slots, allocation_mode, relance_wave, last_relance_at, created_at, province, city, postal_code, credit_cost")
    .eq("id", id)
    .single()

  if (leadErr || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const maxSlots =
    typeof lead.max_slots === "number" && lead.max_slots > 0
      ? lead.max_slots
      : lead.allocation_mode === "single_vetted"
        ? 1
        : lead.segment === "B2B"
          ? MAX_SLOTS_B2B
          : MAX_SLOTS_B2C

  // 2. Récupérer les achats réels (slots vendus, hors comptes de test DEV)
  const { data: purchases } = await supabase
    .from("lead_purchases")
    .select("id, partner_id, purchased_at, credits_spent, partners(id, company_name, email, is_test)")
    .eq("lead_id", id)
    .order("purchased_at", { ascending: true })

  const realPurchases = (purchases || []).filter((p: any) => {
    const partnerObj = Array.isArray(p.partners) ? p.partners[0] : p.partners
    return !isDevTestPartner({ ...partnerObj, email: partnerObj?.email })
  })
  const takenSlots = realPurchases.length

  // 3. Récupérer l'historique des relances envoyées (hors comptes de test DEV)
  let realDispatches: any[] = []
  const sentHistoryByPartner: Record<string, { lastSentAt: string; count: number }> = {}

  try {
    const { data: dispatchRows } = await supabase
      .from("lead_relance_dispatches")
      .select("id, wave_number, email_to, sent_at, matching_score, matching_tier, credits_at_send, partner_id, partners(id, company_name, email, is_test)")
      .eq("lead_id", id)
      .order("sent_at", { ascending: false })

    for (const d of dispatchRows || []) {
      if (d.partner_id) {
        if (!sentHistoryByPartner[d.partner_id]) {
          sentHistoryByPartner[d.partner_id] = { lastSentAt: d.sent_at, count: 1 }
        } else {
          sentHistoryByPartner[d.partner_id].count += 1
        }
      }
    }

    realDispatches = (dispatchRows || []).filter((d: any) => {
      const partnerObj = Array.isArray(d.partners) ? d.partners[0] : d.partners
      return !isDevTestPartner({ ...partnerObj, emailTo: d.email_to })
    })
  } catch {
    // Si la table n'est pas encore créée
  }

  return NextResponse.json({
    leadId: lead.id,
    segment: lead.segment,
    marketplaceStatus: lead.marketplace_status,
    currentWave: lead.relance_wave || 0,
    lastRelanceAt: lead.last_relance_at,
    takenSlots,
    maxSlots,
    remainingSlots: Math.max(0, maxSlots - takenSlots),
    isFullySold: takenSlots >= maxSlots,
    dispatches: realDispatches,
    purchases: realPurchases,
    sentHistoryByPartner,
  })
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
  const supabase = createServiceRoleClient()
  const { data: leadStatus } = await supabase
    .from("leads")
    .select("segment, marketplace_status, max_slots, allocation_mode")
    .eq("id", id)
    .maybeSingle()

  if (leadStatus) {
    const maxSlots =
      typeof leadStatus.max_slots === "number" && leadStatus.max_slots > 0
        ? leadStatus.max_slots
        : leadStatus.allocation_mode === "single_vetted"
          ? 1
          : leadStatus.segment === "B2B"
            ? MAX_SLOTS_B2B
            : MAX_SLOTS_B2C
    const { data: existingPurchases } = await supabase
      .from("lead_purchases")
      .select("id, partners(is_test, email)")
      .eq("lead_id", id)
    const realTaken = (existingPurchases || []).filter((p: any) => {
      const partnerObj = Array.isArray(p.partners) ? p.partners[0] : p.partners
      return !isDevTestPartner({ ...partnerObj, email: partnerObj?.email })
    }).length

    if (leadStatus.marketplace_status === "sold_out" || realTaken >= maxSlots) {
      return NextResponse.json(
        {
          error:
            "Dossier clôturé (exclusivité ou quota maximal déjà atteint) : relance impossible.",
        },
        { status: 409 }
      )
    }
  }

  let waveNumber = 1
  let force = false
  let touchWave = false // Par défaut, un envoi ciblé manuel n'affecte jamais le cycle des vagues
  let partnerIds: string[] | null = null

  try {
    const body = await request.json()
    if (body.waveNumber && typeof body.waveNumber === "number") {
      waveNumber = body.waveNumber
    }
    if (body.force === true) {
      force = true
    }
    if (body.touchWave === true) {
      touchWave = true
    }
    if (Array.isArray(body.partnerIds) && body.partnerIds.length > 0) {
      partnerIds = body.partnerIds.filter((p: any) => typeof p === "string")
    }
  } catch {
    // Pas de body json, prend la vague 1 par défaut
  }

  try {
    if (partnerIds && partnerIds.length > 0) {
      const result = await dispatchLeadToSpecificPartners(id, partnerIds, {
        waveNumber,
        touchWave,
      })
      return NextResponse.json(result)
    }

    const result = await dispatchLeadWave(id, waveNumber, force)
    return NextResponse.json(result)
  } catch (err: any) {
    console.error("[relance POST error]:", err)
    return NextResponse.json({ error: err.message || "Échec de l'envoi de la relance" }, { status: 500 })
  }
}
