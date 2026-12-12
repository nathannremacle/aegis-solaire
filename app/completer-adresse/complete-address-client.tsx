"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useSearchParams } from "next/navigation"
import { Check, CheckCircle2, Loader2, ShieldCheck, AlertTriangle } from "lucide-react"
import { BelgianStreetNumberFields } from "@/components/address/belgian-address-fields"
import { getBelgianAddressError } from "@/lib/leads-validation"

interface LeadContextData {
  firstName: string
  postalCode: string
  city: string
  siteAddress: string
  alreadyCompleted: boolean
}

export function CompleteAddressClient() {
  const searchParams = useSearchParams()
  const leadId = (searchParams.get("id") ?? "").trim()
  const token = (searchParams.get("token") ?? "").trim()

  const [loadingContext, setLoadingContext] = useState(true)
  const [contextError, setContextError] = useState<string | null>(null)
  const [leadContext, setLeadContext] = useState<LeadContextData | null>(null)

  const [address, setAddress] = useState("")
  const [city, setCity] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [savedResult, setSavedResult] = useState<{
    siteAddress: string
    city: string | null
    estimatedPowerKwc: number | null
    googleSolarRefined: boolean
  } | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      if (!leadId || !token) {
        if (active) {
          setContextError("Ce lien de mise à jour est incomplet. Utilisez le lien reçu dans votre e-mail Aegis Solaire.")
          setLoadingContext(false)
        }
        return
      }

      try {
        const res = await fetch(
          `/api/leads/complete-address?id=${encodeURIComponent(leadId)}&token=${encodeURIComponent(token)}`
        )
        const json = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(json.error || "Impossible de charger votre dossier.")
        }
        if (active) {
          setLeadContext(json)
          setAddress(json.siteAddress || "")
          setCity(json.city || "")
        }
      } catch (err) {
        if (active) {
          setContextError(err instanceof Error ? err.message : "Lien invalide ou expiré.")
        }
      } finally {
        if (active) {
          setLoadingContext(false)
        }
      }
    }
    load()
    return () => {
      active = false
    }
  }, [leadId, token])

  const addrError = getBelgianAddressError(address, {
    required: true,
    requireHouseNumber: true,
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (addrError) {
      setSubmitError(addrError)
      return
    }
    setSubmitting(true)
    setSubmitError(null)
    try {
      const res = await fetch("/api/leads/complete-address", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId,
          token,
          siteAddress: address.trim(),
          city: city.trim() || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || "Impossible d'enregistrer l'adresse.")
      }
      setSavedResult({
        siteAddress: json.siteAddress || address.trim(),
        city: json.city || city.trim() || null,
        estimatedPowerKwc: typeof json.estimatedPowerKwc === "number" ? json.estimatedPowerKwc : null,
        googleSolarRefined: Boolean(json.googleSolarRefined),
      })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col justify-between">
      <header className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-3 flex items-center justify-between gap-4">
        <Link href="/" className="inline-flex items-center" aria-label="Aegis Solaire - Accueil">
          <div className="relative h-9 w-36 sm:h-12 sm:w-48">
            <Image
              src="/logo.png"
              alt="Aegis Solaire"
              fill
              className="object-contain object-left"
              priority
            />
          </div>
        </Link>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary border border-border px-3 py-1 text-xs font-semibold text-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-accent-solar shrink-0" />
          <span>Tiers de confiance RESCERT</span>
        </span>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="rounded-xl border border-border bg-card p-6 sm:p-8 shadow-sm flex flex-col gap-5">
          {loadingContext ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Chargement sécurisé de votre dossier…</p>
            </div>
          ) : contextError ? (
            <div className="flex flex-col gap-4">
              <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-destructive/10 border border-destructive/25 px-3 py-1 text-xs font-semibold text-destructive">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>Lien indisponible</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Impossible d&apos;ouvrir votre dossier
              </h1>
              <p className="text-sm text-muted-foreground leading-relaxed">{contextError}</p>
              <div className="pt-2">
                <Link
                  href="/devis-panneaux-solaires"
                  className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-4 py-2.5 text-sm font-semibold hover:bg-primary/90"
                >
                  Accéder au simulateur solaire
                </Link>
              </div>
            </div>
          ) : savedResult ? (
            <div className="flex flex-col gap-4">
              <div className="inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary border border-border px-3 py-1 text-xs font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-accent-solar shrink-0" />
                <span>Adresse enregistrée &amp; étude satellite attachée</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Merci{leadContext?.firstName ? ` ${leadContext.firstName}` : ""}, votre toiture est localisée
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
                Les installateurs certifiés <strong className="text-foreground">RESCERT</strong> mis en concurrence sur votre secteur disposent désormais de votre adresse exacte pour chiffrer au plus juste votre installation sans compromis sur la qualité.
              </p>

              <div className="rounded-lg border border-border bg-muted p-4 flex flex-col gap-1.5 text-sm">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Chantier confirmé
                </span>
                <p className="font-semibold text-foreground">
                  {savedResult.siteAddress} ·{" "}
                  <span className="font-mono tabular-nums">{leadContext?.postalCode}</span>{" "}
                  {savedResult.city || leadContext?.city}
                </p>
                {savedResult.googleSolarRefined && savedResult.estimatedPowerKwc ? (
                  <p className="text-xs text-muted-foreground">
                    Étude satellite 3D attachée · Puissance projetée :{" "}
                    <span className="font-mono tabular-nums font-semibold text-foreground">
                      {savedResult.estimatedPowerKwc} kWc
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="pt-2">
                <Link
                  href="/"
                  className="inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold hover:bg-primary/90"
                >
                  Retourner sur Aegis Solaire
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-secondary border border-border px-3 py-1 text-xs font-semibold text-foreground">
                  <ShieldCheck className="h-3.5 w-3.5 text-accent-solar shrink-0" />
                  <span>
                    Dossier{" "}
                    <span className="font-mono tabular-nums">{leadContext?.postalCode}</span>{" "}
                    {leadContext?.city || ""}
                  </span>
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                  Précisez l&apos;adresse de votre toiture (<span className="font-mono tabular-nums">20 s</span>)
                </h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {leadContext?.firstName ? `Bonjour ${leadContext.firstName}, ` : ""}
                  nous mettons les installateurs certifiés <strong className="text-foreground">RESCERT</strong> de votre région en concurrence pour vous obtenir le meilleur prix sans contrepartie sur la qualité. Indiquer votre rue permet de pré-analyser votre toiture par vue satellite avant même le 1er contact.
                </p>
              </div>

              {leadContext?.alreadyCompleted && (
                <div className="rounded-lg border border-border bg-secondary px-4 py-3 text-xs text-foreground">
                  Une adresse est déjà enregistrée sur votre dossier (<strong className="font-semibold">{leadContext.siteAddress}</strong>). Vous pouvez la mettre à jour ci-dessous si besoin.
                </div>
              )}

              <div className="flex flex-col gap-2">
                <label
                  htmlFor="complete-address-street"
                  className="text-sm font-semibold text-foreground"
                >
                  Rue et numéro de l&apos;habitation à équiper
                </label>
                <BelgianStreetNumberFields
                  streetId="complete-address-street"
                  houseId="complete-address-number"
                  value={address}
                  onChange={(val) => {
                    setAddress(val)
                    if (submitError) setSubmitError(null)
                  }}
                  postalCode={leadContext?.postalCode || ""}
                  city={city}
                  onSuggestionSelect={(s) => {
                    if (
                      s.section &&
                      (!city.trim() || city.trim().toLowerCase() === s.city.toLowerCase())
                    ) {
                      setCity(s.section)
                    }
                  }}
                  showError={Boolean(submitError)}
                  required
                  requireHouseNumber
                  inputHeightClass="h-[46px]"
                  editorial
                />
                {submitError && (
                  <p className="text-xs font-medium text-destructive" role="alert">
                    {submitError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="min-h-[46px] w-full sm:w-fit px-6 py-2.5 rounded-md bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Analyse satellite en cours…</span>
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 stroke-[2.5]" />
                    <span>Enregistrer mon adresse pour mes devis RESCERT</span>
                  </>
                )}
              </button>

              <p className="text-xs text-muted-foreground leading-relaxed">
                Service <span className="font-mono tabular-nums font-semibold">100 %</span> gratuit, zéro surcoût sur vos devis et zéro revente à des centres d&apos;appels.
              </p>
            </form>
          )}
        </div>
      </main>

      <footer className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 border-t border-border text-xs text-muted-foreground flex flex-wrap items-center justify-between gap-2">
        <span>La Cellule Technique Aegis Solaire · contact@aegissolaire.com</span>
        <span>Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique</span>
      </footer>
    </div>
  )
}
