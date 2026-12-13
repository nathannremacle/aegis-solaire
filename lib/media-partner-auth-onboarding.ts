import type { SupabaseClient } from "@supabase/supabase-js"
import { getSiteBaseUrl, sendInstallerEmail } from "@/lib/installer-welcome-emails"
import {
  escapeEmailHtml,
  renderActionBox,
  renderCalloutBox,
  renderFiguresBox,
  renderInstallerEmailShell,
  renderSpecsTable,
} from "@/lib/email-templates/installer-email-layout"
import {
  DEFAULT_MP_COMMISSION_B2B,
  DEFAULT_MP_COMMISSION_B2C,
} from "@/lib/media-partner-commission"

async function findAuthUserIdByEmail(
  supabase: SupabaseClient<any, "public", any>,
  email: string
): Promise<string | null> {
  const target = email.trim().toLowerCase()
  let page = 1
  const perPage = 200

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
    if (error) {
      console.error("[media-partner-onboarding] listUsers error:", error)
      return null
    }
    const users = data?.users ?? []
    const match = users.find((u) => u.email?.toLowerCase().trim() === target)
    if (match?.id) return match.id
    if (users.length < perPage) break
    page += 1
  }

  return null
}

/**
 * Crée ou rattache le compte Supabase Auth d'un Media Partner approuvé
 * et met à jour `media_partners.auth_user_id`.
 */
export async function ensureMediaPartnerAuthAccount(
  supabase: SupabaseClient<any, "public", any>,
  params: {
    email: string
    name?: string | null
    companyName?: string | null
    mediaPartnerId?: string | null
  }
): Promise<{ userId: string | null; created: boolean }> {
  const email = params.email.trim().toLowerCase()
  let userId = await findAuthUserIdByEmail(supabase, email)
  let created = false

  if (!userId) {
    const { data: createdUser, error: createError } = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        role: "media_partner",
        name: params.name?.trim() || undefined,
        company_name: params.companyName?.trim() || undefined,
      },
    })

    if (createError) {
      userId = await findAuthUserIdByEmail(supabase, email)
      if (!userId) {
        console.error("[media-partner-onboarding] createUser error:", createError)
        return { userId: null, created: false }
      }
    } else if (createdUser?.user?.id) {
      userId = createdUser.user.id
      created = true
    }
  }

  if (userId) {
    const query = params.mediaPartnerId
      ? supabase.from("media_partners").update({ auth_user_id: userId }).eq("id", params.mediaPartnerId)
      : supabase.from("media_partners").update({ auth_user_id: userId }).eq("email", email).is("auth_user_id", null)

    const { error: linkError } = await query
    if (linkError) {
      console.warn("[media-partner-onboarding] link auth_user_id warning:", linkError)
    }
  }

  return { userId, created }
}

/**
 * Génère un lien direct vers `/media-partners/definir-mot-de-passe?token_hash=...`
 * pour protéger contre la pré-consommation par les scanners antispam.
 */
export async function generateMediaPartnerPasswordSetupUrl(
  supabase: SupabaseClient<any, "public", any>,
  params: {
    email: string
    baseUrl?: string
  }
): Promise<string | null> {
  const email = params.email.trim().toLowerCase()
  const baseUrl = getSiteBaseUrl(params.baseUrl)
  const redirectTo = `${baseUrl}/media-partners/definir-mot-de-passe`

  const { data, error } = await supabase.auth.admin.generateLink({
    type: "recovery",
    email,
    options: { redirectTo },
  })

  if (error) {
    console.error("[media-partner-onboarding] generateLink error:", error)
    return null
  }

  const hashedToken = data?.properties?.hashed_token
  if (hashedToken) {
    const url = new URL(redirectTo)
    url.searchParams.set("token_hash", hashedToken)
    url.searchParams.set("type", "recovery")
    return url.toString()
  }

  return data?.properties?.action_link ?? null
}

export function buildMediaPartnerWelcomeEmail(params: {
  name: string
  companyName: string
  trackingCode: string
  commissionB2B?: number
  commissionB2C?: number
  setupUrl: string
  baseUrl?: string
}): {
  subject: string
  text: string
  html: string
} {
  const baseUrl = getSiteBaseUrl(params.baseUrl)
  const b2b = params.commissionB2B ?? DEFAULT_MP_COMMISSION_B2B
  const b2c = params.commissionB2C ?? DEFAULT_MP_COMMISSION_B2C
  const b2bLink = `${baseUrl}/etude-solaire-entreprise?ref=${encodeURIComponent(params.trackingCode)}`
  const b2cLink = `${baseUrl}/devis-panneaux-solaires?ref=${encodeURIComponent(params.trackingCode)}`
  const subject = `Aegis Solaire — Programme Partenaire Média activé (${params.trackingCode})`

  const text = `Bonjour ${params.name},

Votre candidature au Programme Partenaire Média Aegis Solaire pour ${params.companyName} a été validée.

Code de suivi personnel : ${params.trackingCode}
- Commission B2B validé : ${b2b} € HT / lead
- Commission B2C validé : ${b2c} € HT / lead
- Règlement : mensuel à terme échu par virement SEPA

Liens de campagne prêts à l'emploi (attribution 30 jours) :
- Tunnel B2B Entreprises : ${b2bLink}
- Tunnel B2C Particuliers : ${b2cLink}

Activez votre espace affilié et définissez votre mot de passe :
${params.setupUrl}

Une fois connecté, complétez vos coordonnées de facturation (société, n° TVA intracommunautaire, IBAN) dans votre tableau de bord pour le règlement mensuel.

Cordialement,
La Direction des Partenariats Aegis Solaire
contact@aegissolaire.com

--
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique`.trim()

  const bodyHtml = `
    <p style="margin: 16px 0 0 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Bonjour <strong>${escapeEmailHtml(params.name)}</strong>, votre espace Partenaire Média pour
      <strong>${escapeEmailHtml(params.companyName)}</strong> est actif.
    </p>

    ${renderFiguresBox(
      {
        label: "Commission B2B validé",
        value: `${b2b} € HT`,
        sublabel: "Entreprises en Wallonie",
      },
      {
        label: "Commission B2C validé",
        value: `${b2c} € HT`,
        sublabel: "Particuliers Wallonie & BXL",
      }
    )}

    ${renderActionBox({
      kicker: "Activation sécurisée de votre compte",
      title: `Code affilié : ${params.trackingCode}`,
      subtext: "Définissez votre mot de passe pour accéder au tableau de bord et saisir votre IBAN.",
      ctaLabel: "Définir mon mot de passe",
      ctaUrl: params.setupUrl,
      secondaryLabel: "Page de connexion affilié",
      secondaryUrl: `${baseUrl}/media-partners/login`,
    })}

    <h2 style="margin: 22px 0 10px 0; font-size: 18px; font-weight: bold; line-height: 1.25; color: #142d42;">
      Vos liens de tracking (cookie 30 jours)
    </h2>
    ${renderSpecsTable([
      { label: "Code tracking", value: params.trackingCode },
      { label: "Tunnel B2B Entreprises", value: b2bLink },
      { label: "Tunnel B2C Particuliers", value: b2cLink },
      { label: "Règlement", value: "Mensuel à terme échu (SEPA)" },
    ])}

    ${renderCalloutBox({
      tone: "info",
      label: "Rappel conformité & facturation",
      value: "Complétez votre n° TVA / NIF et votre IBAN dans votre tableau de bord. Les commissions sont comptabilisées après validation technique et publication du lead.",
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `Votre code affilié ${params.trackingCode} est prêt (${b2b} € B2B / ${b2c} € B2C).`,
    reference: `MP · ${params.trackingCode}`,
    context: "Programme Partenaires Média · Activation",
    headline: "Votre compte affilié est prêt",
    subtitle: "Suivez vos leads validés, vos commissions et vos virements SEPA en direct.",
    statusPill: { text: "Partenaire approuvé", tone: "success" },
    bodyHtml,
    footerLinks: [
      { label: "Connexion affilié", href: `${baseUrl}/media-partners/login` },
      { label: "Support Partenariats", href: "mailto:contact@aegissolaire.com" },
    ],
    footerNote: "Cet e-mail vous est adressé suite à la validation de votre dossier Partenaire Média Aegis Solaire.",
  })

  return { subject, text, html }
}

export function buildMediaPartnerPasswordResetEmail(params: {
  companyName?: string | null
  setupUrl: string
  baseUrl?: string
}): {
  subject: string
  text: string
  html: string
} {
  const baseUrl = getSiteBaseUrl(params.baseUrl)
  const company = params.companyName?.trim() || "votre structure"
  const subject = `Aegis Solaire — Définissez votre mot de passe affilié (${company})`

  const text = `Bonjour,

Vous avez demandé un lien d'accès à votre Espace Partenaire Média Aegis Solaire pour ${company}.

Cliquez sur le lien sécurisé ci-dessous pour définir votre mot de passe :
${params.setupUrl}

Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.

Cordialement,
La Direction des Partenariats Aegis Solaire
contact@aegissolaire.com

--
Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique`.trim()

  const bodyHtml = `
    <p style="margin: 16px 0 0 0; font-size: 15px; line-height: 1.5; color: #142d42;">
      Utilisez le lien ci-dessous pour définir ou renouveler le mot de passe de
      <strong>${escapeEmailHtml(company)}</strong> sur le portail Partenaires Média.
    </p>
    ${renderActionBox({
      kicker: "Accès sécurisé affilié",
      title: "Créer ou réinitialiser votre mot de passe",
      subtext: "Lien valable pour une utilisation unique.",
      ctaLabel: "Définir mon mot de passe",
      ctaUrl: params.setupUrl,
    })}
  `

  const html = renderInstallerEmailShell({
    subject,
    preheader: `Lien sécurisé pour définir votre mot de passe affilié (${company}).`,
    reference: "Accès Affilié",
    context: "Programme Partenaires Média",
    headline: "Définissez votre mot de passe",
    subtitle: "Accédez à votre tableau de bord de suivi et de facturation.",
    bodyHtml,
    footerLinks: [
      { label: "Connexion affilié", href: `${baseUrl}/media-partners/login` },
      { label: "Support Partenariats", href: "mailto:contact@aegissolaire.com" },
    ],
  })

  return { subject, text, html }
}

/**
 * Provisionne le compte Auth et envoie l'e-mail de bienvenue au Media Partner.
 */
export async function provisionAndNotifyMediaPartner(
  supabase: SupabaseClient<any, "public", any>,
  params: {
    mediaPartnerId: string
    email: string
    name: string
    companyName: string
    trackingCode: string
    commissionB2B?: number
    commissionB2C?: number
    baseUrl?: string
  }
): Promise<{ authUserId: string | null; emailSent: boolean; emailError?: string }> {
  const { userId } = await ensureMediaPartnerAuthAccount(supabase, {
    email: params.email,
    name: params.name,
    companyName: params.companyName,
    mediaPartnerId: params.mediaPartnerId,
  })

  if (!userId) {
    return {
      authUserId: null,
      emailSent: false,
      emailError: "Impossible de créer le compte Auth Supabase.",
    }
  }

  const setupUrl = await generateMediaPartnerPasswordSetupUrl(supabase, {
    email: params.email,
    baseUrl: params.baseUrl,
  })

  if (!setupUrl) {
    return {
      authUserId: userId,
      emailSent: false,
      emailError: "Impossible de générer le lien de définition de mot de passe.",
    }
  }

  const rendered = buildMediaPartnerWelcomeEmail({
    name: params.name,
    companyName: params.companyName,
    trackingCode: params.trackingCode,
    commissionB2B: params.commissionB2B,
    commissionB2C: params.commissionB2C,
    setupUrl,
    baseUrl: params.baseUrl,
  })

  const sendRes = await sendInstallerEmail({
    to: params.email,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
    tag: "media-partner-welcome",
  })

  return {
    authUserId: userId,
    emailSent: sendRes.success,
    emailError: sendRes.error,
  }
}
