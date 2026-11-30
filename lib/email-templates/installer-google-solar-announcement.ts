import { GOOGLE_SOLAR_ATTRIBUTION } from "@/lib/google-solar"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "./installer-email-layout"

export interface InstallerGoogleSolarAnnouncementParams {
  partnerCompanyName?: string | null
  dashboardUrl?: string | null
  baseUrl?: string | null
  embeddedImages?: {
    heroSrc?: string
    impactSrc?: string
    googleLogoSrc?: string
    googleExampleSrc?: string
    logoSrc?: string
  }
}

export interface RenderedInstallerGoogleSolarAnnouncement {
  subject: string
  previewText: string
  html: string
  text: string
}

/**
 * Bandeau co-brandé officiel Aegis Solaire × Google Solar (PNG @2x compatible Gmail / Outlook / Apple Mail).
 */
function renderGoogleSolarLockupHtml(googleLogoUrl: string): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 14px; width: 100%; border-collapse: collapse;">
  <tr>
    <td style="padding: 11px 14px; background-color: #f6f8fa; border: 1px solid #dce5eb; border-radius: 8px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
        <tr>
          <td align="left" valign="middle">
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="border-collapse: collapse;">
              <tr>
                <td valign="middle" style="padding-right: 10px; border-right: 1px solid #dce5eb;">
                  <img src="${escapeEmailHtml(googleLogoUrl)}" alt="Google" width="66" height="22" style="display: block; width: 66px; height: 22px; border: 0;" />
                </td>
                <td valign="middle" style="padding-left: 10px;">
                  <span style="display: block; font-size: 13.5px; font-weight: bold; color: #142d42; line-height: 1.25;">Solar API · Données 3D</span>
                  <span style="display: block; font-size: 12px; color: #4d6374; line-height: 1.35;">Relevés LiDAR &amp; ensoleillement par face de toiture</span>
                </td>
              </tr>
            </table>
          </td>
          <td align="right" valign="middle" style="text-align: right; white-space: nowrap; padding-left: 10px;">
            <span class="tabular" style="display: inline-block; padding: 4px 10px; border-radius: 999px; background-color: #e8f2ed; border: 1px solid #b7dccb; color: #1d5d45; font-size: 11px; font-weight: bold; line-height: 1.3; font-variant-numeric: tabular-nums;">Vérifié Google Solar</span>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>`
}

function renderThreeColumnHighlightsHtml(): string {
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; background-color: #f0f5f8; border: 1px solid #e2eaf0; border-radius: 8px; border-collapse: separate; border-spacing: 0; overflow: hidden;">
  <tr>
    <td class="figures-td" width="33%" style="width: 33%; padding: 12px 13px; vertical-align: top;">
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Potentiel kWc &amp; marge</span>
      <strong class="figure tabular" style="display: block; margin: 3px 0; font-size: 18px; font-weight: bold; line-height: 1.2; color: #142d42; font-variant-numeric: tabular-nums;">Calibrés 3D</strong>
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Pans favorables réels</span>
    </td>
    <td class="figures-td" width="34%" style="width: 34%; padding: 12px 13px; vertical-align: top; border-left: 1px solid #d8e3eb;">
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Productible AC mesuré</span>
      <strong class="figure tabular" style="display: block; margin: 3px 0; font-size: 18px; font-weight: bold; line-height: 1.2; color: #142d42; font-variant-numeric: tabular-nums;">kWh/kWc/an</strong>
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Azimut &amp; pente réels</span>
    </td>
    <td class="figures-td" width="33%" style="width: 33%; padding: 12px 13px; vertical-align: top; border-left: 1px solid #d8e3eb;">
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Tarif des dossiers</span>
      <strong class="figure tabular" style="display: block; margin: 3px 0; font-size: 18px; font-weight: bold; line-height: 1.2; color: #1d5d45; font-variant-numeric: tabular-nums;">0 &euro; surcoût</strong>
      <span style="display: block; color: #4d6374; font-size: 12px; line-height: 1.35;">Inclus sans hausse de crédits</span>
    </td>
  </tr>
</table>`
}

function renderBenefitItemHtml(num: string, title: string, desc: string, isLast = false): string {
  const borderBottom = isLast
    ? "border-bottom: 0; padding-bottom: 0;"
    : "border-bottom: 1px solid #e6edf1; padding-bottom: 11px;"
  return `<tr>
    <td valign="top" width="34" style="width: 34px; padding-top: 11px; ${borderBottom}">
      <span class="tabular" style="display: inline-block; width: 24px; height: 24px; line-height: 24px; text-align: center; border-radius: 6px; background-color: #f0f5f8; border: 1px solid #d8e3eb; color: #142d42; font-size: 11px; font-weight: bold; font-variant-numeric: tabular-nums;">${escapeEmailHtml(num)}</span>
    </td>
    <td valign="top" style="padding-top: 10px; padding-left: 8px; ${borderBottom}">
      <strong style="display: block; font-size: 14px; line-height: 1.35; color: #142d42;">${escapeEmailHtml(title)}</strong>
      <span style="display: block; margin-top: 2px; font-size: 13.5px; line-height: 1.48; color: #4d6374;">${escapeEmailHtml(desc)}</span>
    </td>
  </tr>`
}

function renderGoogleSolarShowcaseHtml(googleLogoUrl: string, googleExampleUrl: string): string {
  const layerDot = (color: string) =>
    `<span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background-color: ${color}; margin-right: 7px; vertical-align: middle;"></span>`

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
  <tr>
    <td style="padding-top: 16px; border-top: 1px solid #e4edf1;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse; margin-bottom: 8px;">
        <tr>
          <td align="left" valign="middle">
            <h2 style="margin: 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
              Comment Google Solar analyse chaque face de toiture
            </h2>
          </td>
          <td align="right" valign="middle" style="padding-left: 8px; white-space: nowrap;">
            <img src="${escapeEmailHtml(googleLogoUrl)}" alt="Google" width="54" height="18" style="display: inline-block; width: 54px; height: 18px; border: 0; vertical-align: middle;" />
          </td>
        </tr>
      </table>
      <p style="margin: 0 0 12px 0; font-size: 13.5px; line-height: 1.48; color: #4d6374;">
        Voici la représentation officielle utilisée par la plateforme <strong>Google Maps Solar API</strong> : chaque bâtiment est décomposé en 4 couches numériques pour mesurer l&rsquo;ensoleillement exact de chaque versant, ombres portées incluses. Nous n&rsquo;affichons pas ces rendus bruts sur votre marketplace — nous en extrayons uniquement les chiffres vérifiés pour fiabiliser vos chiffrages :
      </p>

      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border: 1px solid #dce5eb; border-radius: 10px; border-collapse: separate; border-spacing: 0; overflow: hidden; background-color: #ffffff;">
        <tr>
          <td class="photo-cell" width="46%" style="width: 46%; background-color: #000000; vertical-align: middle; text-align: center; padding: 10px;">
            <img src="${escapeEmailHtml(googleExampleUrl)}" alt="Illustration officielle Google Solar API : 4 couches de modélisation 3D et ensoleillement par face de toiture" width="248" style="display: block; width: 100%; max-width: 248px; height: auto; margin: 0 auto; border: 0;" />
          </td>
          <td class="spec-cell" width="54%" style="width: 54%; background-color: #f6f8fa; vertical-align: middle; padding: 14px 16px; border-left: 1px solid #dce5eb;">
            <span style="display: block; font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 0.04em; color: #305a76; margin-bottom: 8px;">4 couches 3D analysées (de haut en bas)</span>
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
              <tr>
                <td style="padding: 6px 0; border-bottom: 1px solid #e6edf1;">
                  <strong style="display: block; font-size: 13px; color: #142d42;">${layerDot("#e07a16")}1. Flux solaire sur chaque face</strong>
                  <span style="display: block; font-size: 12px; line-height: 1.4; color: #4d6374;">Irradiation annuelle par pan (kWh/m&sup2;/an) et séparation des versants favorables.</span>
                </td>
              </tr>
              <tr>
                <td style="padding: 6px 0; border-bottom: 1px solid #e6edf1;">
                  <strong style="display: block; font-size: 13px; color: #142d42;">${layerDot("#142d42")}2. Masque exact de toiture</strong>
                  <span style="display: block; font-size: 12px; line-height: 1.4; color: #4d6374;">Isolation du bâtiment ciblé pour calculer la surface utile réelle en m&sup2;.</span>
                </td>
              </tr>
              <tr>
                <td style="padding: 6px 0; border-bottom: 1px solid #e6edf1;">
                  <strong style="display: block; font-size: 13px; color: #142d42;">${layerDot("#4d6374")}3. Modèle 3D d&rsquo;élévation (DSM)</strong>
                  <span style="display: block; font-size: 12px; line-height: 1.4; color: #4d6374;">Pentes au degré près, orientations, obstacles, arbres et ombres voisines.</span>
                </td>
              </tr>
              <tr>
                <td style="padding: 6px 0 0 0;">
                  <strong style="display: block; font-size: 13px; color: #142d42;">${layerDot("#1d5d45")}4. Photographie aérienne HD</strong>
                  <span style="display: block; font-size: 12px; line-height: 1.4; color: #4d6374;">Détection automatique d&rsquo;éventuels panneaux déjà posés sur le toit.</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
      <p style="margin: 6px 0 0 0; font-size: 11px; line-height: 1.4; color: #4d6374; text-align: right;">
        Illustration officielle Google Maps Platform · ${escapeEmailHtml(GOOGLE_SOLAR_ATTRIBUTION)}
      </p>
    </td>
  </tr>
</table>`
}

export function renderInstallerGoogleSolarAnnouncementEmail(
  params: InstallerGoogleSolarAnnouncementParams = {}
): RenderedInstallerGoogleSolarAnnouncement {
  const baseUrl = (params.baseUrl || getEmailSiteBaseUrl()).replace(/\/$/, "")
  const dashboardUrl = params.dashboardUrl || `${baseUrl}/partenaires/dashboard`
  const heroImageUrl =
    params.embeddedImages?.heroSrc ||
    `${baseUrl}/emails/google-solar-announcement/hero-google-solar-precision.jpg`
  const impactImageUrl =
    params.embeddedImages?.impactSrc ||
    `${baseUrl}/emails/google-solar-announcement/visual-before-after-sizing.jpg`
  const googleLogoUrl =
    params.embeddedImages?.googleLogoSrc ||
    `${baseUrl}/emails/google-solar-announcement/google-logo.png`
  const googleExampleUrl =
    params.embeddedImages?.googleExampleSrc ||
    `${baseUrl}/emails/google-solar-announcement/google-solar-official-example.jpg`

  const subject =
    "Nouveauté Aegis Solaire × Google Solar : kWc, marges et ROI affinés sur vos dossiers"
  const previewText =
    "Les données 3D Google Solar affinent désormais nos calculs de dimensionnement, productible AC et rentabilité — sans surcoût de crédits."

  const greetingLine = params.partnerCompanyName
    ? `Bonjour l'équipe ${params.partnerCompanyName},`
    : "Bonjour,"

  const bodyHtml = `
    ${renderGoogleSolarLockupHtml(googleLogoUrl)}

    <!-- Image Hero IA -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 14px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="border-radius: 10px; overflow: hidden; border: 1px solid #dce5eb; background-color: #f0f5f8;">
          <img src="${escapeEmailHtml(heroImageUrl)}" alt="Modélisation architecturale de précision Google Solar appliquée aux toitures en Wallonie" width="584" style="display: block; width: 100%; height: auto; border: 0; border-radius: 9px;" />
        </td>
      </tr>
    </table>

    <p style="margin: 16px 0 0 0; font-size: 15px; line-height: 1.55; color: #142d42;">
      ${escapeEmailHtml(greetingLine)}
    </p>
    <p style="margin: 10px 0 0 0; font-size: 15px; line-height: 1.55; color: #142d42;">
      Lorsqu&rsquo;un particulier ou une PME d&eacute;crit sa toiture, les m&sup2; estim&eacute;s &agrave; l&rsquo;&oelig;il nu manquent souvent de pr&eacute;cision. Plut&ocirc;t que d&rsquo;encombrer la marketplace de rendus approximatifs, nous avons choisi l&rsquo;approche ing&eacute;nierie pure : <strong>int&eacute;grer directement les relev&eacute;s num&eacute;riques Google Solar dans notre moteur de calcul financier et technique</strong>.
    </p>

    ${renderThreeColumnHighlightsHtml()}

    <!-- Ce que cela change concrètement -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #e4edf1;">
          <h2 style="margin: 0 0 4px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
            Ce que cela change concr&egrave;tement pour vous
          </h2>
          <p style="margin: 0 0 6px 0; font-size: 13.5px; line-height: 1.45; color: #4d6374;">
            Des dossiers plus fiables avant m&ecirc;me de d&eacute;penser 1 cr&eacute;dit :
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width: 100%; border-collapse: collapse;">
            ${renderBenefitItemHtml(
              "01",
              "Puissance kWc, devis HT et marge nette réalistes dès l'inspection",
              "Si un prospect annonce 80 m² alors que seuls 44 m² sont favorablement exposés au soleil, le moteur plafonne automatiquement la puissance 480 Wc sur le potentiel exploitable réel. Vous évaluez votre marge chantier sans mauvaise surprise."
            )}
            ${renderBenefitItemHtml(
              "02",
              "Productible AC et ROI client alignés avec votre propre étude technique",
              "Fini les ratios génériques figés : l'exposition mesurée (ex. Sud-Ouest · 32°), l'inclinaison réelle des pans et le productible AC en kWh/kWc/an alimentent les chiffres affichés sur la fiche dossier."
            )}
            ${renderBenefitItemHtml(
              "03",
              "Alerte immédiate si la toiture possède déjà des panneaux",
              "Lorsqu'une installation photovoltaïque existante est détectée sur le bâtiment, l'information apparaît directement dans Spécifications du Dossier (projet d'extension ou de remplacement) pour éviter tout déplacement inutile."
            )}
            ${renderBenefitItemHtml(
              "04",
              "Repère clair « Vérifié Google Solar » en un coup d'œil",
              "Chaque projet éligible affiche désormais le badge Vérifié Google Solar sur les cartes marketplace, dans la vue tableau et directement dans Spécifications du Dossier (surface mesurée, exposition & pente, productible).",
              true
            )}
          </table>
        </td>
      </tr>
    </table>

    <!-- Exemple officiel Google Solar (4 couches 3D + ensoleillement par face) -->
    ${renderGoogleSolarShowcaseHtml(googleLogoUrl, googleExampleUrl)}

    <!-- Visuel IA comparatif + Cas concret -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 20px; width: 100%; border-collapse: collapse;">
      <tr>
        <td style="padding-top: 16px; border-top: 1px solid #e4edf1;">
          <h2 style="margin: 0 0 10px 0; font-size: 18px; line-height: 1.25; font-weight: bold; color: #142d42;">
            Exemple concret sur un dossier en Wallonie
          </h2>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom: 12px; width: 100%; border-collapse: collapse;">
            <tr>
              <td style="border-radius: 9px; overflow: hidden; border: 1px solid #dce5eb; background-color: #f6f8fa;">
                <img src="${escapeEmailHtml(impactImageUrl)}" alt="Comparaison entre estimation déclarative approximative et dimensionnement de précision Google Solar" width="584" style="display: block; width: 100%; height: auto; border: 0; border-radius: 8px;" />
              </td>
            </tr>
          </table>
          ${renderSpecsTable([
            {
              label: "Surface déclarée par le prospect",
              value: "65 m² estimés à l'œil nu",
            },
            {
              label: "Surface vérifiée Google Solar",
              value: "48 m² favorables mesurés (64 m² totaux)",
            },
            {
              label: "Exposition & pente mesurées",
              value: "Sud-Ouest · 32° d'inclinaison",
            },
            {
              label: "Productible AC retenu",
              value: "~945 kWh/kWc/an (au lieu d'une moyenne générique)",
            },
            {
              label: "Résultat sur votre fiche",
              value: "Puissance, devis HT, marge nette et ROI recalibrés au panneau près",
            },
          ])}
        </td>
      </tr>
    </table>

    ${renderCalloutBox({
      tone: "info",
      label: "Transparence technique & tarification inchangée",
      value:
        "Toutes ces vérifications et affinages chiffrés sont activés sans aucun surcoût sur le prix en crédits des dossiers. Votre visite technique reste bien entendu indispensable pour le calepinage final, l'état de charpente et l'accès tableau.",
    })}

    ${renderActionBox({
      kicker: "Disponible dès aujourd'hui sur la marketplace",
      title: "Dossiers certifiés & recalibrés",
      subtext: "Repérez le badge « Vérifié Google Solar » directement sur vos prochaines opportunités.",
      ctaLabel: "Voir les dossiers disponibles →",
      ctaUrl: dashboardUrl,
    })}

    <p style="margin: 18px 0 0 0; font-size: 14px; line-height: 1.55; color: #142d42;">
      Excellents chantiers à toute votre équipe,<br />
      <strong>L&rsquo;équipe Aegis Solaire</strong> — Direction des Partenariats
    </p>
  `

  let html = renderInstallerEmailShell({
    subject,
    preheader: previewText,
    reference: "Mise à jour plateforme · Google Solar",
    context: "Nouveauté espace partenaires",
    contextColor: "#1d5d45",
    headline: "Vos chiffrages affinés par Google Solar",
    subtitle: "Des dossiers mieux calibrés en kWc, marge nette et productible AC — au même tarif.",
    statusPill: {
      text: "Déployé · Vérifié Google Solar",
      tone: "success",
    },
    bodyHtml,
    logoHref: `${baseUrl}/partenaires/dashboard`,
    footerLinks: [
      { label: "Accéder au tableau de bord", href: dashboardUrl },
      { label: "Assistance partenaires", href: "mailto:contact@aegissolaire.com" },
    ],
    footerNote: `Données solaires intégrées pour l'affinage technique — ${GOOGLE_SOLAR_ATTRIBUTION}`,
  })

  if (params.embeddedImages?.logoSrc) {
    const defaultLogoUrl = `${getEmailSiteBaseUrl()}/logo.png`
    html = html.split(defaultLogoUrl).join(params.embeddedImages.logoSrc)
  }

  const text = `AEGIS SOLAIRE × GOOGLE SOLAR API — NOUVEAUTÉ PARTENAIRES

${greetingLine}

Nous avons intégré les données 3D Google Solar directement dans notre moteur de calcul financier et technique (sans encombrer la marketplace de rendus visuels approximatifs).

CE QUE ÇA CHANGE CONCRÈTEMENT POUR VOUS :
01. Puissance kWc, devis HT et marge nette réalistes dès l'inspection : les pans favorables mesurés plafonnent automatiquement les estimations déclaratives surestimées.
02. Productible AC et ROI client cohérents : l'exposition réelle, l'inclinaison et le rendement kWh/kWc/an alimentent la fiche dossier.
03. Détection des toitures déjà équipées : alerte immédiate dans « Spécifications du Dossier » si des panneaux sont déjà présents sur la toiture.
04. Badge « Vérifié Google Solar » visible sur les cartes marketplace, la vue tableau et dans « Spécifications du Dossier ».

COMMENT GOOGLE SOLAR ANALYSE CHAQUE FACE DE TOITURE (4 COUCHES 3D) :
1. Flux solaire sur chaque face (kWh/m²/an, pans favorables vs pans ombragés).
2. Masque exact de toiture (surface utile isolée du bâtiment).
3. Modèle 3D d'élévation DSM (pentes, azimuts, arbres et bâtiments voisins).
4. Photographie aérienne HD (détection de panneaux déjà installés).

TARIFICATION INCHANGÉE : 0 € de surcoût en crédits.

Consulter les dossiers disponibles : ${dashboardUrl}

Excellents chantiers,
L'équipe Aegis Solaire — Direction des Partenariats
contact@aegissolaire.com

${GOOGLE_SOLAR_ATTRIBUTION}`

  return {
    subject,
    previewText,
    html,
    text,
  }
}
