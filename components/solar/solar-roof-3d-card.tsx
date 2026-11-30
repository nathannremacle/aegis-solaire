"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Expand,
  Flame,
  Globe,
  Grid2x2,
  Loader2,
  MapPinOff,
  RotateCcw,
  Satellite,
  ShieldCheck,
  Sun,
} from "lucide-react"
import type { GoogleSolarVisualsMetadata } from "@/lib/google-solar"
import type { SolarModelApiResponse } from "@/lib/solar-3d-types"
import { getPublicGoogleMapsApiKey } from "@/lib/client/google-maps-loader"
import { SolarSunroofCanvas } from "./solar-sunroof-canvas"
import { GoogleMapsSunroof2D } from "./google-maps-sunroof-2d"
import { GoogleMaps3DView } from "./google-maps-3d-view"
import { Slider } from "@/components/ui/slider"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

type ActiveStudioTab = "sunroof" | "thermal_isolated" | "earth3d"

export interface SolarRoof3DCardProps {
  leadId: string
  visuals: GoogleSolarVisualsMetadata
  canViewAerial: boolean
  dominantAzimuthDegrees?: number | null
  className?: string
}

export function SolarRoof3DCard({
  leadId,
  visuals,
  canViewAerial,
  dominantAzimuthDegrees,
  className,
}: SolarRoof3DCardProps) {
  const modelKey = `${leadId}:${visuals.generatedAt}`
  const [fetchState, setFetchState] = useState<{
    key: string
    model: SolarModelApiResponse | null
    error: boolean
  } | null>(null)

  const defaultTab: ActiveStudioTab =
    canViewAerial && visuals.hasAerialTexture ? "sunroof" : "thermal_isolated"
  const [requestedTab, setRequestedTab] = useState<ActiveStudioTab | null>(null)
  const [thermalOpacity, setThermalOpacity] = useState<number>(0.55)
  const [showPanels, setShowPanels] = useState<boolean>(false)
  const [panelCount, setPanelCount] = useState<number | null>(null)
  const [excludedIndices, setExcludedIndices] = useState<Set<number>>(() => new Set())
  const [maps2DFailed, setMaps2DFailed] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)

  const isLoading = fetchState?.key !== modelKey
  const loadError = fetchState?.key === modelKey ? fetchState.error : false
  const model = fetchState?.key === modelKey ? fetchState.model : null

  const hasUnlockedCoords = Boolean(
    canViewAerial &&
      model?.unlockedCoordinates &&
      Number.isFinite(model.unlockedCoordinates.lat) &&
      Number.isFinite(model.unlockedCoordinates.lng)
  )

  const canUseGoogleMaps2D = Boolean(
    canViewAerial &&
      getPublicGoogleMapsApiKey() &&
      model?.unlockedGeo &&
      !maps2DFailed
  )

  const effectiveTab: ActiveStudioTab = useMemo(() => {
    const candidate = requestedTab ?? defaultTab
    if (candidate === "earth3d" && !hasUnlockedCoords) {
      return defaultTab
    }
    if (candidate === "sunroof" && !(canViewAerial && visuals.hasAerialTexture)) {
      return "thermal_isolated"
    }
    return candidate
  }, [requestedTab, defaultTab, hasUnlockedCoords, canViewAerial, visuals.hasAerialTexture])

  const aerialTextureUrl =
    canViewAerial && visuals.hasAerialTexture
      ? `/api/solar/aerial/${leadId}?mode=texture&v=${encodeURIComponent(visuals.generatedAt)}`
      : null

  useEffect(() => {
    let cancelled = false

    fetch(`/api/solar/model/${leadId}?v=${encodeURIComponent(visuals.generatedAt)}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return (await res.json()) as SolarModelApiResponse
      })
      .then((payload) => {
        if (cancelled) return
        setFetchState({ key: modelKey, model: payload, error: false })
        setPanelCount(payload.defaultPanelsCount)
        setExcludedIndices(new Set())
      })
      .catch(() => {
        if (cancelled) return
        setFetchState({ key: modelKey, model: null, error: true })
      })

    return () => {
      cancelled = true
    }
  }, [leadId, visuals.generatedAt, modelKey])

  const handleTogglePanelExclude = useCallback((index: number) => {
    setExcludedIndices((prev) => {
      const next = new Set(prev)
      if (next.has(index)) {
        next.delete(index)
      } else {
        next.add(index)
      }
      return next
    })
  }, [])

  const metrics = useMemo(() => {
    if (!model) {
      return {
        rawSelected: 0,
        activePanels: 0,
        excludedInRange: 0,
        kwc: 0,
        acKwhYear: 0,
        maxPanels: 0,
      }
    }
    const requested = panelCount ?? model.defaultPanelsCount
    const rawSelected = Math.max(0, Math.min(requested, model.panels.length))
    let activePanels = 0
    let excludedInRange = 0
    let acKwhYear = 0

    for (let i = 0; i < rawSelected; i++) {
      if (excludedIndices.has(i)) {
        excludedInRange++
        continue
      }
      activePanels++
      acKwhYear += model.panels[i]?.acKwhYear ?? 0
    }

    const kwc = (activePanels * model.panelPowerWc) / 1000
    return {
      rawSelected,
      activePanels,
      excludedInRange,
      kwc: Math.round(kwc * 10) / 10,
      acKwhYear: Math.round(acKwhYear),
      maxPanels: model.panels.length,
    }
  }, [model, panelCount, excludedIndices])

  const renderStudioStage = (stageClass: string) => (
    <div className="flex flex-col gap-2.5">
      {/* Barre d'onglets & actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex flex-wrap items-center rounded-md border border-border bg-secondary/50 p-0.5 gap-0.5"
          role="tablist"
          aria-label="Mode d'inspection solaire"
        >
          {canViewAerial && visuals.hasAerialTexture && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "sunroof"}
              onClick={() => setRequestedTab("sunroof")}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                effectiveTab === "sunroof"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Satellite className="h-3 w-3 text-primary" />
              <span>Sunroof HD</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === "thermal_isolated"}
            onClick={() => setRequestedTab("thermal_isolated")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
              effectiveTab === "thermal_isolated"
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Flame className="h-3 w-3 text-accent-solar" />
            <span>Thermique isolée</span>
          </button>

          {hasUnlockedCoords && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === "earth3d"}
              onClick={() => setRequestedTab("earth3d")}
              className={cn(
                "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                effectiveTab === "earth3d"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Globe className="h-3 w-3 text-primary" />
              <span>3D Google Earth</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {metrics.maxPanels > 0 && (
            <button
              type="button"
              onClick={() => setShowPanels((v) => !v)}
              aria-pressed={showPanels}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                showPanels
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:bg-secondary"
              )}
            >
              <Grid2x2 className="h-3 w-3" />
              <span>{showPanels ? "Masquer calepinage" : "Simuler calepinage"}</span>
            </button>
          )}

          {!isExpanded && (
            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              className="inline-flex items-center justify-center rounded-md border border-border bg-card p-1 text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer"
              title="Agrandir le studio solaire"
              aria-label="Agrandir le studio solaire"
            >
              <Expand className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Zone visuelle principale plein cadre 3:2 sans bandes blanches */}
      <div className={cn("relative rounded-lg border border-border overflow-hidden bg-secondary/40", stageClass)}>
        {effectiveTab === "earth3d" && model?.unlockedCoordinates ? (
          <GoogleMaps3DView
            key={`${model.unlockedCoordinates.lat}-${model.unlockedCoordinates.lng}`}
            lat={model.unlockedCoordinates.lat}
            lng={model.unlockedCoordinates.lng}
            dominantAzimuthDegrees={dominantAzimuthDegrees}
            showPanels={showPanels}
            panelCount={metrics.rawSelected}
            excludedIndices={excludedIndices}
            panelCorners={model.unlockedGeo?.panelCorners}
            panels={model.panels}
          />
        ) : effectiveTab === "sunroof" && canUseGoogleMaps2D && model?.unlockedGeo ? (
          <GoogleMapsSunroof2D
            model={model}
            unlockedGeo={model.unlockedGeo}
            thermalOpacity={thermalOpacity}
            showPanels={showPanels}
            panelCount={metrics.rawSelected}
            excludedIndices={excludedIndices}
            onTogglePanelExclude={handleTogglePanelExclude}
            onFallback={() => setMaps2DFailed(true)}
          />
        ) : model ? (
          <SolarSunroofCanvas
            model={model}
            mode={effectiveTab === "sunroof" ? "sunroof" : "thermal_isolated"}
            aerialTextureUrl={aerialTextureUrl}
            thermalOpacity={thermalOpacity}
            showPanels={showPanels}
            panelCount={metrics.rawSelected}
            excludedIndices={excludedIndices}
            onTogglePanelExclude={handleTogglePanelExclude}
          />
        ) : null}

        {/* Légende thermique officielle Google Ironbow */}
        {effectiveTab !== "earth3d" && model && (effectiveTab === "thermal_isolated" || thermalOpacity > 0.05) && (
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md border border-border bg-card/90 backdrop-blur-xs px-2 py-1 flex items-center gap-2">
            <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
              {model.fluxMinKwh}
            </span>
            <span
              className="h-2 w-16 rounded-xs"
              style={{
                background:
                  "linear-gradient(90deg, #3D0A58 0%, #91009C 28%, #E64616 58%, #FEB400 84%, #FFFFF6 100%)",
              }}
            />
            <span className="text-[10px] font-mono tabular-nums text-foreground font-semibold">
              {model.fluxMaxKwh} kWh/m²/an
            </span>
          </div>
        )}
      </div>

      {/* Contrôles calque solaire + calepinage interactif avec exclusion Velux */}
      {model && (
        <div className="rounded-lg border border-border bg-secondary/35 p-2.5 flex flex-col gap-2.5">
          {showPanels && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                <span className="font-bold text-foreground">
                  {metrics.activePanels} panneau{metrics.activePanels > 1 ? "x" : ""} ({model.panelPowerWc} Wc)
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

              {excludedIndices.size > 0 && (
                <button
                  type="button"
                  onClick={() => setExcludedIndices(new Set())}
                  className="inline-flex items-center gap-1 rounded border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-secondary cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3 text-primary" />
                  <span className="font-mono tabular-nums">
                    Réactiver {excludedIndices.size} exclu{excludedIndices.size > 1 ? "s" : ""}
                  </span>
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {effectiveTab === "sunroof" && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <Sun className="h-3 w-3 text-accent-solar" />
                    <span>Calque d&apos;ensoleillement</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-foreground">
                    {Math.round(thermalOpacity * 100)} %
                  </span>
                </div>
                <Slider
                  value={[Math.round(thermalOpacity * 100)]}
                  min={0}
                  max={100}
                  step={5}
                  onValueChange={(vals) => setThermalOpacity((vals[0] ?? 55) / 100)}
                  aria-label="Opacité du calque d'ensoleillement"
                />
              </div>
            )}

            {showPanels && metrics.maxPanels > 0 && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Calepinage indicatif</span>
                  <span className="font-mono tabular-nums font-semibold text-foreground">
                    {metrics.rawSelected} / {metrics.maxPanels}
                  </span>
                </div>
                <Slider
                  value={[metrics.rawSelected]}
                  min={0}
                  max={metrics.maxPanels}
                  step={1}
                  onValueChange={(vals) => setPanelCount(vals[0] ?? 0)}
                  aria-label="Nombre de panneaux photovoltaïques"
                />
              </div>
            )}
          </div>

          {showPanels && (
            <p className="text-[10px] text-muted-foreground leading-snug">
              Calepinage indicatif — cliquez directement sur un module pour exclure un Velux ou une cheminée.
            </p>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div className={cn("rounded-lg border border-border bg-card p-3 flex flex-col gap-2.5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
          <Sun className="h-3.5 w-3.5 text-accent-solar shrink-0" />
          <span>Studio Solaire HD &amp; Calepinage</span>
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
              <span>Vue HD &amp; 3D débloquées</span>
            </>
          ) : (
            <>
              <MapPinOff className="h-3 w-3 shrink-0" />
              <span>Toiture isolée · Adresse protégée</span>
            </>
          )}
        </span>
      </div>

      {isLoading ? (
        <div className="aspect-[3/2] rounded-lg border border-border bg-secondary/40 flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Chargement du studio solaire…</span>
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
            Aperçu 2.5D affiché (données interactives indisponibles).
          </span>
        </div>
      ) : (
        renderStudioStage("aspect-[3/2] w-full")
      )}

      <Dialog open={isExpanded} onOpenChange={setIsExpanded}>
        <DialogContent className="max-w-4xl w-[95vw]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sm">
              <Sun className="h-4 w-4 text-accent-solar" />
              <span>Studio Solaire HD &amp; Calepinage interactif</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Ajustez le calque d&apos;ensoleillement, activez le calepinage pour exclure les Velux/obstacles en 1 clic ou inspectez la 3D Google Earth.
            </DialogDescription>
          </DialogHeader>
          {model ? renderStudioStage("aspect-[3/2] w-full max-h-[65vh]") : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
