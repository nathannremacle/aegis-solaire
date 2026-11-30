"use client"

import { useEffect, useRef, useState } from "react"
import { ExternalLink, Globe, Layers, Loader2, RotateCw } from "lucide-react"
import { cn } from "@/lib/utils"

export interface GoogleMaps3DViewProps {
  lat: number
  lng: number
  dominantAzimuthDegrees?: number | null
  className?: string
}

interface Maps3DElementInstance extends HTMLElement {
  center: { lat: number; lng: number; altitude?: number }
  range: number
  tilt: number
  heading: number
  mode: string
}

interface Maps3DLibrary {
  Map3DElement: new (options: {
    center: { lat: number; lng: number; altitude?: number }
    range: number
    tilt: number
    heading: number
    mode: string
  }) => Maps3DElementInstance
  MapMode?: {
    SATELLITE?: string
    HYBRID?: string
  }
}

interface GoogleMapsNamespace {
  maps?: {
    importLibrary?: (name: string) => Promise<Maps3DLibrary>
  }
}

let mapsScriptPromise: Promise<void> | null = null

function loadGoogleMaps3DScript(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"))
  const win = window as unknown as { google?: GoogleMapsNamespace }
  if (win.google?.maps?.importLibrary) {
    return Promise.resolve()
  }
  if (mapsScriptPromise) return mapsScriptPromise

  mapsScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-aegis-gmaps-3d="1"]'
    )
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener("error", () => reject(new Error("Erreur chargement Maps JS")), {
        once: true,
      })
      return
    }

    const script = document.createElement("script")
    script.dataset.aegisGmaps3d = "1"
    script.async = true
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=beta&libraries=maps3d`
    script.onload = () => resolve()
    script.onerror = () => {
      mapsScriptPromise = null
      reject(new Error("Impossible de charger Google Maps 3D"))
    }
    document.head.appendChild(script)
  })

  return mapsScriptPromise
}

export function GoogleMaps3DView({
  lat,
  lng,
  dominantAzimuthDegrees,
  className,
}: GoogleMaps3DViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapElRef = useRef<Maps3DElementInstance | null>(null)

  const mapsApiKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim()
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

  useEffect(() => {
    if (!mapsApiKey) return
    const container = containerRef.current
    if (!container) return

    let cancelled = false

    loadGoogleMaps3DScript(mapsApiKey)
      .then(async () => {
        if (cancelled) return
        const win = window as unknown as { google?: GoogleMapsNamespace }
        const importLibrary = win.google?.maps?.importLibrary
        if (!importLibrary) throw new Error("importLibrary indisponible")

        const { Map3DElement, MapMode } = await importLibrary("maps3d")
        if (cancelled || !containerRef.current) return

        const el = new Map3DElement({
          center: { lat, lng, altitude: 0 },
          range: 65,
          tilt: 52,
          heading: initialHeading,
          mode: MapMode?.SATELLITE ?? "SATELLITE",
        })
        el.style.width = "100%"
        el.style.height = "100%"
        el.style.display = "block"

        containerRef.current.innerHTML = ""
        containerRef.current.appendChild(el)
        mapElRef.current = el
        setStatus("ready")
      })
      .catch(() => {
        if (!cancelled) setStatus("fallback")
      })

    return () => {
      cancelled = true
      mapElRef.current = null
    }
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
          Astuce admin : pour embarquer cette vue 3D directement ici, activez{" "}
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
