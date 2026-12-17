import { cache } from "react"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { evaluateLeadPublishability } from "@/lib/lead-quality"
import { normalizeOptoutEmail, normalizeOptoutPhone } from "@/lib/communication-optout"

export type ProspectFollowupInteraction = {
  id: string
  type:
    | "watchdog_feedback"
    | "watchdog_sent"
    | "reconfirmed"
    | "reconfirm_sent"
    | "sms_sent"
    | "sms_inbound"
    | "dispute_check"
    | "optout"
  title: string
  subtitle: string
  leadId: string | null
  leadName: string | null
  tone: "positive" | "warning" | "neutral" | "danger"
  at: string
}

export type RecoverableQualifiedLead = {
  id: string
  name: string
  city: string
  segment: string
  status: string
  marketplaceStatus: string
  phoneVerified: boolean
  emailVerified: boolean
  takenSlots: number
  maxSlots: number
  category: "paused_qualified" | "optout_blocked" | "stale_partial" | "verified_lost"
  categoryLabel: string
  detail: string
  activeOptoutChannels: string[]
  isPublishable: boolean
  missingFields: string[]
  createdAt: string
}

export type AdminProspectFollowupsSummary = {
  stats: {
    watchdogSentCount: number
    watchdogFeedbackCount: number
    reconfirmSentCount: number
    reconfirmedCount: number
    smsSentCount: number
    smsInboundCount: number
    disputeChecksSentCount: number
    disputeChecksRepliedCount: number
    activeOptoutsCount: number
  }
  interactions: ProspectFollowupInteraction[]
  recoverableLeads: RecoverableQualifiedLead[]
}

function isTestPurchase(row: { partners?: unknown }): boolean {
  const rel = Array.isArray(row.partners) ? row.partners[0] : row.partners
  const partner = rel as { is_test?: boolean; company_name?: string | null } | null
  return Boolean(
    partner?.is_test === true ||
      (typeof partner?.company_name === "string" &&
        partner.company_name.toLowerCase().includes("test"))
  )
}

function formatLeadName(lead: {
  first_name?: string | null
  last_name?: string | null
  company?: string | null
}): string {
  const full = `${lead.first_name || ""} ${lead.last_name || ""}`.trim()
  return full || lead.company?.trim() || "Prospect"
}

const WATCHDOG_CHOICE_LABELS: Record<string, string> = {
  good_contact: "Propositions sérieuses reçues",
  need_quote_check: "Demande contrôle de devis",
  no_news: "Sans nouvelle des installateurs",
  signed_partner: "Installateur déjà choisi",
  stop_followups: "Arrêt du suivi demandé",
}

const SMS_CONTEXT_LABELS: Record<string, string> = {
  warm_handshake_shared: "Mise en relation (partagé)",
  warm_handshake_exclusive: "Mise en relation (exclusif)",
  partner_first_written_intro: "1er message écrit partenaire",
  DISPUTE_PROSPECT_VERIFICATION: "Contre-vérification litige",
  wave1_urgency_alert: "Alerte urgente installateur",
}

export const getAdminProspectFollowupsSummary = cache(
  async (): Promise<AdminProspectFollowupsSummary> => {
    const supabase = createServiceRoleClient()

    const [leadsRes, optoutsRes, auditRes, disputesRes] = await Promise.all([
      supabase
        .from("leads")
        .select(
          "id, first_name, last_name, email, phone, company, company_vat, ownership_status, province, postal_code, city, site_address, surface_area, surface_type, annual_electricity_bill, email_delivery_status, segment, status, marketplace_status, phone_verified, email_verified, max_slots, stale_closed_at, reconfirm_sent_at, reconfirmed_at, watchdog_j5_sent_at, watchdog_j21_sent_at, admin_notes, qualification_metadata, created_at, lead_purchases(id, partner_id, partners(company_name, is_test))"
        )
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("communication_optouts")
        .select("id, audience, channel, email_normalized, phone_e164, lead_id, pause_until, reason, source, created_at")
        .eq("audience", "prospect")
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("audit_log")
        .select("id, action, entity_type, entity_id, details, created_at")
        .in("action", [
          "PROSPECT_WATCHDOG_SENT",
          "PROSPECT_WATCHDOG_FEEDBACK",
          "TRANSACTIONAL_SMS_SENT",
          "TWILIO_INBOUND_SMS",
          "DISPUTE_PROSPECT_VERIFICATION_SENT",
          "PROSPECT_DISPUTE_VERIFICATION_REPLY",
        ])
        .order("created_at", { ascending: false })
        .limit(80),
      supabase
        .from("lead_disputes")
        .select("id, lead_id, status, prospect_check_status, prospect_check_sent_at, prospect_check_responded_at, prospect_check_verdict")
        .not("prospect_check_status", "is", null)
        .order("prospect_check_sent_at", { ascending: false })
        .limit(50),
    ])

    const leads = (leadsRes.data ?? []) as any[]
    const optoutsRaw = optoutsRes.error ? [] : (optoutsRes.data ?? []) as any[]
    const auditLogs = (auditRes.data ?? []) as any[]
    const disputes = disputesRes.error ? [] : (disputesRes.data ?? []) as any[]

    const nowMs = Date.now()
    const activeOptouts = optoutsRaw.filter(
      (o) => !o.pause_until || new Date(o.pause_until).getTime() > nowMs
    )

    const leadById = new Map<string, any>()
    for (const l of leads) {
      leadById.set(String(l.id), l)
    }

    // Indexer les opt-outs actifs par leadId, email ou téléphone
    const optoutsByLeadId = new Map<string, Set<string>>()
    const optoutsByEmail = new Map<string, Set<string>>()
    const optoutsByPhone = new Map<string, Set<string>>()

    for (const o of activeOptouts) {
      const ch = String(o.channel || "all")
      if (o.lead_id) {
        const s = optoutsByLeadId.get(String(o.lead_id)) ?? new Set<string>()
        s.add(ch)
        optoutsByLeadId.set(String(o.lead_id), s)
      }
      const em = normalizeOptoutEmail(o.email_normalized)
      if (em) {
        const s = optoutsByEmail.get(em) ?? new Set<string>()
        s.add(ch)
        optoutsByEmail.set(em, s)
      }
      const ph = normalizeOptoutPhone(o.phone_e164)
      if (ph) {
        const s = optoutsByPhone.get(ph) ?? new Set<string>()
        s.add(ch)
        optoutsByPhone.set(ph, s)
      }
    }

    // 1. Calcul des KPIs de suivis & SMS
    let watchdogSentCount = 0
    let watchdogFeedbackCount = 0
    let smsSentCount = 0
    let smsInboundCount = 0

    for (const a of auditLogs) {
      if (a.action === "PROSPECT_WATCHDOG_SENT") watchdogSentCount += 1
      else if (a.action === "PROSPECT_WATCHDOG_FEEDBACK") watchdogFeedbackCount += 1
      else if (a.action === "TRANSACTIONAL_SMS_SENT") smsSentCount += 1
      else if (a.action === "TWILIO_INBOUND_SMS") smsInboundCount += 1
    }

    const reconfirmSentLeads = leads.filter((l) => Boolean(l.reconfirm_sent_at))
    const reconfirmedLeads = leads.filter((l) => Boolean(l.reconfirmed_at))

    const disputeChecksSentCount = disputes.length
    const disputeChecksRepliedCount = disputes.filter(
      (d) => Boolean(d.prospect_check_responded_at)
    ).length

    // 2. Construire le fil d'interactions récentes
    const interactions: ProspectFollowupInteraction[] = []

    for (const a of auditLogs) {
      const details = (a.details && typeof a.details === "object" ? a.details : {}) as Record<
        string,
        any
      >
      const leadId =
        typeof details.lead_id === "string"
          ? details.lead_id
          : a.entity_type === "lead" || a.entity_type === "prospect"
            ? String(a.entity_id || "")
            : null
      const matchedLead = leadId ? leadById.get(leadId) : null
      const leadName = matchedLead ? formatLeadName(matchedLead) : null

      if (a.action === "PROSPECT_WATCHDOG_FEEDBACK") {
        const choice = String(details.choice || "")
        const milestone = String(details.milestone || "j5").toUpperCase()
        interactions.push({
          id: `audit-${a.id}`,
          type: "watchdog_feedback",
          title: `Retour Watchdog ${milestone} : ${WATCHDOG_CHOICE_LABELS[choice] || choice}`,
          subtitle: `${leadName || "Prospect"}${matchedLead?.city ? ` · ${matchedLead.city}` : ""}`,
          leadId,
          leadName,
          tone:
            choice === "good_contact" || choice === "signed_partner"
              ? "positive"
              : choice === "no_news" || choice === "stop_followups"
                ? "warning"
                : "neutral",
          at: a.created_at,
        })
      } else if (a.action === "PROSPECT_WATCHDOG_SENT") {
        const milestone = String(details.milestone || "j5").toUpperCase()
        interactions.push({
          id: `audit-${a.id}`,
          type: "watchdog_sent",
          title: `E-mail Watchdog ${milestone} envoyé`,
          subtitle: `${leadName || "Prospect"}${matchedLead?.city ? ` · ${matchedLead.city}` : ""}`,
          leadId,
          leadName,
          tone: "neutral",
          at: a.created_at,
        })
      } else if (a.action === "TRANSACTIONAL_SMS_SENT") {
        const ctx = String(details.context || "")
        interactions.push({
          id: `audit-${a.id}`,
          type: "sms_sent",
          title: `SMS envoyé · ${SMS_CONTEXT_LABELS[ctx] || ctx}`,
          subtitle: `${leadName || details.phone_e164 || "Destinataire"}${matchedLead?.city ? ` · ${matchedLead.city}` : ""}`,
          leadId,
          leadName,
          tone: "neutral",
          at: a.created_at,
        })
      } else if (a.action === "TWILIO_INBOUND_SMS") {
        interactions.push({
          id: `audit-${a.id}`,
          type: "sms_inbound",
          title: `SMS entrant reçu de ${details.from || a.entity_id}`,
          subtitle: String(details.body || "").slice(0, 90),
          leadId,
          leadName,
          tone: "positive",
          at: a.created_at,
        })
      } else if (a.action === "DISPUTE_PROSPECT_VERIFICATION_SENT") {
        interactions.push({
          id: `audit-${a.id}`,
          type: "dispute_check",
          title: "Contre-vérification litige envoyée (SMS + E-mail)",
          subtitle: `${leadName || "Prospect"}${matchedLead?.city ? ` · ${matchedLead.city}` : ""}`,
          leadId,
          leadName,
          tone: "warning",
          at: a.created_at,
        })
      } else if (a.action === "PROSPECT_DISPUTE_VERIFICATION_REPLY") {
        interactions.push({
          id: `audit-${a.id}`,
          type: "dispute_check",
          title: `Réponse prospect litige (${details.verdict || "reçue"})`,
          subtitle: `${leadName || "Prospect"}${matchedLead?.city ? ` · ${matchedLead.city}` : ""}`,
          leadId,
          leadName,
          tone: "positive",
          at: a.created_at,
        })
      }
    }

    for (const l of reconfirmedLeads) {
      interactions.push({
        id: `reconf-${l.id}`,
        type: "reconfirmed",
        title: "Reconfirmation H+72h cliquée (1 clic)",
        subtitle: `${formatLeadName(l)}${l.city ? ` · ${l.city}` : ""}`,
        leadId: String(l.id),
        leadName: formatLeadName(l),
        tone: "positive",
        at: String(l.reconfirmed_at),
      })
    }

    for (const o of activeOptouts) {
      const l = o.lead_id ? leadById.get(String(o.lead_id)) : null
      interactions.push({
        id: `optout-${o.id}`,
        type: "optout",
        title: `Opt-out prospect (${String(o.channel || "all").toUpperCase()})`,
        subtitle: `${l ? formatLeadName(l) : o.email_normalized || o.phone_e164 || "Prospect"} · ${o.source || "lien"}`,
        leadId: o.lead_id ? String(o.lead_id) : null,
        leadName: l ? formatLeadName(l) : null,
        tone: "danger",
        at: String(o.created_at),
      })
    }

    interactions.sort((a, b) => b.at.localeCompare(a.at))

    // 3. Détection des leads qualifiés perdus / en pause / bloqués / récupérables
    const recoverableLeads: RecoverableQualifiedLead[] = []

    for (const lead of leads) {
      const id = String(lead.id)
      const purchases = Array.isArray(lead.lead_purchases) ? lead.lead_purchases : []
      const realPurchases = purchases.filter((p: any) => !isTestPurchase(p))
      const takenSlots = realPurchases.length
      const maxSlots =
        typeof lead.max_slots === "number" && lead.max_slots > 0
          ? lead.max_slots
          : lead.segment === "B2B"
            ? 2
            : 3

      const optoutSet = new Set<string>()
      for (const ch of optoutsByLeadId.get(id) ?? []) optoutSet.add(ch)
      const em = normalizeOptoutEmail(lead.email)
      if (em) for (const ch of optoutsByEmail.get(em) ?? []) optoutSet.add(ch)
      const ph = normalizeOptoutPhone(lead.phone)
      if (ph) for (const ch of optoutsByPhone.get(ph) ?? []) optoutSet.add(ch)
      const activeOptoutChannels = Array.from(optoutSet)

      const quality = evaluateLeadPublishability(lead)
      const adminNotes = String(lead.admin_notes || "")
      const isDuplicateNote = /doublon/i.test(adminNotes)

      let category: RecoverableQualifiedLead["category"] | null = null
      let categoryLabel = ""
      let detail = ""

      if (
        lead.status === "qualified" &&
        lead.marketplace_status !== "available" &&
        lead.marketplace_status !== "sold_out"
      ) {
        category = "paused_qualified"
        categoryLabel = "Qualifié en pause"
        detail =
          adminNotes.split("\n").pop()?.trim() ||
          "Dossier qualifié retiré ou en attente de republication"
      } else if (
        (lead.status === "qualified" || lead.marketplace_status === "available") &&
        activeOptoutChannels.length > 0 &&
        lead.marketplace_status !== "sold_out"
      ) {
        category = "optout_blocked"
        categoryLabel = `Opt-out ${activeOptoutChannels.join("+").toUpperCase()}`
        detail = `Canal bloqué (${activeOptoutChannels.join(", ")}) sur un dossier actif`
      } else if (
        lead.stale_closed_at &&
        lead.status === "qualified" &&
        takenSlots > 0 &&
        takenSlots < maxSlots
      ) {
        category = "stale_partial"
        categoryLabel = `Clôturé J+7 (${takenSlots}/${maxSlots})`
        detail = `Clôture automatique partielle le ${new Date(lead.stale_closed_at).toLocaleDateString("fr-BE")} avec ${maxSlots - takenSlots} place(s) restante(s)`
      } else if (
        (lead.phone_verified || lead.email_verified) &&
        (lead.status === "lost" || lead.marketplace_status === "rejected") &&
        !isDuplicateNote
      ) {
        category = "verified_lost"
        categoryLabel = "Vérifié classé perdu"
        detail =
          adminNotes.split("\n").pop()?.trim() ||
          (takenSlots > 0
            ? `Archivé après ${takenSlots} achat(s) / litige`
            : "Téléphone ou e-mail vérifié mais classé perdu/rejeté")
      }

      if (!category) continue

      recoverableLeads.push({
        id,
        name: formatLeadName(lead),
        city: lead.city || lead.province || "Wallonie",
        segment: lead.segment || "B2C",
        status: String(lead.status || ""),
        marketplaceStatus: String(lead.marketplace_status || ""),
        phoneVerified: Boolean(lead.phone_verified),
        emailVerified: Boolean(lead.email_verified),
        takenSlots,
        maxSlots,
        category,
        categoryLabel,
        detail: detail.slice(0, 160),
        activeOptoutChannels,
        isPublishable: quality.isPublishable,
        missingFields: quality.missingFields,
        createdAt: String(lead.created_at),
      })
    }

    return {
      stats: {
        watchdogSentCount,
        watchdogFeedbackCount,
        reconfirmSentCount: reconfirmSentLeads.length,
        reconfirmedCount: reconfirmedLeads.length,
        smsSentCount,
        smsInboundCount,
        disputeChecksSentCount,
        disputeChecksRepliedCount,
        activeOptoutsCount: activeOptouts.length,
      },
      interactions: interactions.slice(0, 15),
      recoverableLeads: recoverableLeads.slice(0, 20),
    }
  }
)
