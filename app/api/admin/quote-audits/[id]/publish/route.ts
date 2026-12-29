import { revalidateTag, revalidatePath } from "next/cache"
import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { getAdminUser } from "@/lib/admin-auth"
import { B2C_QUOTE_AUDIT_CREDIT_COST, B2C_QUOTE_AUDIT_MAX_SLOTS } from "@/lib/credit-pricing"
import { computeWalloniaQuoteBenchmark } from "@/lib/quote-audit-extractor"
import { triggerPostPublishDispatch } from "@/lib/lead-relance-engine"
import {
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import { Resend } from "resend"

export const dynamic = "force-dynamic"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminUser()
  if (!admin) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id } = await params
  const body = await request.json()
  const kwc = Number(body?.kwc || 6)
  const batteryKwh = Number(body?.batteryKwh || 0)
  const quotedPriceTvac = Number(body?.quotedPriceTvac || 0)
  const city = typeof body?.city === "string" ? body.city.trim() : ""
  const firstName = typeof body?.firstName === "string" ? body.firstName.trim() : "Propriétaire"
  const lastName = typeof body?.lastName === "string" ? body.lastName.trim() : "Vérifié"
  const panelBrand = typeof body?.panelBrand === "string" ? body.panelBrand.trim() : ""
  const inverterBrand = typeof body?.inverterBrand === "string" ? body.inverterBrand.trim() : ""
  const auditSummary = typeof body?.auditSummary === "string" ? body.auditSummary.trim() : ""
  const publishToMarketplace = body?.publishToMarketplace !== false
  const archiveFairPrice = body?.archiveFairPrice === true
  const allowResend = body?.allowResend === true
  const sendEmail = body?.sendEmail !== false

  if (!Number.isFinite(kwc) || kwc <= 0) {
    return NextResponse.json({ error: "Puissance (kWc) invalide." }, { status: 400 })
  }
  if (!Number.isFinite(batteryKwh) || batteryKwh < 0) {
    return NextResponse.json({ error: "Capacité batterie (kWh) invalide." }, { status: 400 })
  }
  if (!Number.isFinite(quotedPriceTvac) || quotedPriceTvac < 0) {
    return NextResponse.json({ error: "Prix devis concurrent invalide." }, { status: 400 })
  }

  const supabase = createServiceRoleClient()
  const { data: audit, error: auditErr } = await supabase
    .from("quote_audits")
    .select("*")
    .eq("id", id)
    .single()

  if (auditErr || !audit) {
    return NextResponse.json({ error: "Audit introuvable." }, { status: 404 })
  }

  // Garde-fou 1 : empêcher tout double traitement / double e-mail accidentel
  if (audit.status !== "pending_audit" && !allowResend) {
    return NextResponse.json(
      {
        error: `Cet audit a déjà été traité (statut : ${audit.status}). Activez explicitement le renvoi si vous devez expédier un nouveau message.`,
      },
      { status: 409 }
    )
  }

  // Garde-fou 2 : empêcher la publication d'une Contre-Offre si un lead existe déjà (lié ou même email/téléphone)
  let existingLead: { id: string; marketplace_status: string; buyers: string[] } | null = null
  if (publishToMarketplace) {
    const leadSelect =
      "id, marketplace_status, created_at, lead_purchases(partners(company_name, is_test))"
    const emailNorm = String(audit.email || "").trim().toLowerCase()
    const phoneNorm = String(audit.phone || "").trim()
    const [byIdRes, byEmailRes, byPhoneRes] = await Promise.all([
      audit.lead_id
        ? supabase.from("leads").select(leadSelect).eq("id", audit.lead_id).limit(1)
        : Promise.resolve({ data: [] as any[] }),
      emailNorm
        ? supabase.from("leads").select(leadSelect).eq("email", emailNorm).order("created_at", { ascending: false }).limit(1)
        : Promise.resolve({ data: [] as any[] }),
      phoneNorm
        ? supabase.from("leads").select(leadSelect).eq("phone", phoneNorm).order("created_at", { ascending: false }).limit(1)
        : Promise.resolve({ data: [] as any[] }),
    ])
    const candidates = [
      ...(byIdRes.data || []),
      ...(byEmailRes.data || []),
      ...(byPhoneRes.data || []),
    ]
    const match = candidates[0] as any
    if (match) {
      const buyers = (Array.isArray(match.lead_purchases) ? match.lead_purchases : [])
        .map((lp: any) => {
          const p = Array.isArray(lp.partners) ? lp.partners[0] : lp.partners
          return p && !p.is_test ? String(p.company_name || "") : ""
        })
        .filter(Boolean)
      existingLead = {
        id: String(match.id),
        marketplace_status: String(match.marketplace_status || ""),
        buyers,
      }
      const buyersLabel =
        existingLead.buyers.length > 0 ? existingLead.buyers.join(", ") : "aucun acheteur"
      return NextResponse.json(
        {
          error: `Publication bloquée : ce prospect correspond déjà au lead #${existingLead.id.slice(0, 8).toUpperCase()} (${existingLead.marketplace_status} · ${buyersLabel}). Utilisez « Envoyer rapport seul » ou « Prix juste · Envoyer & Archiver ».`,
        },
        { status: 409 }
      )
    }
  }

  const bench = computeWalloniaQuoteBenchmark({
    kwc,
    batteryKwh,
    quotedPriceTvac,
    vatRate: audit.segment === "B2B" ? 0.21 : 0.06,
  })

  let leadId: string | null = audit.lead_id || null

  if (publishToMarketplace && !leadId) {
    const targetBudgetLabel =
      bench.benchmarkMaxTvac > 0
        ? `< ${bench.benchmarkMaxTvac.toLocaleString("fr-BE")} € TVAC`
        : "Tarif médian RESCERT Tier-1"

    const { data: createdLead, error: leadErr } = await supabase
      .from("leads")
      .insert({
        segment: audit.segment || "B2C",
        marketplace_status: "available",
        credit_cost: B2C_QUOTE_AUDIT_CREDIT_COST,
        max_slots: B2C_QUOTE_AUDIT_MAX_SLOTS,
        allocation_mode: "quote_audit_2",
        pricing_tier: "premium",
        first_name: firstName,
        last_name: lastName,
        email: audit.email,
        phone: audit.phone,
        province: audit.province || "liege",
        postal_code: audit.postal_code,
        city: city || null,
        surface_type: "toiture",
        surface_area: Math.round(kwc * 5.5),
        estimated_power_kwc: kwc,
        annual_electricity_bill: Math.round(kwc * 320),
        contact_preference: audit.contact_preference || "written_first",
        lead_score: 92,
        status: "HOT_LEAD",
        source: "quote_audit",
        source_form: "manual_admin",
        marketing_consent: true,
        project_details: `Dossier Contre-Offre Prêt-à-Signer (${kwc} kWc${batteryKwh > 0 ? ` + Batterie ${batteryKwh} kWh` : ""}). Devis concurrent audité par la Cellule Technique. Cible compétitive : ${targetBudgetLabel}.`,
        qualification_metadata: {
          lead_intent_type: "quote_audit_ready",
          quote_audit_id: audit.id,
          has_battery: batteryKwh > 0,
          battery_kwh: batteryKwh,
          target_budget_tvac: bench.benchmarkMaxTvac,
          published_at: new Date().toISOString(),
        },
      })
      .select("id")
      .single()

    if (leadErr || !createdLead) {
      return NextResponse.json(
        { error: leadErr?.message || "Erreur création dossier Contre-Offre." },
        { status: 500 }
      )
    }
    leadId = createdLead.id

    // Déclencher Auto-Pilot & Vague 1
    if (leadId) {
      await triggerPostPublishDispatch(leadId).catch(() => { })
    }
  }

  const nextStatus = publishToMarketplace
    ? "published_counter_offer"
    : archiveFairPrice
    ? "archived_fair_price"
    : "report_sent"

  const priceHtva =
    quotedPriceTvac > 0
      ? Number((quotedPriceTvac / (1 + (audit.segment === "B2B" ? 0.21 : 0.06))).toFixed(2))
      : null

  let emailSent = false
  if (sendEmail && process.env.RESEND_API_KEY && audit.email) {
    try {
      const resend = new Resend(process.env.RESEND_API_KEY)
      const subject = `Résultat de votre contrôle devis solaire (${kwc} kWc) — Aegis Solaire`
      const benchRange = `${bench.benchmarkMinTvac.toLocaleString("fr-BE")} € – ${bench.benchmarkMaxTvac.toLocaleString("fr-BE")} € TVAC`
      const overchargeLabel =
        bench.estimatedOverchargeEur > 0
          ? `+${bench.estimatedOverchargeEur.toLocaleString("fr-BE")} € au-dessus du plafond`
          : "Dans la fourchette du marché"
      const text = `Bonjour,\n\nLa Cellule Technique Aegis Solaire a terminé l'analyse indépendante de votre devis (${kwc} kWc${batteryKwh > 0 ? ` + Batterie ${batteryKwh} kWh` : ""}).\n\nFourchette de référence RESCERT Tier-1 Wallonie 2026 : ${benchRange}.\n${bench.estimatedOverchargeEur > 0 ? `Écart constaté par rapport au plafond du marché : +${bench.estimatedOverchargeEur.toLocaleString("fr-BE")} €.` : "Votre devis se situe dans la fourchette compétitive du marché."}\n\n${publishToMarketplace ? "Conformément à votre demande, nous avons activé la mise en concurrence encadrée auprès de 2 installateurs certifiés RESCERT de votre province (cahier des charges Tier-1 strict, zéro divulgation de votre devis actuel)." : "Si vous souhaitez recevoir jusqu'à 2 contre-propositions RESCERT pour comparer, répondez simplement à cet e-mail."}\n\nL'équipe Technique Aegis Solaire\ncontact@aegissolaire.com`
      const html = renderInstallerEmailShell({
        subject,
        preheader: `Analyse indépendante de votre devis (${kwc} kWc) : fourchette de référence ${benchRange}.`,
        reference: `AUDIT · #${audit.id.slice(0, 8).toUpperCase()}`,
        context: "Cellule Technique Aegis Solaire · De votre côté",
        headline: "Résultat de votre contre-expertise devis",
        subtitle: `${kwc} kWc${batteryKwh > 0 ? ` + Batterie ${batteryKwh} kWh` : ""} · ${audit.postal_code}`,
        statusPill: {
          text:
            bench.estimatedOverchargeEur > 0
              ? `Écart détecté : ${overchargeLabel}`
              : "Devis cohérent avec le marché Wallonie 2026",
          tone: bench.estimatedOverchargeEur > 0 ? "warning" : "success",
        },
        bodyHtml: `
          ${renderFiguresBox(
          {
            label: "Référence RESCERT Tier-1 2026",
            value: benchRange,
            sublabel: `${kwc} kWc${batteryKwh > 0 ? ` + ${batteryKwh} kWh` : ""}`,
          },
          {
            label: "Diagnostic tarifaire",
            value: overchargeLabel,
            sublabel: quotedPriceTvac > 0 ? `Offre analysée : ${quotedPriceTvac.toLocaleString("fr-BE")} € TVAC` : "Analyse technique effectuée",
          }
        )}
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding-top: 14px; border-top: 1px solid #E6EDF1;">
                ${renderSpecsTable([
          { label: "Puissance analysée", value: `${kwc} kWc` },
          ...(batteryKwh > 0 ? [{ label: "Stockage batterie", value: `${batteryKwh} kWh` }] : []),
          { label: "Exigence qualité", value: "Panneaux Tier-1, conformité RGIE & Synergrid C10/11" },
          {
            label: "Suite donnée",
            value: publishToMarketplace
              ? "Mise en concurrence activée auprès de 2 installateurs RESCERT max (devis initial confidentiel)"
              : "Conseil neutre transmis par écrit — aucune transmission sans votre accord",
          },
        ])}
              </td>
            </tr>
          </table>
          ${renderCalloutBox({
          label: "Zéro contrepartie sur la qualité · 100 % gratuit",
          value: publishToMarketplace
            ? "Les installateurs RESCERT sollicités savent qu'ils sont mis en concurrence sur un cahier des charges Tier-1 strict sans jamais voir votre document concurrent."
            : "Si vous souhaitez comparer avec 2 offres RESCERT de votre région sans centre d'appels, répondez simplement à cet e-mail.",
          tone: "info",
        })}
        `,
        footerLinks: [
          { label: "Assistance technique", href: "mailto:contact@aegissolaire.com" },
          { label: "Aegis Solaire", href: "https://www.aegissolaire.com" },
        ],
      })

      await resend.emails.send({
        from: process.env.RESEND_FROM_EMAIL || "contact@aegissolaire.com",
        to: audit.email,
        replyTo: "contact@aegissolaire.com",
        subject,
        text,
        html,
      })
      emailSent = true
    } catch {
      // non-blocking
    }
  }

  await supabase
    .from("quote_audits")
    .update({
      lead_id: leadId,
      city: city || audit.city || null,
      extracted_kwc: kwc,
      extracted_battery_kwh: batteryKwh,
      extracted_panel_brand: panelBrand || audit.extracted_panel_brand || null,
      extracted_inverter_brand: inverterBrand || audit.extracted_inverter_brand || null,
      extracted_price_htva: priceHtva ?? audit.extracted_price_htva ?? null,
      extracted_price_tvac: quotedPriceTvac || null,
      benchmark_min_tvac: bench.benchmarkMinTvac,
      benchmark_max_tvac: bench.benchmarkMaxTvac,
      estimated_overcharge_eur: bench.estimatedOverchargeEur,
      audit_summary: auditSummary || audit.audit_summary || null,
      status: nextStatus,
      report_sent_at: emailSent ? new Date().toISOString() : audit.report_sent_at || null,
    })
    .eq("id", id)

  try {
    await supabase.from("audit_log").insert({
      admin_email: admin.email || "admin@aegissolaire.com",
      action: publishToMarketplace
        ? "QUOTE_AUDIT_PUBLISHED_COUNTER_OFFER"
        : archiveFairPrice
        ? "QUOTE_AUDIT_ARCHIVED_FAIR_PRICE"
        : "QUOTE_AUDIT_REPORT_SENT",
      entity_type: "quote_audits",
      entity_id: id,
      details: {
        lead_id: leadId,
        kwc,
        battery_kwh: batteryKwh,
        quoted_price_tvac: quotedPriceTvac || null,
        estimated_overcharge_eur: bench.estimatedOverchargeEur,
        status: nextStatus,
        published_to_marketplace: publishToMarketplace,
        email_sent: emailSent,
        resend_override: allowResend,
      },
      created_at: new Date().toISOString(),
    })
  } catch {
    // non-blocking
  }

  revalidateTag("admin-kpis", "max")
  revalidateTag("admin-badges", "max")
  revalidatePath("/admin", "layout")

  return NextResponse.json({
    success: true,
    leadId,
    status: nextStatus,
    emailSent,
    benchmark: bench,
  })
}
