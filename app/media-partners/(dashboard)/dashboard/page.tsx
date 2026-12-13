"use client"

import { useState, useEffect, useCallback } from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import {
  Euro,
  TrendingUp,
  Users,
  CheckCircle2,
  Copy,
  Check,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Loader2,
  BarChart3,
  Target,
  Wallet,
  Building2,
  Link2,
  Save,
} from "lucide-react"

type PayoutRow = {
  id: string
  period_label: string
  leads_count: number
  b2b_count: number
  b2c_count: number
  amount_htva: number
  vat_rate: number
  amount_ttc: number
  tax_regime: string
  sepa_reference: string | null
  status: string
  paid_at: string | null
  created_at: string
}

type ProfileData = {
  name: string
  email: string
  company_name: string
  country: string
  vat_number: string
  iban: string
  bic: string
  billing_address: string
  website_url: string
  tax_regime_label: string
  vat_rate: number
}

type Stats = {
  totalLeads: number
  pendingLeads: number
  awaitingSaleLeads: number
  capExceededLeads: number
  qualifiedB2B: number
  qualifiedB2C: number
  totalQualified: number
  rejected: number
  qualificationRate: number
  commissionB2B: number
  commissionB2C: number
  commissionDue: number
  commissionPaid: number
  totalCommission: number
  trackingCode: string
  commissionRateB2B: number
  commissionRateB2C: number
  payoutTrigger: "on_sale" | "on_validation"
  monthlyCap: number
  currentMonthQualifiedCount: number
  remainingCapThisMonth: number
  capReachedThisMonth: boolean
  profile?: ProfileData
  payouts?: PayoutRow[]
}

type LeadRow = {
  id: string
  segment: string
  province: string | null
  surface_area: number | null
  status: "pending" | "awaiting_sale" | "qualified" | "paid" | "cap_exceeded" | "rejected"
  payout_status: string | null
  payout_period: string | null
  commission: number
  created_at: string
}

type LeadsResponse = {
  leads: LeadRow[]
  total: number
  page: number
  limit: number
}

type Period = "week" | "month" | "all"

const PERIOD_LABELS: Record<Period, string> = {
  week: "Cette semaine",
  month: "Ce mois",
  all: "Tout",
}

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: "En validation", color: "bg-secondary text-muted-foreground" },
  awaiting_sale: { label: "Validé · Attente achat", color: "bg-sky-50 text-sky-700" },
  qualified: { label: "Validé · À payer", color: "bg-emerald-50 text-emerald-700" },
  paid: { label: "Payé", color: "bg-blue-50 text-blue-700" },
  cap_exceeded: { label: "Hors plafond mensuel", color: "bg-amber-50 text-amber-800" },
  rejected: { label: "Rejeté / Non conforme", color: "bg-red-50 text-red-700" },
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-2xl border border-border bg-card shadow-xs ${className}`}>{children}</div>
  )
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("fr-BE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function formatMoney(n: number) {
  return n.toLocaleString("fr-BE", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " €"
}

export default function MediaPartnerDashboardPage() {
  const router = useRouter()
  const [stats, setStats] = useState<Stats | null>(null)
  const [leads, setLeads] = useState<LeadsResponse | null>(null)
  const [period, setPeriod] = useState<Period>("month")
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const [profileForm, setProfileForm] = useState({
    company_name: "",
    country: "BE",
    vat_number: "",
    iban: "",
    bic: "",
    billing_address: "",
    website_url: "",
  })
  const [savingProfile, setSavingProfile] = useState(false)

  const fetchData = useCallback(
    async (p: Period, pg: number) => {
      setLoading(true)
      try {
        const [statsRes, leadsRes] = await Promise.all([
          fetch(`/api/media-partners/stats?period=${p}`),
          fetch(`/api/media-partners/leads?period=${p}&page=${pg}&limit=15`),
        ])

        if (statsRes.status === 401 || leadsRes.status === 401) {
          router.push("/media-partners/login")
          return
        }

        const [statsData, leadsData] = await Promise.all([statsRes.json(), leadsRes.json()])

        setStats(statsData)
        setLeads(leadsData)
        if (statsData?.profile) {
          setProfileForm({
            company_name: statsData.profile.company_name || "",
            country: statsData.profile.country || "BE",
            vat_number: statsData.profile.vat_number || "",
            iban: statsData.profile.iban || "",
            bic: statsData.profile.bic || "",
            billing_address: statsData.profile.billing_address || "",
            website_url: statsData.profile.website_url || "",
          })
        }
      } catch {
        toast.error("Erreur de chargement des données.")
      } finally {
        setLoading(false)
      }
    },
    [router]
  )

  useEffect(() => {
    fetchData(period, page)
  }, [period, page, fetchData])

  const handlePeriodChange = (p: Period) => {
    setPeriod(p)
    setPage(1)
  }

  const handleCopyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value)
    setCopiedKey(key)
    toast.success("Lien copié dans le presse-papiers")
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/media-partners/login")
    router.refresh()
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const res = await fetch("/api/media-partners/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-request": "true",
        },
        body: JSON.stringify(profileForm),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Impossible d'enregistrer vos coordonnées.")
        return
      }
      toast.success("Coordonnées de facturation et IBAN enregistrés.")
      await fetchData(period, page)
    } catch {
      toast.error("Erreur réseau.")
    } finally {
      setSavingProfile(false)
    }
  }

  const totalPages = leads ? Math.max(1, Math.ceil(leads.total / leads.limit)) : 1
  const origin = typeof window !== "undefined" ? window.location.origin : "https://www.aegissolaire.com"

  return (
    <div className="min-h-screen bg-background font-sans [padding-bottom:env(safe-area-inset-bottom)]">
      <header className="sticky top-0 z-50 border-b border-border bg-card/95 shadow-2xs backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="relative hidden h-9 w-32 shrink-0 sm:block" aria-label="Accueil Aegis Solaire">
              <Image src="/logo.png" alt="" fill className="object-contain object-left" />
            </Link>
            <div className="hidden h-6 w-px bg-border sm:block" aria-hidden />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">Partenaires média</p>
              <p className="text-xs text-muted-foreground">Portail attribution &amp; SEPA</p>
            </div>
          </div>

          {stats && (
            <div className="hidden items-center gap-2 sm:flex">
              <Card className="flex items-center gap-2 px-3 py-1.5">
                <span className="font-mono text-xs font-bold tabular-nums text-foreground">
                  {stats.trackingCode}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyText("code", stats.trackingCode)}
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground cursor-pointer"
                  title="Copier le code tracking"
                >
                  {copiedKey === "code" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </Card>
            </div>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            className="gap-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Déconnexion</span>
          </Button>
        </div>
      </header>

      <main className="mx-auto flex max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Tableau de bord</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Suivi en direct des leads attribués (cookie <span className="font-mono tabular-nums">30</span> jours),
              validés après contrôle qualité et réglés par virement SEPA mensuel.{" "}
              <Link href="/cgv#media-partners-terms" target="_blank" className="text-primary underline underline-offset-2">
                Conditions Particulières (Art. 7 CGV)
              </Link>
              .
            </p>
          </div>
          <div className="flex w-fit items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-2xs">
            {(Object.keys(PERIOD_LABELS) as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePeriodChange(p)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition-all cursor-pointer ${
                  period === p
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
        </div>

        {loading && !stats ? (
          <div className="flex items-center justify-center py-32">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : stats ? (
          <>
            {/* KPI Grid */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary">
                    <Users className="h-5 w-5 text-foreground" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Envoyés
                  </span>
                </div>
                <p className="font-mono text-3xl font-bold tabular-nums text-foreground">{stats.totalLeads}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  <span className="font-mono tabular-nums">{stats.pendingLeads}</span> en validation ·{" "}
                  <span className="font-mono tabular-nums">{stats.rejected}</span> rejetés
                </p>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Validés
                  </span>
                </div>
                <p className="font-mono text-3xl font-bold tabular-nums text-foreground">{stats.totalQualified}</p>
                <p className="mt-1 text-xs text-muted-foreground font-mono tabular-nums">
                  {stats.qualifiedB2B} B2B · {stats.qualifiedB2C} B2C
                </p>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50">
                    <Target className="h-5 w-5 text-amber-700" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Taux
                  </span>
                </div>
                <p className="font-mono text-3xl font-bold tabular-nums text-foreground">
                  {stats.qualificationRate}%
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Taux de qualification</p>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent/15">
                    <Euro className="h-5 w-5 text-accent" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    À percevoir
                  </span>
                </div>
                <p className="font-mono text-3xl font-extrabold tabular-nums text-foreground">
                  {formatMoney(stats.commissionDue)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">HT · en attente de virement</p>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
                    <Wallet className="h-5 w-5 text-blue-700" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Déjà versé
                  </span>
                </div>
                <p className="font-mono text-3xl font-extrabold tabular-nums text-foreground">
                  {formatMoney(stats.commissionPaid)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">HT · viré par SEPA</p>
              </Card>
            </div>

            {/* Liens de campagne & Barème */}
            <div className="grid gap-4 lg:grid-cols-3">
              <Card className="flex flex-col gap-3 p-5 lg:col-span-2">
                <div className="flex items-center gap-2">
                  <Link2 className="h-4 w-4 text-accent" />
                  <h2 className="text-base font-bold text-foreground">Vos liens de campagne (attribution 30 jours)</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    {
                      key: "b2b",
                      label: "Tunnel B2B Entreprises",
                      url: `${origin}/etude-solaire-entreprise?ref=${stats.trackingCode}`,
                    },
                    {
                      key: "b2c",
                      label: "Tunnel B2C Particuliers",
                      url: `${origin}/devis-panneaux-solaires?ref=${stats.trackingCode}`,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex flex-col gap-1.5 rounded-xl border border-border bg-secondary/40 p-3"
                    >
                      <span className="text-xs font-semibold text-foreground">{item.label}</span>
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs text-muted-foreground">{item.url}</span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => handleCopyText(item.key, item.url)}
                          className="h-8 shrink-0 gap-1.5 px-2.5 text-xs"
                        >
                          {copiedKey === item.key ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copier
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="flex flex-col justify-between gap-3 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-accent" />
                    <h2 className="text-base font-bold text-foreground">Barème &amp; Plafond mensuel</h2>
                  </div>
                  <span className="rounded-md bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground">
                    {stats.payoutTrigger === "on_validation" ? "À la validation" : "À l'achat installateur"}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border bg-secondary/40 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">B2B validé</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                      {stats.commissionRateB2B} €
                    </p>
                    <p className="text-[11px] text-muted-foreground">HT / lead</p>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 p-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">B2C validé</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-foreground">
                      {stats.commissionRateB2C} €
                    </p>
                    <p className="text-[11px] text-muted-foreground">HT / lead</p>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5 rounded-xl border border-border bg-secondary/30 p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Plafond mensuel (Cap)</span>
                    <span className="font-mono font-bold tabular-nums text-foreground">
                      {stats.currentMonthQualifiedCount} / {stats.monthlyCap} leads
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={`h-full rounded-full transition-all ${
                        stats.capReachedThisMonth ? "bg-amber-600" : "bg-accent"
                      }`}
                      style={{
                        width: `${
                          stats.monthlyCap > 0
                            ? Math.min(100, Math.round((stats.currentMonthQualifiedCount / stats.monthlyCap) * 100))
                            : 100
                        }%`,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {stats.capReachedThisMonth
                      ? "Plafond mensuel atteint : les leads supplémentaires de ce mois ne sont pas commissionnés (Art. 7.8 CGV)."
                      : `Reste ${stats.remainingCapThisMonth} place(s) commissionnable(s) ce mois-ci.`}
                  </p>
                </div>
              </Card>
            </div>

            {/* Leads attribués */}
            <Card className="overflow-hidden">
              <div className="border-b border-border bg-secondary/40 px-5 py-4 sm:px-6">
                <h2 className="text-lg font-bold text-foreground">Leads attribués</h2>
                <p className="mt-0.5 text-sm text-muted-foreground font-mono tabular-nums">
                  {leads?.total ?? 0} lead{(leads?.total ?? 0) > 1 ? "s" : ""} · Page {page}/{totalPages}
                </p>
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Date
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Segment
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Province
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Surface
                      </th>
                      <th className="px-6 py-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Statut
                      </th>
                      <th className="px-6 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Commission
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {leads?.leads.map((lead) => {
                      const st = STATUS_MAP[lead.status] ?? {
                        label: lead.status,
                        color: "bg-secondary text-foreground",
                      }
                      return (
                        <tr key={lead.id} className="transition-colors hover:bg-secondary/40">
                          <td className="whitespace-nowrap px-6 py-4 font-mono text-muted-foreground tabular-nums">
                            {formatDate(lead.created_at)}
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                lead.segment === "B2B"
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-emerald-50 text-emerald-700"
                              }`}
                            >
                              {lead.segment}
                            </span>
                          </td>
                          <td className="px-6 py-4 capitalize text-foreground">{lead.province ?? "—"}</td>
                          <td className="px-6 py-4 font-mono tabular-nums text-muted-foreground">
                            {lead.surface_area ? `${lead.surface_area} m²` : "—"}
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.color}`}>
                              {st.label}
                              {lead.payout_period ? ` (${lead.payout_period})` : ""}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-right font-mono font-bold tabular-nums">
                            {lead.commission > 0 ? (
                              <span className="text-foreground">+{formatMoney(lead.commission)}</span>
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {(!leads || leads.leads.length === 0) && (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-muted-foreground">
                          Aucun lead pour cette période.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2 p-4 md:hidden">
                {leads?.leads.map((lead) => {
                  const st = STATUS_MAP[lead.status] ?? {
                    label: lead.status,
                    color: "bg-secondary text-foreground",
                  }
                  return (
                    <div
                      key={lead.id}
                      className="flex items-center justify-between rounded-xl border border-border bg-secondary/40 px-4 py-3"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                              lead.segment === "B2B" ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {lead.segment}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.color}`}>
                            {st.label}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground font-mono tabular-nums">
                          {formatDate(lead.created_at)} · {lead.province ?? "—"}
                        </p>
                      </div>
                      {lead.commission > 0 ? (
                        <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                          +{lead.commission} €
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </div>
                  )
                })}
                {(!leads || leads.leads.length === 0) && (
                  <p className="py-8 text-center text-sm text-muted-foreground">Aucun lead pour cette période.</p>
                )}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-border px-5 py-3 sm:px-6">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    className="gap-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Préc.
                  </Button>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage(page + 1)}
                    className="gap-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    Suiv.
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </Card>

            {/* Profil Facturation SEPA & Historique des virements */}
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="p-6">
                <div className="mb-4 flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-accent" />
                  <div>
                    <h2 className="text-base font-bold text-foreground">Facturation &amp; Coordonnées SEPA</h2>
                    <p className="text-xs text-muted-foreground">
                      Régime détecté : {stats.profile?.tax_regime_label ?? "À renseigner"}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSaveProfile} className="flex flex-col gap-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2 flex flex-col gap-1.5">
                      <Label htmlFor="mp-company">Raison sociale</Label>
                      <Input
                        id="mp-company"
                        value={profileForm.company_name}
                        onChange={(e) => setProfileForm((f) => ({ ...f, company_name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="mp-country">Pays (ISO 2)</Label>
                      <Input
                        id="mp-country"
                        maxLength={2}
                        value={profileForm.country}
                        onChange={(e) =>
                          setProfileForm((f) => ({ ...f, country: e.target.value.toUpperCase() }))
                        }
                        placeholder="BE / ES / FR"
                        className="font-mono uppercase"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="mp-vat">N° TVA intracommunautaire / NIF</Label>
                      <Input
                        id="mp-vat"
                        value={profileForm.vat_number}
                        onChange={(e) => setProfileForm((f) => ({ ...f, vat_number: e.target.value }))}
                        placeholder="BE0123456789 / ESB12345678"
                        className="font-mono uppercase"
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="mp-bic">BIC (optionnel)</Label>
                      <Input
                        id="mp-bic"
                        value={profileForm.bic}
                        onChange={(e) => setProfileForm((f) => ({ ...f, bic: e.target.value }))}
                        placeholder="GEBABEBB"
                        className="font-mono uppercase"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mp-iban">IBAN SEPA</Label>
                    <Input
                      id="mp-iban"
                      value={profileForm.iban}
                      onChange={(e) => setProfileForm((f) => ({ ...f, iban: e.target.value }))}
                      placeholder="BE68 5390 0754 7034"
                      className="font-mono uppercase"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="mp-address">Adresse de facturation</Label>
                    <Input
                      id="mp-address"
                      value={profileForm.billing_address}
                      onChange={(e) => setProfileForm((f) => ({ ...f, billing_address: e.target.value }))}
                      placeholder="Rue, code postal, ville, pays"
                    />
                  </div>

                  <Button type="submit" disabled={savingProfile} className="w-fit gap-2">
                    {savingProfile ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Enregistrer mes coordonnées
                  </Button>
                </form>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-border bg-secondary/40 px-6 py-4">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-accent" />
                    <h2 className="text-base font-bold text-foreground">Historique des virements SEPA</h2>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Clôture mensuelle à terme échu après validation.
                  </p>
                </div>
                <div className="p-4">
                  {!stats.payouts || stats.payouts.length === 0 ? (
                    <p className="py-10 text-center text-sm text-muted-foreground">
                      Aucun lot de paiement généré pour le moment.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {stats.payouts.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 px-4 py-3 text-sm"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono font-bold text-foreground">{p.period_label}</span>
                            <span className="text-xs text-muted-foreground font-mono tabular-nums">
                              {p.b2b_count} B2B · {p.b2c_count} B2C · TVA {p.vat_rate}%
                            </span>
                            {p.sepa_reference && (
                              <span className="text-[11px] font-mono text-muted-foreground">
                                Réf. {p.sepa_reference}
                              </span>
                            )}
                          </div>
                          <div className="text-right flex flex-col items-end gap-1">
                            <span className="font-mono font-bold tabular-nums text-foreground">
                              {formatMoney(Number(p.amount_ttc))} TTC
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                p.status === "paid"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : p.status === "cancelled"
                                    ? "bg-red-50 text-red-700"
                                    : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {p.status === "paid"
                                ? `Payé le ${p.paid_at ? formatDate(p.paid_at) : ""}`
                                : p.status === "cancelled"
                                  ? "Annulé"
                                  : "En cours"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            </div>
          </>
        ) : null}
      </main>
    </div>
  )
}
