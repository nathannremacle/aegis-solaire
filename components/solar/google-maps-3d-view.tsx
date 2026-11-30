"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ExternalLink, Globe, Layers, Loader2, RotateCw } from "lucide-react"
import {
  samplePanelYieldColorHex,
  type Solar3DPanelPlacement,
} from "@/lib/solar-3d-types"
import {
  getPublicGoogleMapsApiKey,
  importMaps3D,
  type Maps3DElementInstance,
  type Polygon3DElementInstance,
} from "@/lib/client/google-maps-loader"
import { cn } from "@/lib/utils"

export interface GoogleMaps3DViewProps {
  lat: number
  lng: number
  dominantAzimuthDegrees?: number | null
  showPanels?: boolean
  panelCount?: number
  excludedIndices?: Set<number>
  panelCorners?: Array<Array<{ lat: number; lng: number }>>
  panels?: Solar3DPanelPlacement[]
  className?: string
}

export function GoogleMaps3DView({
  lat,
  lng,
  dominantAzimuthDegrees,
  showPanels = false,
  panelCount = 0,
  excludedIndices,
  panelCorners,
  panels,
  className,
}: GoogleMaps3DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapElRef = useRef<Maps3DElementInstance | null>(null)
  const poly3dRefs = useRef<Polygon3DElementInstance[]>([])

  const mapsApiKey = getPublicGoogleMapsApiKey()
  const initialHeading =
    typeof dominantAzimuthDegrees === "number" && Number.isFinite(dominantAzimuthDegrees)
      ? Math.round((dominantAzimuthDegrees + 180) % 360)
      : 0

  const [heading, setHeading] = useState<number>(initialHeading)
  const [mapMode, setMapMode] = useState<"SATELLITE" | "HYBRID">("SATELLITE")
  const [status, setStatus] = useState<"loading" | "ready" | "fallback">(
    mapsApiKey ? "loading" : "fallback"
  )

  const earthUrl = `https://earth.google.com/web/@${lat},${lng},140a,75d,35y,${initialHeading}h,55t,0r`

  const yieldBounds = useMemo(() => {
    if (!panels || panels.length === 0) return { min: 250, span: 150 }
    let min = Infinity
    let max = -Infinity
    for (const p of panels) {
      if (p.acKwhYear < min) min = p.acKwhYear
      if (p.acKwhYear > max) max = p.acKwhYear
    }
    return { min, span: Math.max(40, max - min) }
  }, [panels])

  useEffect(() => {
    if (!mapsApiKey) return
    const container = containerRef.current
    if (!container) return

    let cancelled = false

    importMaps3D(mapsApiKey)
      .then((maps3dLib) => {
        if (cancelled || !containerRef.current) return

        const el = new maps3dLib.Map3DElement({
          center: { lat, lng, altitude: 0 },
          range: 62,
          tilt: 52,
          heading: initialHeading,
          mode: maps3dLib.MapMode?.SATELLITE ?? "SATELLITE",
        })
        el.style.width = "100%"
        el.style.height = "100%"
        el.style.display = "block"

        // Superposition des panneaux solaires directement sur le mesh 3D Google Earth (`RELATIVE_TO_MESH`)
        const createdPolys: Polygon3DElementInstance[] = []
        if (maps3dLib.Polygon3DElement && panelCorners && panelCorners.length > 0) {
          const altitudeMode = maps3dLib.AltitudeMode?.RELATIVE_TO_MESH ?? "RELATIVE_TO_MESH"
          for (let idx = 0; idx < panelCorners.length; idx++) {
            const corners = panelCorners[idx]
            const p = panels?.[idx]
            const normYield = p ? (p.acKwhYear - yieldBounds.min) / yieldBounds.span : 0.7
            const poly = new maps3dLib.Polygon3DElement({
              altitudeMode,
              fillColor: `${samplePanelYieldColorHex(normYield)}E6`,
              strokeColor: "#CBD5E1",
              strokeWidth: 1.5,
              extruded: false,
              drawsOccludedSegments: false,
            })
            poly.outerCoordinates = corners.map((c) => ({ lat: c.lat, lng: c.lng, altitude: 0.15 }))
            const visible = showPanels && idx < panelCount && !(excludedIndices?.has(idx) ?? false)
            poly.style.display = visible ? "" : "none"
            el.appendChild(poly)
            createdPolys.push(poly)
          }
        }

        containerRef.current.innerHTML = ""
        containerRef.current.appendChild(el)
        mapElRef.current = el
        poly3dRefs.current = createdPolys
        setStatus("ready")
      })
      .catch(() => {
        if (!cancelled) setStatus("fallback")
      })

    return () => {
      cancelled = true
      poly3dRefs.current = []
      mapElRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsApiKey, lat, lng, initialHeading])

  useEffect(() => {
    if (mapElRef.current) {
      mapElRef.current.heading = heading
    }
  }, [heading])

  useEffect(() => {
    if (mapElRef.current) {
      mapElRef.current.mode = mapMode
    }
  }, [mapMode])

  // Synchronisation en direct des panneaux affichés / exclus avec le studio 2D
  useEffect(() => {
    const mapEl = mapElRef.current
    if (!mapEl || poly3dRefs.current.length === 0) return
    poly3dRefs.current.forEach((poly, idx) => {
      const visible = showPanels && idx < panelCount && !(excludedIndices?.has(idx) ?? false)
      if (visible && !poly.parentNode) {
        mapEl.appendChild(poly)
      } else if (!visible && poly.parentNode) {
        poly.parentNode.removeChild(poly)
      }
    })
  }, [showPanels, panelCount, excludedIndices])

  if (!mapsApiKey || status === "fallback") {
    return (
      <div
        className={cn(
          "relative w-full h-full rounded-md border border-border bg-secondary/40 flex flex-col items-center justify-center p-6 text-center gap-3",
          className
        )}
      >
        <div className="h-10 w-10 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Globe className="h-5 w-5 text-primary" />
        </div>
        <div className="flex flex-col gap-1 max-w-md">
          <span className="text-xs font-bold text-foreground">
            Vue 3D Photoréaliste Google Earth
          </span>
          <span className="text-[11px] text-muted-foreground leading-relaxed">
            Inspectez les façades, les Velux, les cheminées et l&apos;ombrage réel des arbres dans le modèle photoréaliste Google Earth.
          </span>
        </div>

        <a
          href={earthUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md bg-primary text-primary-foreground px-3.5 py-2 text-xs font-semibold hover:bg-primary/90 transition-colors"
        >
          <Globe className="h-3.5 w-3.5" />
          <span>Ouvrir la vue 3D dans Google Earth</span>
          <ExternalLink className="h-3 w-3 opacity-80" />
        </a>

        <p className="text-[10px] text-muted-foreground max-w-md leading-snug">
          Astuce admin : pour embarquer cette vue 3D (et la vue Satellite HD zoom 21) directement ici, activez{" "}
          <span className="font-mono text-foreground">Maps JavaScript API</span> +{" "}
          <span className="font-mono text-foreground">Map Tiles API</span> sur GCP et ajoutez{" "}
          <span className="font-mono text-foreground">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</span>.
        </p>
      </div>
    )
  }

  return (
    <div className={cn("relative w-full h-full rounded-md overflow-hidden border border-border bg-secondary/40", className)}>
      <div ref={containerRef} className="w-full h-full" />

      {status === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center bg-secondary/60 text-xs text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Chargement Google Maps 3D Photoréaliste…</span>
        </div>
      )}

      {status === "ready" && (
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHeading((h) => (h + 90) % 360)}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card/95 backdrop-blur-xs px-2 py-1 text-[10px] font-medium text-foreground hover:bg-secondary cursor-pointer shadow-2xs"
          >
            <RotateCw className="h-3 w-3 text-primary" />
            <span>Tourner +90°</span>
          </button>

          <button
            type="button"
            onClick={() => setMapMode((m) => (m === "SATELLITE" ? "HYBRID" : "SATELLITE"))}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card/95 backdrop-blur-xs px-2 py-1 text-[10px] font-medium text-foreground hover:bg-secondary cursor-pointer shadow-2xs"
          >
            <Layers className="h-3 w-3 text-primary" />
            <span>{mapMode === "SATELLITE" ? "Hybride" : "Satellite"}</span>
          </button>

          <a
            href={earthUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card/95 backdrop-blur-xs px-2 py-1 text-[10px] font-medium text-foreground hover:bg-secondary shadow-2xs"
            title="Ouvrir dans Google Earth"
          >
            <ExternalLink className="h-3 w-3 text-primary" />
          </a>
        </div>
      )}
    </div>
  )
}
