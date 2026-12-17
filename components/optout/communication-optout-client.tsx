"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { CheckCircle2, Loader2, ShieldCheck, MessageSquareOff, MailX, PauseCircle, Lock } from "lucide-react"

interface CommunicationOptoutClientProps {
  token: string
  audience: "prospect" | "installer"
  initialChannel: "sms" | "email" | "all"
  maskedTarget: string
  hasLeadId: boolean
}

export function CommunicationOptoutClient({
  token,
  audience,
  initialChannel,
  maskedTarget,
  hasLeadId,
}: CommunicationOptoutClientProps) {
  const [confirmedAction, setConfirmedAction] = useState<
    "sms" | "close_lead" | "pause_30d" | "all" | "email" | null
  >(null)
  const [isSaving, setIsSaving] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const suggestedAction: "sms" | "all" | "email" =
    initialChannel === "all" ? "all" : initialChannel === "email" ? "email" : "sms"

  const handleAction = async (
    actionKey: "sms" | "close_lead" | "pause_30d" | "all" | "email",
    payload: { channel: "sms" | "email" | "all"; closeLead?: boolean; pauseDays?: number; reason: string }
  ) => {
    setIsSaving(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/communications/optout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          ...payload,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || "Impossible de mettre à jour votre préférence.")
      }
      setConfirmedAction(actionKey)
      if (actionKey === "close_lead") {
        setFeedback("Votre dossier est désormais clôturé : aucun nouvel installateur ne pourra vous contacter.")
      } else if (actionKey === "pause_30d") {
        setFeedback("Vos alertes chantiers sont mises en pause pour 30 jours.")
      } else if (actionKey === "all") {
        setFeedback("Toutes les communications (SMS et e-mails) ont été désactivées immédiatement.")
      } else if (actionKey === "email") {
        setFeedback("Les e-mails de suivi ont bien été désactivés.")
      } else {
        setFeedback("Les notifications par SMS sont bien désactivées.")
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erreur réseau")
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col justify-between">
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg bg-card border border-border rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <Link href="/" aria-label="Aegis Solaire - Accueil">
              <div className="relative h-10 w-36">
                <Image
                  src="/logo.png"
                  alt="Aegis Solaire"
                  fill
                  className="object-contain object-left"
                  sizes="144px"
                />
              </div>
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary border border-border px-3 py-1 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-accent-solar shrink-0" />
              <span>Contrôle 1 clic</span>
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {confirmedAction ? (
              <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 w-fit">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {confirmedAction === "all"
                    ? "Toutes les relances ont été stoppées"
                    : confirmedAction === "close_lead"
                      ? "Dossier clôturé"
                      : confirmedAction === "pause_30d"
                        ? "Pause de 30 jours activée"
                        : confirmedAction === "email"
                          ? "E-mails de suivi désactivés"
                          : "Notifications SMS désactivées"}
                </span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-2 rounded-lg bg-secondary border border-border px-3 py-2 text-xs font-semibold text-foreground w-fit">
                <ShieldCheck className="h-4 w-4 shrink-0 text-accent-solar" />
                <span>Confirmation requise en 1 clic (aucune modification appliquée avant votre clic)</span>
              </div>
            )}

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-heading">
              {confirmedAction
                ? "Vos préférences de contact ont été enregistrées"
                : "Confirmez votre préférence de communication"}
            </h1>

            <p className="text-sm text-muted-foreground leading-relaxed">
              {audience === "prospect"
                ? "Chez Aegis Solaire, nous agissons de votre côté : cliquez sur l'option souhaitée ci-dessous pour l'appliquer immédiatement."
                : "Cliquez sur l'option souhaitée ci-dessous pour mettre à jour vos alertes réseau instantanément sans reconnexion."}
              {maskedTarget ? (
                <>
                  {" "}
                  Coordonnée concernée :{" "}
                  <span className="font-mono tabular-nums font-semibold text-foreground">
                    {maskedTarget}
                  </span>
                  .
                </>
              ) : null}
            </p>
          </div>

          {feedback && (
            <div
              role="status"
              className="rounded-lg bg-secondary border border-border p-3.5 text-xs font-medium text-foreground"
            >
              {feedback}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-lg bg-destructive/10 border border-destructive/30 p-3.5 text-xs font-medium text-destructive"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-2 border-t border-border">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {confirmedAction ? "Modifier votre choix en 1 clic" : "Choisir et confirmer en 1 clic"}
            </span>

            {audience === "prospect" ? (
              <>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    handleAction("sms", {
                      channel: "sms",
                      reason: "prospect_stop_sms_only",
                    })
                  }
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                    confirmedAction === "sms" || (!confirmedAction && suggestedAction === "sms")
                      ? "border-2 border-primary bg-secondary/70"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <MessageSquareOff className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      Couper uniquement les SMS (conserver le suivi par e-mail)
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Vous ne recevrez plus de SMS de rappel, tout en gardant vos récapitulatifs de devis par e-mail.
                    </span>
                  </div>
                </button>

                {hasLeadId && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      handleAction("close_lead", {
                        channel: "all",
                        closeLead: true,
                        reason: "prospect_close_project",
                      })
                    }
                    className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                      confirmedAction === "close_lead"
                        ? "border-2 border-primary bg-secondary/70"
                        : "border-border bg-card hover:bg-secondary/40"
                    }`}
                  >
                    <PauseCircle className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-bold text-foreground">
                        Clôturer mon dossier solaire
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Votre projet est déjà attribué ou reporté : aucun nouvel installateur ne pourra accéder à votre dossier.
                      </span>
                    </div>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    handleAction("all", {
                      channel: "all",
                      reason: "prospect_stop_all",
                    })
                  }
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                    confirmedAction === "all" || (!confirmedAction && suggestedAction === "all")
                      ? "border-2 border-primary bg-secondary/70"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <MailX className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      Stopper toutes les communications (SMS &amp; e-mails)
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Désinscription complète et immédiate de tout message d&apos;Aegis Solaire.
                    </span>
                  </div>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    handleAction("sms", {
                      channel: "sms",
                      reason: "installer_stop_sms",
                    })
                  }
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                    confirmedAction === "sms" || (!confirmedAction && suggestedAction === "sms")
                      ? "border-2 border-primary bg-secondary/70"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <MessageSquareOff className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      Couper uniquement les alertes SMS
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Vous conservez l&apos;accès à la marketplace et les alertes e-mail selon vos préférences.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    handleAction("pause_30d", {
                      channel: "all",
                      pauseDays: 30,
                      reason: "installer_pause_30d",
                    })
                  }
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                    confirmedAction === "pause_30d"
                      ? "border-2 border-primary bg-secondary/70"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <PauseCircle className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      Mettre en pause <span className="font-mono tabular-nums">30</span> jours (planning complet)
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Aucune alerte SMS ni e-mail pendant 30 jours.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() =>
                    handleAction("all", {
                      channel: "all",
                      reason: "installer_stop_all",
                    })
                  }
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 cursor-pointer ${
                    confirmedAction === "all" || (!confirmedAction && suggestedAction === "all")
                      ? "border-2 border-primary bg-secondary/70"
                      : "border-border bg-card hover:bg-secondary/40"
                  }`}
                >
                  <MailX className="h-4 w-4 mt-0.5 text-foreground shrink-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-bold text-foreground">
                      Désinscription définitive (SMS &amp; e-mails)
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Votre adresse et votre numéro sont immédiatement retirés de toutes nos listes d&apos;envoi.
                    </span>
                  </div>
                </button>
              </>
            )}

            {isSaving && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Mise à jour en cours…</span>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-border flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Support : contact@aegissolaire.com</span>
            </span>
            <Link href="/" className="font-semibold text-foreground underline underline-offset-4">
              Retour au site
            </Link>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-4xl mx-auto px-4 py-4 text-center text-[11px] text-muted-foreground font-mono">
        Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
      </footer>
    </div>
  )
}
