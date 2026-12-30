import { buildShortOptoutUrl } from "@/lib/communication-optout"
import {
  escapeEmailHtml,
  getEmailSiteBaseUrl,
  renderActionBox,
  renderInstallerEmailShell,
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
      ? `de vos ${input.quoteCount} devis`
      : "de votre devis"
  const locationLabel = [input.postalCode, input.city].filter(Boolean).join(" ")

  const optoutUrl = buildShortOptoutUrl({
    baseUrl,
    audience: "prospect",
    channel: "email",
    email: input.email,
    phone: input.phone || null,
    leadId: input.leadId || null,
  })

  const subject = `Un petit mot sur votre expérience Aegis Solaire ?`
  const preheader = `Votre retour honnête nous aide à nous améliorer et à nous faire connaître autrement que par la pub.`

  const text = [
    "Bonjour,",
    "",
    `J'espère que la comparaison entre installateurs RESCERT et la relecture ${quoteLabel}${locationLabel ? ` (${locationLabel})` : ""} vous ont aidé à y voir plus clair — tranquillement, sans appels incessants.`,
    "",
    `Comme notre accompagnement reste gratuit pour les particuliers, on dépend surtout du bouche-à-oreille pour exister autrement que par la publicité. Un court avis sur ${platformName} (en 30 secondes) nous aide concrètement pour deux choses :`,
    "- savoir ce qu'on peut encore améliorer dans notre façon de vous accompagner,",
    "- permettre à d'autres propriétaires en Belgique de trouver des retours authentiques avant de se lancer.",
    "",
    input.reviewUrl,
    "",
    "Pas besoin d'en faire des tonnes — même deux lignes franches (positives ou nuancées) nous sont vraiment utiles.",
    "",
    `Et si vous recevez une version révisée à faire relire, vous pouvez la déposer à tout moment sur ${baseUrl}/verifier-mon-devis.`,
    "",
    "Merci d'avance,",
    "L'équipe Aegis Solaire",
    "contact@aegissolaire.com",
    "",
    `Ne plus recevoir de suivi par e-mail : ${optoutUrl}`,
  ].join("\n")

  const html = renderInstallerEmailShell({
    subject,
    preheader,
    reference: `SUIVI · #${input.auditRef}`,
    context: "Aegis Solaire · Wallonie & Bruxelles",
    headline: "Comment ça s'est passé de votre côté ?",
    subtitle: locationLabel ? `Votre projet solaire · ${locationLabel}` : "Votre projet solaire",
    bodyHtml: `
      <p style="margin: 0 0 13px 0; font-size: 15px; line-height: 1.6; color: #142D42;">
        Bonjour,
      </p>
      <p style="margin: 0 0 13px 0; font-size: 15px; line-height: 1.6; color: #142D42;">
        Nous esp&eacute;rons que la mise en concurrence entre installateurs RESCERT et la relecture ${escapeEmailHtml(quoteLabel)} vous ont aid&eacute; &agrave; y voir plus clair &mdash; tranquillement, sans appels incessants.
      </p>
      <p style="margin: 0 0 10px 0; font-size: 15px; line-height: 1.6; color: #142D42;">
        Comme notre accompagnement reste gratuit pour les particuliers, nous comptons beaucoup sur le bouche-&agrave;-oreille pour exister autrement que par la publicit&eacute;. Un court avis sur <strong>${escapeEmailHtml(platformName)}</strong> nous aide concr&egrave;tement pour deux choses :
      </p>
      <ul style="margin: 0 0 14px 0; padding-left: 18px; font-size: 15px; line-height: 1.55; color: #142D42;">
        <li style="margin-bottom: 4px;">savoir ce que nous pouvons encore am&eacute;liorer ;</li>
        <li>permettre &agrave; d&rsquo;autres propri&eacute;taires en Belgique de lire des retours authentiques avant de se lancer.</li>
      </ul>
      <p style="margin: 0 0 4px 0; font-size: 14px; line-height: 1.55; color: #4D6374;">
        Pas besoin d&rsquo;en faire des tonnes &mdash; deux lignes franches (positives ou nuanc&eacute;es) nous sont d&eacute;j&agrave; tr&egrave;s utiles.
      </p>
      ${renderActionBox({
        kicker: `Avis ${platformName} · 30 secondes`,
        title: "Partager mon retour",
        subtext: "Libre, sans engagement et vraiment lu par l'équipe",
        ctaLabel: `Laisser un avis sur ${platformName}`,
        ctaUrl: input.reviewUrl,
      })}
      <p style="margin: 18px 0 0 0; font-size: 14px; line-height: 1.55; color: #4D6374;">
        Et si vous recevez une version r&eacute;vis&eacute;e &agrave; faire relire, vous pouvez la d&eacute;poser &agrave; tout moment sur <a href="${escapeEmailHtml(`${baseUrl}/verifier-mon-devis`)}" style="color: #194767; text-decoration: underline;">aegissolaire.com/verifier-mon-devis</a>.
      </p>
      <p style="margin: 16px 0 0 0; font-size: 14px; line-height: 1.5; color: #142D42;">
        Merci d&rsquo;avance,<br />
        <strong>L&rsquo;&eacute;quipe Aegis Solaire</strong><br />
        <a href="mailto:contact@aegissolaire.com" style="color: #194767; text-decoration: underline;">contact@aegissolaire.com</a>
      </p>
    `,
    footerLinks: [
      { label: "Vérifier un devis gratuitement", href: `${baseUrl}/verifier-mon-devis` },
      { label: "Assistance", href: "mailto:contact@aegissolaire.com" },
      { label: "Ne plus recevoir ces messages", href: optoutUrl },
    ],
  })

  return { subject, text, html }
}
