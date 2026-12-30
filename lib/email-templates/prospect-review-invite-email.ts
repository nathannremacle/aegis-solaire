import { buildShortOptoutUrl } from "@/lib/communication-optout"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"

export interface ProspectReviewInviteEmailInput {
  email: string
  phone?: string | null
  leadId?: string | null
  auditRef: string
  postalCode?: string | null
  city?: string | null
  quoteCount?: number
  platformName: string
  reviewUrl: string
  baseUrl?: string
}

export function renderProspectReviewInviteEmail(input: ProspectReviewInviteEmailInput): {
  subject: string
  text: string
  html: string
} {
  const baseUrl = (input.baseUrl || getEmailSiteBaseUrl()).replace(/\/$/, "")
  const platformName = input.platformName.trim() || "Google"
  const quoteLabel =
    (input.quoteCount ?? 1) > 1
      ? `de vos ${input.quoteCount} devis solaires`
      : "de votre devis solaire"
  const locationLabel = [input.postalCode, input.city].filter(Boolean).join(" ")

  const optoutUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: input.email,
    phone: input.phone || null,
    leadId: input.leadId || null,
  })

  const subject = `Votre retour sur l'accompagnement Aegis Solaire${locationLabel ? ` (${locationLabel})` : ""}`
  const preheader = `Aidez d'autres propriétaires en Belgique à éviter les démarcheurs et à comparer des installateurs RESCERT vérifiés.`

  const text = [
    "Bonjour,",
    "",
    `Chez Aegis Solaire, notre rôle était d'être entièrement de votre côté pour votre projet solaire${locationLabel ? ` (${locationLabel})` : ""} — gratuitement, sans surcoût et sans engagement.`,
    "",
    "Ce que nous avons mis en place pour vous :",
    `- Mise en concurrence encadrée : jusqu'à 3 installateurs locaux mis en compétition sur un cahier des charges identique pour tirer les devis vers le bas dès la première offre (en moyenne -18 % constatés en Wallonie, jusqu'à 1 850 € d'écart à équipement équivalent).`,
    "- Zéro compromis sur la qualité : agrément officiel RESCERT Photovoltaïque vérifié, matériel Tier-1, conformité RGIE / Synergrid C10/11, assurance décennale et santé financière BCE contrôlée.",
    "- Tranquillité protégée : zéro centre d'appels, zéro revente à des tiers, respect de votre préférence de contact (écrit d'abord).",
    `- Contre-expertise technique gratuite ${quoteLabel} : contrôle du tarif au kWc, du dimensionnement, du matériel, des garanties et de l'échéancier de paiement — en toute confidentialité.`,
    "",
    `Si cet accompagnement vous a été utile, un court avis public sur ${platformName} (positif ou constructif) aide d'autres propriétaires en Wallonie et à Bruxelles à découvrir qu'il existe une vraie alternative sérieuse aux démarcheurs :`,
    "",
    input.reviewUrl,
    "",
    `Et si un proche prépare un projet solaire (ou a déjà reçu un devis), il peut faire vérifier gratuitement son offre sur ${baseUrl}/verifier-mon-devis.`,
    "",
    "Une question ou une version révisée de votre devis à relire ? Répondez simplement à cet e-mail : la Cellule Technique reste à vos côtés sous 24 h ouvrées.",
    "",
    "Bien cordialement,",
    "La Cellule Technique Aegis Solaire",
    "contact@aegissolaire.com",
    "",
    `Ne plus recevoir de suivi par e-mail : ${optoutUrl}`,
  ].join("\n")

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: `AEGIS · #${input.auditRef}`,
    context: "Votre tiers de confiance solaire · 100 % gratuit",
    headline: "Votre projet a avancé entre de bonnes mains",
    subtitle: `Retour d'expérience${locationLabel ? ` · ${locationLabel}` : ""} · Wallonie & Bruxelles`,
    statusPill: {
      text: "100 % gratuit · Zéro centre d'appels · Zéro engagement",
      tone: "success",
    },
    bodyHtml: `
      <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
        Bonjour,
      </p>
      <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.55; color: #142D42;">
        Tout au long de votre projet solaire${locationLabel ? ` (<span style="font-variant-numeric: tabular-nums;">${escapeEmailHtml(locationLabel)}</span>)` : ""}, notre mission &eacute;tait d&rsquo;&ecirc;tre <strong>enti&egrave;rement de votre c&ocirc;t&eacute;</strong> pour vous faire obtenir le meilleur prix sans aucun compromis technique.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border: 1px solid #DCE5EB; border-radius: 8px; background-color: #F6F8FA; border-collapse: separate; border-spacing: 0;">
        <tr>
          <td style="padding: 12px 15px;">
            <span style="display: block; font-size: 12px; font-weight: bold; color: #305A76; text-transform: uppercase; letter-spacing: 0.02em; margin-bottom: 6px;">Ce que nous avons mis en place pour vous</span>
            ${renderSpecsTable([
              {
                label: "Mise en concurrence",
                value: "Jusqu'à 3 installateurs mis en compétition (jusqu'à 1 850 € d'écart constatés à équipement équivalent)",
              },
              {
                label: "Qualité verrouillée",
                value: "Agrément RESCERT vérifié, matériel Tier-1, conformité RGIE / Synergrid C10/11, assurance décennale & BCE",
              },
              {
                label: "Tranquillité protégée",
                value: "Zéro centre d'appels, zéro revente à des tiers, priorité à l'écrit",
              },
              {
                label: "Audit indépendant",
                value: `Contrôle technique gratuit ${quoteLabel} (prix €/kWc, dimensionnement, échéancier & garanties)`,
              },
            ])}
          </td>
        </tr>
      </table>
      <p style="margin: 16px 0 0 0; font-size: 15px; line-height: 1.55; color: #142D42;">
        Partager votre exp&eacute;rience sur <strong>${escapeEmailHtml(platformName)}</strong> (positive ou constructive) aide d&rsquo;autres propri&eacute;taires en Belgique &agrave; savoir qu&rsquo;il existe une <strong>vraie alternative ind&eacute;pendante</strong> aux d&eacute;marcheurs et aux devis opaques.
      </p>
      ${renderActionBox({
        kicker: `Avis vérifiable · ${platformName}`,
        title: "Partager mon retour d'expérience",
        subtext: "30 secondes · Sans filtre · Utile aux prochains propriétaires",
        ctaLabel: `Donner mon avis sur ${platformName}`,
        ctaUrl: input.reviewUrl,
        secondaryLabel: "Recommander l'audit gratuit à un proche",
        secondaryUrl: `${baseUrl}/verifier-mon-devis`,
      })}
      ${renderCalloutBox({
        label: "Nous restons de votre côté",
        value:
          "Une question ou une version révisée de votre devis à relire ? Répondez simplement à cet e-mail : la Cellule Technique vous répond sous 24 h ouvrées.",
        tone: "info",
      })}
      <p style="margin: 18px 0 0 0; font-size: 14px; line-height: 1.5; color: #142D42;">
        Merci pour votre confiance,<br />
        <strong>La Cellule Technique Aegis Solaire</strong><br />
        <a href="mailto:contact@aegissolaire.com" style="color: #194767; text-decoration: underline;">contact@aegissolaire.com</a>
      </p>
    `,
    footerLinks: [
      { label: "Vérifier un devis gratuitement", href: `${baseUrl}/verifier-mon-devis` },
      { label: "Assistance technique", href: "mailto:contact@aegissolaire.com" },
      { label: "Ne plus recevoir ces messages", href: optoutUrl },
    ],
  })

  return { subject, text, html }
}
