"use client"

import { useEffect, useMemo, useState } from "react"
import dynamic from "next/dynamic"
import {
  Box,
  Compass,
  Expand,
  Flame,
  Loader2,
  MapPinOff,
  RotateCcw,
  Satellite,
  ShieldCheck,
  Sun,
} from "lucide-react"
import type { GoogleSolarVisualsMetadata } from "@/lib/google-solar"
import type { Solar3DModelPayload } from "@/lib/solar-3d-types"
import type {
  Solar3DCameraPreset,
  Solar3DViewMode,
} from "./solar-roof-3d-viewer"
import { Slider } from "@/components/ui/slider"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const SolarRoof3DViewer = dynamic(
  () => import("./solar-roof-3d-viewer").then((m) => m.SolarRoof3DViewer),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-secondary/40 text-xs text-muted-foreground gap-2">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        <span>Initialisation du moteur 3D…</span>
      </div>
    ),
  }
)

export interface SolarRoof3DCardProps {
  leadId: string
  visuals: GoogleSolarVisualsMetadata
  canViewAerial: boolean
  className?: string
}

function formatHourFr(hour: number): string {
  const whole = Math.floor(hour)
  const mins = hour % 1 >= 0.5 ? "30" : "00"
  return `${String(whole).padStart(2, "0")} h ${mins}`
}

export function SolarRoof3DCard({
  leadId,
  visuals,
  canViewAerial,
  className,
}: SolarRoof3DCardProps) {
  const modelKey = `${leadId}:${visuals.generatedAt}`
  const [fetchState, setFetchState] = useState<{
    key: string
    model: Solar3DModelPayload | null
    error: boolean
  } | null>(null)

  const [viewMode, setViewMode] = useState<Solar3DViewMode>("thermal")
  const [panelCount, setPanelCount] = useState<number | null>(null)
  const [sunHour, setSunHour] = useState<number>(14)
  const [cameraPreset, setCameraPreset] = useState<Solar3DCameraPreset>("iso")
  const [cameraResetNonce, setCameraResetNonce] = useState<number>(0)
  const [isExpanded, setIsExpanded] = useState(false)

  const isLoading = fetchState?.key !== modelKey
  const loadError = fetchState?.key === modelKey ? fetchState.error : false
  const model = fetchState?.key === modelKey ? fetchState.model : null
  const effectiveViewMode: Solar3DViewMode =
    !canViewAerial && viewMode === "aerial" ? "thermal" : viewMode

  const aerialTextureUrl =
    canViewAerial && visuals.hasAerialTexture
      ? `/api/solar/aerial/${leadId}?mode=texture&v=${encodeURIComponent(visuals.generatedAt)}`
      : null

  useEffect(() => {
    let cancelled = false

    fetch(`/api/solar/model/${leadId}?v=${encodeURIComponent(visuals.generatedAt)}`, {
      cache: "force-cache",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as Solar3DModelPayload
      })
      .then((payload) => {
        if (cancelled) return
        setFetchState({ key: modelKey, model: payload, error: false })
        setPanelCount(payload.defaultPanelsCount)
      })
      .catch(() => {
        if (cancelled) return
        setFetchState({ key: modelKey, model: null, error: true })
      })

    return () => {
      cancelled = true
    }
  }, [leadId, visuals.generatedAt, modelKey])

  const metrics = useMemo(() => {
    if (!model) return { panels: 0, kwc: 0, acKwhYear: 0, maxPanels: 0 }
    const requested = panelCount ?? model.defaultPanelsCount
    const active = Math.max(0, Math.min(requested, model.panels.length))
    const kwc = (active * model.panelPowerWc) / 1000
    let acKwhYear = 0
    for (let i = 0; i < active; i++) {
      acKwhYear += model.panels[i]?.acKwhYear ?? 0
    }
    return {
      panels: active,
      kwc: Math.round(kwc * 10) / 10,
      acKwhYear: Math.round(acKwhYear),
      maxPanels: model.panels.length,
    }
  }, [model, panelCount])

  const renderInteractiveStage = (stageHeightClass: string) => (
    <div className="flex flex-col gap-2.5">
      {/* Barre d'outils mode + caméra */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex items-center rounded-md border border-border bg-secondary/50 p-0.5 gap-0.5"
          role="group"
          aria-label="Mode d'affichage 3D"
        >
          <button
            type="button"
            onClick={() => setViewMode("thermal")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              effectiveViewMode === "thermal"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Flame className="h-3 w-3 text-accent-solar" />
            <span>Thermique 3D</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("maquette")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              effectiveViewMode === "maquette"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Box className="h-3 w-3 text-primary" />
            <span>Maquette</span>
          </button>

          {aerialTextureUrl && (
            <button
              type="button"
              onClick={() => setViewMode("aerial")}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                effectiveViewMode === "aerial"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Satellite className="h-3 w-3 text-primary" />
              <span>Aérienne 3D</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setCameraPreset((prev) => (prev === "iso" ? "top" : "iso"))
              setCameraResetNonce((n) => n + 1)
            }}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-[10px] font-medium text-foreground hover:bg-secondary cursor-pointer"
            title="Basculer vue isométrique / vue de dessus"
          >
            <Compass className="h-3 w-3 text-primary" />
            <span>{cameraPreset === "iso" ? "Vue dessus" : "Vue 3D"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCameraPreset("iso")
              setCameraResetNonce((n) => n + 1)
            }}
            className="inline-flex items-center justify-center rounded-md border border-border bg-card p-1 text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
            title="Recentrer la caméra"
            aria-label="Recentrer la caméra 3D"
          >
            <RotateCcw className="h-3 w-3" />
          </button>

          {!isExpanded && (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="inline-flex items-center justify-center rounded-md border border-border bg-card p-1 text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
              title="Agrandir la maquette 3D"
              aria-label="Agrandir la maquette 3D"
            >
              <Expand className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Canvas 3D WebGL */}
      <div className={cn("relative rounded-lg border border-border overflow-hidden bg-secondary/40", stageHeightClass)}>
        {model ? (
          <SolarRoof3DViewer
            model={model}
            viewMode={effectiveViewMode}
            aerialTextureUrl={aerialTextureUrl}
            panelCount={metrics.panels}
            sunHour={sunHour}
            cameraPreset={cameraPreset}
            cameraResetNonce={cameraResetNonce}
          />
        ) : null}

        {/* Légende thermique discrète en bas à gauche */}
        {effectiveViewMode === "thermal" && model && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border border-border bg-card/90 backdrop-blur-xs px-2 py-1 flex items-center gap-2">
            <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
              {model.fluxMinKwh}
            </span>
            <span
              className="h-2 w-16 rounded-xs"
              style={{
                background:
                  "linear-gradient(90deg, #1E3A5F 0%, #2563EB 25%, #0EA5E9 50%, #F59E0B 78%, #FDE047 100%)",
              }}
            />
            <span className="text-[10px] font-mono tabular-nums text-foreground font-semibold">
              {model.fluxMaxKwh} kWh/m²/an
            </span>
          </div>
        )}

        {/* Indice d'interaction en bas à droite */}
        <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md border border-border bg-card/90 backdrop-blur-xs px-2 py-0.5 text-[10px] text-muted-foreground">
          Glisser pour pivoter · Molette pour zoomer
        </div>
      </div>

      {/* KPI temps réel + Curseurs de calepinage & course solaire */}
      {model && (
        <div className="rounded-lg border border-border bg-secondary/35 p-2.5 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
              <span className="font-bold text-foreground">
                {metrics.panels} panneau{metrics.panels > 1 ? "x" : ""} ({model.panelPowerWc} Wc)
              </span>
              <span className="text-muted-foreground">·</span>
              <span className="font-semibold text-primary">
                {metrics.kwc.toFixed(1).replace(".", ",")} kWc
              </span>
              {metrics.acKwhYear > 0 && (
                <>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-foreground">
                    ~{metrics.acKwhYear.toLocaleString("fr-BE")} kWh/an AC
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {metrics.maxPanels > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Calepinage panneaux</span>
                  <span className="font-mono tabular-nums font-semibold text-foreground">
                    {metrics.panels} / {metrics.maxPanels}
                  </span>
                </div>
                <Slider
                  value={[metrics.panels]}
                  min={0}
                  max={metrics.maxPanels}
                  step={1}
                  onValueChange={(vals) => setPanelCount(vals[0] ?? 0)}
                  aria-label="Nombre de panneaux photovoltaïques"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-muted-foreground flex items-center gap-1">
                  <Sun className="h-3 w-3 text-accent-solar" />
                  <span>Course du soleil &amp; ombres</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-foreground">
                  {formatHourFr(sunHour)}
                </span>
              </div>
              <Slider
                value={[sunHour]}
                min={8}
                max={20}
                step={0.5}
                onValueChange={(vals) => setSunHour(vals[0] ?? 14)}
                aria-label="Heure d'ensoleillement pour la simulation d'ombre"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className={cn("rounded-lg border border-border bg-card p-3 flex flex-col gap-2.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
          <Box className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>Maquette 3D interactive &amp; calepinage</span>
        </span>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium border",
            canViewAerial
              ? "bg-primary/10 text-primary border-primary/20"
              : "bg-secondary text-muted-foreground border-border"
          )}
        >
          {canViewAerial ? (
            <>
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span>Vue 3D complète débloquée</span>
            </>
          ) : (
            <>
              <MapPinOff className="h-3 w-3 shrink-0" />
              <span>Maquette isolée · Adresse protégée</span>
            </>
          )}
        </span>
      </div>

      {isLoading ? (
        <div className="h-72 rounded-lg border border-border bg-secondary/40 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Chargement de la maquette 3D…</span>
        </div>
      ) : loadError || !model ? (
        <div className="flex flex-col gap-1.5">
          <div className="relative rounded-md overflow-hidden border border-border aspect-[3/2] bg-secondary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={visuals.fluxAnonymizedUrl}
              alt="Carte thermique d'ensoleillement de la toiture isolée"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-[10px] text-muted-foreground">
            Aperçu 2.5D affiché (modèle 3D interactif indisponible).
          </span>
        </div>
      ) : (
        renderInteractiveStage("h-72 sm:h-80")
      )}

      <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
        <DialogContent className="max-w-4xl w-[95vw]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <Box className="h-4 w-4 text-primary" />
              <span>Inspection 3D interactive de la toiture</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Faites pivoter la maquette à 360°, ajustez le calepinage de panneaux 480 Wc et simulez la course solaire.
            </DialogDescription>
          </DialogHeader>
          {model ? renderInteractiveStage("h-[62vh] min-h-[380px]") : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
