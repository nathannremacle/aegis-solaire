"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  ShieldCheck,
  Upload,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Lock,
  ArrowRight,
  FileText,
  X,
  Scale,
  Wrench,
  FileCheck2,
  Clock,
} from "lucide-react"

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`
}

const AUDIT_CHECKS = [
  {
    icon: Scale,
    title: "Tarif au kWc & batterie comparé",
    description:
      "Chaque poste est confronté aux repères réels Wallonie & Bruxelles 2026 (hors remise commerciale gonflée).",
  },
  {
    icon: Wrench,
    title: "Cohérence technique du matériel",
    description:
      "Ratio DC/AC de l'onduleur, panneaux Tier-1, batterie LFP, pose de la borne et compatibilité réseau (ORES / RESA / AIEG).",
  },
  {
    icon: FileCheck2,
    title: "Acompte, RGIE & garanties",
    description:
      "Échéancier de paiement, contrôle RGIE / Synergrid C10/11, agrément RESCERT et cohérence avec les CGV.",
  },
] as const

export function VerifyQuoteClient() {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [segment, setSegment] = useState<"B2C" | "B2B">("B2C")
  const [postalCode, setPostalCode] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [wantsCounterOffer, setWantsCounterOffer] = useState(false)
  const [faxNumber, setFaxNumber] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submittedId, setSubmittedId] = useState<string | null>(null)
  const [utmParams, setUtmParams] = useState<Record<string, string>>({})

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search)
      const captured: Record<string, string> = {}
      for (const key of [
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_content",
        "utm_term",
        "fbclid",
      ]) {
        const val = sp.get(key)?.trim()
        if (val) captured[key] = val.slice(0, 120)
      }
      setUtmParams(captured)
    } catch {
      // ignore
    }
  }, [])

  const acceptFile = (nextFile: File | null) => {
    if (!nextFile) return
    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
    if (!allowed.includes(nextFile.type)) {
      setError("Format accepté : PDF, JPG, PNG ou WEBP uniquement.")
      return
    }
    if (nextFile.size > 12 * 1024 * 1024) {
      setError("Le fichier dépasse 12 Mo. Compressez le PDF ou prenez une photo plus légère.")
      return
    }
    setError(null)
    setFile(nextFile)
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    acceptFile(e.dataTransfer.files?.[0] || null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!file) {
      setError("Veuillez joindre votre devis (PDF ou photo smartphone).")
      return
    }
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      fd.append("segment", segment)
      fd.append("postalCode", postalCode)
      fd.append("email", email)
      fd.append("phone", phone)
      fd.append("contactPreference", "written_first")
      fd.append("wantsCounterOffer", String(wantsCounterOffer))
      fd.append("fax_number", faxNumber)
      for (const [key, val] of Object.entries(utmParams)) {
        if (val) fd.append(key, val)
      }

      const res = await fetch("/api/quote-audits", {
        method: "POST",
        body: fd,
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Erreur lors de l'envoi.")
      }
      setSubmittedId(data.auditId)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Impossible d'envoyer le devis.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* Header épuré */}
      <header className="sticky top-0 z-20 border-b border-border bg-card/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 sm:min-h-20 py-1.5 sm:py-2 flex items-center justify-between gap-4">
          <Link
            href="/devis-panneaux-solaires"
            className="flex items-center shrink-0"
            aria-label="Aegis Solaire - Accueil"
          >
            <div className="relative h-14 w-28 sm:h-16 sm:w-32 md:h-[72px] md:w-36">
              <Image
                src="/logo.png"
                alt="Aegis Solaire"
                fill
                className="object-contain object-left"
                priority
                sizes="(max-width: 640px) 112px, (max-width: 768px) 128px, 144px"
              />
            </div>
          </Link>
          <div className="flex items-center gap-3 text-xs sm:text-sm">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>
                RESCERT · <span className="font-mono tabular-nums">WAL &amp; BXL</span>
              </span>
            </span>
            <Link
              href="/devis-panneaux-solaires"
              className="font-semibold text-foreground underline underline-offset-4 hover:text-accent whitespace-nowrap"
            >
              Comparer <span className="font-mono tabular-nums">3</span> devis
            </Link>
          </div>
        </div>
      </header>

      {/* Main split */}
      <main className="flex-1 py-10 md:py-16 lg:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Colonne gauche : valeur concrète & repères */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              <div className="flex flex-col gap-3">
                <span className="w-fit inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary px-3 py-1 text-xs font-semibold text-foreground">
                  <Clock className="h-3.5 w-3.5 text-accent shrink-0" />
                  <span>
                    Relecture écrite sous <span className="font-mono tabular-nums">24</span> h ouvrées
                  </span>
                </span>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-[1.12] text-foreground">
                  Faites vérifier votre devis solaire avant de signer.
                </h1>
                <p className="text-sm sm:text-base leading-relaxed text-muted-foreground">
                  Déposez le PDF ou une photo de votre offre. La Cellule Technique relit chaque ligne gratuitement et vous envoie un diagnostic écrit, clair et confidentiel.
                </p>
              </div>

              {/* 3 contrôles réels */}
              <ul className="flex flex-col gap-4">
                {AUDIT_CHECKS.map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.title} className="flex items-start gap-3.5">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-sm font-semibold text-foreground">{item.title}</span>
                        <span className="text-xs sm:text-sm leading-relaxed text-muted-foreground">
                          {item.description}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>

              {/* Repères chiffrés Wallonie 2026 */}
              <div className="rounded-xl border border-border bg-muted p-4 sm:p-5 flex flex-col gap-3">
                <span className="text-xs font-semibold text-muted-foreground tracking-wide uppercase">
                  Repères constatés · Belgique <span className="font-mono tabular-nums">2026</span>
                </span>
                <div className="grid grid-cols-2 gap-4 items-end">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Panneaux (HTVA/kWc)</span>
                    <span className="font-mono tabular-nums text-sm sm:text-lg font-bold text-foreground whitespace-nowrap">
                      1 150 – 1 350 €
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Batterie LFP (HTVA/kWh)</span>
                    <span className="font-mono tabular-nums text-sm sm:text-lg font-bold text-foreground whitespace-nowrap">
                      350 – 550 €
                    </span>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground border-t border-border pt-3">
                  Écarts fréquemment constatés à puissance égale jusqu&apos;à{" "}
                  <strong className="font-mono tabular-nums text-foreground">1 850 €</strong>. Votre document reste strictement confidentiel et n&apos;est jamais transmis à d&apos;autres installateurs.
                </p>
              </div>
            </div>

            {/* Colonne droite : carte formulaire */}
            <div className="lg:col-span-7">
              {submittedId ? (
                <div className="rounded-2xl border border-border bg-card p-6 sm:p-10 shadow-sm flex flex-col gap-6">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-secondary border border-border">
                      <CheckCircle2 className="h-6 w-6 text-accent" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <h2 className="text-xl sm:text-2xl font-bold text-foreground">
                        Devis bien reçu
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        Référence de suivi :{" "}
                        <strong className="font-mono tabular-nums text-foreground">
                          #{submittedId.slice(0, 8).toUpperCase()}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-border bg-muted p-4 sm:p-5 flex flex-col gap-3">
                    <div className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground font-mono text-xs font-bold tabular-nums">
                        1
                      </span>
                      <span className="text-foreground">Lecture ligne par ligne du PDF (matériel, garanties, acompte)</span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground border border-border font-mono text-xs font-bold tabular-nums">
                        2
                      </span>
                      <span className="text-muted-foreground">Comparaison au benchmark RESCERT Belgique <span className="font-mono tabular-nums">2026</span></span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground border border-border font-mono text-xs font-bold tabular-nums">
                        3
                      </span>
                      <span className="text-muted-foreground">
                        Diagnostic écrit envoyé par e-mail sous{" "}
                        <span className="font-mono tabular-nums font-semibold text-foreground">24 h</span> ouvrées
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedId(null)
                        setFile(null)
                        setError(null)
                      }}
                      className="text-sm font-medium text-muted-foreground hover:text-foreground underline underline-offset-4 cursor-pointer"
                    >
                      Déposer un autre devis
                    </button>
                    <Link
                      href="/devis-panneaux-solaires"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline underline-offset-4"
                    >
                      <span>Retour au simulateur</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm flex flex-col gap-5"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-border pb-4">
                    <div className="flex flex-col gap-0.5">
                      <h2 className="text-lg font-bold text-foreground">Déposez votre devis</h2>
                      <p className="text-xs text-muted-foreground">
                        PDF ou photo smartphone · max <span className="font-mono tabular-nums">12 Mo</span>
                      </p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground border border-border font-mono tabular-nums">
                      0 € · Gratuit
                    </span>
                  </div>

                  {/* Honeypot anti-spam */}
                  <input
                    type="text"
                    name="fax_number"
                    value={faxNumber}
                    onChange={(e) => setFaxNumber(e.target.value)}
                    className="hidden"
                    tabIndex={-1}
                    autoComplete="off"
                  />

                  {/* Dropzone interactive */}
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="quote-file" className="text-xs font-semibold text-foreground">
                      Document de devis
                    </Label>
                    {file ? (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-secondary/70 p-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card border border-border">
                            <FileText className="h-5 w-5 text-accent" />
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-sm font-semibold text-foreground truncate">
                              {file.name}
                            </span>
                            <span className="font-mono tabular-nums text-xs text-muted-foreground">
                              {formatFileSize(file.size)} · Prêt à envoyer
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setFile(null)
                            if (inputRef.current) inputRef.current.value = ""
                          }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground cursor-pointer"
                          aria-label="Retirer le fichier"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => inputRef.current?.click()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault()
                            inputRef.current?.click()
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault()
                          setIsDragging(true)
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={handleDrop}
                        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-7 sm:p-8 text-center transition-colors cursor-pointer ${
                          isDragging
                            ? "border-accent bg-secondary"
                            : "border-border bg-muted hover:border-primary/40 hover:bg-secondary/60"
                        }`}
                      >
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-card border border-border shadow-2xs">
                          <Upload className="h-5 w-5 text-primary" />
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <span className="text-sm font-semibold text-foreground">
                            Glissez votre devis ici ou cliquez pour choisir
                          </span>
                          <span className="text-xs text-muted-foreground">
                            PDF, JPG, PNG ou WEBP · Document confidentiel
                          </span>
                        </div>
                      </div>
                    )}
                    <input
                      ref={inputRef}
                      id="quote-file"
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => acceptFile(e.target.files?.[0] || null)}
                    />
                  </div>

                  {/* Segment & Code postal */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="postalCode" className="text-xs font-semibold text-foreground">
                        Code postal du bâtiment
                      </Label>
                      <Input
                        id="postalCode"
                        inputMode="numeric"
                        placeholder="4000"
                        maxLength={4}
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
                        className="h-11 font-mono tabular-nums"
                        required
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <Label className="text-xs font-semibold text-foreground">Type de projet</Label>
                      <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-muted p-1">
                        <button
                          type="button"
                          onClick={() => setSegment("B2C")}
                          className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            segment === "B2C"
                              ? "bg-card text-foreground shadow-2xs border border-border"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Particulier
                        </button>
                        <button
                          type="button"
                          onClick={() => setSegment("B2B")}
                          className={`h-9 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            segment === "B2B"
                              ? "bg-card text-foreground shadow-2xs border border-border"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Entreprise / PME
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* E-mail & Téléphone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="email" className="text-xs font-semibold text-foreground">
                        E-mail (pour recevoir l&apos;analyse)
                      </Label>
                      <Input
                        id="email"
                        type="email"
                        autoComplete="email"
                        placeholder="nom@exemple.be"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-11"
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="phone" className="text-xs font-semibold text-foreground">
                        Téléphone mobile
                      </Label>
                      <Input
                        id="phone"
                        type="tel"
                        autoComplete="tel"
                        placeholder="0470 12 34 56"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="h-11 font-mono tabular-nums"
                        required
                      />
                    </div>
                  </div>

                  {/* Option contre-offre décochée par défaut (sobre & non-intrusive) */}
                  <label className="flex items-start gap-3 rounded-xl border border-border bg-muted p-3.5 cursor-pointer hover:bg-secondary/60 transition-colors">
                    <Checkbox
                      checked={wantsCounterOffer}
                      onCheckedChange={(c) => setWantsCounterOffer(c === true)}
                      className="mt-0.5"
                    />
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      <strong className="text-foreground">Optionnel :</strong> si le devis dépasse les prix du marché, me proposer jusqu&apos;à{" "}
                      <span className="font-mono tabular-nums font-semibold text-foreground">2</span> contre-propositions RESCERT (écrit d&apos;abord, devis initial non partagé).
                    </span>
                  </label>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs font-medium text-destructive flex items-center gap-2"
                    >
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full h-12 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold gap-2 cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowRight className="h-4 w-4" />
                    )}
                    <span>Vérifier mon devis gratuitement</span>
                  </Button>

                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span>Strictement confidentiel</span>
                    </span>
                    <span className="whitespace-nowrap">Sans engagement</span>
                    <span className="whitespace-nowrap">Aucune revente</span>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Footer légal minimal */}
      <footer className="border-t border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE <span className="font-mono tabular-nums">1039.899.980</span> · Liège, Belgique
          </span>
          <div className="flex items-center gap-4">
            <Link href="/mentions-legales" className="hover:text-foreground transition-colors">
              Mentions légales
            </Link>
            <Link href="/politique-confidentialite" className="hover:text-foreground transition-colors">
              Confidentialité
            </Link>
            <Link href="/cgv" className="hover:text-foreground transition-colors">
              CGV
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
