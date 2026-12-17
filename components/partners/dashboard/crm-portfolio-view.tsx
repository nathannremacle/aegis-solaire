"use client"

import * as React from "react"
import { useOptimistic, useTransition, useState, useMemo } from "react"
import Image from "next/image"
import {
  MapPin,
  Zap,
  Phone,
  Mail,
  MessageCircle,
  UserPlus,
  ShieldAlert,
  LayoutGrid,
  List,
  Building2,
  Search,
  X,
  ArrowUpDown,
  RotateCcw,
  SlidersHorizontal,
  Calendar,
  ChevronRight,
  ChevronDown,
  Eye,
  Home,
  FileText,
  CheckCircle2,
  TrendingUp,
  Compass,
  Sparkles,
  Check,
  BatteryCharging,
  Sun,
  Send,
  Loader2,
} from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { calculateMarketplaceFinancials } from "@/lib/marketplace-pricing"
import {
  getLeadLocationInfo,
  formatRoundedCurrency,
  formatLeadUnlockDate,
  getRoofMaterialLabel,
  getTimeframeLabel,
  getOwnershipLabel,
  resolveLeadBatteryInterest,
} from "@/lib/lead-display-helpers"
import { getLeadVerificationSummary } from "@/lib/lead-verification-display"
import {
  extractGoogleSolarFromMetadata,
  GOOGLE_SOLAR_ATTRIBUTION,
  isGoogleSolarUsable,
} from "@/lib/google-solar"
import { LeadInspectionDrawer } from "./lead-inspection-drawer"
import { CrmInteractiveTour } from "./crm-interactive-tour"
import { downloadLeadVCard, buildWhatsAppLink } from "./lib/vcard-export"
import { CustomSelect } from "@/components/ui/custom-select"

const STORAGE_KEY_CRM_TUTORIAL_DISMISSED = "aegis_crm_tour_dismissed_v1"

// Images solaires dédiées haute définition (couleur froide/acier B2B, couleur chaude/terracotta B2C)
const B2B_SOLAR_IMAGE = "/solar/b2b-lead-preview.jpg"
const B2C_SOLAR_IMAGE = "/solar/b2c-lead-preview.jpg"

export const PIPELINE_STAGES = [
  {
    id: "to_contact",
    label: "À contacter",
    color: "amber",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border border-amber-300 dark:border-amber-800",
    pillActiveClass: "bg-amber-600 text-white border-amber-600 shadow-2xs font-bold",
  },
  {
    id: "contacted",
    label: "Contacté",
    color: "slate",
    badgeClass: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700",
    pillActiveClass: "bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 border-slate-800 font-bold shadow-2xs",
  },
  {
    id: "meeting_scheduled",
    label: "RDV fixé",
    color: "blue",
    badgeClass: "bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300 border border-blue-300 dark:border-blue-800",
    pillActiveClass: "bg-blue-600 text-white border-blue-600 shadow-2xs font-bold",
  },
  {
    id: "quote_sent",
    label: "Devis envoyé",
    color: "purple",
    badgeClass: "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border border-purple-300 dark:border-purple-800",
    pillActiveClass: "bg-purple-600 text-white border-purple-600 shadow-2xs font-bold",
  },
  {
    id: "won",
    label: "Devis signé",
    color: "emerald",
    badgeClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800",
    pillActiveClass: "bg-emerald-600 text-white border-emerald-600 shadow-2xs font-bold",
  },
  {
    id: "lost",
    label: "Perdu",
    color: "zinc",
    badgeClass: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700",
    pillActiveClass: "bg-zinc-600 text-white border-zinc-600 shadow-2xs font-semibold",
  },
] as const

const SORT_OPTIONS = [
  { value: "recent", label: "Plus récents (débloqués)" },
  { value: "status", label: "Statut commercial" },
  { value: "power_desc", label: "Puissance max (kWc)" },
  { value: "margin_desc", label: "Marge max (€)" },
  { value: "alpha", label: "Nom client (A-Z)" },
]

const SORT_SHORT_LABELS: Record<string, string> = {
  recent: "Récents",
  status: "Statut",
  power_desc: "kWc max",
  margin_desc: "Marge max",
  alpha: "A-Z",
}

const PROVINCE_OPTIONS = [
  { value: "ALL", label: "Toute la Belgique" },
  { value: "bruxelles", label: "Bruxelles-Capitale" },
  { value: "brabant_wallon", label: "Brabant Wallon" },
  { value: "liege", label: "Liège" },
  { value: "namur", label: "Namur" },
  { value: "hainaut", label: "Hainaut" },
  { value: "luxembourg", label: "Luxembourg" },
]

interface CrmPortfolioViewProps {
  purchases: any[]
  onOpenDispute: (purchase: any) => void
  onExploreMarketplace?: () => void
  onOpenExpertModal?: (lead?: any) => void
  onUpdateStatus?: (purchaseId: string, newStatus: string) => void
}

export function CrmPortfolioView({
  purchases,
  onOpenDispute,
  onExploreMarketplace,
  onOpenExpertModal,
  onUpdateStatus,
}: CrmPortfolioViewProps) {
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid")
  const [searchQuery, setSearchQuery] = useState("")
  const [segmentFilter, setSegmentFilter] = useState<"ALL" | "B2B" | "B2C">("ALL")
  const [selectedProvince, setSelectedProvince] = useState<string>("ALL")
  const [selectedStage, setSelectedStage] = useState<string>("ALL")
  const [sortBy, setSortBy] = useState<"recent" | "power_desc" | "margin_desc" | "status" | "alpha">("recent")
  const [, startTransition] = useTransition()
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [selectedLeadForDrawer, setSelectedLeadForDrawer] = useState<any | null>(null)
  const [showTutorial, setShowTutorial] = useState(false)
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false)
  const [introModalItem, setIntroModalItem] = useState<any | null>(null)
  const [introSlot, setIntroSlot] = useState("Demain ou après-demain (créneau 10 min)")
  const [introMessage, setIntroMessage] = useState("")
  const [introSendSms, setIntroSendSms] = useState(true)
  const [isSendingIntro, setIsSendingIntro] = useState(false)

  React.useEffect(() => {
    if (!isMobileFilterOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileFilterOpen(false)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [isMobileFilterOpen])

  // État local synchronisé avec les props pour persister les mutations après l'achèvement de la transition
  const [internalPurchases, setInternalPurchases] = useState<any[]>(purchases)

  React.useEffect(() => {
    setInternalPurchases(purchases)
  }, [purchases])

  // Détection 1ère visite : affiche le tutoriel CRM si non encore masqué
  React.useEffect(() => {
    try {
      const isDismissed = localStorage.getItem(STORAGE_KEY_CRM_TUTORIAL_DISMISSED)
      if (!isDismissed) {
        setShowTutorial(true)
      }
    } catch {
      // localStorage non disponible
    }
  }, [])

  const handleDismissTutorial = () => {
    setShowTutorial(false)
    try {
      localStorage.setItem(STORAGE_KEY_CRM_TUTORIAL_DISMISSED, "true")
    } catch {
      // ignore
    }
  }

  // React 19 Optimistic UI : changement de colonne instantané sans attendre le serveur
  const [optimisticPurchases, setOptimisticStatus] = useOptimistic(
    internalPurchases,
    (state: any[], { targetId, newStatus }: { targetId: string; newStatus: string }) =>
      state.map((item) => {
        const match =
          (item.purchase_id && item.purchase_id === targetId) ||
          (item.id && item.id === targetId) ||
          (item.lead_id && item.lead_id === targetId)
        return match ? { ...item, pipeline_status: newStatus } : item
      })
  )

  const handleStatusChange = (itemOrId: any, newStatus: string) => {
    const targetId =
      typeof itemOrId === "string"
        ? itemOrId
        : itemOrId?.purchase_id || itemOrId?.id || itemOrId?.lead_id

    if (!targetId) {
      toast.error("Identifiant du dossier introuvable.")
      return
    }

    setUpdatingId(targetId)

    startTransition(async () => {
      // 1. Mise à jour optimiste immédiate (<1ms)
      setOptimisticStatus({ targetId, newStatus })

      try {
        const res = await fetch("/api/partners/pipeline-status", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purchaseId: targetId, pipeline_status: newStatus }),
        })

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}))
          toast.error(errData.error || "Erreur lors de la mise à jour du statut commercial.")
          return
        }

        // 2. Commit permanent dans l'état local pour ne pas régresser à la fin de la transition
        setInternalPurchases((prev) =>
          prev.map((item) => {
            const match =
              (item.purchase_id && item.purchase_id === targetId) ||
              (item.id && item.id === targetId) ||
              (item.lead_id && item.lead_id === targetId)
            return match ? { ...item, pipeline_status: newStatus } : item
          })
        )

        // 3. Notification au shell parent pour synchronisation globale
        onUpdateStatus?.(targetId, newStatus)

        // 4. Synchronisation du drawer s'il est ouvert sur ce dossier
        setSelectedLeadForDrawer((prev: any) => {
          if (!prev) return null
          const match =
            (prev.purchase_id && prev.purchase_id === targetId) ||
            (prev.id && prev.id === targetId) ||
            (prev.lead_id && prev.lead_id === targetId)
          return match ? { ...prev, pipeline_status: newStatus } : prev
        })

        const stageObj = PIPELINE_STAGES.find((s) => s.id === newStatus)
        toast.success(`Dossier mis à jour : ${stageObj?.label || newStatus}`)
      } catch {
        toast.error("Échec réseau lors de la mise à jour.")
      } finally {
        setUpdatingId(null)
      }
    })
  }

  const openWrittenIntroModal = (item: any) => {
    const cityLabel = item.city || "votre commune"
    setIntroModalItem(item)
    setIntroSlot("Demain entre 10 h et 12 h ou fin d'après-midi (appel rapide 10 min)")
    setIntroMessage(
      `Bonjour ${item.first_name || ""}, suite à votre demande sur Aegis Solaire à ${cityLabel}, nous préparons votre étude personnalisée (matériel Tier-1 & conformité RGIE). Quel créneau vous convient pour faire le point ?`.trim()
    )
    setIntroSendSms(true)
  }

  const handleSendWrittenIntro = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!introModalItem) return
    const targetId = introModalItem.purchase_id || introModalItem.id || introModalItem.lead_id
    if (!targetId) return

    setIsSendingIntro(true)
    try {
      const res = await fetch(`/api/partners/purchases/${targetId}/intro`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-request": "true",
        },
        body: JSON.stringify({
          proposedSlot: introSlot,
          customMessage: introMessage,
          sendSms: introSendSms,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || "Impossible d'envoyer le premier contact écrit.")
      }

      setInternalPurchases((prev: any[]) =>
        prev.map((p: any) => {
          const match =
            (p.purchase_id && p.purchase_id === targetId) ||
            (p.id && p.id === targetId) ||
            (p.lead_id && p.lead_id === targetId)
          return match
            ? {
                ...p,
                pipeline_status: json.pipelineStatus || "contacted",
                first_written_intro_sent_at: json.sentAt || new Date().toISOString(),
              }
            : p
        })
      )
      onUpdateStatus?.(targetId, json.pipelineStatus || "contacted")
      toast.success("1er contact écrit certifié Aegis envoyé au prospect !")
      setIntroModalItem(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'envoi")
    } finally {
      setIsSendingIntro(false)
    }
  }

  // Comptages des segments pour les bulles de filtres
  const counts = useMemo(() => {
    let b2b = 0
    let b2c = 0
    const stageCounts: Record<string, number> = {
      to_contact: 0,
      contacted: 0,
      meeting_scheduled: 0,
      quote_sent: 0,
      won: 0,
      lost: 0,
    }

    optimisticPurchases.forEach((p) => {
      const seg = p.segment || (p.leads && p.leads.segment)
      if (seg === "B2B") b2b++
      else if (seg === "B2C") b2c++

      const st = p.pipeline_status || "to_contact"
      if (stageCounts[st] !== undefined) {
        stageCounts[st]++
      }
    })

    return {
      all: optimisticPurchases.length,
      b2b,
      b2c,
      stages: stageCounts,
    }
  }, [optimisticPurchases])

  const stageFilterOptions = useMemo(
    () => [
      { value: "ALL", label: "Tous les statuts", badge: counts.all },
      ...PIPELINE_STAGES.map((s) => ({
        value: s.id,
        label: s.label,
        badge: counts.stages[s.id] || 0,
      })),
    ],
    [counts]
  )

  const tablePipelineOptions = useMemo(
    () =>
      PIPELINE_STAGES.map((s) => ({
        value: s.id,
        label: s.label,
      })),
    []
  )

  // Filtrage et Tri des dossiers en portefeuille
  const filteredPurchases = useMemo(() => {
    let result = optimisticPurchases.filter((item) => {
      const seg = item.segment || (item.leads && item.leads.segment)
      if (segmentFilter !== "ALL" && seg !== segmentFilter) return false

      const prov = item.province || (item.leads && item.leads.province)
      if (selectedProvince !== "ALL" && prov?.toLowerCase() !== selectedProvince.toLowerCase()) {
        return false
      }

      const st = item.pipeline_status || "to_contact"
      if (selectedStage !== "ALL" && st !== selectedStage) {
        return false
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim()
        const fullName = `${item.first_name || ""} ${item.last_name || ""}`.toLowerCase()
        const company = (item.company || "").toLowerCase()
        const email = (item.email || "").toLowerCase()
        const phone = (item.phone || "").toLowerCase()
        const city = (item.city || "").toLowerCase()
        const postal = (item.postal_code || item.masked_postal_code || "").toLowerCase()
        const address = (item.site_address || "").toLowerCase()

        if (
          !fullName.includes(q) &&
          !company.includes(q) &&
          !email.includes(q) &&
          !phone.includes(q) &&
          !city.includes(q) &&
          !postal.includes(q) &&
          !address.includes(q)
        ) {
          return false
        }
      }

      return true
    })

    // Tri
    result = [...result].sort((a, b) => {
      const aSurface = Math.max(0, Number(a.surface_area || a.surface_area_m2) || 0)
      const bSurface = Math.max(0, Number(b.surface_area || b.surface_area_m2) || 0)
      const aFin = calculateMarketplaceFinancials({
        segment: a.segment,
        surfaceArea: aSurface,
        surfaceType: a.surface_type,
        roofMaterial: a.roof_material,
        annualBill: Number(a.annual_electricity_bill || a.annual_bill_eur) || 0,
        estimatedPowerKwc: a.estimated_power_kwc,
        projectDetails: a.project_details ?? a.message,
        qualificationMetadata: a.qualification_metadata,
      })
      const bFin = calculateMarketplaceFinancials({
        segment: b.segment,
        surfaceArea: bSurface,
        surfaceType: b.surface_type,
        roofMaterial: b.roof_material,
        annualBill: Number(b.annual_electricity_bill || b.annual_bill_eur) || 0,
        estimatedPowerKwc: b.estimated_power_kwc,
        projectDetails: b.project_details ?? b.message,
        qualificationMetadata: b.qualification_metadata,
      })

      if (sortBy === "power_desc") return bFin.estimatedPowerKwc - aFin.estimatedPowerKwc
      if (sortBy === "margin_desc") return bFin.estimatedInstallerMargin - aFin.estimatedInstallerMargin

      if (sortBy === "status") {
        const stageOrder: Record<string, number> = {
          to_contact: 1,
          contacted: 2,
          meeting_scheduled: 3,
          quote_sent: 4,
          won: 5,
          lost: 6,
        }
        const aOrd = stageOrder[a.pipeline_status || "to_contact"] || 99
        const bOrd = stageOrder[b.pipeline_status || "to_contact"] || 99
        return aOrd - bOrd
      }

      if (sortBy === "alpha") {
        const aName = (a.company || `${a.last_name || ""} ${a.first_name || ""}`).toLowerCase()
        const bName = (b.company || `${b.last_name || ""} ${b.first_name || ""}`).toLowerCase()
        return aName.localeCompare(bName)
      }

      // Par défaut : plus récents achats
      const aTime = a.purchased_at ? new Date(a.purchased_at).getTime() : 0
      const bTime = b.purchased_at ? new Date(b.purchased_at).getTime() : 0
      return bTime - aTime
    })

    return result
  }, [optimisticPurchases, segmentFilter, selectedProvince, selectedStage, searchQuery, sortBy])

  // KPIs de portefeuille CRM
  const kpis = useMemo(() => {
    let totalPower = 0
    let wonCount = 0
    let totalContractValue = 0

    filteredPurchases.forEach((item) => {
      const surfaceArea = Math.max(0, Number(item.surface_area || item.surface_area_m2) || 0)
      const annualBill = Math.max(0, Number(item.annual_electricity_bill || item.annual_bill_eur) || 0)
      const cost = item.credits_spent ?? (item.segment === "B2B" ? 8 : 2)

      const financials = calculateMarketplaceFinancials({
        segment: item.segment,
        surfaceArea,
        surfaceType: item.surface_type,
        roofMaterial: item.roof_material,
        annualBill,
        creditCost: cost,
        estimatedPowerKwc: item.estimated_power_kwc,
        projectDetails: item.project_details ?? item.message,
        qualificationMetadata: item.qualification_metadata,
      })

      totalPower += financials.estimatedPowerKwc
      totalContractValue += financials.estimatedContractValue || 0

      if (item.pipeline_status === "won") {
        wonCount++
      }
    })

    const winRate =
      filteredPurchases.length > 0 ? Math.round((wonCount / filteredPurchases.length) * 100) : 0

    return {
      totalLeads: filteredPurchases.length,
      totalPower: Math.round(totalPower * 10) / 10,
      wonCount,
      winRate,
      totalContractValue,
    }
  }, [filteredPurchases])

  const resetFilters = () => {
    setSearchQuery("")
    setSegmentFilter("ALL")
    setSelectedProvince("ALL")
    setSelectedStage("ALL")
    setSortBy("recent")
  }

  const hasActiveFilters =
    searchQuery !== "" ||
    segmentFilter !== "ALL" ||
    selectedProvince !== "ALL" ||
    selectedStage !== "ALL" ||
    sortBy !== "recent"

  // État vide total du portefeuille (0 achat)
  if (optimisticPurchases.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        {/* Tutoriel interactif complet également accessible depuis l'état vide */}
        <CrmInteractiveTour
          isOpen={showTutorial}
          onClose={handleDismissTutorial}
          onExploreMarketplace={onExploreMarketplace}
          hasPurchases={false}
        />

        <div className="rounded-2xl sm:rounded-3xl border border-border bg-card p-6 sm:p-14 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-secondary/80 border border-border">
            <Building2 className="h-7 w-7 sm:h-8 sm:w-8 text-muted-foreground" />
          </div>
          <h3 className="mt-4 sm:mt-5 text-base sm:text-lg font-bold text-foreground">
            Votre CRM est actuellement vide
          </h3>
          <p className="mt-2 text-xs sm:text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
            Débloquez des dossiers solaires qualifiés sur la Marketplace pour obtenir leurs coordonnées
            directes vérifiées et piloter vos relances commerciales ici.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3 mt-5 sm:mt-6">
            <Button
              size="default"
              variant="outline"
              onClick={() => setShowTutorial(true)}
              className="min-h-[44px] rounded-xl border-border text-foreground font-semibold text-xs px-4 shadow-2xs cursor-pointer hover:bg-secondary"
            >
              <Compass className="h-4 w-4 mr-1.5 text-accent" />
              <span>Visite guidée du CRM</span>
            </Button>
            {onExploreMarketplace && (
              <Button
                size="default"
                onClick={onExploreMarketplace}
                className="min-h-[44px] rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs px-5 shadow-xs cursor-pointer"
              >
                <span>Accéder à la Marketplace des chantiers</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    )
  }

  const activeMobileFilterCount =
    (segmentFilter !== "ALL" ? 1 : 0) +
    (selectedProvince !== "ALL" ? 1 : 0) +
    (selectedStage !== "ALL" ? 1 : 0) +
    (sortBy !== "recent" ? 1 : 0)

  const selectedProvinceLabel =
    PROVINCE_OPTIONS.find((p) => p.value === selectedProvince)?.label || "Province"
  const selectedStageMeta = PIPELINE_STAGES.find((s) => s.id === selectedStage)

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4">
      {/* ── 0. Visite Guidée Interactive de Mon CRM (Modal pas à pas) ── */}
      <CrmInteractiveTour
        isOpen={showTutorial}
        onClose={handleDismissTutorial}
        onExploreMarketplace={onExploreMarketplace}
        hasPurchases={optimisticPurchases.length > 0}
      />
      {/* ── 1. Barre de Contrôle Unifiée (Compacte Mobile < md, Complète Desktop >= md) ── */}
      <div className="rounded-2xl border border-border bg-card p-3 sm:p-3.5 shadow-xs flex flex-col gap-2.5 sm:gap-3">
        {/* ── 1A. Barre Compacte Mobile (< md) ── */}
        <div className="flex flex-col gap-2.5 md:hidden">
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Client, commune, tél..."
                className="w-full h-11 rounded-xl border border-border bg-card pl-9 pr-9 py-2 text-[15px] text-foreground placeholder:text-muted-foreground outline-hidden focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                aria-label="Rechercher un dossier client"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Effacer la recherche"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className={`relative shrink-0 min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                activeMobileFilterCount > 0
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-card text-foreground hover:bg-secondary"
              }`}
              aria-label="Filtrer et trier vos dossiers"
            >
              <SlidersHorizontal className="h-4 w-4 shrink-0" />
              <span>Filtres</span>
              {activeMobileFilterCount > 0 && (
                <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 font-mono text-[10px] font-bold text-primary-foreground tabular-nums">
                  {activeMobileFilterCount}
                </span>
              )}
            </button>

            <div className="inline-flex items-center rounded-xl border border-border bg-secondary p-0.5 shrink-0 min-h-[44px]">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`rounded-lg min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label="Vue grille"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg min-h-[38px] min-w-[38px] inline-flex items-center justify-center transition-colors cursor-pointer ${
                  viewMode === "table"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                aria-label="Vue liste dense"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 overscroll-x-contain">
            <button
              type="button"
              onClick={() => setSegmentFilter("ALL")}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full px-3 text-xs font-bold transition-all cursor-pointer ${
                segmentFilter === "ALL"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
              }`}
            >
              <span>Tous</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  segmentFilter === "ALL" ? "text-primary-foreground/85" : "text-muted-foreground"
                }`}
              >
                ({counts.all})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSegmentFilter("B2B")}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full px-3 text-xs font-bold transition-all cursor-pointer ${
                segmentFilter === "B2B"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
              }`}
            >
              <span>B2B</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  segmentFilter === "B2B" ? "text-primary-foreground/85" : "text-muted-foreground"
                }`}
              >
                ({counts.b2b})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSegmentFilter("B2C")}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full px-3 text-xs font-bold transition-all cursor-pointer ${
                segmentFilter === "B2C"
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
              }`}
            >
              <span>B2C</span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  segmentFilter === "B2C" ? "text-primary-foreground/85" : "text-muted-foreground"
                }`}
              >
                ({counts.b2c})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full border px-3 text-xs font-semibold cursor-pointer ${
                selectedStage !== "ALL"
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <TrendingUp className="h-3 w-3 shrink-0" />
              <span>{selectedStageMeta ? selectedStageMeta.label : "Statut"}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full border px-3 text-xs font-semibold cursor-pointer ${
                selectedProvince !== "ALL"
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <MapPin className="h-3 w-3 shrink-0" />
              <span>{selectedProvince === "ALL" ? "Wallonie" : selectedProvinceLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMobileFilterOpen(true)}
              className={`shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full border px-3 text-xs font-semibold cursor-pointer ${
                sortBy !== "recent"
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <ArrowUpDown className="h-3 w-3 shrink-0" />
              <span>{SORT_SHORT_LABELS[sortBy] || "Trier"}</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenExpertModal?.(null)}
              className="shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/10 px-3 text-xs font-bold text-foreground cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-accent shrink-0" />
              <span>Expert</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="shrink-0 whitespace-nowrap min-h-[34px] inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2.5 text-xs font-semibold text-accent cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Effacer</span>
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-border/70 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium truncate">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <span className="font-mono tabular-nums truncate">
                <strong className="text-foreground font-bold">{kpis.totalLeads}</strong>{" "}
                dossier{kpis.totalLeads > 1 ? "s" : ""} ·{" "}
                <strong className="text-foreground font-bold">
                  {Math.round(kpis.totalPower).toLocaleString("fr-BE")}
                </strong>{" "}
                kWc ·{" "}
                <strong className="text-emerald-700 dark:text-emerald-400 font-bold">
                  {kpis.wonCount}
                </strong>{" "}
                signé{kpis.wonCount > 1 ? "s" : ""}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              className="shrink-0 inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-foreground hover:text-accent cursor-pointer"
            >
              <Compass className="h-3 w-3 text-accent shrink-0" />
              <span>Guide</span>
            </button>
          </div>
        </div>

        {/* ── 1B. Barre Complète Desktop (>= md) ── */}
        <div className="hidden md:flex md:flex-col md:gap-3">
        {/* Ligne 1 : Segments avec compteurs, Province, Statut Pipeline, Recherche, Tri et Switcher Grille/Tableau */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Segments + Province + Statut Pipeline */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Segment switch avec bulles de comptage */}
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSegmentFilter("ALL")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  segmentFilter === "ALL"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
                }`}
              >
                <span>Tous</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono tabular-nums ${
                    segmentFilter === "ALL" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {counts.all}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSegmentFilter("B2B")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  segmentFilter === "B2B"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
                }`}
              >
                <span>B2B Tertiaire</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono tabular-nums ${
                    segmentFilter === "B2B" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {counts.b2b}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSegmentFilter("B2C")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  segmentFilter === "B2C"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "border border-border bg-card text-foreground hover:bg-secondary font-semibold"
                }`}
              >
                <span>B2C Débloqué</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono tabular-nums ${
                    segmentFilter === "B2C" ? "bg-primary-foreground/20 text-primary-foreground" : "bg-secondary text-muted-foreground"
                  }`}
                >
                  {counts.b2c}
                </span>
              </button>
            </div>

            {/* Province CustomSelect stylisé comme le bouton */}
            <CustomSelect
              value={selectedProvince}
              onChange={(val) => setSelectedProvince(val)}
              options={PROVINCE_OPTIONS}
              icon={MapPin}
              ariaLabel="Filtrer par province"
            />

            {/* Filtre Statut Pipeline CustomSelect stylisé comme le bouton */}
            <CustomSelect
              value={selectedStage}
              onChange={(val) => setSelectedStage(val)}
              options={stageFilterOptions}
              icon={TrendingUp}
              ariaLabel="Filtrer par statut commercial"
            />
          </div>

          {/* Recherche, Tri & Switcher Grille / Tableau */}
          <div className="flex flex-wrap items-center gap-2 flex-1 lg:max-w-2xl justify-end">
            {/* Recherche textuelle compacte */}
            <div className="relative flex-1 min-w-[180px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Client, commune, tél, email..."
                className="w-full rounded-xl border border-border bg-card pl-8.5 pr-8 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-hidden focus:border-primary focus:ring-1 focus:ring-primary h-9 transition-all"
                aria-label="Rechercher un dossier client"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Effacer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Tri CustomSelect au style identique au bouton */}
            <CustomSelect
              value={sortBy}
              onChange={(val) => setSortBy(val as any)}
              options={SORT_OPTIONS}
              icon={ArrowUpDown}
              ariaLabel="Trier les dossiers"
            />

            {/* Bouton Visite guidée CRM */}
            <button
              type="button"
              onClick={() => setShowTutorial(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-secondary px-3 h-9 text-xs font-semibold text-foreground transition-all cursor-pointer shadow-2xs hover:border-accent/40"
              title="Lancer le tutoriel interactif complet de Mon CRM"
            >
              <Compass className="h-3.5 w-3.5 text-accent shrink-0" />
              <span className="hidden sm:inline">Guide CRM</span>
            </button>

            {/* Bouton Aide Expert & Étude */}
            <button
              type="button"
              onClick={() => onOpenExpertModal?.(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 px-3 h-9 text-xs font-bold text-foreground transition-all cursor-pointer shadow-2xs"
              title="Demander l'aide d'un expert Aegis Solaire (% projet à négocier selon l'envergure)"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>Aide Expert &amp; Étude</span>
            </button>

            {/* Switcher Grille / Tableau */}
            <div className="inline-flex items-center rounded-xl border border-border bg-secondary p-0.5 h-9">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Vue grille (Cartes)"
                aria-label="Vue grille"
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  viewMode === "table"
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
                title="Vue liste dense"
                aria-label="Vue liste dense"
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Ligne 2 : Statut opérationnel épuré avec KPIs */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-border/70 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-muted-foreground font-medium">
            <span className="flex items-center gap-1.5 text-foreground">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              <strong className="font-mono text-foreground font-bold tabular-nums">
                {kpis.totalLeads}
              </strong>{" "}
              dossier{kpis.totalLeads > 1 ? "s" : ""} en portefeuille
            </span>

            <span className="text-border">|</span>

            <span className="flex items-center gap-1 font-mono text-foreground">
              <Zap className="h-3.5 w-3.5 text-foreground shrink-0" />
              <strong className="text-foreground font-bold tabular-nums">
                {Math.round(kpis.totalPower).toLocaleString("fr-BE")}
              </strong>{" "}
              kWc cumulés
            </span>

            <span className="text-border">|</span>

            <span className="flex items-center gap-1 font-mono text-foreground">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <strong className="text-emerald-700 dark:text-emerald-400 font-bold tabular-nums">
                {kpis.wonCount}
              </strong>{" "}
              signé{kpis.wonCount > 1 ? "s" : ""} ({kpis.winRate}%)
            </span>

            <span className="text-border">|</span>

            <span className="text-foreground font-mono">
              <strong className="tabular-nums">
                ~{Math.round(kpis.totalContractValue / 1000).toLocaleString("fr-BE")} k€
              </strong>{" "}
              volume estimé
            </span>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold text-accent hover:underline cursor-pointer self-start sm:self-auto"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Réinitialiser les filtres</span>
            </button>
          )}
        </div>
        </div>
      </div>

      {/* ── 2. Rendu des Dossiers : Grille de Cartes Réalistes ou Tableau Haute Densité ── */}
      {filteredPurchases.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-12 text-center shadow-xs">
          <SlidersHorizontal className="mx-auto h-9 w-9 text-muted-foreground/60" />
          <h3 className="mt-3 text-base font-bold text-foreground">Aucun dossier avec ces filtres</h3>
          <p className="mt-1 text-xs text-muted-foreground max-w-sm mx-auto">
            Élargissez votre recherche ou sélectionnez un autre statut commercial.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={resetFilters}
            className="mt-4 text-xs font-semibold cursor-pointer border-border"
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
            Afficher tous les dossiers
          </Button>
        </div>
      ) : viewMode === "grid" ? (
        /* ── Vue Grille : Cartes Photographiques en Lignes de 2 (2 Colonnes) ── */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
          {filteredPurchases.map((item, index) => {
            const itemId = item.purchase_id || item.id || item.lead_id
            return (
              <CrmPortfolioCard
                key={itemId}
                item={item}
                index={index}
                isPending={updatingId === itemId}
                onInspect={() => setSelectedLeadForDrawer({ ...item, already_purchased: true })}
                onStatusChange={(newStatus) => handleStatusChange(item, newStatus)}
                onOpenDispute={() => onOpenDispute(item)}
                onOpenExpertModal={() => onOpenExpertModal?.(item)}
                onOpenWrittenIntro={() => openWrittenIntroModal(item)}
              />
            )
          })}
        </div>
      ) : (
        /* ── Vue Liste Dense Haute-Productivité (Natif Cartes Mobile < md, Tableau Desktop >= md) ── */
        <>
          <div className="flex flex-col gap-2.5 md:hidden">
            {filteredPurchases.map((item) => {
              const isB2B = item.segment === "B2B"
              const rawSurfaceArea = Math.max(0, Number(item.surface_area || item.surface_area_m2) || 0)
              const rawAnnualBill = Math.max(0, Number(item.annual_electricity_bill || item.annual_bill_eur) || 0)
              const cost = item.credits_spent ?? (isB2B ? 9 : 3)
              const financials = calculateMarketplaceFinancials({
                segment: item.segment,
                surfaceArea: rawSurfaceArea,
                surfaceType: item.surface_type,
                roofMaterial: item.roof_material,
                annualBill: rawAnnualBill,
                creditCost: cost,
                estimatedPowerKwc: item.estimated_power_kwc,
                projectDetails: item.project_details ?? item.message,
                qualificationMetadata: item.qualification_metadata,
              })
              const location = getLeadLocationInfo(item)
              const powerKwc = financials.estimatedPowerKwc
              const marginText = formatRoundedCurrency(financials.estimatedInstallerMargin || 0)
              const batteryStatus = financials.includesBattery
                ? "oui"
                : resolveLeadBatteryInterest(item)
              const mobileSolar = extractGoogleSolarFromMetadata(item)
              const hasMobileSolar = isGoogleSolarUsable(mobileSolar)

              return (
                <div
                  key={item.purchase_id || item.id}
                  onClick={() => setSelectedLeadForDrawer({ ...item, already_purchased: true })}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      setSelectedLeadForDrawer({ ...item, already_purchased: true })
                    }
                  }}
                  className="rounded-2xl border border-border bg-card p-3.5 shadow-xs flex flex-col gap-2.5 cursor-pointer hover:border-primary/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            isB2B
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-foreground border border-border"
                          }`}
                        >
                          {isB2B ? "B2B Débloqué" : "B2C Débloqué"}
                        </span>
                        {hasMobileSolar && (
                          <span
                            title={GOOGLE_SOLAR_ATTRIBUTION}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            <Sun className="h-3 w-3 shrink-0" />
                            <span>Vérifié Google Solar</span>
                          </span>
                        )}
                        {batteryStatus === "oui" && (
                          <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold bg-accent-solar/15 text-accent-solar border border-accent-solar/30">
                            <BatteryCharging className="h-3 w-3 shrink-0" />
                            <span>Batterie</span>
                          </span>
                        )}
                        {batteryStatus === "hesite" && (
                          <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold bg-secondary text-muted-foreground border border-border">
                            <BatteryCharging className="h-3 w-3 shrink-0" />
                            <span>Batterie ?</span>
                          </span>
                        )}
                      </div>
                      <h3 className="font-bold text-sm text-foreground truncate mt-1">
                        {item.company ? `${item.company} — ` : ""}
                        {item.first_name} {item.last_name}
                      </h3>
                      <p className="text-xs text-muted-foreground truncate">
                        {location.fullTitle} · {location.provinceLabel}
                      </p>
                      {hasMobileSolar && mobileSolar && (
                        <p
                          title={GOOGLE_SOLAR_ATTRIBUTION}
                          className="text-[10.5px] font-mono tabular-nums text-primary truncate mt-0.5"
                        >
                          {financials.normalizedSurfaceAreaM2} m² · {mobileSolar.dominantOrientationLabel ?? "Mesuré"}
                          {mobileSolar.dominantPitchDegrees != null ? ` · ${mobileSolar.dominantPitchDegrees}°` : ""}
                          {mobileSolar.estimatedAnnualAcKwhPerKwc ? ` · ~${mobileSolar.estimatedAnnualAcKwhPerKwc} kWh/kWc` : ""}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xl font-extrabold font-mono text-foreground tabular-nums">
                        {powerKwc > 0 ? powerKwc : "—"}
                      </span>
                      <span className="text-[11px] font-bold text-muted-foreground ml-1">kWc</span>
                      <span className="block font-mono text-xs font-bold text-accent tabular-nums">
                        {marginText}
                      </span>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between gap-2 pt-2 border-t border-border/60"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <CustomSelect
                      value={item.pipeline_status || "to_contact"}
                      onChange={(val) => handleStatusChange(item, val)}
                      options={tablePipelineOptions}
                      disabled={updatingId === (item.purchase_id || item.id || item.lead_id)}
                      size="sm"
                      triggerClassName="min-h-[38px] px-2.5 text-xs font-semibold"
                      contentClassName="min-w-[160px]"
                      ariaLabel="Modifier le statut commercial"
                    />
                    <span className="font-mono text-[11px] text-muted-foreground truncate">
                      {item.phone}
                    </span>
                  </div>

                  <div
                    className="grid grid-cols-4 gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <a
                      href={`tel:${item.phone}`}
                      className="min-h-[42px] rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground px-2 text-xs font-bold inline-flex items-center justify-center gap-1 shadow-2xs"
                    >
                      <Phone className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span>Appel</span>
                    </a>
                    <a
                      href={buildWhatsAppLink(item)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] rounded-xl border border-border bg-card hover:bg-secondary px-2 text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>WA</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setSelectedLeadForDrawer({ ...item, already_purchased: true })}
                      className="min-h-[42px] rounded-xl border border-border bg-card hover:bg-secondary px-2 text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span>Fiche</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExpertModal?.(item)}
                      className="min-h-[42px] rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 px-2 text-xs font-bold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-accent shrink-0" />
                      <span>Expert</span>
                    </button>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="hidden md:flex md:flex-col md:gap-1.5">
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-xs overscroll-x-contain">
            <table className="w-full min-w-[840px] text-left text-xs">
              <thead className="border-b border-border bg-secondary/60 text-[11px] font-bold uppercase text-muted-foreground sticky top-0">
                <tr>
                  <th className="px-4 py-3">Modèle</th>
                  <th className="px-4 py-3">Client / Contact</th>
                  <th className="px-4 py-3">Localisation</th>
                  <th className="px-4 py-3">Puissance</th>
                  <th className="px-4 py-3">Marge Estimée</th>
                  <th className="px-4 py-3">Statut Pipeline</th>
                  <th className="px-4 py-3 text-right">Actions directes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredPurchases.map((item) => {
                  const isB2B = item.segment === "B2B"
                  const rawSurfaceArea = Math.max(0, Number(item.surface_area || item.surface_area_m2) || 0)
                  const rawAnnualBill = Math.max(0, Number(item.annual_electricity_bill || item.annual_bill_eur) || 0)
                  const cost = item.credits_spent ?? (isB2B ? 9 : 3)

                  const financials = calculateMarketplaceFinancials({
                    segment: item.segment,
                    surfaceArea: rawSurfaceArea,
                    surfaceType: item.surface_type,
                    roofMaterial: item.roof_material,
                    annualBill: rawAnnualBill,
                    creditCost: cost,
                    estimatedPowerKwc: item.estimated_power_kwc,
                    projectDetails: item.project_details ?? item.message,
                    qualificationMetadata: item.qualification_metadata,
                  })

                  const location = getLeadLocationInfo(item)
                  const powerKwc = financials.estimatedPowerKwc
                  const annualBill = financials.normalizedAnnualBill
                  const batteryStatus = financials.includesBattery
                    ? "oui"
                    : resolveLeadBatteryInterest(item)
                  const tableSolar = extractGoogleSolarFromMetadata(item)
                  const hasTableSolar = isGoogleSolarUsable(tableSolar)

                  return (
                    <tr
                      key={item.purchase_id || item.id}
                      onClick={() => setSelectedLeadForDrawer({ ...item, already_purchased: true })}
                      className="hover:bg-secondary/50 transition-colors cursor-pointer group"
                    >
                      {/* Modèle Commercial */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            isB2B
                              ? "bg-primary text-primary-foreground"
                              : "bg-secondary text-foreground border border-border"
                          }`}
                        >
                          {isB2B ? "B2B Débloqué" : "B2C Débloqué"}
                        </span>
                      </td>

                      {/* Client / Contact */}
                      <td className="px-4 py-3 text-foreground font-medium">
                        <div className="font-bold group-hover:text-primary transition-colors">
                          {item.company ? `${item.company} — ` : ""}
                          {item.first_name} {item.last_name}
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {item.phone} • {item.email}
                        </div>
                      </td>

                      {/* Localisation */}
                      <td className="px-4 py-3 text-foreground">
                        <div className="font-semibold">{location.fullTitle}</div>
                        <div className="text-[11px] text-muted-foreground">{location.provinceLabel}</div>
                        {hasTableSolar && tableSolar && (
                          <div
                            title={GOOGLE_SOLAR_ATTRIBUTION}
                            className="text-[10px] font-mono tabular-nums text-primary truncate max-w-[195px]"
                          >
                            {financials.normalizedSurfaceAreaM2} m² · {tableSolar.dominantOrientationLabel ?? "Mesuré"}
                            {tableSolar.dominantPitchDegrees != null ? ` · ${tableSolar.dominantPitchDegrees}°` : ""}
                            {tableSolar.estimatedAnnualAcKwhPerKwc ? ` · ~${tableSolar.estimatedAnnualAcKwhPerKwc} kWh/kWc` : ""}
                          </div>
                        )}
                      </td>

                      {/* Puissance */}
                      <td className="px-4 py-3 text-foreground whitespace-nowrap">
                        <div className="flex items-baseline gap-1">
                          <span className="font-mono font-bold text-sm tabular-nums">
                            {powerKwc > 0 ? powerKwc : "—"}
                          </span>
                          <span className="text-[10px] font-semibold text-muted-foreground uppercase">
                            kWc
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {hasTableSolar && (
                            <span
                              title={GOOGLE_SOLAR_ATTRIBUTION}
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                            >
                              <Sun className="h-2.5 w-2.5 shrink-0" />
                              <span>Vérifié Google Solar</span>
                            </span>
                          )}
                          {batteryStatus === "oui" && (
                            <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold bg-accent-solar/15 text-accent-solar border border-accent-solar/30">
                              <BatteryCharging className="h-2.5 w-2.5 shrink-0" />
                              <span>Batterie</span>
                            </span>
                          )}
                          {batteryStatus === "hesite" && (
                            <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-secondary text-muted-foreground border border-border">
                              <BatteryCharging className="h-2.5 w-2.5 shrink-0" />
                              <span>Batterie ?</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Marge Estimée */}
                      <td className="px-4 py-3 text-foreground whitespace-nowrap">
                        <div className="font-mono font-bold text-accent tabular-nums">
                          {formatRoundedCurrency(financials.estimatedInstallerMargin)}
                        </div>
                        <div className="font-mono text-[10px] text-muted-foreground tabular-nums">
                          {annualBill > 0
                            ? `${annualBill.toLocaleString("fr-BE")} €/an (≈ ${financials.estimatedAnnualConsumptionKwh.toLocaleString("fr-BE")} kWh)`
                            : "Facture"}
                        </div>
                      </td>

                      {/* Statut Pipeline (CustomSelect interactif) */}
                      <td className="px-4 py-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <CustomSelect
                          value={item.pipeline_status || "to_contact"}
                          onChange={(val) => handleStatusChange(item, val)}
                          options={tablePipelineOptions}
                          disabled={updatingId === (item.purchase_id || item.id || item.lead_id)}
                          size="sm"
                          triggerClassName="h-7 px-2.5 text-xs font-semibold"
                          contentClassName="min-w-[160px]"
                          ariaLabel="Modifier le statut commercial"
                        />
                      </td>

                      {/* Actions directes */}
                      <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedLeadForDrawer({ ...item, already_purchased: true })}
                            className="h-8 px-2.5 rounded-lg text-xs font-semibold cursor-pointer border-border hover:bg-secondary text-foreground"
                          >
                            Inspecter
                          </Button>
                          <a
                            href={`tel:${item.phone}`}
                            className="inline-flex h-8 items-center justify-center rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/90 transition-colors shadow-2xs gap-1"
                            title="Appeler directement"
                          >
                            <Phone className="h-3.5 w-3.5 text-accent" />
                            <span>Appel</span>
                          </a>
                          <a
                            href={buildWhatsAppLink(item)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-secondary transition-colors"
                            title="WhatsApp"
                          >
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                          </a>
                          <button
                            type="button"
                            onClick={() => downloadLeadVCard(item)}
                            className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-secondary transition-colors cursor-pointer"
                            title="Exporter la vCard (.vcf)"
                          >
                            <UserPlus className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenExpertModal?.(item)}
                            className="inline-flex h-8 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 hover:bg-accent/20 px-2.5 text-xs font-bold text-foreground transition-colors gap-1 shadow-2xs cursor-pointer"
                            title="Demander l'aide d'un expert pour ce dossier (% projet à négocier)"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-accent" />
                            <span>Expert</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            </div>
          </div>
        </>
      )}

      {/* ── 3. Tiroir Latéral d'Inspection Rapide (Slide-over) ── */}
      {filteredPurchases.some((item) => isGoogleSolarUsable(extractGoogleSolarFromMetadata(item))) && (
        <p className="text-[11px] text-muted-foreground text-right">
          {GOOGLE_SOLAR_ATTRIBUTION}
        </p>
      )}
      {selectedLeadForDrawer && (
        <LeadInspectionDrawer
          lead={selectedLeadForDrawer}
          partnerCredits={0}
          isBuying={false}
          onClose={() => setSelectedLeadForDrawer(null)}
          onPurchase={() => {}}
          onRequestTopUp={() => {}}
          onRequestExpert={(lead) => onOpenExpertModal?.(lead)}
        />
      )}

      {/* ── 4. Bottom Sheet Filtres & Tri Mobile (< md) ── */}
      {isMobileFilterOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex items-end bg-foreground/60 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMobileFilterOpen(false)
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="crm-mobile-filter-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[85dvh] flex flex-col rounded-t-2xl border-t border-border bg-card shadow-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
          >
            <div className="shrink-0 px-4 pt-2 pb-3 border-b border-border bg-card">
              <div className="mx-auto mb-2 h-1 w-9 rounded-full bg-border" aria-hidden="true" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 id="crm-mobile-filter-title" className="text-base font-bold text-foreground">
                    Filtrer &amp; trier Mon CRM
                  </h2>
                  <p className="text-xs text-muted-foreground font-mono tabular-nums">
                    {filteredPurchases.length} dossier{filteredPurchases.length > 1 ? "s" : ""} en portefeuille
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer"
                  aria-label="Fermer les filtres"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 flex flex-col gap-5">
              {/* Segment */}
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Segment de dossier
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "ALL" as const, label: "Tous", count: counts.all },
                    { id: "B2B" as const, label: "B2B Tertiaire", count: counts.b2b },
                    { id: "B2C" as const, label: "B2C Débloqué", count: counts.b2c },
                  ].map((seg) => {
                    const isActive = segmentFilter === seg.id
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setSegmentFilter(seg.id)}
                        className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-bold flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                          isActive
                            ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span className="leading-tight">{seg.label}</span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isActive ? "text-primary-foreground/85" : "text-muted-foreground"
                          }`}
                        >
                          {seg.count}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Statut Pipeline */}
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Statut commercial
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStage("ALL")}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                      selectedStage === "ALL"
                        ? "border-primary bg-primary/5 text-primary font-bold ring-1 ring-primary/20"
                        : "border-border bg-card text-foreground hover:bg-secondary"
                    }`}
                  >
                    <span className="truncate">Tous les statuts</span>
                    {selectedStage === "ALL" && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                  </button>
                  {PIPELINE_STAGES.map((stage) => {
                    const isActive = selectedStage === stage.id
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        onClick={() => setSelectedStage(stage.id)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isActive
                            ? "border-primary bg-primary/5 text-primary font-bold ring-1 ring-primary/20"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span className="truncate">{stage.label}</span>
                        {isActive && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Province */}
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Province wallonne
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {PROVINCE_OPTIONS.map((prov) => {
                    const isActive = selectedProvince === prov.value
                    return (
                      <button
                        key={prov.value}
                        type="button"
                        onClick={() => setSelectedProvince(prov.value)}
                        className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isActive
                            ? "border-primary bg-primary/5 text-primary font-bold ring-1 ring-primary/20"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span className="truncate">{prov.label}</span>
                        {isActive && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Tri */}
              <div className="flex flex-col gap-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Ordre d&apos;affichage
                </span>
                <div className="flex flex-col gap-1.5">
                  {SORT_OPTIONS.map((opt) => {
                    const isActive = sortBy === opt.value
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSortBy(opt.value as any)}
                        className={`min-h-[44px] rounded-xl border px-3.5 py-2 text-xs font-semibold flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isActive
                            ? "border-primary bg-primary/5 text-primary font-bold"
                            : "border-border bg-card text-foreground hover:bg-secondary"
                        }`}
                      >
                        <span className="min-w-0">{opt.label}</span>
                        {isActive && <Check className="h-4 w-4 text-primary shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="shrink-0 border-t border-border bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] grid grid-cols-[auto_1fr] gap-2.5">
              <Button
                type="button"
                variant="outline"
                onClick={resetFilters}
                disabled={!hasActiveFilters}
                className="min-h-[44px] px-4 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Réinitialiser
              </Button>
              <Button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="min-h-[44px] rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-bold cursor-pointer"
              >
                Voir {filteredPurchases.length} dossier{filteredPurchases.length > 1 ? "s" : ""}
              </Button>
            </div>
          </div>
        </div>
      )}
      {/* ── 5. Modale 1er contact écrit certifié Aegis (Pont Écrit 1-Clic) ── */}
      <Dialog open={Boolean(introModalItem)} onOpenChange={(open) => !open && setIntroModalItem(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold text-foreground">
              <Send className="h-4 w-4 text-accent-solar shrink-0" />
              <span>1er contact écrit certifié Aegis</span>
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              Le client est prévenu sous bannière de confiance Aegis Solaire (e-mail + SMS optionnel) avec votre créneau avant votre appel. Le statut passe automatiquement sur <strong className="text-foreground">Contacté</strong>.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSendWrittenIntro} className="flex flex-col gap-4 pt-1">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="intro-slot" className="text-xs font-semibold text-foreground">
                Créneau d&apos;échange proposé
              </Label>
              <Input
                id="intro-slot"
                value={introSlot}
                onChange={(e) => setIntroSlot(e.target.value)}
                placeholder="ex. Demain entre 10 h et 12 h (appel 10 min)"
                className="text-sm"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="intro-message" className="text-xs font-semibold text-foreground">
                Message de présentation au prospect
              </Label>
              <Textarea
                id="intro-message"
                rows={4}
                value={introMessage}
                onChange={(e) => setIntroMessage(e.target.value)}
                className="text-sm"
              />
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer">
              <Checkbox
                checked={introSendSms}
                onCheckedChange={(c) => setIntroSendSms(c === true)}
              />
              <span className="text-xs text-foreground font-medium">
                Notifier aussi par SMS court Aegis (inclut votre n° et un lien Stop SMS)
              </span>
            </label>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIntroModalItem(null)}
                disabled={isSendingIntro}
                className="cursor-pointer"
              >
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={isSendingIntro}
                className="bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground font-bold cursor-pointer"
              >
                {isSendingIntro ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    <span>Envoi en cours…</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5 mr-1.5" />
                    <span>Envoyer au prospect</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/**
 * Composant Carte CRM (Reprend exactement le design et la grille de la carte Marketplace)
 */
function CrmPortfolioCard({
  item,
  index,
  isPending,
  onInspect,
  onStatusChange,
  onOpenDispute,
  onOpenExpertModal,
  onOpenWrittenIntro,
}: {
  item: any
  index: number
  isPending: boolean
  onInspect: () => void
  onStatusChange: (newStatus: string) => void
  onOpenDispute: () => void
  onOpenExpertModal?: (lead: any) => void
  onOpenWrittenIntro?: () => void
}) {
  const isB2B = item.segment === "B2B"
  const rawSurfaceArea = Math.max(0, Number(item.surface_area || item.surface_area_m2) || 0)
  const rawAnnualBill = Math.max(0, Number(item.annual_electricity_bill || item.annual_bill_eur) || 0)
  const cost = item.credits_spent ?? (isB2B ? 9 : 3)

  const financials = calculateMarketplaceFinancials({
    segment: item.segment,
    surfaceArea: rawSurfaceArea,
    surfaceType: item.surface_type,
    roofMaterial: item.roof_material,
    annualBill: rawAnnualBill,
    creditCost: cost,
    estimatedPowerKwc: item.estimated_power_kwc,
    projectDetails: item.project_details ?? item.message,
    qualificationMetadata: item.qualification_metadata,
  })

  const location = getLeadLocationInfo(item)
  const unlockedDateLabel = formatLeadUnlockDate(item.purchased_at || item.created_at)
  const powerKwc = financials.estimatedPowerKwc
  const surfaceArea = financials.normalizedSurfaceAreaM2
  const annualBill = financials.normalizedAnnualBill

  // Images dédiées cohérentes avec la marketplace
  const leadImage = isB2B ? B2B_SOLAR_IMAGE : B2C_SOLAR_IMAGE

  // Calculs financiers précis (sans arrondi grossier au millier en B2C)
  const minText = formatRoundedCurrency(financials.estimatedContractValueRange?.min || 0).replace("~", "")
  const maxText = formatRoundedCurrency(financials.estimatedContractValueRange?.max || 0).replace("~", "")
  const rangeText = `${minText} à ${maxText}`
  const marginText = formatRoundedCurrency(financials.estimatedInstallerMargin || 0)

  const rawRoof = getRoofMaterialLabel(item.roof_material)
  const roofDisplay = rawRoof === "Bac acier / Métallique" ? "Bac acier" : rawRoof
  const batteryStatus = financials.includesBattery
    ? "oui"
    : resolveLeadBatteryInterest(item)
  const cardSolar = extractGoogleSolarFromMetadata(item)
  const hasCardSolar = isGoogleSolarUsable(cardSolar)

  // Trouver l'étape actuelle
  const currentStage =
    PIPELINE_STAGES.find((s) => s.id === (item.pipeline_status || "to_contact")) || PIPELINE_STAGES[0]
  const verifSummary = getLeadVerificationSummary({
    segment: item.segment,
    phone: item.phone,
    email: item.email,
    postal_code: item.postal_code,
    company_vat: item.company_vat,
    phone_verified: item.phone_verified,
    phone_verification_method: item.phone_verification_method,
    phone_carrier: item.phone_carrier,
    phone_line_type: item.phone_line_type,
    email_verified: item.email_verified,
    email_delivery_status: item.email_delivery_status,
    qualification_metadata: item.qualification_metadata,
  })

  return (
    <div
      onClick={onInspect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onInspect()
        }
      }}
      className="group relative flex flex-col justify-between rounded-2xl sm:rounded-3xl border bg-card shadow-xs hover:shadow-md transition-all duration-300 cursor-pointer overflow-hidden text-left border-border hover:border-primary/30"
    >
      <div className="flex flex-col">
        {/* ── A. Photo de toiture avec badges superposés ── */}
        <div className="relative h-44 sm:h-52 w-full overflow-hidden bg-muted">
          <Image
            src={leadImage}
            alt={`Chantier solaire ${location.city}`}
            fill
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            priority={index < 3}
          />

          {/* Dégradé supérieur pour contraster les badges */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/10 to-black/35 pointer-events-none" />

          {/* Badges superposés en haut (mono-ligne sans collision) */}
          <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-3 sm:left-3 sm:right-3 flex items-center justify-between gap-2 pointer-events-none">
            {/* Badge Modèle */}
            <span className="inline-flex items-center rounded-full bg-primary text-primary-foreground text-[11px] sm:text-xs font-bold px-2.5 sm:px-3.5 py-1 sm:py-1.5 shadow-sm whitespace-nowrap">
              <span className="sm:hidden">{isB2B ? "B2B Débloqué" : "B2C Débloqué"}</span>
              <span className="hidden sm:inline">{isB2B ? "B2B • Client Direct" : "B2C • Débloqué"}</span>
            </span>

            {/* Badge Statut Commercial Actuel */}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full text-[11px] sm:text-xs font-bold px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-sm whitespace-nowrap ${currentStage.badgeClass}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" />
              <span>{currentStage.label}</span>
            </span>
          </div>

          {/* Flèche droite de prévisualisation (affordance visuelle) */}
          <div className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-black/30 hover:bg-black/50 text-white items-center justify-center backdrop-blur-xs transition-all pointer-events-none opacity-85 group-hover:opacity-100">
            <ChevronRight className="h-4 w-4" />
          </div>

          {/* Date de déblocage en bas à gauche */}
          <span className="absolute bottom-2 left-2.5 sm:bottom-2.5 sm:left-3 text-[10px] font-medium text-white/95 bg-black/60 backdrop-blur-xs px-2.5 py-0.5 rounded-full pointer-events-none flex items-center gap-1 whitespace-nowrap">
            <Calendar className="h-3 w-3 text-white/85 shrink-0" />
            <span>{unlockedDateLabel}</span>
          </span>

          {/* Mention discrète illustration */}
          <span className="hidden sm:inline-flex absolute bottom-2.5 right-3 text-[10px] font-medium text-white/90 bg-black/50 backdrop-blur-xs px-2.5 py-0.5 rounded-full pointer-events-none whitespace-nowrap">
            Coordonnées débloquées
          </span>
        </div>

        {/* ── B. Contenu de la Carte : Client, Puissance, Statut 1-Tap, Spécifications 2x2, Économie ── */}
        <div className="p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3">
          {/* Ligne 1 : Nom du client à gauche & Puissance kWc à droite */}
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-bold text-base sm:text-[17px] text-foreground tracking-tight leading-tight group-hover:text-primary transition-colors truncate min-w-0">
              {item.company ? `${item.company} — ` : ""}
              {item.first_name} {item.last_name}
            </h3>
            <div className="text-right shrink-0 flex items-baseline justify-end gap-1 pl-1.5">
              <span className="text-2xl sm:text-3xl font-extrabold text-foreground font-mono tracking-tight tabular-nums">
                {powerKwc > 0 ? powerKwc : "—"}
              </span>
              <span className="text-xs font-bold text-muted-foreground">kWc</span>
            </div>
          </div>

          {/* Ligne 2 : Localisation exacte sur toute la largeur */}
          <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5 -mt-0.5">
            <MapPin className="h-3.5 w-3.5 text-muted-foreground/80 shrink-0" />
            <span className="truncate">
              {item.site_address
                ? `${item.site_address}, ${location.city} (${item.postal_code || ""})`
                : `${location.fullTitle} • ${location.provinceLabel} (rue à confirmer)`}
            </span>
          </p>

          {(hasCardSolar || batteryStatus === "oui" || batteryStatus === "hesite") && (
            <div className="flex flex-wrap items-center gap-1.5">
              {hasCardSolar && (
                <span
                  title={verifSummary.roof3d?.detailLabel || GOOGLE_SOLAR_ATTRIBUTION}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap"
                >
                  <Sun className="h-3.5 w-3.5 shrink-0" />
                  <span>Vérifié Google Solar</span>
                </span>
              )}
              {batteryStatus === "oui" && (
                <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold bg-accent-solar/15 text-accent-solar border border-accent-solar/30">
                  <BatteryCharging className="h-3.5 w-3.5 shrink-0" />
                  <span>Batterie demandée</span>
                </span>
              )}
              {batteryStatus === "hesite" && (
                <span className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold bg-secondary text-foreground border border-border">
                  <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span>Batterie à étudier</span>
                </span>
              )}
            </div>
          )}

          {/* Ligne 3 : Sélecteur de statut commercial 1-Tap (Défilement fluide) */}
          <div className="flex flex-col gap-1" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span>STATUT PIPELINE</span>
                {isPending && (
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent animate-ping" />
                )}
              </span>
              <span className="text-muted-foreground font-semibold">
                {isPending ? "Mise à jour..." : "1 tap pour changer"}
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 overscroll-x-contain">
              {PIPELINE_STAGES.map((stage) => {
                const isActive = (item.pipeline_status || "to_contact") === stage.id
                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={isPending}
                    onClick={(e) => {
                      e.stopPropagation()
                      e.preventDefault()
                      if (!isActive) {
                        onStatusChange(stage.id)
                      }
                    }}
                    className={`min-h-[34px] rounded-lg border px-2.5 py-1 text-[11px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      isActive
                        ? stage.pillActiveClass
                        : "border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground font-medium"
                    } ${isPending ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    {stage.label}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ligne 4 : Grille Technique & Contact Direct 2x2 dans un encart clair dédié */}
          <div className="rounded-xl sm:rounded-2xl bg-muted/60 border border-border p-3 sm:p-3.5 grid grid-cols-2 gap-x-2.5 gap-y-2.5 sm:gap-3 text-xs">
            {/* 1. Téléphone direct */}
            <div className="min-w-0 flex flex-col gap-0.5" onClick={(e) => e.stopPropagation()}>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono">
                <Phone className="h-3 w-3 text-foreground/70 shrink-0" />
                <span>TÉL. DIRECT</span>
              </span>
              <a
                href={`tel:${item.phone}`}
                className="font-bold text-[11.5px] sm:text-xs text-foreground font-mono tabular-nums leading-snug block truncate hover:underline"
                title="Appeler directement"
              >
                {item.phone || "—"}
              </a>
              {verifSummary.phone.compactLabel && (
                <span
                  title={verifSummary.phone.detailLabel || undefined}
                  className={`inline-flex w-fit items-center rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                    verifSummary.phone.tier === "verified"
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20"
                      : "bg-secondary text-muted-foreground border border-border"
                  }`}
                >
                  {verifSummary.phone.compactLabel}
                </span>
              )}
            </div>

            {/* 2. Email direct */}
            <div className="min-w-0 flex flex-col gap-0.5" onClick={(e) => e.stopPropagation()}>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono">
                <Mail className="h-3 w-3 text-foreground/70 shrink-0" />
                <span>EMAIL DIRECT</span>
              </span>
              <a
                href={`mailto:${item.email}`}
                className="font-bold text-[11.5px] sm:text-xs text-foreground font-mono leading-snug block truncate hover:underline"
                title="Envoyer un e-mail"
              >
                {item.email || "—"}
              </a>
            </div>

            {/* 3. Toiture & Surface */}
            <div className="min-w-0 flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono">
                <Home className="h-3 w-3 text-foreground/70 shrink-0" />
                <span>TOITURE</span>
              </span>
              <span
                className="font-bold text-[11.5px] sm:text-xs text-foreground leading-snug block"
                title={surfaceArea > 0 ? `${surfaceArea} m² · ${rawRoof}` : "Toiture standard"}
              >
                {surfaceArea > 0 ? (
                  <>
                    <span className="tabular-nums font-mono">{surfaceArea} m²</span> ·{" "}
                    <span>{roofDisplay}</span>
                  </>
                ) : (
                  <span>Toiture standard</span>
                )}
              </span>
              {hasCardSolar && cardSolar && (
                <span
                  title={GOOGLE_SOLAR_ATTRIBUTION}
                  className="text-[10.5px] font-mono tabular-nums text-primary truncate block leading-tight"
                >
                  {cardSolar.dominantOrientationLabel ?? "Mesuré"}
                  {cardSolar.dominantPitchDegrees != null ? ` · ${cardSolar.dominantPitchDegrees}°` : ""}
                  {cardSolar.estimatedAnnualAcKwhPerKwc ? ` · ~${cardSolar.estimatedAnnualAcKwhPerKwc} kWh/kWc` : ""}
                </span>
              )}
            </div>

            {/* 4. Facture Élec */}
            <div className="min-w-0 flex flex-col gap-0.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground font-mono">
                <FileText className="h-3 w-3 text-foreground/70 shrink-0" />
                <span>FACTURE ÉLEC.</span>
              </span>
              <div
                className="text-[11.5px] sm:text-xs font-bold text-foreground leading-snug font-mono"
                title={
                  annualBill > 0 && financials.estimatedAnnualConsumptionKwh > 0
                    ? `${annualBill.toLocaleString("fr-BE")} €/an (≈ ${financials.estimatedAnnualConsumptionKwh.toLocaleString("fr-BE")} kWh/an)`
                    : undefined
                }
              >
                {annualBill > 0 ? (
                  <div className="tabular-nums flex flex-col">
                    <span>{annualBill.toLocaleString("fr-BE")} €/an</span>
                    {financials.estimatedAnnualConsumptionKwh > 0 && (
                      <span className="text-[10px] font-normal text-muted-foreground">
                        ≈ {financials.estimatedAnnualConsumptionKwh.toLocaleString("fr-BE")} kWh/an
                      </span>
                    )}
                  </div>
                ) : (
                  <span>{isB2B ? "Facture pro" : "Tarif résidentiel"}</span>
                )}
              </div>
            </div>
          </div>

          {/* Ligne 5 : Encadré d'Économie & Marge Indicative (Teinte bleue douce) */}
          <div className="rounded-xl sm:rounded-2xl bg-accent/10 border border-accent/20 p-3 sm:p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="hidden min-[360px]:flex h-7 w-7 rounded-lg bg-accent/15 text-accent items-center justify-center shrink-0">
                <svg
                  className="h-4 w-4 text-accent"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 19V11a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v8" />
                  <path d="M12 19V6a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v13" />
                </svg>
              </div>
              <div className="min-w-0">
                <span className="text-[10.5px] sm:text-xs font-semibold text-accent block leading-tight">
                  Estimation du chantier
                </span>
                <span className="font-bold text-[11px] sm:text-xs text-foreground tabular-nums block font-mono leading-tight mt-0.5">
                  {rangeText}
                </span>
              </div>
            </div>

            <div className="text-right shrink-0 pl-1">
              <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-muted-foreground block text-right font-mono leading-tight">
                MARGE IND.
              </span>
              <span className="text-xs sm:text-sm font-extrabold text-accent tabular-nums block text-right whitespace-nowrap font-mono leading-tight mt-0.5">
                {marginText}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── C. Pied de Carte : Actions Directes (2 lignes équilibrées Mobile, Pilules Desktop) ── */}
      <div
        className="px-3.5 sm:px-5 pb-3.5 sm:pb-5 pt-2.5 sm:pt-3 border-t border-border/80 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Statut débloqué vérifié */}
        <div className="flex items-center gap-1.5 shrink-0 whitespace-nowrap">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <div className="flex items-baseline gap-1">
            <span className="font-bold text-xs text-foreground">
              Contact vérifié
            </span>
            <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
              ({cost} crédits)
            </span>
          </div>
        </div>

        {/* Actions Mobile (< sm) : 2 CTA tactiles + bouton 1er contact écrit + 4 actions secondaires */}
        <div className="flex flex-col gap-1.5 sm:hidden w-full">
          {onOpenWrittenIntro && (
            <button
              type="button"
              onClick={onOpenWrittenIntro}
              className="min-h-[40px] w-full rounded-xl border border-accent-solar/60 bg-accent-solar/15 hover:bg-accent-solar/25 px-3 text-xs font-bold text-foreground inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5 text-accent-solar shrink-0" />
              <span>
                {item.first_written_intro_sent_at
                  ? "Renvoyer présentation écrite Aegis"
                  : "1er contact écrit Aegis (E-mail + SMS)"}
              </span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={`tel:${item.phone}`}
              className="min-h-[42px] rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground px-3 text-xs font-bold shadow-xs inline-flex items-center justify-center gap-1.5"
            >
              <Phone className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>Appeler</span>
            </a>
            <a
              href={buildWhatsAppLink(item)}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] rounded-xl border border-border bg-card hover:bg-secondary px-3 text-xs font-semibold text-foreground shadow-2xs inline-flex items-center justify-center gap-1.5"
            >
              <MessageCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>WhatsApp</span>
            </a>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => downloadLeadVCard(item)}
              className="min-h-[38px] rounded-xl border border-border bg-secondary/40 hover:bg-secondary px-1.5 text-[11px] font-semibold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              <span>vCard</span>
            </button>
            <button
              type="button"
              onClick={onInspect}
              className="min-h-[38px] rounded-xl border border-border bg-secondary/40 hover:bg-secondary px-1.5 text-[11px] font-semibold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>Fiche</span>
            </button>
            <button
              type="button"
              onClick={onOpenExpertModal}
              className="min-h-[38px] rounded-xl border border-accent/40 bg-accent/10 hover:bg-accent/20 px-1.5 text-[11px] font-bold text-foreground inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-accent shrink-0" />
              <span>Expert</span>
            </button>
            <button
              type="button"
              onClick={onOpenDispute}
              disabled={Boolean(item.dispute_id)}
              className="min-h-[38px] rounded-xl border border-destructive/30 bg-destructive/5 hover:bg-destructive/10 text-destructive px-1.5 text-[11px] font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              <span>
                {item.dispute_status === "approved"
                  ? "Remb."
                  : item.dispute_status === "rejected"
                    ? "Clos"
                    : item.dispute_status === "info_requested"
                      ? "Pièces req."
                      : item.dispute_id
                        ? "En cours"
                        : "Litige"}
              </span>
            </button>
          </div>
        </div>

        {/* Actions Desktop (>= sm) */}
        <div className="hidden sm:flex flex-wrap items-center gap-1.5 shrink-0">
          {onOpenWrittenIntro && (
            <button
              type="button"
              onClick={onOpenWrittenIntro}
              className={`rounded-full px-3 py-1.5 text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shrink-0 ${
                (item.pipeline_status || "to_contact") === "to_contact" &&
                !item.first_written_intro_sent_at
                  ? "bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground shadow-xs"
                  : "border border-border bg-card hover:bg-secondary text-foreground shadow-2xs"
              }`}
              title="Envoyer votre 1re prise de contact écrite sous bannière Aegis Solaire (e-mail + SMS)"
            >
              <Send className="h-3.5 w-3.5 shrink-0" />
              <span>{item.first_written_intro_sent_at ? "Intro envoyée" : "Intro écrite 1-clic"}</span>
            </button>
          )}

          {/* Appel direct */}
          <a
            href={`tel:${item.phone}`}
            className="rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-3.5 py-1.5 text-xs font-bold shadow-xs hover:shadow-sm active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1 shrink-0"
            title="Appeler directement le prospect"
          >
            <Phone className="h-3.5 w-3.5 text-accent" />
            <span>Appel</span>
          </a>

          {/* WhatsApp */}
          <a
            href={buildWhatsAppLink(item)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-border bg-card hover:bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
            title="Envoyer un WhatsApp personnalisé"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            <span>WA</span>
          </a>

          {/* Export vCard */}
          <button
            type="button"
            onClick={() => downloadLeadVCard(item)}
            className="rounded-full border border-border bg-card hover:bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
            title="Exporter le contact dans vos contacts smartphone (.vcf)"
          >
            <UserPlus className="h-3.5 w-3.5 text-muted-foreground" />
            <span>vCard</span>
          </button>

          {/* Fiche complète */}
          <button
            type="button"
            onClick={onInspect}
            className="rounded-full border border-border bg-card hover:bg-secondary px-3 py-1.5 text-xs font-semibold text-foreground shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
            title="Ouvrir le dossier technique complet"
          >
            <Eye className="h-3.5 w-3.5 text-accent" />
            <span>Fiche</span>
          </button>

          {/* Aide Expert / Étude */}
          <button
            type="button"
            onClick={onOpenExpertModal}
            className="rounded-full border border-accent/40 bg-accent/10 hover:bg-accent/20 text-foreground px-3 py-1.5 text-xs font-bold shadow-2xs hover:shadow-xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
            title="Demander l'aide d'un expert pour ce dossier (% projet à négocier selon l'envergure)"
          >
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            <span>Expert</span>
          </button>

          {/* Litige Garantie Lead */}
          <button
            type="button"
            onClick={onOpenDispute}
            disabled={Boolean(item.dispute_id)}
            className="rounded-full border border-destructive/30 bg-destructive/5 hover:bg-destructive/10 text-destructive px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
            title={
              item.dispute_id
                ? "Réclamation déjà enregistrée pour ce dossier"
                : "Signaler un litige ou demander un recrédit (sous 7 j ouvrés)"
            }
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>
              {item.dispute_status === "approved"
                ? "Remboursé"
                : item.dispute_status === "rejected"
                  ? "Clôturé"
                  : item.dispute_status === "info_requested"
                    ? "Pièces demandées"
                    : item.dispute_id
                      ? "En cours"
                      : "Litige"}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
