import { NextRequest, NextResponse } from "next/server"
import { Resend } from "resend"
import { getPartner } from "@/lib/partner-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { safeSendResendEmail } from "@/lib/email-blacklist"
import { safeSendTransactionalSms } from "@/lib/twilio-sms"
import { buildShortOptoutUrl, normalizeOptoutPhone } from "@/lib/communication-optout"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"

const resendApiKey = process.env.RESEND_API_KEY
const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const partner = await getPartner()
  if (!partner) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id } = await params
  if (!id) {
    return NextResponse.json({ error: "Identifiant de dossier requis" }, { status: 400 })
  }

  let body: { proposedSlot?: string; customMessage?: string; sendSms?: boolean } = {}
  try {
    body = await request.json()
  } catch {
    body = {}
  }

  const proposedSlot = String(body.proposedSlot ?? "").trim().slice(0, 140)
  const customMessage = String(body.customMessage ?? "").trim().slice(0, 600)
  const shouldSendSms = body.sendSms !== false

  const admin = createServiceRoleClient()

  // Résolution par purchase.id ou fallback (lead_id + partner_id)
  let { data: purchase } = await admin
    .from("lead_purchases")
    .select(
      "id, partner_id, lead_id, pipeline_status, leads(id, first_name, last_name, email, phone, city, province, postal_code, estimated_power_kwc, contact_preference)"
    )
    .eq("id", id)
    .eq("partner_id", partner.id)
    .maybeSingle()

  if (!purchase) {
    const fallback = await admin
      .from("lead_purchases")
      .select(
        "id, partner_id, lead_id, pipeline_status, leads(id, first_name, last_name, email, phone, city, province, postal_code, estimated_power_kwc, contact_preference)"
      )
      .eq("lead_id", id)
      .eq("partner_id", partner.id)
      .order("purchased_at", { ascending: false })
      .limit(1)
      .maybeSingle()
    purchase = fallback.data
  }

  if (!purchase) {
    return NextResponse.json({ error: "Achat introuvable ou non autorisé" }, { status: 404 })
  }

  const leadRel = Array.isArray((purchase as any).leads)
    ? (purchase as any).leads[0]
    : (purchase as any).leads
  if (!leadRel) {
    return NextResponse.json({ error: "Dossier prospect introuvable" }, { status: 404 })
  }

  const baseUrl = getEmailSiteBaseUrl()
  const cityLabel =
    (leadRel.city || "").trim() ||
    getProvinceDisplayLabel(leadRel.province || "") ||
    "Belgique"
  const rawName = (leadRel.first_name || "").trim() || "Madame, Monsieur"
  const partnerName = partner.company_name || "Votre installateur certifié RESCERT"
  const partnerPhone = partner.phone?.trim() || null
  const partnerEmail = partner.email?.trim() || null
  const leadRef = String(leadRel.id).slice(0, 8).toUpperCase()
  const verifyQuoteUrl = `${baseUrl}/verifier-mon-devis`

  const slotCopy =
    proposedSlot || "Demain ou après-demain selon vos disponibilités (appel rapide de 10 min)"
  const messageCopy =
    customMessage ||
    `Nous avons bien reçu votre dossier solaire à ${cityLabel} via Aegis Solaire et préparons votre simulation technique personnalisée (matériel Tier-1 et conformité RGIE).`

  const stopSmsUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "sms",
    email: leadRel.email,
    phone: leadRel.phone,
    leadId: leadRel.id,
  })
  const stopEmailUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: leadRel.email,
    phone: leadRel.phone,
    leadId: leadRel.id,
  })

  let emailSent = false
  let smsSent = false

  // 1. E-mail co-brandé Aegis Solaire respectant la préférence "Écrit d'abord"
  if (leadRel.email && resendApiKey) {
    const resend = new Resend(resendApiKey)
    const subject = `Message de ${partnerName} (Partenaire RESCERT Aegis Solaire) — Dossier #${leadRef}`
    const kwcText =
      leadRel.estimated_power_kwc && Number(leadRel.estimated_power_kwc) > 0
        ? `${String(leadRel.estimated_power_kwc).replace(".", ",")} kWc`
        : "À confirmer sur site"

    const bodyHtml = `
      <p style="margin: 16px 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
        Bonjour <strong>${escapeEmailHtml(rawName)}</strong>,
      </p>
      <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
        Conformément à votre préférence de contact par écrit via <strong>Aegis Solaire</strong>, votre partenaire certifié RESCERT <strong>${escapeEmailHtml(partnerName)}</strong> vous transmet ce premier message avant tout appel téléphonique.
      </p>

      ${renderCalloutBox({
        label: `Message de ${partnerName}`,
        value: messageCopy,
        tone: "info",
      })}

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 18px; width: 100%; border-collapse: collapse;">
        <tr>
          <td style="padding-top: 14px; border-top: 1px solid #E6EDF1;">
            <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142D42;">
              Coordonnées &amp; créneau proposé
            </h2>
            ${renderSpecsTable([
              { label: "Installateur habilité", value: partnerName },
              { label: "Localité du projet", value: cityLabel },
              { label: "Puissance indicative", value: kwcText },
              { label: "Créneau proposé", value: slotCopy },
              ...(partnerPhone ? [{ label: "Téléphone direct", value: partnerPhone }] : []),
              ...(partnerEmail ? [{ label: "E-mail direct", value: partnerEmail }] : []),
            ])}
          </td>
        </tr>
      </table>

      ${renderActionBox({
        kicker: "Répondre directement ou confirmer le créneau",
        title: partnerPhone ? `Joindre ${partnerName} au ${partnerPhone}` : `Contacter ${partnerName}`,
        subtext:
          "Vous pouvez répondre simplement à cet e-mail pour confirmer ce créneau ou en proposer un autre. Zéro obligation de signature.",
        ctaLabel: partnerEmail ? `Répondre à ${partnerName} →` : "Vérifier un devis gratuitement →",
        ctaUrl: partnerEmail
          ? `mailto:${partnerEmail}?subject=${encodeURIComponent(`Re: Étude solaire ${cityLabel} (#${leadRef})`)}`
          : verifyQuoteUrl,
        secondaryLabel: "Contrôle gratuit Aegis avant acompte",
        secondaryUrl: verifyQuoteUrl,
      })}

      <p style="margin: 14px 0 0 0; font-size: 13px; line-height: 1.5; color: #4D6374;">
        Pour couper les SMS ou clôturer votre dossier en 1 clic :
        <a href="${escapeEmailHtml(stopSmsUrl)}" style="color: #194767; text-decoration: underline;">Gérer mes notifications</a>.
      </p>
    `

    const html = renderInstallerEmailShell({
      subject,
      preheader: `${partnerName} respecte votre consigne de 1er contact écrit pour votre projet solaire à ${cityLabel}.`,
      reference: `Dossier #${leadRef}`,
      context: "1er contact écrit encadré · RESCERT",
      contextColor: "#1D5D45",
      headline: `Prise de contact écrite de ${partnerName}`,
      subtitle: `Partenaire certifié RESCERT · ${cityLabel}`,
      statusPill: { text: "Mise en concurrence active · Sans engagement", tone: "success" },
      bodyHtml,
      logoHref: baseUrl,
      footerLinks: [
        { label: "Contrôler un devis", href: verifyQuoteUrl },
        { label: "Couper les SMS / Clôturer", href: stopSmsUrl },
        { label: "Se désinscrire", href: stopEmailUrl },
      ],
    })

    const text = [
      `Bonjour ${rawName},`,
      "",
      `Conformément à votre préférence de contact par écrit via Aegis Solaire, ${partnerName} vous adresse ce premier message avant tout appel :`,
      "",
      `"${messageCopy}"`,
      "",
      `Créneau proposé : ${slotCopy}`,
      partnerPhone ? `Téléphone direct : ${partnerPhone}` : "",
      partnerEmail ? `E-mail direct : ${partnerEmail}` : "",
      "",
      `Contrôle gratuit de votre devis avant acompte : ${verifyQuoteUrl}`,
      `Couper les SMS ou clôturer votre dossier en 1 clic : ${stopSmsUrl}`,
      "",
      "La Cellule Technique Aegis Solaire · contact@aegissolaire.com",
    ]
      .filter(Boolean)
      .join("\n")

    const sendRes = await safeSendResendEmail(
      resend,
      {
        from: `Aegis Solaire — Cellule Technique <${fromEmail}>`,
        to: leadRel.email,
        replyTo: partnerEmail || "contact@aegissolaire.com",
        subject,
        html,
        text,
      },
      {
        supabase: admin,
        context: "PartnerFirstWrittenIntro",
        unsubscribeUrl: stopEmailUrl,
      }
    )
    emailSent = !sendRes.blocked && !sendRes.error
  }

  // 2. SMS optionnel court sous bannière Aegis
  if (shouldSendSms && leadRel.phone) {
    const telPart = normalizeOptoutPhone(partnerPhone) || partnerPhone || ""
    const smsText = `Aegis Solaire : ${partnerName}${telPart ? ` (${telPart})` : ""} vient de vous envoyer sa proposition de creneau par e-mail (${slotCopy}). Repondez-lui directement quand cela vous convient.`
    const smsRes = await safeSendTransactionalSms({
      toPhone: leadRel.phone,
      body: smsText,
      audience: "prospect",
      email: leadRel.email,
      leadId: leadRel.id,
      context: "partner_first_written_intro",
      supabase: admin,
    })
    smsSent = smsRes.sent
  }

  // 3. Mise à jour pipeline_status -> contacted + first_written_intro_sent_at (tolérant si colonne absente)
  const nowIso = new Date().toISOString()
  const nextStatus =
    !purchase.pipeline_status || purchase.pipeline_status === "to_contact"
      ? "contacted"
      : purchase.pipeline_status

  const { error: updErr } = await admin
    .from("lead_purchases")
    .update({
      pipeline_status: nextStatus,
      first_written_intro_sent_at: nowIso,
      updated_at: nowIso,
    })
    .eq("id", purchase.id)

  if (updErr && (updErr.code === "42703" || updErr.message?.includes("first_written_intro_sent_at"))) {
    await admin
      .from("lead_purchases")
      .update({
        pipeline_status: nextStatus,
        updated_at: nowIso,
      })
      .eq("id", purchase.id)
  }

  try {
    await admin.from("audit_log").insert({
      admin_email: partner.email || "partner@aegissolaire.com",
      action: "PARTNER_FIRST_WRITTEN_INTRO_SENT",
      entity_type: "lead_purchase",
      entity_id: purchase.id,
      details: {
        partner_id: partner.id,
        lead_id: leadRel.id,
        email_sent: emailSent,
        sms_sent: smsSent,
        proposed_slot: slotCopy,
      },
    })
  } catch {
    // Non bloquant
  }

  return NextResponse.json({
    ok: true,
    emailSent,
    smsSent,
    pipelineStatus: nextStatus,
    sentAt: nowIso,
  })
}
