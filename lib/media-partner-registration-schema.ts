import { z } from "zod"

export const CURRENT_MP_TERMS_VERSION = "CGV-MP-2026.12"

export const ACQUISITION_CHANNEL_OPTIONS = [
  "meta_google_ads",
  "seo_editorial",
  "email_optin",
  "b2b_direct_optin",
  "other_compliant",
] as const

export const ACQUISITION_CHANNEL_LABELS: Record<
  (typeof ACQUISITION_CHANNEL_OPTIONS)[number],
  string
> = {
  meta_google_ads: "Publicité payante (Meta Ads / Google Ads / LinkedIn)",
  seo_editorial: "Site éditorial / Comparateur / SEO",
  email_optin: "Newsletter / E-mailing B2B ou B2C opt-in",
  b2b_direct_optin: "Mise en relation B2B directe avec accord écrit préalable",
  other_compliant: "Autre canal conforme RGPD",
}

export const mediaPartnerRegistrationSchema = z.object({
  name: z
    .string()
    .min(2, "Le nom est requis (minimum 2 caractères)")
    .max(255)
    .transform((s) => s.trim()),
  email: z.string().min(1, "L'adresse e-mail est requise").email("Adresse e-mail invalide"),
  companyName: z
    .string()
    .min(2, "Le nom de la structure / société est requis")
    .max(255)
    .transform((s) => s.trim()),
  country: z
    .string()
    .trim()
    .length(2, "Code pays ISO à 2 lettres requis (ex. BE, ES, FR)")
    .transform((s) => s.toUpperCase()),
  vatNumber: z
    .string()
    .trim()
    .min(6, "Le numéro d'entreprise / TVA intracommunautaire est requis")
    .max(40)
    .transform((s) => s.replace(/\s+/g, "").toUpperCase())
    .refine((s) => /^[A-Z0-9.-]{6,25}$/.test(s), {
      message: "Format de numéro TVA / BCE invalide (ex. BE0123456789, ESB12345678)",
    }),
  websiteUrl: z
    .string()
    .max(2048)
    .optional()
    .transform((s) => {
      if (s == null || s === undefined) return undefined
      const t = s.trim()
      return t === "" ? undefined : t
    })
    .refine((s) => s === undefined || /^https?:\/\/.+/i.test(s), {
      message: "URL du site invalide (utilisez https://…)",
    }),
  acquisitionChannel: z.enum(ACQUISITION_CHANNEL_OPTIONS, {
    errorMap: () => ({ message: "Sélectionnez votre canal d'acquisition principal" }),
  }),
  experienceDescription: z
    .string()
    .min(40, "Décrivez votre expérience et votre processus de consentement (40 caractères min.)")
    .max(8000)
    .transform((s) => s.trim()),
  expectedLeadsPerMonth: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined
      if (typeof val === "string") return parseInt(val, 10)
      return val
    },
    z
      .number({
        required_error: "Indiquez un nombre de leads indicatif",
        invalid_type_error: "Indiquez un nombre de leads indicatif",
      })
      .int("Nombre entier requis")
      .min(1, "Minimum 1 lead / mois")
      .max(100_000, "Valeur trop élevée")
  ),
  b2bStatusCertified: z
    .boolean()
    .refine((v) => v === true, {
      message: "Vous devez certifier agir en tant que professionnel B2B enregistré.",
    }),
  rgpdOptinCertified: z
    .boolean()
    .refine((v) => v === true, {
      message: "Vous devez certifier la conformité RGPD et l'opt-in traçable des leads.",
    }),
  termsAccepted: z
    .boolean()
    .refine((v) => v === true, {
      message: "L'acceptation des Conditions Particulières Media Partners (Art. 7 CGV) est obligatoire.",
    }),
})

export type MediaPartnerRegistrationInput = z.infer<typeof mediaPartnerRegistrationSchema>
