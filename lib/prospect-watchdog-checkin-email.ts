import crypto from "node:crypto"
import {
  buildShortOptoutUrl,
} from "@/lib/communication-optout"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderCalloutBox,
  renderInstallerEmailShell,
} from "@/lib/email-templates/installer-email-layout"

export type WatchdogChoice =
  | "good_contact"
  | "no_news"
  | "need_quote_check"
  | "signed_partner"
  | "stop_followups"

export type WatchdogMilestone = "j5" | "j21"

interface WatchdogTokenPayload {
  lid: string
  m: WatchdogMilestone
  e?: string
  ph?: string
  exp: number
}

function getWatchdogSecret(): string {
  return (
    process.env.PARTNER_NOTIFY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.RESEND_API_KEY ||
    "aegis-solaire-watchdog-dev-secret-2026"
  )
}

function signToken(encoded: string): string {
  return crypto
    .createHmac("sha256", getWatchdogSecret())
    .update(`watchdog_v1:${encoded}`)
    .digest("hex")
    .slice(0, 16)
}

export function createWatchdogFeedbackToken(params: {
  leadId: string
  milestone: WatchdogMilestone
  email?: string | null
  phone?: string | null
  ttlDays?: number
}): string {
  const payload: WatchdogTokenPayload = {
    lid: String(params.leadId).trim(),
    m: params.milestone,
    ...(params.email ? { e: String(params.email).toLowerCase().trim() } : {}),
    ...(params.phone ? { ph: String(params.phone).trim() } : {}),
    exp: Date.now() + (params.ttlDays ?? 60) * 24 * 60 * 60 * 1000,
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
  const sig = signToken(encoded)
  return `${encoded}.${sig}`
}

export function verifyWatchdogFeedbackToken(token: string | null | undefined): {
  leadId: string
  milestone: WatchdogMilestone
  email: string | null
  phone: string | null
} | null {
  if (!token || typeof token !== "string") return null
  const idx = token.lastIndexOf(".")
  if (idx <= 0) return null
  const encoded = token.slice(0, idx).trim()
  const sig = token.slice(idx + 1).trim().toLowerCase()
  if (!encoded || sig.length !== 16) return null

  const expected = signToken(encoded)
  try {
    const ok = crypto.timingSafeEqual(Buffer.from(expected, "utf8"), Buffer.from(sig, "utf8"))
    if (!ok) return null
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<WatchdogTokenPayload>
    if (!parsed?.lid || (parsed.m !== "j5" && parsed.m !== "j21")) return null
    if (typeof parsed.exp !== "number" || Date.now() > parsed.exp) return null
    return {
      leadId: String(parsed.lid),
      milestone: parsed.m,
      email: parsed.e ? String(parsed.e) : null,
      phone: parsed.ph ? String(parsed.ph) : null,
    }
  } catch {
    return null
  }
}

function buildFeedbackHref(baseUrl: string, token: string, choice: WatchdogChoice): string {
  return `${baseUrl}/api/leads/watchdog-feedback?t=${encodeURIComponent(token)}&choice=${encodeURIComponent(choice)}`
}

function renderFeedbackChoicesHtml(baseUrl: string, token: string): string {
  const choices: Array<{ choice: WatchdogChoice; label: string; bg: string; color: string }> = [
    {
      choice: "good_contact",
      label: "Oui, j'ai bien reçu des propositions sérieuses →",
      bg: "#E8F2ED",
      color: "#1D5D45",
    },
    {
      choice: "need_quote_check",
      label: "J'ai un devis et je souhaite le faire vérifier gratuitement avant acompte →",
      bg: "#FFF5DF",
      color: "#684916",
    },
    {
      choice: "no_news",
      label: "Je n'ai pas encore reçu de réponse satisfaisante →",
      bg: "#F6F8FA",
      color: "#142D42",
    },
    {
      choice: "signed_partner",
      label: "J'ai déjà choisi mon installateur, clôturer mon suivi →",
      bg: "#F6F8FA",
      color: "#142D42",
    },
    {
      choice: "stop_followups",
      label: "Arrêter ces e-mails et SMS de suivi en 1 clic →",
      bg: "#EEF2F4",
      color: "#4D6374",
    },
  ]

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top: 16px; width: 100%; border-collapse: separate; border-spacing: 0 8px;">
    ${choices
      .map(
        (c) => `<tr>
          <td style="padding: 12px 14px; border: 1px solid #DCE5EB; border-radius: 8px; background-color: ${c.bg};">
            <a href="${escapeEmailHtml(buildFeedbackHref(baseUrl, token, c.choice))}" style="display: block; font-size: 14px; font-weight: bold; color: ${c.color}; text-decoration: none;">
              ${escapeEmailHtml(c.label)}
            </a>
          </td>
        </tr>`
      )
      .join("")}
  </table>`
}

export interface WatchdogProspectParams {
  leadId: string
  firstName?: string | null
  email: string
  phone?: string | null
  province?: string | null
  city?: string | null
  segment?: string | null
  siteBaseUrl?: string
}

export function buildProspectWatchdogJ5Email(params: WatchdogProspectParams) {
  const baseUrl = (params.siteBaseUrl ?? getEmailSiteBaseUrl()).replace(/\/$/, "")
  const firstName = params.firstName?.trim() || "Madame, Monsieur"
  const regionLabel = params.city || getProvinceDisplayLabel(params.province || "wallonie")
  const token = createWatchdogFeedbackToken({
    leadId: params.leadId,
    milestone: "j5",
    email: params.email,
    phone: params.phone,
  })
  const optoutUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "all",
    email: params.email,
    phone: params.phone,
    leadId: params.leadId,
  })
  const quoteCheckUrl = `${baseUrl}/verifier-mon-devis`

  const subject = `Suivi de votre dossier solaire (${regionLabel}) — Tout se passe bien ?`
  const html = renderInstallerEmailShell({
    subject,
    preheader: "Aegis Solaire veille sur la qualité de vos devis RESCERT (réponse en 1 clic).",
    reference: `SUIVI-J5-${params.leadId.slice(0, 6).toUpperCase()}`,
    context: "Bouclier Prospect Aegis Solaire",
    headline: "Avez-vous bien reçu vos offres RESCERT ?",
    subtitle: `${regionLabel} · Contrôle qualité en 1 clic`,
    statusPill: { text: "Nous sommes de votre côté", tone: "success" },
    bodyHtml: `
      <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Bonjour <strong>${escapeEmailHtml(firstName)}</strong>,
      </p>
      <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Il y a 5 jours, nous avons mis en concurrence des installateurs certifiés RESCERT sur votre dossier à <strong>${escapeEmailHtml(regionLabel)}</strong> pour vous obtenir le meilleur prix sans contrepartie sur le matériel Tier-1.
      </p>
      <p style="margin: 0 0 10px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Pour que nous puissions intervenir immédiatement si un artisan tarde ou si un devis mérite vérification, indiquez-nous simplement où vous en êtes :
      </p>
      ${renderFeedbackChoicesHtml(baseUrl, token)}
      ${renderActionBox({
        kicker: "Service indépendant 100 % gratuit",
        title: "Contrôle technique avant tout acompte",
        subtext: "Nos auditeurs vérifient votre devis (prix kWc, marque Tier-1, conformité RGIE).",
        ctaLabel: "Faire contrôler un devis →",
        ctaUrl: quoteCheckUrl,
        secondaryLabel: "Arrêter le suivi en 1 clic",
        secondaryUrl: optoutUrl,
      })}
    `,
    footerLinks: [
      { label: "Vérifier mon devis gratuitement", href: quoteCheckUrl },
      { label: "Stopper tout suivi en 1 clic", href: optoutUrl },
      { label: "Contact", href: "mailto:contact@aegissolaire.com" },
    ],
    footerLegalText: "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  })

  const text = `Bonjour ${firstName},\n\nIl y a 5 jours, Aegis Solaire a activé votre mise en concurrence RESCERT à ${regionLabel}.\nOù en êtes-vous ?\n- Vérifier un devis gratuitement avant acompte : ${quoteCheckUrl}\n- Arrêter le suivi en 1 clic : ${optoutUrl}\n\nL'équipe Aegis Solaire — contact@aegissolaire.com`

  return { subject, html, text, optoutUrl }
}

export function buildProspectWatchdogJ21Email(params: WatchdogProspectParams) {
  const baseUrl = (params.siteBaseUrl ?? getEmailSiteBaseUrl()).replace(/\/$/, "")
  const firstName = params.firstName?.trim() || "Madame, Monsieur"
  const regionLabel = params.city || getProvinceDisplayLabel(params.province || "wallonie")
  const token = createWatchdogFeedbackToken({
    leadId: params.leadId,
    milestone: "j21",
    email: params.email,
    phone: params.phone,
  })
  const optoutUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "all",
    email: params.email,
    phone: params.phone,
    leadId: params.leadId,
  })
  const quoteCheckUrl = `${baseUrl}/verifier-mon-devis`

  const subject = `Avant de verser un acompte : faites vérifier votre devis (${regionLabel})`
  const html = renderInstallerEmailShell({
    subject,
    preheader: "Dernier point sur votre projet photovoltaïque — contrôle gratuit avant signature.",
    reference: `SUIVI-J21-${params.leadId.slice(0, 6).toUpperCase()}`,
    context: "Cellule Technique Aegis Solaire",
    headline: "Avant tout acompte : notre bouclier reste actif",
    subtitle: `${regionLabel} · Protection du maître d'ouvrage`,
    statusPill: { text: "Audit indépendant 0 €", tone: "warning" },
    bodyHtml: `
      <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Bonjour <strong>${escapeEmailHtml(firstName)}</strong>,
      </p>
      <p style="margin: 0 0 14px 0; font-size: 15px; line-height: 1.5; color: #142d42;">
        Vous êtes probablement en train de comparer les propositions finales reçues pour votre toiture à <strong>${escapeEmailHtml(regionLabel)}</strong>. Avant de signer ou de verser un acompte, souvenez-vous qu&apos;Aegis Solaire reste votre allié objectif jusqu&apos;à la décision finale.
      </p>
      ${renderCalloutBox({
        label: "Contrôle gratuit avant signature",
        value: "Nous vérifions gratuitement le prix au kWc, l'onduleur proposé et l'absence de clause déséquilibrée — sans engagement.",
        tone: "warning",
      })}
      ${renderFeedbackChoicesHtml(baseUrl, token)}
      ${renderActionBox({
        kicker: "Zéro frais pour vous",
        title: "Faire relire mon devis par Aegis Solaire",
        subtext: "Réponse technique neutre et chiffrée · Désinscription possible en 1 clic.",
        ctaLabel: "Contrôler mon devis gratuitement →",
        ctaUrl: quoteCheckUrl,
        secondaryLabel: "Clôturer et arrêter les messages",
        secondaryUrl: optoutUrl,
      })}
    `,
    footerLinks: [
      { label: "Vérifier mon devis gratuitement", href: quoteCheckUrl },
      { label: "Stopper tout suivi en 1 clic", href: optoutUrl },
      { label: "Contact", href: "mailto:contact@aegissolaire.com" },
    ],
    footerLegalText: "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique",
  })

  const text = `Bonjour ${firstName},\n\nAvant de signer votre devis solaire à ${regionLabel} ou de verser un acompte, vous pouvez faire auditer gratuitement l'offre par Aegis Solaire : ${quoteCheckUrl}\n\nPour clôturer votre suivi et arrêter tout message en 1 clic : ${optoutUrl}\n\nL'équipe Aegis Solaire — contact@aegissolaire.com`

  return { subject, html, text, optoutUrl }
}
