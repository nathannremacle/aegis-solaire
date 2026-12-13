"use client"

import { useState } from "react"
import Link from "next/link"
import { useForm, type DefaultValues } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { AnimatePresence, motion } from "framer-motion"
import {
  ACQUISITION_CHANNEL_LABELS,
  ACQUISITION_CHANNEL_OPTIONS,
  mediaPartnerRegistrationSchema,
  type MediaPartnerRegistrationInput,
} from "@/lib/media-partner-registration-schema"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react"

const MP_STEP_FIELDS: (keyof MediaPartnerRegistrationInput)[][] = [
  ["name", "email", "companyName", "country", "vatNumber", "websiteUrl"],
  [
    "acquisitionChannel",
    "experienceDescription",
    "expectedLeadsPerMonth",
    "b2bStatusCertified",
    "rgpdOptinCertified",
    "termsAccepted",
  ],
]

const MP_STEP_META = [
  { title: "Vous & structure B2B", hint: "Coordonnées légales et identification fiscale (TVA / BCE)." },
  { title: "Acquisition & engagements", hint: "Canaux conformes RGPD, volume et cadre contractuel." },
] as const

const btnSolar =
  "h-12 w-full rounded-xl bg-accent px-5 text-base font-bold text-accent-foreground shadow-xs transition-all hover:bg-accent/90 disabled:opacity-60 disabled:pointer-events-none sm:h-14 sm:w-auto sm:flex-1 sm:shrink sm:min-w-0"

const fieldClass =
  "h-12 rounded-xl border-input bg-card shadow-xs transition-colors focus-visible:border-ring focus-visible:ring-ring"

export function MediaPartnerApplicationForm() {
  const [formOpenedAt] = useState(() => Date.now())
  const [honeypot, setHoneypot] = useState("")
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [step, setStep] = useState(0)

  const form = useForm<MediaPartnerRegistrationInput>({
    resolver: zodResolver(mediaPartnerRegistrationSchema),
    defaultValues: {
      name: "",
      email: "",
      companyName: "",
      country: "BE",
      vatNumber: "",
      websiteUrl: "",
      acquisitionChannel: "meta_google_ads",
      experienceDescription: "",
      expectedLeadsPerMonth: undefined,
      b2bStatusCertified: false,
      rgpdOptinCertified: false,
      termsAccepted: false,
    } as DefaultValues<MediaPartnerRegistrationInput>,
  })

  async function onSubmit(values: MediaPartnerRegistrationInput) {
    setErrorBanner(null)
    setLoading(true)
    try {
      const res = await fetch("/api/media-partners/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          websiteUrl: values.websiteUrl,
          fax_number: honeypot,
          form_opened_at: new Date(formOpenedAt).toISOString(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setErrorBanner(data.error ?? "Envoi impossible. Réessayez.")
        return
      }
      setSuccess(true)
      form.reset()
      setStep(0)
    } catch {
      setErrorBanner("Une erreur est survenue. Veuillez réessayer.")
    } finally {
      setLoading(false)
    }
  }

  const mpTotalSteps = MP_STEP_META.length
  const mpLastStep = step === mpTotalSteps - 1

  async function mpGoNext() {
    const fields = MP_STEP_FIELDS[step]
    const ok = await form.trigger(fields)
    if (ok) setStep((s) => Math.min(s + 1, mpTotalSteps - 1))
  }

  function mpGoPrev() {
    setStep((s) => Math.max(s - 1, 0))
  }

  return (
    <div className="w-full max-w-lg text-left">
      <AnimatePresence mode="wait">
        {success ? (
          <motion.div
            key="ok"
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            className="rounded-2xl border border-slate-200/80 bg-white/95 px-6 py-10 text-center shadow-lg backdrop-blur-xl [padding-left:max(1.25rem,env(safe-area-inset-left))] [padding-right:max(1.25rem,env(safe-area-inset-right))]"
            role="status"
            aria-live="polite"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 400, damping: 18, delay: 0.08 }}
              className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-2 ring-emerald-100"
            >
              <CheckCircle2 className="h-9 w-9 text-emerald-600" strokeWidth={2.25} />
            </motion.div>
            <p className="text-lg font-bold tracking-tight text-foreground sm:text-xl">
              Candidature reçue.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              Notre équipe vérifie vos informations légales et vous répond sous{" "}
              <span className="font-mono tabular-nums">48h</span> ouvrées.
            </p>
          </motion.div>
        ) : (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.35 }}
            className="rounded-2xl border border-slate-200 bg-white/95 p-5 shadow-xl backdrop-blur-xl sm:p-8 [padding-left:max(1.25rem,env(safe-area-inset-left))] [padding-right:max(1.25rem,env(safe-area-inset-right))] [padding-bottom:max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <p className="mb-5 text-sm leading-relaxed text-slate-600">
              Programme réservé aux professionnels B2B enregistrés (TVA / BCE).
            </p>

            {errorBanner && (
              <div
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                role="alert"
              >
                {errorBanner}
              </div>
            )}

            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
                <input
                  type="text"
                  name="fax_number"
                  autoComplete="off"
                  tabIndex={-1}
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  className="pointer-events-none absolute left-[-9999px] h-px w-px opacity-0"
                  aria-hidden
                />

                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 sm:text-sm">
                    <span className="font-semibold text-foreground font-mono tabular-nums">
                      Étape {step + 1} / {mpTotalSteps}
                    </span>
                    <span className="hidden truncate text-right sm:inline">{MP_STEP_META[step].title}</span>
                  </div>
                  <div className="flex gap-2" role="list" aria-label="Progression">
                    {MP_STEP_META.map((_, i) => (
                      <div
                        key={i}
                        role="listitem"
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          i <= step ? "bg-accent" : "bg-slate-200"
                        }`}
                        aria-current={i === step ? "step" : undefined}
                      />
                    ))}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">{MP_STEP_META[step].hint}</p>
                </div>

                <div className="min-h-[14rem] flex flex-col gap-4 sm:min-h-[12rem]">
                  {step === 0 && (
                    <div className="animate-in fade-in-0 flex flex-col gap-4 duration-200">
                      <h3 className="text-sm font-semibold text-foreground sm:hidden">{MP_STEP_META[0].title}</h3>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField
                          control={form.control}
                          name="name"
                          render={({ field }) => (
                            <FormItem className="sm:col-span-2">
                              <FormLabel className="text-slate-700">Nom et prénom</FormLabel>
                              <FormControl>
                                <Input placeholder="Jean Dupont" className={fieldClass} {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="email"
                          render={({ field }) => (
                            <FormItem className="sm:col-span-2">
                              <FormLabel className="text-slate-700">E-mail professionnel</FormLabel>
                              <FormControl>
                                <Input
                                  type="email"
                                  inputMode="email"
                                  autoComplete="email"
                                  placeholder="vous@structure.com"
                                  className={fieldClass}
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="companyName"
                          render={({ field }) => (
                            <FormItem className="sm:col-span-2">
                              <FormLabel className="text-slate-700">Raison sociale</FormLabel>
                              <FormControl>
                                <Input
                                  placeholder="Nom légal de l'entreprise"
                                  className={fieldClass}
                                  {...field}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="country"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-slate-700">Pays (ISO 2)</FormLabel>
                              <FormControl>
                                <Input
                                  maxLength={2}
                                  placeholder="BE"
                                  className={`${fieldClass} font-mono uppercase`}
                                  {...field}
                                  onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="vatNumber"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="text-slate-700">N° TVA / BCE / NIF</FormLabel>
                              <FormControl>
                                <Input
                                  placeholder="BE0123456789"
                                  className={`${fieldClass} font-mono uppercase`}
                                  {...field}
                                  onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="websiteUrl"
                          render={({ field }) => (
                            <FormItem className="sm:col-span-2">
                              <FormLabel className="text-slate-700">Site web (optionnel)</FormLabel>
                              <FormControl>
                                <Input
                                  type="url"
                                  inputMode="url"
                                  placeholder="https://"
                                  className={fieldClass}
                                  {...field}
                                  value={field.value ?? ""}
                                  onChange={(e) => field.onChange(e.target.value)}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  )}

                  {step === 1 && (
                    <div className="animate-in fade-in-0 flex flex-col gap-4 duration-200">
                      <h3 className="text-sm font-semibold text-foreground sm:hidden">{MP_STEP_META[1].title}</h3>

                      <FormField
                        control={form.control}
                        name="acquisitionChannel"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-slate-700">Canal d&apos;acquisition principal</FormLabel>
                            <FormControl>
                              <select
                                name={field.name}
                                className="h-12 w-full rounded-xl border border-input bg-card px-3 text-sm text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                value={field.value}
                                onChange={field.onChange}
                              >
                                {ACQUISITION_CHANNEL_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt}>
                                    {ACQUISITION_CHANNEL_LABELS[opt]}
                                  </option>
                                ))}
                              </select>
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="experienceDescription"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-slate-700">Expérience &amp; preuve de consentement RGPD</FormLabel>
                            <FormControl>
                              <Textarea
                                placeholder="Précisez vos sources de trafic, votre méthode d'obtention de l'opt-in RGPD et vos volumes passés…"
                                className="min-h-[min(24vh,7rem)] max-h-[min(40vh,13rem)] resize-y rounded-xl border-input bg-card text-base shadow-xs focus-visible:border-ring focus-visible:ring-ring sm:min-h-[110px] sm:max-h-none sm:text-sm"
                                {...field}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={form.control}
                        name="expectedLeadsPerMonth"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-slate-700">Volume indicatif (leads qualifiés / mois)</FormLabel>
                            <FormControl>
                              <Input
                                name={field.name}
                                type="number"
                                inputMode="numeric"
                                min={1}
                                step={1}
                                placeholder="ex. 20"
                                className={`${fieldClass} font-mono tabular-nums`}
                                value={field.value === undefined || Number.isNaN(field.value) ? "" : field.value}
                                onChange={(e) => {
                                  const v = e.target.value
                                  field.onChange(v === "" ? undefined : parseInt(v, 10))
                                }}
                              />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />

                      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                        <div className="flex items-center gap-1.5 font-semibold text-foreground">
                          <ShieldCheck className="h-4 w-4 text-accent" />
                          <span>Engagements contractuels obligatoires</span>
                        </div>

                        <FormField
                          control={form.control}
                          name="b2bStatusCertified"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start gap-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={(v) => field.onChange(v === true)}
                                  className="mt-0.5 shrink-0"
                                />
                              </FormControl>
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <FormLabel className="block cursor-pointer select-text text-xs font-normal leading-relaxed text-slate-700">
                                  Je certifie agir exclusivement en B2B avec une entreprise enregistrée et m&apos;engage à émettre des factures conformes (TVA BE ou TVA intracommunautaire VIES active) pour tout règlement.
                                </FormLabel>
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="rgpdOptinCertified"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start gap-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={(v) => field.onChange(v === true)}
                                  className="mt-0.5 shrink-0"
                                />
                              </FormControl>
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <FormLabel className="block cursor-pointer select-text text-xs font-normal leading-relaxed text-slate-700">
                                  Je garantis que 100 % des prospects orientés disposent d&apos;un consentement RGPD préalable et traçable (preuve horodatée fournie sous <span className="font-mono tabular-nums">48h</span> sur demande) et j&apos;interdis tout démarchage froid non consenti ou usurpation de marque.
                                </FormLabel>
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />

                        <FormField
                          control={form.control}
                          name="termsAccepted"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-start gap-3 space-y-0">
                              <FormControl>
                                <Checkbox
                                  checked={field.value}
                                  onCheckedChange={(v) => field.onChange(v === true)}
                                  className="mt-0.5 shrink-0"
                                />
                              </FormControl>
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <FormLabel className="block cursor-pointer select-text text-xs font-normal leading-relaxed text-slate-700">
                                  J&apos;accepte sans réserve les{" "}
                                  <Link
                                    href="/cgv#media-partners-terms"
                                    target="_blank"
                                    className="font-semibold text-primary underline underline-offset-2"
                                  >
                                    Conditions Particulières Media Partners (Art. 7 CGV)
                                  </Link>
                                  {" "} : condition suspensive de Validation Qualité Aegis avant exigibilité, exclusion des doublons (<span className="font-mono tabular-nums">90j</span>), rejets et litiges installateurs, clause de rétention anti-fraude et compétence exclusive des tribunaux de Liège (droit belge).
                                </FormLabel>
                                <FormMessage />
                              </div>
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center">
                  {step > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 w-full rounded-xl border-slate-300 sm:h-14 sm:w-auto sm:min-w-[112px] sm:shrink-0"
                      onClick={mpGoPrev}
                    >
                      Retour
                    </Button>
                  )}
                  {!mpLastStep ? (
                    <Button
                      type="button"
                      className={btnSolar}
                      onClick={mpGoNext}
                    >
                      Continuer
                    </Button>
                  ) : (
                    <Button type="submit" disabled={loading} className={btnSolar}>
                      {loading ? (
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="h-5 w-5 animate-spin" />
                          Envoi en cours…
                        </span>
                      ) : (
                        "Envoyer la candidature"
                      )}
                    </Button>
                  )}
                </div>
              </form>
            </Form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
