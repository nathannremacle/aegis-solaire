"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  decodeBase64ToUint16,
  decodeBase64ToUint8,
  type Solar3DModelPayload,
} from "@/lib/solar-3d-types"
import { cn } from "@/lib/utils"

export interface SolarSunroofCanvasProps {
  model: Solar3DModelPayload
  mode: "sunroof" | "thermal_isolated"
  aerialTextureUrl?: string | null
  thermalOpacity: number
  showPanels: boolean
  panelCount: number
  excludedIndices: Set<number>
  onTogglePanelExclude: (index: number) => void
  className?: string
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function sampleThermalRgb(tRaw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw))
  // Palette Sunroof lumineuse : bleu ombre -> cyan -> ambre -> or solaire
  const stops: Array<{ pos: number; rgb: [number, number, number] }> = [
    { pos: 0.0, rgb: [30, 58, 95] },
    { pos: 0.25, rgb: [37, 99, 235] },
    { pos: 0.52, rgb: [14, 165, 233] },
    { pos: 0.78, rgb: [245, 158, 11] },
    { pos: 1.0, rgb: [253, 224, 71] },
  ]
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]
    const b = stops[i + 1]
    if (t >= a.pos && t <= b.pos) {
      const localT = (t - a.pos) / Math.max(1e-6, b.pos - a.pos)
      return [
        Math.round(lerp(a.rgb[0], b.rgb[0], localT)),
        Math.round(lerp(a.rgb[1], b.rgb[1], localT)),
        Math.round(lerp(a.rgb[2], b.rgb[2], localT)),
      ]
    }
  }
  return [253, 224, 71]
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

function sampleUint16Bilinear(
  data: Uint16Array,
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

export function SolarSunroofCanvas({
  model,
  mode,
  aerialTextureUrl,
  thermalOpacity,
  showPanels,
  panelCount,
  excludedIndices,
  onTogglePanelExclude,
  className,
}: SolarSunroofCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [loadedAerial, setLoadedAerial] = useState<{
    url: string
    img: HTMLImageElement
  } | null>(null)

  const W = 900
  const H = useMemo(() => {
    const aspect = model.spanMetersZ / Math.max(1, model.spanMetersX)
    return Math.max(420, Math.min(1400, Math.round(W * aspect)))
  }, [model.spanMetersX, model.spanMetersZ])

  const decoded = useMemo(() => {
    return {
      heightsMm: decodeBase64ToUint16(model.heightsU16Base64),
      maskU8: decodeBase64ToUint8(model.maskU8Base64),
      fluxU8: decodeBase64ToUint8(model.fluxU8Base64),
    }
  }, [model.heightsU16Base64, model.maskU8Base64, model.fluxU8Base64])

  // Chargement de la texture aérienne HD plate (zéro déformation) uniquement si débloquée
  useEffect(() => {
    if (!aerialTextureUrl || mode !== "sunroof") return
    let cancelled = false
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      if (!cancelled) {
        setLoadedAerial({ url: aerialTextureUrl, img })
      }
    }
    img.src = aerialTextureUrl
    return () => {
      cancelled = true
    }
  }, [aerialTextureUrl, mode])

  // Rendu haute précision du canvas (Sunroof HD ou Thermique isolée)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const gW = model.gridWidth
    const gH = model.gridHeight
    const { heightsMm, maskU8, fluxU8 } = decoded
    const isSunroofAerial =
      mode === "sunroof" &&
      Boolean(aerialTextureUrl) &&
      loadedAerial?.url === aerialTextureUrl

    ctx.clearRect(0, 0, W, H)

    if (isSunroofAerial && loadedAerial) {
      // 1. Photo aérienne HD nette (0 déformation, Velux parfaitement lisibles)
      ctx.drawImage(loadedAerial.img, 0, 0, W, H)

      // 2. Calque thermique Sunroof semi-transparent sur la toiture isolée + liseré ambre
      const overlayCanvas = document.createElement("canvas")
      overlayCanvas.width = W
      overlayCanvas.height = H
      const oCtx = overlayCanvas.getContext("2d")
      if (oCtx) {
        const imgData = oCtx.createImageData(W, H)
        const d = imgData.data
        const clampedOpacity = Math.max(0, Math.min(1, thermalOpacity))

        for (let y = 0; y < H; y++) {
          const gy = (y / Math.max(1, H - 1)) * (gH - 1)
          for (let x = 0; x < W; x++) {
            const gx = (x / Math.max(1, W - 1)) * (gW - 1)
            const mNorm = sampleUint8Bilinear(maskU8, gW, gH, gx, gy) / 255
            if (mNorm <= 0.34) continue

            const idx = (y * W + x) * 4
            const isRim = mNorm >= 0.38 && mNorm <= 0.56
            const cover = smoothstep(0.34, 0.62, mNorm)

            if (isRim) {
              const rimAlpha = Math.round((1 - Math.abs(mNorm - 0.47) / 0.09) * 190)
              d[idx] = 245
              d[idx + 1] = 158
              d[idx + 2] = 11
              d[idx + 3] = Math.max(60, rimAlpha)
            } else if (clampedOpacity > 0.01) {
              const fluxNorm = sampleUint8Bilinear(fluxU8, gW, gH, gx, gy) / 255
              const [r, g, b] = sampleThermalRgb(fluxNorm)
              d[idx] = r
              d[idx + 1] = g
              d[idx + 2] = b
              d[idx + 3] = Math.round(cover * clampedOpacity * 215)
            }
          }
        }
        oCtx.putImageData(imgData, 0, 0)
        ctx.drawImage(overlayCanvas, 0, 0)
      }
      return
    }

    // Mode "Thermique isolée" 100 % anonymisé : fond studio neutre + ombre portée + relief 2.5D
    const imgData = ctx.createImageData(W, H)
    const d = imgData.data
    const shadowShiftGx = (9 / W) * (gW - 1)
    const shadowShiftGy = (11 / H) * (gH - 1)

    for (let y = 0; y < H; y++) {
      const gy = (y / Math.max(1, H - 1)) * (gH - 1)
      const sGy = gy - shadowShiftGy
      for (let x = 0; x < W; x++) {
        const gx = (x / Math.max(1, W - 1)) * (gW - 1)
        const sGx = gx - shadowShiftGx
        const idx = (y * W + x) * 4

        const isGrid = x % 54 === 0 || y % 54 === 0
        let bgR = isGrid ? 232 : 244
        let bgG = isGrid ? 238 : 247
        let bgB = isGrid ? 243 : 250

        if (sGx >= 0 && sGx <= gW - 1 && sGy >= 0 && sGy <= gH - 1) {
          const shadowMask = sampleUint8Bilinear(maskU8, gW, gH, sGx, sGy) / 255
          if (shadowMask > 0.3) {
            const sa = smoothstep(0.3, 0.72, shadowMask) * 0.16
            bgR = Math.round(lerp(bgR, 20, sa))
            bgG = Math.round(lerp(bgG, 45, sa))
            bgB = Math.round(lerp(bgB, 66, sa))
          }
        }

        const mNorm = sampleUint8Bilinear(maskU8, gW, gH, gx, gy) / 255
        if (mNorm <= 0.34) {
          d[idx] = bgR
          d[idx + 1] = bgG
          d[idx + 2] = bgB
          d[idx + 3] = 255
          continue
        }

        const fluxNorm = sampleUint8Bilinear(fluxU8, gW, gH, gx, gy) / 255
        let [r, g, b] = sampleThermalRgb(fluxNorm)

        // Relief subtil à partir du DSM décodé pour marquer le faîtage et les pans
        const zL = sampleUint16Bilinear(heightsMm, gW, gH, gx - 0.8, gy) / 1000
        const zR = sampleUint16Bilinear(heightsMm, gW, gH, gx + 0.8, gy) / 1000
        const zU = sampleUint16Bilinear(heightsMm, gW, gH, gx, gy - 0.8) / 1000
        const zD = sampleUint16Bilinear(heightsMm, gW, gH, gx, gy + 0.8) / 1000
        const hill = Math.max(-0.18, Math.min(0.18, ((zL - zR) * 0.65 + (zU - zD) * 0.65) * 0.25))
        r = Math.max(0, Math.min(255, Math.round(r * (1 + hill))))
        g = Math.max(0, Math.min(255, Math.round(g * (1 + hill))))
        b = Math.max(0, Math.min(255, Math.round(b * (1 + hill))))

        if (mNorm >= 0.36 && mNorm <= 0.52) {
          r = Math.round(lerp(r, 20, 0.55))
          g = Math.round(lerp(g, 45, 0.55))
          b = Math.round(lerp(b, 66, 0.55))
        }

        const cover = smoothstep(0.34, 0.62, mNorm)
        d[idx] = Math.round(lerp(bgR, r, cover))
        d[idx + 1] = Math.round(lerp(bgG, g, cover))
        d[idx + 2] = Math.round(lerp(bgB, b, cover))
        d[idx + 3] = 255
      }
    }

    ctx.putImageData(imgData, 0, 0)
  }, [model, mode, aerialTextureUrl, loadedAerial, thermalOpacity, decoded, W, H])

  const pxPerMeterX = W / Math.max(1, model.spanMetersX)
  const pxPerMeterY = H / Math.max(1, model.spanMetersZ)
  const visiblePanels = showPanels ? model.panels.slice(0, Math.max(0, panelCount)) : []

  return (
    <div className={cn("relative w-full h-full flex items-center justify-center p-1.5 bg-secondary/40", className)}>
      <div
        className="relative inline-flex max-w-full max-h-full items-center justify-center rounded-md overflow-hidden border border-border/60 shadow-2xs"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="block max-w-full max-h-full w-auto h-auto"
        />

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="absolute inset-0 w-full h-full select-none"
          role="img"
          aria-label="Plan solaire interactif de la toiture"
        >
          {/* Panneaux vectoriels cliquables pour exclure Velux ou cheminées */}
          {visiblePanels.map((p, idx) => {
            const cx = (0.5 + p.x / Math.max(1, model.spanMetersX)) * W
            const cy = (0.5 + p.z / Math.max(1, model.spanMetersZ)) * H
            const angleDeg = p.azimuthDeg - 180
            const cosP = Math.max(0.28, Math.cos((p.pitchDeg * Math.PI) / 180))
            const wPx =
              (p.orientation === "L" ? model.panelHeightMeters : model.panelWidthMeters) *
              0.92 *
              pxPerMeterX
            const hPx =
              (p.orientation === "L" ? model.panelWidthMeters : model.panelHeightMeters) *
              0.92 *
              cosP *
              pxPerMeterY
            const isExcluded = excludedIndices.has(idx)

            return (
              <g
                key={`${idx}-${p.x}-${p.z}`}
                transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`}
                onClick={() => onTogglePanelExclude(idx)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    onTogglePanelExclude(idx)
                  }
                }}
                role="button"
                tabIndex={0}
                aria-pressed={!isExcluded}
                className="cursor-pointer group focus:outline-none"
              >
                <title>
                  {isExcluded
                    ? `Module #${idx + 1} exclu — cliquer pour réactiver`
                    : `Cliquer pour exclure ce module (Velux / obstacle) · ~${p.acKwhYear} kWh/an`}
                </title>
                <rect
                  x={-wPx / 2}
                  y={-hPx / 2}
                  width={wPx}
                  height={hPx}
                  rx={1.5}
                  fill={isExcluded ? "rgba(239, 68, 68, 0.16)" : "rgba(11, 25, 49, 0.78)"}
                  stroke={isExcluded ? "#EF4444" : "#E2E8F0"}
                  strokeWidth={isExcluded ? 1.6 : 1.2}
                  strokeDasharray={isExcluded ? "4 3" : undefined}
                  className="transition-colors group-hover:stroke-amber-400"
                />
                {!isExcluded ? (
                  <line
                    x1={-wPx / 2 + 2}
                    y1={0}
                    x2={wPx / 2 - 2}
                    y2={0}
                    stroke="rgba(148, 163, 184, 0.32)"
                    strokeWidth={0.9}
                    pointerEvents="none"
                  />
                ) : (
                  <>
                    <line
                      x1={-wPx * 0.25}
                      y1={-hPx * 0.25}
                      x2={wPx * 0.25}
                      y2={hPx * 0.25}
                      stroke="#EF4444"
                      strokeWidth={1.6}
                      pointerEvents="none"
                    />
                    <line
                      x1={wPx * 0.25}
                      y1={-hPx * 0.25}
                      x2={-wPx * 0.25}
                      y2={hPx * 0.25}
                      stroke="#EF4444"
                      strokeWidth={1.6}
                      pointerEvents="none"
                    />
                  </>
                )}
              </g>
            )
          })}

          {/* Badge Nord discret en haut à droite */}
          <g transform={`translate(${W - 54}, 14)`} pointerEvents="none">
            <rect
              x={0}
              y={0}
              width={40}
              height={40}
              rx={6}
              fill="rgba(255, 255, 255, 0.92)"
              stroke="#DCE5EB"
              strokeWidth={1.2}
            />
            <polygon points="20,7 25,18 20,15 15,18" fill="#142D42" />
            <text
              x={20}
              y={32}
              textAnchor="middle"
              fill="#142D42"
              fontSize={12}
              fontWeight="bold"
              fontFamily="Arial, sans-serif"
            >
              N
            </text>
          </g>
        </svg>
      </div>
    </div>
  )
}
