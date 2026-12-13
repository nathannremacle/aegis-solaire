"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Pencil,
  Euro,
  Users,
  TrendingUp,
  Copy,
  CheckCircle2,
  XCircle,
  Loader2,
  Inbox,
  Plus,
  Mail,
  Wallet,
  Receipt,
} from "lucide-react"

type PayoutRow = {
  id: string
  media_partner_id: string
  period_label: string
  leads_count: number
  b2b_count: number
  b2c_count: number
  amount_htva: number
  vat_rate: number
  amount_ttc: number
  tax_regime: string
  iban_snapshot: string | null
  vat_number_snapshot: string | null
  sepa_reference: string | null
  status: "pending" | "paid" | "cancelled"
  paid_at: string | null
  created_at: string
  media_partners?: {
    name: string
    company_name: string | null
    email: string
    tracking_code: string
    country: string | null
    vat_number: string | null
    iban: string | null
  } | null
}

type MediaPartner = {
  id: string
  name: string
  company_name?: string | null
  email: string
  country?: string | null
  vat_number?: string | null
  iban?: string | null
  bic?: string | null
  billing_address?: string | null
  website_url?: string | null
  tracking_code: string
  commission_b2b: number
  commission_b2c: number
  monthly_qualified_cap?: number
  payout_trigger?: "on_sale" | "on_validation"
  status: string
  created_at: string
  tax_regime?: {
    taxRegime: string
    vatRate: number
    label: string
  }
  stats: {
    totalLeads: number
    pendingLeads: number
    awaitingSaleLeads?: number
    qualifiedLeads: number
    unpaidQualifiedCount: number
    capExceededLeads?: number
    currentMonthQualifiedCount?: number
    remainingCapThisMonth?: number
    capReachedThisMonth?: boolean
    rejectedLeads: number
    b2bQualified: number
    b2cQualified: number
    commissionDue: number
    commissionPaid: number
    soldLeadsCount?: number
    revenueHtva?: number
    netMarginHtva?: number
  }
}

type MediaPartnerApplication = {
  id: string
  name: string
  email: string
  company_name: string
  country?: string | null
  vat_number?: string | null
  website_url: string | null
  acquisition_channel?: string | null
  experience_description: string
  expected_leads_per_month: number
  terms_accepted?: boolean
  terms_version?: string | null
  terms_accepted_at?: string | null
  accepted_ip?: string | null
  status: string
  created_at: string
}

function StatusBadge({ status }: { status: string }) {
  if (status === "active") return <Badge className="bg-emerald-100 text-emerald-800">Actif</Badge>
  if (status === "paused") return <Badge variant="secondary">Pausé</Badge>
  return <Badge variant="destructive">Suspendu</Badge>
}

function defaultPeriodLabel() {
  const now = new Date()
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`
}

export default function AdminMediaPartnersPage() {
  const [partners, setPartners] = useState<MediaPartner[]>([])
  const [payouts, setPayouts] = useState<PayoutRow[]>([])
  const [applications, setApplications] = useState<MediaPartnerApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [applicationsLoading, setApplicationsLoading] = useState(true)

  const [editing, setEditing] = useState<MediaPartner | null>(null)
  const [form, setForm] = useState({
    company_name: "",
    country: "BE",
    vat_number: "",
    iban: "",
    bic: "",
    commission_b2b: 30,
    commission_b2c: 10,
    monthly_qualified_cap: 10,
    payout_trigger: "on_sale" as "on_sale" | "on_validation",
    status: "active",
  })
  const [saving, setSaving] = useState(false)

  const [creatingOpen, setCreatingOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    name: "",
    email: "",
    company_name: "",
    country: "BE",
    vat_number: "",
    website_url: "",
    commission_b2b: 30,
    commission_b2c: 10,
    monthly_qualified_cap: 10,
    payout_trigger: "on_sale" as "on_sale" | "on_validation",
  })
  const [creating, setCreating] = useState(false)

  const [payoutTarget, setPayoutTarget] = useState<MediaPartner | null>(null)
  const [payoutPeriod, setPayoutPeriod] = useState(defaultPeriodLabel)
  const [creatingPayout, setCreatingPayout] = useState(false)

  const [markingPaid, setMarkingPaid] = useState<PayoutRow | null>(null)
  const [sepaRef, setSepaRef] = useState("")
  const [payoutActionLoading, setPayoutActionLoading] = useState(false)

  const [applicationActionId, setApplicationActionId] = useState<string | null>(null)
  const [resendingId, setResendingId] = useState<string | null>(null)
  const [viewingApplication, setViewingApplication] = useState<MediaPartnerApplication | null>(null)

  const loadPartners = useCallback(() => {
    return fetch("/api/admin/media-partners", { headers: { "x-admin-request": "true" } })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setPartners(data)
        else setPartners([])
      })
  }, [])

  const loadPayouts = useCallback(() => {
    return fetch("/api/admin/media-partners/payouts", { headers: { "x-admin-request": "true" } })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setPayouts(data)
        else setPayouts([])
      })
  }, [])

  const loadApplications = useCallback(() => {
    return fetch("/api/admin/media-partner-applications", { headers: { "x-admin-request": "true" } })
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setApplications(data)
        else setApplications([])
      })
  }, [])

  useEffect(() => {
    Promise.all([loadPartners(), loadPayouts(), loadApplications()])
      .catch(() => toast.error("Erreur chargement"))
      .finally(() => {
        setLoading(false)
        setApplicationsLoading(false)
      })
  }, [loadPartners, loadPayouts, loadApplications])

  function openEdit(mp: MediaPartner) {
    setEditing(mp)
    setForm({
      company_name: mp.company_name || mp.name,
      country: mp.country || "BE",
      vat_number: mp.vat_number || "",
      iban: mp.iban || "",
      bic: mp.bic || "",
      commission_b2b: mp.commission_b2b,
      commission_b2c: mp.commission_b2c,
      monthly_qualified_cap: mp.monthly_qualified_cap ?? 10,
      payout_trigger: (mp.payout_trigger === "on_validation" ? "on_validation" : "on_sale") as "on_sale" | "on_validation",
      status: mp.status,
    })
  }

  async function handleSave() {
    if (!editing) return
    setSaving(true)
    try {
      const res = await fetch(`/api/admin/media-partners/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Erreur lors de la mise à jour")
      setEditing(null)
      toast.success("Marketeur mis à jour")
      await loadPartners()
    } catch (e: any) {
      toast.error(e?.message || "Erreur lors de la mise à jour")
    } finally {
      setSaving(false)
    }
  }

  async function handleCreatePartner(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      const res = await fetch("/api/admin/media-partners", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify(createForm),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Création impossible")
      toast.success(
        `Partenaire créé (${data.tracking_code})${data.onboarding?.emailSent ? " — E-mail d'accès envoyé" : ""}`
      )
      setCreatingOpen(false)
      setCreateForm({
        name: "",
        email: "",
        company_name: "",
        country: "BE",
        vat_number: "",
        website_url: "",
        commission_b2b: 30,
        commission_b2c: 10,
        monthly_qualified_cap: 10,
        payout_trigger: "on_sale",
      })
      await loadPartners()
    } catch (e: any) {
      toast.error(e?.message || "Erreur création")
    } finally {
      setCreating(false)
    }
  }

  async function handleResendAccess(mp: MediaPartner) {
    setResendingId(mp.id)
    try {
      const res = await fetch(`/api/admin/media-partners/${mp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify({ resend_access_email: true }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.onboarding?.emailSent) {
        toast.error(data.onboarding?.emailError || data.error || "Envoi impossible")
        return
      }
      toast.success(`Lien d'accès envoyé à ${mp.email}`)
    } catch {
      toast.error("Erreur réseau")
    } finally {
      setResendingId(null)
    }
  }

  async function handleCreatePayout() {
    if (!payoutTarget) return
    setCreatingPayout(true)
    try {
      const res = await fetch("/api/admin/media-partners/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify({
          media_partner_id: payoutTarget.id,
          period_label: payoutPeriod,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Impossible de créer le lot")
      toast.success(`Lot ${data.period_label} généré (${data.amount_ttc} € TTC)`)
      setPayoutTarget(null)
      await Promise.all([loadPartners(), loadPayouts()])
    } catch (e: any) {
      toast.error(e?.message || "Erreur création lot")
    } finally {
      setCreatingPayout(false)
    }
  }

  async function handleMarkPaid() {
    if (!markingPaid) return
    setPayoutActionLoading(true)
    try {
      const res = await fetch(`/api/admin/media-partners/payouts/${markingPaid.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify({ action: "mark_paid", sepa_reference: sepaRef }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Erreur")
      toast.success("Lot marqué comme payé")
      setMarkingPaid(null)
      setSepaRef("")
      await Promise.all([loadPartners(), loadPayouts()])
    } catch (e: any) {
      toast.error(e?.message || "Erreur")
    } finally {
      setPayoutActionLoading(false)
    }
  }

  async function handleCancelPayout(id: string) {
    if (!window.confirm("Annuler ce lot et libérer les leads associés ?")) return
    setPayoutActionLoading(true)
    try {
      const res = await fetch(`/api/admin/media-partners/payouts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify({ action: "cancel" }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Erreur")
      toast.success("Lot annulé")
      await Promise.all([loadPartners(), loadPayouts()])
    } catch (e: any) {
      toast.error(e?.message || "Erreur")
    } finally {
      setPayoutActionLoading(false)
    }
  }

  const totalCommissionDue = partners.reduce((s, p) => s + p.stats.commissionDue, 0)
  const totalCommissionPaid = partners.reduce((s, p) => s + p.stats.commissionPaid, 0)

  async function handleApplicationAction(id: string, action: "approve" | "reject") {
    if (action === "reject") {
      const ok = window.confirm("Rejeter cette candidature ?")
      if (!ok) return
    }
    setApplicationActionId(id)
    try {
      const res = await fetch(`/api/admin/media-partner-applications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-admin-request": "true" },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? "Action impossible")
        return
      }
      if (action === "approve") {
        toast.success(
          data.tracking_code
            ? `Marketeur créé — ${data.tracking_code} (30 € B2B / 10 € B2C)${data.welcomeEmailSent ? " · E-mail envoyé" : ""}`
            : "Candidature approuvée"
        )
        await loadPartners()
      } else {
        toast.success("Candidature rejetée")
      }
      await loadApplications()
    } catch {
      toast.error("Erreur réseau")
    } finally {
      setApplicationActionId(null)
    }
  }

  function ApplicationStatusBadge({ status }: { status: string }) {
    if (status === "pending") return <Badge variant="secondary">En attente</Badge>
    if (status === "approved") return <Badge className="bg-emerald-100 text-emerald-800">Approuvée</Badge>
    if (status === "rejected") return <Badge variant="destructive">Rejetée</Badge>
    return <Badge variant="outline">{status}</Badge>
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">Marketeurs (Media Partners)</h1>
        <Button onClick={() => setCreatingOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          Nouveau Media Partner
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Users className="h-4 w-4" />
            Marketeurs actifs
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {partners.filter((p) => p.status === "active").length}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <TrendingUp className="h-4 w-4" />
            Leads attribués
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {partners.reduce((s, p) => s + p.stats.totalLeads, 0)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Euro className="h-4 w-4" />
            Commissions à payer
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-600">
            {totalCommissionDue.toLocaleString("fr-BE")} €
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Wallet className="h-4 w-4" />
            Déjà versé (SEPA)
          </div>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700">
            {totalCommissionPaid.toLocaleString("fr-BE")} €
          </p>
        </div>
      </div>

      {/* Candidatures */}
      <section className="rounded-xl border border-border bg-card shadow-2xs">
        <div className="flex flex-col gap-1 border-b border-border bg-muted/40 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <Inbox className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-lg font-bold text-foreground">Candidatures</h2>
          </div>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Approuver crée le compte Auth, génère le code MP-… (30 € B2B / 10 € B2C) et envoie l&apos;accès.
          </p>
        </div>
        <div className="p-4 sm:p-6">
          {applicationsLoading ? (
            <p className="text-sm text-muted-foreground">Chargement des candidatures…</p>
          ) : applications.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune candidature pour le moment.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="px-3 py-3 text-left font-medium sm:px-4">Date</th>
                    <th className="px-3 py-3 text-left font-medium sm:px-4">Contact</th>
                    <th className="px-3 py-3 text-left font-medium sm:px-4">Structure</th>
                    <th className="px-3 py-3 text-right font-medium sm:px-4">Leads / mois</th>
                    <th className="px-3 py-3 text-left font-medium sm:px-4">Statut</th>
                    <th className="px-3 py-3 text-right font-medium sm:px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr key={app.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                      <td className="whitespace-nowrap px-3 py-3 font-mono tabular-nums text-muted-foreground sm:px-4">
                        {new Date(app.created_at).toLocaleString("fr-BE", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="max-w-[200px] px-3 py-3 sm:max-w-xs sm:px-4">
                        <div className="font-medium text-foreground">{app.name}</div>
                        <div className="truncate text-xs text-muted-foreground">{app.email}</div>
                      </td>
                      <td className="max-w-[220px] px-3 py-3 sm:px-4">
                        <div className="font-medium">{app.company_name}</div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {app.country || "BE"} · {app.vat_number || "TVA non renseignée"}
                        </div>
                        {app.website_url && (
                          <a
                            href={app.website_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-primary underline-offset-2 hover:underline"
                          >
                            Site web
                          </a>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums sm:px-4">
                        {app.expected_leads_per_month}
                      </td>
                      <td className="px-3 py-3 sm:px-4">
                        <ApplicationStatusBadge status={app.status} />
                      </td>
                      <td className="px-3 py-3 text-right sm:px-4">
                        <div className="flex flex-col items-end gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
                          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setViewingApplication(app)}>
                            Dossier
                          </Button>
                          {app.status === "pending" ? (
                            <>
                              <Button
                                size="sm"
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                                disabled={applicationActionId === app.id}
                                onClick={() => handleApplicationAction(app.id, "approve")}
                              >
                                {applicationActionId === app.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <>
                                    <CheckCircle2 className="mr-1 h-4 w-4" />
                                    Approuver
                                  </>
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-200 text-red-700 hover:bg-red-50"
                                disabled={applicationActionId === app.id}
                                onClick={() => handleApplicationAction(app.id, "reject")}
                              >
                                <XCircle className="mr-1 h-4 w-4" />
                                Rejeter
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Liste des marketeurs */}
      {loading ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : partners.length === 0 ? (
        <p className="text-muted-foreground">Aucun marketeur enregistré.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50">
                <th className="px-4 py-3 text-left font-medium">Partenaire</th>
                <th className="px-4 py-3 text-left font-medium">Code ref</th>
                <th className="px-4 py-3 text-left font-medium">Sécurité / Cap</th>
                <th className="px-4 py-3 text-right font-medium">Leads</th>
                <th className="px-4 py-3 text-right font-medium">Validés (B2B/B2C)</th>
                <th className="px-4 py-3 text-right font-medium">Grille</th>
                <th className="px-4 py-3 text-right font-medium">CA / Marge</th>
                <th className="px-4 py-3 text-right font-medium text-amber-600">À payer</th>
                <th className="px-4 py-3 text-right font-medium text-emerald-700">Payé</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {partners.map((mp) => (
                <tr key={mp.id} className="border-b border-border hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{mp.company_name || mp.name}</div>
                    <div className="text-xs text-muted-foreground">{mp.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(mp.tracking_code)
                        toast.success("Code copié")
                      }}
                      className="inline-flex items-center gap-1 font-mono text-xs hover:text-primary cursor-pointer"
                    >
                      {mp.tracking_code} <Copy className="h-3 w-3" />
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1 items-start">
                      <StatusBadge status={mp.status} />
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {mp.payout_trigger === "on_validation" ? "À la validation" : "À la vente (on_sale)"} · Cap{" "}
                        {mp.stats.currentMonthQualifiedCount ?? 0}/{mp.monthly_qualified_cap ?? 10}
                      </span>
                      <span className="text-[11px] font-mono text-muted-foreground">
                        {mp.country || "BE"} · {mp.iban ? "IBAN OK" : "IBAN manquant"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">
                    {mp.stats.totalLeads}
                    <div className="text-[11px] text-muted-foreground">
                      {mp.stats.pendingLeads} att.{mp.stats.awaitingSaleLeads ? ` · ${mp.stats.awaitingSaleLeads} inv.` : ""}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {mp.stats.qualifiedLeads} ({mp.stats.b2bQualified} / {mp.stats.b2cQualified})
                    {mp.stats.capExceededLeads ? (
                      <div className="text-[11px] text-amber-600">{mp.stats.capExceededLeads} hors cap</div>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    {mp.commission_b2b} € / {mp.commission_b2c} €
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                    <div>{(mp.stats.revenueHtva ?? 0).toLocaleString("fr-BE")} €</div>
                    <div
                      className={`text-[11px] font-bold ${
                        (mp.stats.netMarginHtva ?? 0) < 0 ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      Marge {(mp.stats.netMarginHtva ?? 0).toLocaleString("fr-BE")} €
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-amber-600">
                    {mp.stats.commissionDue.toLocaleString("fr-BE")} €
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
                    {mp.stats.commissionPaid.toLocaleString("fr-BE")} €
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs gap-1"
                        disabled={mp.stats.unpaidQualifiedCount === 0}
                        onClick={() => {
                          setPayoutTarget(mp)
                          setPayoutPeriod(defaultPeriodLabel())
                        }}
                        title="Clôturer un lot de paiement SEPA"
                      >
                        <Receipt className="h-3.5 w-3.5" />
                        Clôturer
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={resendingId === mp.id}
                        onClick={() => handleResendAccess(mp)}
                        title="Envoyer/renvoyer le lien d'accès"
                      >
                        {resendingId === mp.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Mail className="h-4 w-4" />
                        )}
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(mp)} title="Modifier">
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Lots de paiements SEPA */}
      <section className="rounded-xl border border-border bg-card shadow-2xs">
        <div className="border-b border-border bg-muted/40 px-4 py-4 sm:px-6">
          <h2 className="text-lg font-bold text-foreground">Lots de paiements SEPA</h2>
          <p className="text-xs text-muted-foreground">
            Suivi comptable des clôtures mensuelles, régimes TVA et références de virement.
          </p>
        </div>
        <div className="p-4 sm:p-6">
          {payouts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun lot de paiement généré.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[760px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50">
                    <th className="px-4 py-3 text-left font-medium">Période</th>
                    <th className="px-4 py-3 text-left font-medium">Partenaire</th>
                    <th className="px-4 py-3 text-right font-medium">Leads (B2B/B2C)</th>
                    <th className="px-4 py-3 text-right font-medium">HTVA</th>
                    <th className="px-4 py-3 text-right font-medium">TVA</th>
                    <th className="px-4 py-3 text-right font-medium">TTC</th>
                    <th className="px-4 py-3 text-left font-medium">Statut / Réf</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-mono font-bold tabular-nums">{p.period_label}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium">
                          {p.media_partners?.company_name || p.media_partners?.name || "Partenaire"}
                        </div>
                        <div className="font-mono text-xs text-muted-foreground">
                          {p.iban_snapshot || "IBAN non renseigné"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {p.leads_count} ({p.b2b_count}/{p.b2c_count})
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {Number(p.amount_htva).toLocaleString("fr-BE")} €
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-xs">
                        {p.vat_rate}% ({p.tax_regime})
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">
                        {Number(p.amount_ttc).toLocaleString("fr-BE")} €
                      </td>
                      <td className="px-4 py-3">
                        {p.status === "paid" ? (
                          <Badge className="bg-emerald-100 text-emerald-800">Payé</Badge>
                        ) : p.status === "cancelled" ? (
                          <Badge variant="destructive">Annulé</Badge>
                        ) : (
                          <Badge variant="secondary">En attente</Badge>
                        )}
                        {p.sepa_reference && (
                          <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                            {p.sepa_reference}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {p.status === "pending" && (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              onClick={() => {
                                setMarkingPaid(p)
                                setSepaRef("")
                              }}
                            >
                              Marquer payé
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={payoutActionLoading}
                              onClick={() => handleCancelPayout(p.id)}
                            >
                              Annuler
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Modale Dossier Candidature */}
      <Dialog open={!!viewingApplication} onOpenChange={(o) => !o && setViewingApplication(null)}>
        {viewingApplication && (
          <DialogContent className="max-h-[min(90vh,640px)] max-w-lg overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Candidature — {viewingApplication.company_name}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <p>
                <span className="font-medium text-foreground">Contact :</span> {viewingApplication.name} —{" "}
                {viewingApplication.email}
              </p>
              <p>
                <span className="font-medium text-foreground">Identification légale :</span>{" "}
                <span className="font-mono">
                  {viewingApplication.country || "BE"} · {viewingApplication.vat_number || "Non fournie"}
                </span>
              </p>
              {viewingApplication.acquisition_channel && (
                <p>
                  <span className="font-medium text-foreground">Canal déclaré :</span>{" "}
                  <span className="font-mono text-xs">{viewingApplication.acquisition_channel}</span>
                </p>
              )}
              {viewingApplication.website_url && (
                <p>
                  <span className="font-medium text-foreground">Site :</span>{" "}
                  <a href={viewingApplication.website_url} className="text-primary underline" target="_blank" rel="noreferrer">
                    {viewingApplication.website_url}
                  </a>
                </p>
              )}
              <p>
                <span className="font-medium text-foreground">Volume indicatif :</span>{" "}
                <span className="font-mono tabular-nums">{viewingApplication.expected_leads_per_month}</span> leads / mois
              </p>
              <div>
                <p className="font-medium text-foreground">Expérience &amp; canaux</p>
                <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{viewingApplication.experience_description}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                <p className="font-semibold text-foreground">Preuve d&apos;acceptation contractuelle (Audit)</p>
                <p className="mt-1 font-mono text-muted-foreground">
                  CGV : {viewingApplication.terms_version || "N/A"} · Accepté :{" "}
                  {viewingApplication.terms_accepted_at
                    ? new Date(viewingApplication.terms_accepted_at).toLocaleString("fr-BE")
                    : "Non enregistré"}
                </p>
                <p className="font-mono text-muted-foreground">
                  IP : {viewingApplication.accepted_ip || "N/A"}
                </p>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setViewingApplication(null)}>
                Fermer
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modale Édition Media Partner */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Modifier {editing.company_name || editing.name}</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Label>Raison sociale</Label>
                  <Input
                    value={form.company_name}
                    onChange={(e) => setForm((f) => ({ ...f, company_name: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>Pays (ISO)</Label>
                  <Input
                    maxLength={2}
                    value={form.country}
                    onChange={(e) => setForm((f) => ({ ...f, country: e.target.value.toUpperCase() }))}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>N° TVA / NIF</Label>
                  <Input
                    value={form.vat_number}
                    onChange={(e) => setForm((f) => ({ ...f, vat_number: e.target.value }))}
                  />
                </div>
                <div>
                  <Label>BIC</Label>
                  <Input
                    value={form.bic}
                    onChange={(e) => setForm((f) => ({ ...f, bic: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <Label>IBAN SEPA</Label>
                <Input
                  value={form.iban}
                  onChange={(e) => setForm((f) => ({ ...f, iban: e.target.value }))}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <Label>Commission B2B (€)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.commission_b2b}
                    onChange={(e) => setForm((f) => ({ ...f, commission_b2b: parseInt(e.target.value, 10) || 0 }))}
                  />
                </div>
                <div>
                  <Label>Commission B2C (€)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.commission_b2c}
                    onChange={(e) => setForm((f) => ({ ...f, commission_b2c: parseInt(e.target.value, 10) || 0 }))}
                  />
                </div>
                <div>
                  <Label>Statut</Label>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={form.status}
                    onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    <option value="active">Actif</option>
                    <option value="paused">Pausé</option>
                    <option value="suspended">Suspendu</option>
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Mode de rémunération (Sécurité)</Label>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                    value={form.payout_trigger}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        payout_trigger: e.target.value === "on_validation" ? "on_validation" : "on_sale",
                      }))
                    }
                  >
                    <option value="on_sale">À la vente installateur (on_sale · risque 0 €)</option>
                    <option value="on_validation">À la validation (on_validation · plafonné)</option>
                  </select>
                </div>
                <div>
                  <Label>Plafond mensuel (Cap leads / mois)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.monthly_qualified_cap}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        monthly_qualified_cap: Math.max(0, parseInt(e.target.value, 10) || 0),
                      }))
                    }
                  />
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditing(null)}>Annuler</Button>
              <Button onClick={handleSave} disabled={saving}>{saving ? "Enregistrement…" : "Enregistrer"}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modale Création Media Partner */}
      <Dialog open={creatingOpen} onOpenChange={setCreatingOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Nouveau Media Partner</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreatePartner} className="flex flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Nom du contact</Label>
                <Input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <Label>E-mail</Label>
                <Input
                  type="email"
                  required
                  value={createForm.email}
                  onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Label>Raison sociale</Label>
                <Input
                  required
                  value={createForm.company_name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, company_name: e.target.value }))}
                />
              </div>
              <div>
                <Label>Pays (ISO)</Label>
                <Input
                  maxLength={2}
                  required
                  value={createForm.country}
                  onChange={(e) => setCreateForm((f) => ({ ...f, country: e.target.value.toUpperCase() }))}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>N° TVA / NIF (optionnel)</Label>
                <Input
                  value={createForm.vat_number}
                  onChange={(e) => setCreateForm((f) => ({ ...f, vat_number: e.target.value }))}
                />
              </div>
              <div>
                <Label>Site web (optionnel)</Label>
                <Input
                  value={createForm.website_url}
                  onChange={(e) => setCreateForm((f) => ({ ...f, website_url: e.target.value }))}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Commission B2B (€)</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.commission_b2b}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, commission_b2b: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <Label>Commission B2C (€)</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.commission_b2c}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, commission_b2c: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label>Mode de rémunération</Label>
                <select
                  className="h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm"
                  value={createForm.payout_trigger}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      payout_trigger: e.target.value === "on_validation" ? "on_validation" : "on_sale",
                    }))
                  }
                >
                  <option value="on_sale">À la vente (on_sale · recommandé)</option>
                  <option value="on_validation">À la validation (on_validation)</option>
                </select>
              </div>
              <div>
                <Label>Cap mensuel (leads / mois)</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.monthly_qualified_cap}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      monthly_qualified_cap: Math.max(0, parseInt(e.target.value, 10) || 0),
                    }))
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreatingOpen(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={creating}>
                {creating ? "Création…" : "Créer et envoyer l'accès"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modale Clôture Lot Paiement */}
      <Dialog open={!!payoutTarget} onOpenChange={(o) => !o && setPayoutTarget(null)}>
        {payoutTarget && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Clôturer un lot — {payoutTarget.company_name || payoutTarget.name}
              </DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <p className="text-muted-foreground">
                Leads qualifiés non payés disponibles :{" "}
                <strong className="font-mono text-foreground">{payoutTarget.stats.unpaidQualifiedCount}</strong> (
                <strong className="font-mono text-foreground">{payoutTarget.stats.commissionDue} € HT</strong>).
              </p>
              <div>
                <Label>Libellé de période (ex: 2026-11)</Label>
                <Input
                  value={payoutPeriod}
                  onChange={(e) => setPayoutPeriod(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setPayoutTarget(null)}>Annuler</Button>
              <Button onClick={handleCreatePayout} disabled={creatingPayout}>
                {creatingPayout ? "Création…" : "Générer le lot"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Modale Marquer Payé */}
      <Dialog open={!!markingPaid} onOpenChange={(o) => !o && setMarkingPaid(null)}>
        {markingPaid && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirmer le virement SEPA ({markingPaid.period_label})</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 text-sm">
              <p className="font-mono tabular-nums">
                Montant TTC : <strong>{Number(markingPaid.amount_ttc).toLocaleString("fr-BE")} €</strong>
              </p>
              <div>
                <Label>Référence virement SEPA (optionnel)</Label>
                <Input
                  value={sepaRef}
                  onChange={(e) => setSepaRef(e.target.value)}
                  placeholder="SEPA-202612-001"
                  className="font-mono"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setMarkingPaid(null)}>Annuler</Button>
              <Button onClick={handleMarkPaid} disabled={payoutActionLoading}>
                {payoutActionLoading ? "Enregistrement…" : "Confirmer le paiement"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
