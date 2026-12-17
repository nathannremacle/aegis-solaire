"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  MessageSquare,
  MailCheck,
  ShieldAlert,
  RotateCcw,
  CheckCircle2,
  ArrowUpRight,
  Loader2,
  PhoneCall,
  BellOff,
  Sparkles,
} from "lucide-react"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { clearProspectOptoutAction, publishLeadAction } from "@/app/admin/actions"
import type { AdminProspectFollowupsSummary } from "@/lib/admin/prospect-followups"
import { cn } from "@/lib/utils"

interface AdminProspectFollowupsWidgetProps {
  summary: AdminProspectFollowupsSummary
}

function formatDateTimeFr(iso: string): string {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return "—"
  return dt.toLocaleDateString("fr-BE", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export function AdminProspectFollowupsWidget({ summary }: AdminProspectFollowupsWidgetProps) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<string | null>(null)
  const { stats, interactions, recoverableLeads } = summary

  async function handleRepublish(leadId: string, name: string) {
    setBusyId(`pub-${leadId}`)
    try {
      await publishLeadAction(leadId)
      toast.success(`Dossier ${name} remis sur la marketplace.`)
      router.refresh()
    } catch (err: any) {
      toast.error(err?.message || "Impossible de republier ce dossier.")
    } finally {
      setBusyId(null)
    }
  }

  async function handleClearOptout(leadId: string, name: string) {
    setBusyId(`opt-${leadId}`)
    try {
      await clearProspectOptoutAction(leadId)
      toast.success(`Blocage SMS/E-mail levé pour ${name}.`)
      router.refresh()
    } catch (err: any) {
      toast.error(err?.message || "Impossible de lever cet opt-out.")
    } finally {
      setBusyId(null)
    }
  }

  return (
    <Card className="border-border bg-card shadow-2xs overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border bg-muted/30 px-5 py-4">
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <MessageSquare className="h-4 w-4 text-accent" />
            <CardTitle className="text-sm sm:text-base font-bold text-foreground">
              Suivis Prospects, SMS Twilio &amp; Leads Qualifiés Récupérables
            </CardTitle>
            {recoverableLeads.length > 0 && (
              <Badge variant="outline" className="font-mono text-[10px] tabular-nums">
                {recoverableLeads.length} dossier{recoverableLeads.length > 1 ? "s" : ""} à vérifier
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Retours Watchdog J+5/J+21, reconfirmations H+72h, SMS transactionnels et dossiers qualifiés en pause, bloqués ou clôturés partiellement.
          </p>
        </div>

        <Button variant="outline" size="sm" asChild className="h-8 text-xs font-semibold gap-1.5 border-border w-fit">
          <Link href="/admin/leads?view=paused">
            <span>Voir leads en pause</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="p-5 flex flex-col gap-5">
        {/* KPIs compacts Suivis & SMS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg border border-border bg-secondary/40 p-3 flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Watchdog J+5 / J+21
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                {stats.watchdogFeedbackCount}/{stats.watchdogSentCount}
              </span>
              <span className="text-xs text-muted-foreground">retour(s) cliqué(s)</span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-secondary/40 p-3 flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Reconfirmation H+72h
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                {stats.reconfirmedCount}/{stats.reconfirmSentCount}
              </span>
              <span className="text-xs text-muted-foreground">confirmée(s)</span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-secondary/40 p-3 flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              SMS Twilio (non-OTP)
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                {stats.smsSentCount}
              </span>
              <span className="text-xs text-muted-foreground">
                envoyé(s) · <span className="font-mono tabular-nums">{stats.smsInboundCount}</span> reçu(s)
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-secondary/40 p-3 flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Litiges &amp; Opt-outs
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                {stats.disputeChecksRepliedCount}/{stats.disputeChecksSentCount}
              </span>
              <span className="text-xs text-muted-foreground">
                litiges · <span className="font-mono tabular-nums">{stats.activeOptoutsCount}</span> stop(s)
              </span>
            </div>
          </div>
        </div>

        {/* Deux colonnes : Leads qualifiés récupérables vs Interactions récentes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Gauche : Leads qualifiés récupérables / perdus / bloqués */}
          <div className="rounded-xl border border-border bg-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-accent" />
                <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Leads Qualifiés Bloqués / Récupérables
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-muted-foreground">
                {recoverableLeads.length}
              </span>
            </div>

            {recoverableLeads.length === 0 ? (
              <div className="p-6 flex items-center gap-2.5 text-xs text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
                <span>Aucun lead qualifié bloqué, en pause ou perdu par opt-out.</span>
              </div>
            ) : (
              <div className="divide-y divide-border max-h-96 overflow-y-auto">
                {recoverableLeads.map((lead) => {
                  const isPubBusy = busyId === `pub-${lead.id}`
                  const isOptBusy = busyId === `opt-${lead.id}`

                  return (
                    <div key={lead.id} className="p-3.5 flex flex-col gap-2 hover:bg-muted/30 transition-colors">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-foreground truncate">
                            {lead.name}
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate">
                            {lead.city} · <span className="font-mono tabular-nums">{lead.segment}</span>
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] font-mono tabular-nums",
                              lead.category === "optout_blocked"
                                ? "border-destructive/40 text-destructive bg-destructive/5"
                                : lead.category === "paused_qualified"
                                  ? "border-accent/40 text-foreground bg-accent/10"
                                  : "border-border text-muted-foreground bg-secondary/60"
                            )}
                          >
                            {lead.categoryLabel}
                          </Badge>
                        </div>

                        <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                          {lead.takenSlots}/{lead.maxSlots} places
                        </span>
                      </div>

                      <p className="text-[11px] text-muted-foreground leading-snug">
                        {lead.detail}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono tabular-nums text-muted-foreground">
                          <span>Tél: {lead.phoneVerified ? "Vérifié" : "Non vérifié"}</span>
                          <span>·</span>
                          <span>Mail: {lead.emailVerified ? "Vérifié" : "Non vérifié"}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {lead.activeOptoutChannels.length > 0 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isOptBusy || isPubBusy}
                              onClick={() => handleClearOptout(lead.id, lead.name)}
                              className="h-7 px-2.5 text-[11px] font-semibold gap-1 border-border"
                            >
                              {isOptBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <PhoneCall className="h-3 w-3" />
                              )}
                              <span>Réactiver SMS/Mail</span>
                            </Button>
                          )}

                          {lead.marketplaceStatus !== "available" && lead.isPublishable && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={isPubBusy || isOptBusy}
                              onClick={() => handleRepublish(lead.id, lead.name)}
                              className="h-7 px-2.5 text-[11px] font-semibold gap-1"
                            >
                              {isPubBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3 w-3" />
                              )}
                              <span>Remettre en ligne</span>
                            </Button>
                          )}

                          <Button variant="ghost" size="sm" asChild className="h-7 px-2 text-[11px] gap-1">
                            <Link href={`/admin/leads?search=${encodeURIComponent(lead.name)}`}>
                              <span>Fiche</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </Link>
                          </Button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Droite : Dernières interactions suivis & SMS */}
          <div className="rounded-xl border border-border bg-card flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
              <div className="flex items-center gap-2">
                <MailCheck className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                  Dernières Interactions Prospects &amp; SMS
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-muted-foreground">
                {interactions.length}
              </span>
            </div>

            {interactions.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground">
                Aucune interaction de suivi enregistrée pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-border max-h-96 overflow-y-auto">
                {interactions.map((item) => (
                  <div key={item.id} className="p-3.5 flex items-start justify-between gap-3 hover:bg-muted/30 transition-colors">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={cn(
                          "mt-0.5 rounded-md p-1.5 shrink-0 border",
                          item.tone === "positive"
                            ? "bg-accent/10 border-accent/30 text-accent"
                            : item.tone === "danger"
                              ? "bg-destructive/10 border-destructive/30 text-destructive"
                              : item.tone === "warning"
                                ? "bg-secondary border-border text-foreground"
                                : "bg-muted border-border text-muted-foreground"
                        )}
                      >
                        {item.type === "optout" ? (
                          <BellOff className="h-3.5 w-3.5" />
                        ) : item.type === "sms_sent" || item.type === "sms_inbound" ? (
                          <MessageSquare className="h-3.5 w-3.5" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                      </div>
                      <div className="flex flex-col gap-0.5 min-w-0">
                        <span className="text-xs font-semibold text-foreground leading-snug">
                          {item.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground truncate">
                          {item.subtitle}
                        </span>
                      </div>
                    </div>

                    <span className="text-[11px] font-mono tabular-nums text-muted-foreground shrink-0">
                      {formatDateTimeFr(item.at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
