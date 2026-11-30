"use client"

import { useEffect, useMemo, useRef } from "react"
import {
  decodeBase64ToUint8,
  sampleIronPaletteRgb,
  samplePanelYieldColorHex,
  type Solar3DModelPayload,
  type UnlockedSolarGeoPayload,
} from "@/lib/solar-3d-types"
import {
  getPublicGoogleMapsApiKey,
  importMaps2D,
  type GoogleGroundOverlay,
  type GoogleMaps2DMap,
  type GooglePolygon2D,
} from "@/lib/client/google-maps-loader"
import { cn } from "@/lib/utils"

export interface GoogleMapsSunroof2DProps {
  model: Solar3DModelPayload
  unlockedGeo: UnlockedSolarGeoPayload
  thermalOpacity: number
  showPanels: boolean
  panelCount: number
  excludedIndices: Set<number>
  onTogglePanelExclude: (index: number) => void
  onFallback?: () => void
  className?: string
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function sampleUint8Bilinear(
  data: Uint8Array,
  w: number,
  h: number,
  fx: number,
  fy: number
): number {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = Math.max(0, Math.min(1, fx - x0))
  const ty = Math.max(0, Math.min(1, fy - y0))

  return (
    data[y0 * w + x0] * (1 - tx) * (1 - ty) +
    data[y0 * w + x1] * tx * (1 - ty) +
    data[y1 * w + x0] * (1 - tx) * ty +
    data[y1 * w + x1] * tx * ty
  )
}

function buildHeatmapOverlayDataUrl(model: Solar3DModelPayload): string | null {
  if (typeof document === "undefined") return null
  const maskU8 = decodeBase64ToUint8(model.maskU8Base64)
  const fluxU8 = decodeBase64ToUint8(model.fluxU8Base64)
  const gW = model.gridWidth
  const gH = model.gridHeight

  const outW = 600
  const outH = Math.max(280, Math.round(600 * (model.spanMetersZ / Math.max(1, model.spanMetersX))))
  const canvas = document.createElement("canvas")
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  const img = ctx.createImageData(outW, outH)
  const d = img.data
  for (let y = 0; y < outH; y++) {
    const gy = (y / Math.max(1, outH - 1)) * (gH - 1)
    for (let x = 0; x < outW; x++) {
      const gx = (x / Math.max(1, outW - 1)) * (gW - 1)
      const mNorm = sampleUint8Bilinear(maskU8, gW, gH, gx, gy) / 255
      if (mNorm <= 0.34) continue
      const cover = smoothstep(0.34, 0.64, mNorm)
      const fluxNorm = sampleUint8Bilinear(fluxU8, gW, gH, gx, gy) / 255
      const [r, g, b] = sampleIronPaletteRgb(fluxNorm)
      const idx = (y * outW + x) * 4
      d[idx] = r
      d[idx + 1] = g
      d[idx + 2] = b
      d[idx + 3] = Math.round(cover * 225)
    }
  }
  ctx.putImageData(img, 0, 0)
  return canvas.toDataURL("image/png")
}

export function GoogleMapsSunroof2D({
  model,
  unlockedGeo,
  thermalOpacity,
  showPanels,
  panelCount,
  excludedIndices,
  onTogglePanelExclude,
  onFallback,
  className,
}: GoogleMapsSunroof2DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<GoogleMaps2DMap | null>(null)
  const overlayRef = useRef<GoogleGroundOverlay | null>(null)
  const polygonsRef = useRef<Array<{ poly: GooglePolygon2D; listener: { remove: () => void } }>>([])
  const toggleHandlerRef = useRef(onTogglePanelExclude)
  toggleHandlerRef.current = onTogglePanelExclude

  const apiKey = getPublicGoogleMapsApiKey()

  const yieldBounds = useMemo(() => {
    if (model.panels.length === 0) return { min: 250, span: 150 }
    let min = Infinity
    let max = -Infinity
    for (const p of model.panels) {
      if (p.acKwhYear < min) min = p.acKwhYear
      if (p.acKwhYear > max) max = p.acKwhYear
    }
    return { min, span: Math.max(40, max - min) }
  }, [model.panels])

  // Initialisation de Google Maps Satellite HD + GroundOverlay Sunroof + Polygones panneaux
  useEffect(() => {
    if (!apiKey) {
      onFallback?.()
      return
    }
    const container = containerRef.current
    if (!container) return

    let cancelled = false

    importMaps2D(apiKey)
      .then((mapsLib) => {
        if (cancelled || !containerRef.current) return

        const map = new mapsLib.Map(containerRef.current, {
          center: unlockedGeo.center,
          zoom: 20,
          mapTypeId: "satellite",
          tilt: 0,
          disableDefaultUI: true,
          zoomControl: true,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: false,
          gestureHandling: "greedy",
        })
        map.fitBounds(unlockedGeo.cropBounds, 12)
        mapRef.current = map

        const heatmapUrl = buildHeatmapOverlayDataUrl(model)
        if (heatmapUrl) {
          const overlay = new mapsLib.GroundOverlay(heatmapUrl, unlockedGeo.cropBounds, {
            opacity: thermalOpacity,
            clickable: false,
          })
          overlay.setMap(map)
          overlayRef.current = overlay
        }

        const created = unlockedGeo.panelCorners.map((corners, idx) => {
          const p = model.panels[idx]
          const normYield = p ? (p.acKwhYear - yieldBounds.min) / yieldBounds.span : 0.7
          const fillHex = samplePanelYieldColorHex(normYield)
          const poly = new mapsLib.Polygon({
            paths: corners,
            strokeColor: "#CBD5E1",
            strokeOpacity: 0.95,
            strokeWeight: 1.2,
            fillColor: fillHex,
            fillOpacity: 0.9,
            clickable: true,
            map: showPanels && idx < panelCount ? map : null,
          })
          const listener = poly.addListener("click", () => {
            toggleHandlerRef.current(idx)
          })
          return { poly, listener }
        })
        polygonsRef.current = created
      })
      .catch(() => {
        if (!cancelled) onFallback?.()
      })

    return () => {
      cancelled = true
      overlayRef.current?.setMap(null)
      overlayRef.current = null
      for (const item of polygonsRef.current) {
        item.listener.remove()
        item.poly.setMap(null)
      }
      polygonsRef.current = []
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey, model, unlockedGeo])

  // Mise à jour en direct de l'opacité du calque Sunroof
  useEffect(() => {
    overlayRef.current?.setOpacity(Math.max(0, Math.min(1, thermalOpacity)))
  }, [thermalOpacity])

  // Mise à jour en direct du calepinage & des modules exclus
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    polygonsRef.current.forEach(({ poly }, idx) => {
      if (!showPanels || idx >= panelCount) {
        poly.setMap(null)
        return
      }
      const isExcluded = excludedIndices.has(idx)
      const p = model.panels[idx]
      const normYield = p ? (p.acKwhYear - yieldBounds.min) / yieldBounds.span : 0.7
      poly.setOptions({
        fillColor: isExcluded ? "#EF4444" : samplePanelYieldColorHex(normYield),
        fillOpacity: isExcluded ? 0.22 : 0.9,
        strokeColor: isExcluded ? "#EF4444" : "#CBD5E1",
        strokeWeight: isExcluded ? 1.8 : 1.2,
      })
      poly.setMap(map)
    })
  }, [showPanels, panelCount, excludedIndices, model.panels, yieldBounds])

  return <div ref={containerRef} className={cn("w-full h-full", className)} />
}
