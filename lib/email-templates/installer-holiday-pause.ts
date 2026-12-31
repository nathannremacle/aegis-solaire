import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "./installer-email-layout"
import { buildPartnerNotificationUrls } from "../partner-notification-tokens"

export interface InstallerHolidayPauseEmailParams {
  partnerId?: string | null
  companyName?: string | null
  credits?: number | null
  baseUrl?: string
  pauseStartLabel?: string
  pauseEndLabel?: string
  resumeDateLabel?: string
}

/**
 * E-mail institutionnel prévenant les installateurs partenaires de la pause
 * temporaire de diffusion de nouveaux dossiers sur la marketplace durant les fêtes.
 */
export function buildInstallerHolidayPauseEmail(
  params: InstallerHolidayPauseEmailParams = {}
): {
  subject: string
  text: string
  html: string
} {
  const baseUrl = (params.baseUrl || getEmailSiteBaseUrl()).replace(/\/$/, "")
  const company = params.companyName?.trim() || "Partenaire Aegis Solaire"
  const rawCredits = Number(params.credits)
  const hasCreditCount = Number.isFinite(rawCredits) && rawCredits >= 0
  const credits = hasCreditCount ? Math.floor(rawCredits) : 0
  const creditsLabel = `${credits} crédit${credits > 1 ? "s" : ""}`

  const pauseStartLabel = params.pauseStartLabel?.trim() || "lundi 21 décembre 2026"
  const pauseEndLabel = params.pauseEndLabel?.trim() || "dimanche 3 janvier 2027"
  const resumeDateLabel = params.resumeDateLabel?.trim() || "lundi 4 janvier 2027"

  const dashboardUrl = `${baseUrl}/partenaires/dashboard`
  const notifUrls = params.partnerId
    ? buildPartnerNotificationUrls(baseUrl, params.partnerId)
    : null

  const subject =
    "Pause des fêtes : aucun nouveau lead diffusé jusqu'au 3 janvier (reprise le 4 janvier)"

  const preheader = `Aucun nouveau dossier ne sera diffusé sur la marketplace du ${pauseStartLabel} au ${pauseEndLabel}. Vos crédits et dossiers acquis restent pleinement accessibles.`

  const creditsSpecValue =
    credits > 0
      ? `${creditsLabel} conservé${credits > 1 ? "s" : ""} — validité illimitée, aucun frais ni abonnement`
      : "Aucun abonnement ni frais de maintien sur votre compte"

  const actionKicker =
    credits > 0
      ? `Solde actuel : ${creditsLabel} (sans date d'expiration)`
      : "Accès permanent à votre espace partenaire"

  const bodyHtml = `
    <p style="margin: 16px 0 0 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Bonjour <strong>${escapeEmailHtml(company)}</strong>,
    </p>

    <p style="margin: 10px 0 0 0; font-size: 15px; line-height: 1.55; color: #142d42;">
      À l&rsquo;approche des fêtes de fin d&rsquo;année, et afin de respecter le rythme des équipes terrain en Belgique, nous mettons temporairement en pause la diffusion de <strong>nouveaux leads</strong> sur la marketplace Aegis Solaire.
    </p>

    ${renderFiguresBox(
      {
        label: "Pause des nouvelles diffusions",
        value: "21 déc. – 3 janv.",
        sublabel: "Du 21/12/2026 au 03/01/2027",
        width: "50%",
      },
      {
        label: "Reprise sur la marketplace",
        value: "Lun. 4 janv. 2027",
        sublabel: "Nouveaux dossiers qualifiés",
        width: "50%",
      }
    )}

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #e6edf1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
            Ce qui reste actif pendant les fêtes
          </h2>
          ${renderSpecsTable([
            {
              label: "Nouveaux leads diffusés",
              value: `Aucun envoi du ${pauseStartLabel} au ${pauseEndLabel}`,
            },
            {
              label: "Votre solde de crédits",
              value: creditsSpecValue,
            },
            {
              label: "Dossiers déjà acquis",
              value: "Coordonnées, fiches et factures accessibles 24\u00A0h/24",
            },
            {
              label: "Dossiers déjà ouverts",
              value: "Consultables normalement depuis votre espace partenaire",
            },
            {
              label: "Support partenaires",
              value: "contact@aegissolaire.com (réponse sous 24 à 48\u00A0h ouvrées hors jours fériés)",
            },
          ])}
        </td>
      </tr>
    </table>

    ${renderCalloutBox({
      tone: "info",
      label: "Pourquoi cette pause protège la qualité de vos chantiers",
      value:
        "Les demandes envoyées entre Noël et le Nouvel An donnent lieu à moins de rappels rapides et de visites techniques utiles. En concentrant la reprise au lundi 4 janvier 2027, chaque nouveau dossier diffusé bénéficiera d'un prospect réellement disponible.",
    })}

    ${renderActionBox({
      kicker: actionKicker,
      title: "Votre espace reste accessible à tout moment",
      subtext:
        "Retrouvez vos dossiers débloqués, vos factures et vos préférences de zone (provinces, puissance, segment).",
      ctaLabel: "Accéder à mon espace →",
      ctaUrl: dashboardUrl,
      secondaryLabel: "Contacter le support",
      secondaryUrl: "mailto:contact@aegissolaire.com",
    })}

    <p style="margin: 18px 0 0 0; font-size: 15px; line-height: 1.55; color: #142d42;">
      Nous vous souhaitons, ainsi qu&rsquo;à toute votre équipe, de très belles fêtes de fin d&rsquo;année et une excellente reprise en janvier.
    </p>
    <p style="margin: 10px 0 0 0; font-size: 14px; line-height: 1.5; color: #142d42;">
      <strong>L&rsquo;équipe Partenaires Aegis Solaire</strong><br />
      <a href="mailto:contact@aegissolaire.com" style="color: #194767; text-decoration: underline;">contact@aegissolaire.com</a>
    </p>
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: "Information réseau · Fêtes 2026",
    context: "Calendrier marketplace · Fin d'année 2026",
    contextColor: "#305a76",
    headline: "Pause des diffusions jusqu'au 3 janvier",
    subtitle:
      "Aucun nouveau dossier photovoltaïque ne sera envoyé sur la marketplace durant les fêtes de fin d'année.",
    statusPill: { text: `Reprise prévue le ${resumeDateLabel}`, tone: "info" },
    bodyHtml,
    logoHref: dashboardUrl,
    footerNote:
      "Information de service destinée aux installateurs partenaires RESCERT d'Aegis Solaire.",
    footerLinks: [
      { label: "Tableau de bord", href: dashboardUrl },
      ...(notifUrls ? [{ label: "Gérer mes alertes", href: notifUrls.manageUrl }] : []),
      { label: "Support partenaires", href: "mailto:contact@aegissolaire.com" },
    ],
  })

  const text = [
    "AEGIS SOLAIRE — CALENDRIER MARKETPLACE (FÊTES DE FIN D'ANNÉE 2026)",
    "",
    `Bonjour ${company},`,
    "",
    "À l'approche des fêtes de fin d'année, et afin de respecter le rythme des équipes terrain en Belgique, nous mettons temporairement en pause la diffusion de nouveaux leads sur la marketplace Aegis Solaire.",
    "",
    `Période de pause : du ${pauseStartLabel} au ${pauseEndLabel}`,
    `Reprise des diffusions : ${resumeDateLabel}`,
    "",
    "CE QUI RESTE ACTIF PENDANT LES FÊTES :",
    `- Nouveaux leads diffusés : aucun envoi du ${pauseStartLabel} au ${pauseEndLabel}`,
    `- Votre solde de crédits : ${creditsSpecValue}`,
    "- Dossiers déjà acquis : coordonnées, fiches et factures accessibles 24 h/24",
    "- Dossiers déjà ouverts : consultables normalement depuis votre espace partenaire",
    "- Support partenaires : contact@aegissolaire.com (réponse sous 24 à 48 h ouvrées hors jours fériés)",
    "",
    "POURQUOI CETTE PAUSE PROTÈGE LA QUALITÉ DE VOS CHANTIERS :",
    "Les demandes envoyées entre Noël et le Nouvel An donnent lieu à moins de rappels rapides et de visites techniques utiles. En concentrant la reprise au lundi 4 janvier 2027, chaque nouveau dossier diffusé bénéficiera d'un prospect réellement disponible.",
    "",
    `Accéder à mon espace partenaire : ${dashboardUrl}`,
    ...(notifUrls ? [`Gérer mes alertes : ${notifUrls.manageUrl}`] : []),
    "",
    "Nous vous souhaitons, ainsi qu'à toute votre équipe, de très belles fêtes de fin d'année et une excellente reprise en janvier.",
    "",
    "L'équipe Partenaires Aegis Solaire",
    "contact@aegissolaire.com",
    "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  ].join("\n")

  return { subject, text, html }
}
