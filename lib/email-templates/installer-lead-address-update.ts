import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
  type EmailSpecRow,
} from "@/lib/email-templates/installer-email-layout"
import {
  extractGoogleSolarFromMetadata,
  formatGoogleSolarCompactSpec,
  GOOGLE_SOLAR_ATTRIBUTION,
  isGoogleSolarUsable,
} from "@/lib/google-solar"
import { buildMapLinks, type AddressCoordinatesPrecision } from "@/lib/address-spw"
import { buildPartnerExpressLeadUrls, buildPartnerNotificationUrls } from "@/lib/partner-notification-tokens"
import { createExpressBuyToken } from "@/lib/express-buy-token"

export interface InstallerLeadAddressUpdateParams {
  mode: "unlocked_buyer" | "marketplace_teaser"
  partner: {
    id: string
    companyName: string
    email: string
    credits?: number | null
  }
  lead: {
    id: string
    segment: string
    firstName: string
    lastName?: string | null
    email?: string | null
    phone?: string | null
    company?: string | null
    province?: string | null
    postalCode?: string | null
    city?: string | null
    siteAddress: string
    surfaceArea?: number | null
    estimatedPowerKwc?: number | null
    creditCost?: number | null
    remainingSlots?: number | null
    maxSlots?: number | null
    qualificationMetadata?: Record<string, unknown> | null
  }
}

export interface RenderedInstallerAddressUpdateEmail {
  subject: string
  text: string
  html: string
}

/**
 * Génère l'e-mail de mise à jour envoyé aux installateurs lorsqu'une adresse exacte
 * vient d'être ajoutée sur un dossier publié sans rue (acheteurs déjà débloqués vs prospects marketplace).
 */
export function renderInstallerLeadAddressUpdateEmail(
  params: InstallerLeadAddressUpdateParams
): RenderedInstallerAddressUpdateEmail {
  const baseUrl = getEmailSiteBaseUrl()
  const { mode, partner, lead } = params
  const leadRefCode = lead.id.slice(0, 8).toUpperCase()
  const isB2B = lead.segment === "B2B"
  const locality = [lead.postalCode, lead.city].filter(Boolean).join(" ").trim() || lead.province || "Wallonie"
  const fullName = `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || "Prospect photovoltaïque"
  const maskedLastName = (lead.lastName || "").trim()
  const maskedName = maskedLastName ? `****** ${maskedLastName}` : "******"

  const googleSolar = extractGoogleSolarFromMetadata(lead.qualificationMetadata)
  const hasGoogleSolar = isGoogleSolarUsable(googleSolar)
  const googleSolarCompact = hasGoogleSolar && googleSolar ? formatGoogleSolarCompactSpec(googleSolar) : null

  const powerFormatted =
    lead.estimatedPowerKwc && lead.estimatedPowerKwc > 0
      ? `${lead.estimatedPowerKwc.toLocaleString("fr-BE", {
          minimumFractionDigits: lead.estimatedPowerKwc % 1 === 0 ? 0 : 1,
          maximumFractionDigits: 1,
        })} kWc`
      : "À dimensionner"

  const spwVerif =
    (lead.qualificationMetadata?.verifications as Record<string, unknown> | undefined)
      ?.walloniaAddress as
      | {
          coordinates?: { lat: number; lng: number } | null
          coordinatesPrecision?: AddressCoordinatesPrecision | null
        }
      | undefined

  const mapLinks = buildMapLinks({
    postalCode: lead.postalCode,
    city: lead.city,
    streetAddress: lead.siteAddress,
    coordinates: spwVerif?.coordinates ?? null,
    coordinatesPrecision: spwVerif?.coordinatesPrecision ?? undefined,
  })

  const notifUrls = buildPartnerNotificationUrls(baseUrl, partner.id, partner.email)
  const crmLeadUrl = `${baseUrl}/partenaires/dashboard?lead=${encodeURIComponent(lead.id)}`

  if (mode === "unlocked_buyer") {
    const subject = `[Aegis Solaire] Adresse exacte ajoutée — Dossier #${leadRefCode} (${fullName} · ${locality})`
    const fullAddress = `${lead.siteAddress}, ${locality}`

    const specRows: EmailSpecRow[] = [
      { label: "Prospect", value: lead.company ? `${fullName} (${lead.company})` : fullName },
      { label: "Adresse du chantier", value: fullAddress },
      ...(lead.phone ? [{ label: "Téléphone", value: lead.phone }] : []),
      ...(lead.email ? [{ label: "E-mail", value: lead.email }] : []),
      { label: "Puissance projetée", value: powerFormatted },
      ...(googleSolarCompact ? [{ label: "Analyse toiture 3D", value: googleSolarCompact }] : []),
    ]

    const bodyHtml = `
      <p style="margin: 14px 0 0 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Bonjour, le dossier <strong>#${escapeEmailHtml(leadRefCode)}</strong> (${escapeEmailHtml(fullName)}) que vous avez débloqué vient d&apos;être complété avec son adresse exacte de chantier.
      </p>

      ${renderCalloutBox({
        label: "Nouvelle adresse du chantier confirmée",
        value: fullAddress,
        tone: "success",
      })}

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; border: 1px solid #dce5eb; border-radius: 8px; border-collapse: separate; border-spacing: 0;">
        <tr>
          <td style="padding: 14px 15px;">
            <h2 style="margin: 0 0 8px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
              Fiche chantier actualisée
            </h2>
            ${renderSpecsTable(specRows)}
            <p style="margin: 12px 0 0 0; font-size: 13px; line-height: 1.45; color: #4d6374;">
              Repérage rapide :
              <a href="${escapeEmailHtml(mapLinks.googleMapsUrl)}" target="_blank" style="color: #194767; text-decoration: underline; font-weight: bold;">Google Maps</a> ·
              <a href="${escapeEmailHtml(mapLinks.googleEarthUrl)}" target="_blank" style="color: #194767; text-decoration: underline; font-weight: bold;">Google Earth</a> ·
              <a href="${escapeEmailHtml(mapLinks.walOnMapUrl)}" target="_blank" style="color: #194767; text-decoration: underline; font-weight: bold;">WalOnMap</a>
            </p>
            ${
              googleSolarCompact
                ? `<p style="margin: 8px 0 0 0; font-size: 11px; line-height: 1.4; color: #4d6374;">${escapeEmailHtml(GOOGLE_SOLAR_ATTRIBUTION)}</p>`
                : ""
            }
          </td>
        </tr>
      </table>

      ${renderActionBox({
        kicker: "Dossier mis à jour dans votre CRM",
        title: `Dossier #${leadRefCode} · ${locality}`,
        subtext: "Retrouvez l'adresse et les métriques toiture actualisées.",
        ctaLabel: "Ouvrir la fiche CRM →",
        ctaUrl: crmLeadUrl,
      })}
    `

    const html = renderInstallerEmailShell({
      subject,
      preheader: `Adresse ajoutée sur le dossier #${leadRefCode} : ${fullAddress}`,
      reference: `Dossier #${leadRefCode}`,
      context: `Mise à jour dossier débloqué · ${isB2B ? "B2B" : "B2C"}`,
      contextColor: "#1d5d45",
      headline: fullName,
      subtitle: fullAddress,
      statusPill: { text: "Adresse exacte disponible", tone: "success" },
      bodyHtml,
      footerLinks: [
        { label: "Ouvrir la fiche CRM", href: crmLeadUrl },
        { label: "Assistance technique", href: "mailto:contact@aegissolaire.com" },
      ],
    })

    const text = `AEGIS SOLAIRE — ADRESSE EXACTE AJOUTÉE (DOSSIER #${leadRefCode})

Prospect : ${fullName}${lead.company ? ` (${lead.company})` : ""}
Nouvelle adresse : ${fullAddress}
${lead.phone ? `Téléphone : ${lead.phone}\n` : ""}${lead.email ? `E-mail : ${lead.email}\n` : ""}Puissance projetée : ${powerFormatted}
${googleSolarCompact ? `Analyse toiture 3D : ${googleSolarCompact} (${GOOGLE_SOLAR_ATTRIBUTION})\n` : ""}
Google Maps : ${mapLinks.googleMapsUrl}
Google Earth : ${mapLinks.googleEarthUrl}
WalOnMap : ${mapLinks.walOnMapUrl}

Ouvrir dans votre CRM : ${crmLeadUrl}
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
`.trim()

    return { subject, text, html }
  }

  // Mode marketplace_teaser : pour les installateurs notifiés qui n'ont pas encore débloqué
  const remainingSlots = Math.max(1, Number(lead.remainingSlots ?? 1))
  const maxSlots = Math.max(remainingSlots, Number(lead.maxSlots ?? (isB2B ? 1 : 3)))
  const expressUrls = buildPartnerExpressLeadUrls(baseUrl, partner.id, lead.id)
  const expressToken = createExpressBuyToken({
    leadId: lead.id,
    partnerId: partner.id,
    rescertCompany: partner.companyName,
    rescertEmail: partner.email,
  })
  const directCheckoutUrl = `${baseUrl}/partenaires/express/${encodeURIComponent(lead.id)}?t=${encodeURIComponent(expressToken)}`
  const creditsLabel = lead.creditCost ? `${lead.creditCost} crédits` : "Voir tarif"

  const subject = `[Aegis Solaire] Mise à jour dossier #${leadRefCode} : adresse & étude toiture ajoutées (${locality})`

  const specRows: EmailSpecRow[] = [
    { label: "Prospect", value: maskedName },
    { label: "Localisation", value: `${locality} (rue & n° désormais disponibles après déblocage)` },
    { label: "Puissance projetée", value: powerFormatted },
    ...(googleSolarCompact ? [{ label: "Vérifié Google Solar", value: googleSolarCompact }] : []),
    {
      label: "Disponibilité",
      value: `${remainingSlots} place${remainingSlots > 1 ? "s" : ""} restante${remainingSlots > 1 ? "s" : ""} sur ${maxSlots}`,
    },
  ]

  const bodyHtml = `
    <p style="margin: 14px 0 0 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Bonjour, le dossier <strong>#${escapeEmailHtml(leadRefCode)}</strong> situé sur <strong>${escapeEmailHtml(locality)}</strong> (initialement publié sans rue exacte) vient d&apos;être complété par le prospect : son adresse précise${googleSolarCompact ? " et l'analyse satellite 3D Google Solar" : ""} sont désormais disponibles sur la fiche.
    </p>

    ${renderFiguresBox(
      {
        label: "Puissance projetée",
        value: powerFormatted,
        sublabel: googleSolarCompact ? "Calibrée Google Solar 3D" : locality,
      },
      {
        label: "Places restantes",
        value: `${remainingSlots} / ${maxSlots}`,
        sublabel: `Tarif déblocage · ${creditsLabel}`,
      }
    )}

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; border: 1px solid #dce5eb; border-radius: 8px; border-collapse: separate; border-spacing: 0;">
      <tr>
        <td style="padding: 14px 15px;">
          <h2 style="margin: 0 0 8px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
            Mise à jour technique du dossier
          </h2>
          ${renderSpecsTable(specRows)}
          ${
            googleSolarCompact
              ? `<p style="margin: 8px 0 0 0; font-size: 11px; line-height: 1.4; color: #4d6374;">${escapeEmailHtml(GOOGLE_SOLAR_ATTRIBUTION)}</p>`
              : ""
          }
        </td>
      </tr>
    </table>

    ${renderActionBox({
      kicker: "Adresse exacte prête à débloquer",
      title: `Dossier #${leadRefCode} · ${locality}`,
      subtext: `Solde disponible : ${Number(partner.credits ?? 0)} crédit${Number(partner.credits ?? 0) > 1 ? "s" : ""}`,
      ctaLabel: "Consulter le dossier →",
      ctaUrl: expressUrls.inspectLeadUrl,
      secondaryLabel: "Débloquer à l'unité",
      secondaryUrl: directCheckoutUrl,
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `Dossier #${leadRefCode} (${locality}) complété : adresse exacte${googleSolarCompact ? " + Google Solar 3D" : ""} ajoutée.`,
    reference: `Dossier #${leadRefCode}`,
    context: `Mise à jour dossier · ${isB2B ? "B2B" : "B2C"}`,
    contextColor: "#305a76",
    headline: locality,
    subtitle: `Adresse exacte complétée par le prospect`,
    statusPill: {
      text: googleSolarCompact ? "Adresse + Étude 3D ajoutées" : "Adresse exacte ajoutée",
      tone: "success",
    },
    bodyHtml,
    footerLinks: [
      { label: "Consulter le dossier", href: expressUrls.inspectLeadUrl },
      { label: "Gérer mes alertes", href: notifUrls.manageUrl },
      { label: "Désactiver les alertes", href: notifUrls.muteAllUrl },
    ],
  })

  const text = `AEGIS SOLAIRE — MISE À JOUR DOSSIER #${leadRefCode} (${locality})

Le prospect vient de compléter l'adresse exacte de son habitation (rue et numéro désormais disponibles après déblocage).
• Prospect : ${maskedName}
• Localisation : ${locality}
• Puissance projetée : ${powerFormatted}
${googleSolarCompact ? `• Analyse Google Solar 3D : ${googleSolarCompact} (${GOOGLE_SOLAR_ATTRIBUTION})\n` : ""}• Disponibilité : ${remainingSlots} / ${maxSlots} places restantes (${creditsLabel})

Consulter le dossier : ${expressUrls.inspectLeadUrl}
Débloquer à l'unité : ${directCheckoutUrl}
Gérer mes alertes : ${notifUrls.manageUrl}

Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
`.trim()

  return { subject, text, html }
}
