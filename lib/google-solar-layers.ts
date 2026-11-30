import { deflateSync } from "node:zlib"
import { fromArrayBuffer } from "geotiff"
import {
  GOOGLE_SOLAR_DC_TO_AC_DERATE,
  type GoogleSolarImageryQuality,
  type RawGoogleSolarPanelLayout,
} from "./google-solar"
import { SOLAR_CONSTANTS } from "./solar-assumptions"
import {
  encodeUint16ToBase64,
  encodeUint8ToBase64,
  type Solar3DModelPayload,
  type Solar3DPanelPlacement,
} from "./solar-3d-types"

const GOOGLE_SOLAR_DATA_LAYERS_ENDPOINT = "https://solar.googleapis.com/v1/dataLayers:get"

// Table CRC32 précalculée pour l'encodage PNG standard
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  }
  return (c ^ 0xffffffff) >>> 0
}

function makePngChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, "ascii")
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)

  const crcInput = Buffer.concat([typeBytes, Buffer.from(data)])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)

  return Buffer.concat([lenBuf, typeBytes, Buffer.from(data), crcBuf])
}

/**
 * Encode un buffer RGBA brut (4 octets/pixel) en PNG valide (sans dépendance native).
 */
export function encodeRgbaToPng(rgba: Uint8Array, width: number, height: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  ihdr[10] = 0 // compression
  ihdr[11] = 0 // filter
  ihdr[12] = 0 // interlace

  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1)
    raw[rowStart] = 0 // filter type 0 (None)
    const srcStart = y * stride
    raw.set(rgba.subarray(srcStart, srcStart + stride), rowStart + 1)
  }

  const compressed = deflateSync(raw, { level: 6 })
  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", new Uint8Array(0)),
  ])
}

/**
 * Projette des coordonnées WGS84 (latitude/longitude) vers UTM (EPSG:32601..32660 ou 32701..32760).
 */
export function latLngToUtm(
  latDeg: number,
  lngDeg: number,
  epsgCode: number
): { easting: number; northing: number } | null {
  if (!Number.isFinite(latDeg) || !Number.isFinite(lngDeg) || !Number.isInteger(epsgCode)) {
    return null
  }
  let zone = 0
  let falseNorthing = 0
  if (epsgCode >= 32601 && epsgCode <= 32660) {
    zone = epsgCode - 32600
    falseNorthing = 0
  } else if (epsgCode >= 32701 && epsgCode <= 32760) {
    zone = epsgCode - 32700
    falseNorthing = 10000000
  } else {
    return null
  }

  const a = 6378137.0
  const f = 1 / 298.257223563
  const e2 = 2 * f - f * f
  const ep2 = e2 / (1 - e2)
  const k0 = 0.9996

  const lat = (latDeg * Math.PI) / 180
  const lng = (lngDeg * Math.PI) / 180
  const lon0 = (((zone - 1) * 6 - 180 + 3) * Math.PI) / 180

  const sinLat = Math.sin(lat)
  const cosLat = Math.cos(lat)
  const tanLat = Math.tan(lat)

  const N = a / Math.sqrt(1 - e2 * sinLat * sinLat)
  const T = tanLat * tanLat
  const C = ep2 * cosLat * cosLat
  const A = cosLat * (lng - lon0)

  const e4 = e2 * e2
  const e6 = e4 * e2
  const M =
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * lat -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * lat) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * lat) -
      ((35 * e6) / 3072) * Math.sin(6 * lat))

  const easting =
    k0 *
      N *
      (A +
        ((1 - T + C) * Math.pow(A, 3)) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * ep2) * Math.pow(A, 5)) / 120) +
    500000

  const northing =
    k0 *
      (M +
        N *
          tanLat *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * ep2) * Math.pow(A, 6)) / 720)) +
    falseNorthing

  return { easting, northing }
}

export interface BuildingMaskIsolationResult {
  mask: Uint8Array
  pixelCount: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null
}

/**
 * Localise le pixel de toiture le plus proche du centre et isole uniquement la composante
 * connexe 4-voisins correspondante, excluant ainsi les bâtiments voisins dans le rayon.
 */
export function isolateCenterBuildingMask(
  maskData: ArrayLike<number>,
  width: number,
  height: number,
  opts?: {
    maxPixels?: number
    maxRadiusFromSeedPx?: number
  }
): BuildingMaskIsolationResult {
  const total = width * height
  const isolated = new Uint8Array(total)
  if (width <= 0 || height <= 0 || maskData.length < total) {
    return { mask: isolated, pixelCount: 0, bbox: null }
  }

  const cx = Math.floor(width / 2)
  const cy = Math.floor(height / 2)
  const maxSearchRadius = Math.max(8, Math.round(Math.min(width, height) * 0.24))

  let seedX = -1
  let seedY = -1
  let bestDistSq = Infinity

  const minSearchX = Math.max(0, cx - maxSearchRadius)
  const maxSearchX = Math.min(width - 1, cx + maxSearchRadius)
  const minSearchY = Math.max(0, cy - maxSearchRadius)
  const maxSearchY = Math.min(height - 1, cy + maxSearchRadius)

  for (let y = minSearchY; y <= maxSearchY; y++) {
    for (let x = minSearchX; x <= maxSearchX; x++) {
      if ((maskData[y * width + x] ?? 0) > 0) {
        const dx = x - cx
        const dy = y - cy
        const dSq = dx * dx + dy * dy
        if (dSq <= maxSearchRadius * maxSearchRadius && dSq < bestDistSq) {
          bestDistSq = dSq
          seedX = x
          seedY = y
        }
      }
    }
  }

  if (seedX < 0 || seedY < 0) {
    return { mask: isolated, pixelCount: 0, bbox: null }
  }

  const queue = new Int32Array(total)
  let head = 0
  let tail = 0
  const startIdx = seedY * width + seedX
  isolated[startIdx] = 1
  queue[tail++] = startIdx

  let minX = seedX
  let maxX = seedX
  let minY = seedY
  let maxY = seedY
  let pixelCount = 0

  const maxPixels = opts?.maxPixels && opts.maxPixels > 0 ? opts.maxPixels : Infinity
  const maxRadSq =
    opts?.maxRadiusFromSeedPx && opts.maxRadiusFromSeedPx > 0
      ? opts.maxRadiusFromSeedPx * opts.maxRadiusFromSeedPx
      : Infinity

  while (head < tail && pixelCount < maxPixels) {
    const idx = queue[head++]
    pixelCount++
    const x = idx % width
    const y = (idx - x) / width
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y

    const canAccept = (nx: number, ny: number, nIdx: number): boolean => {
      if (isolated[nIdx] || (maskData[nIdx] ?? 0) <= 0) return false
      if (maxRadSq < Infinity) {
        const dx = nx - seedX
        const dy = ny - seedY
        if (dx * dx + dy * dy > maxRadSq) return false
      }
      return true
    }

    if (x > 0 && canAccept(x - 1, y, idx - 1)) {
      const n = idx - 1
      isolated[n] = 1
      queue[tail++] = n
    }
    if (x + 1 < width && canAccept(x + 1, y, idx + 1)) {
      const n = idx + 1
      isolated[n] = 1
      queue[tail++] = n
    }
    if (y > 0 && canAccept(x, y - 1, idx - width)) {
      const n = idx - width
      isolated[n] = 1
      queue[tail++] = n
    }
    if (y + 1 < height && canAccept(x, y + 1, idx + width)) {
      const n = idx + width
      isolated[n] = 1
      queue[tail++] = n
    }
  }

  return {
    mask: isolated,
    pixelCount,
    bbox: { minX, minY, maxX, maxY },
  }
}

/**
 * Lisse un masque binaire de toiture (fermeture morphologique légère + gaussien 5-taps)
 * pour supprimer l'effet escalier sur le maillage 3D et les PNG statiques.
 */
export function smoothBuildingMask(
  binaryMask: Uint8Array,
  w: number,
  h: number
): Float32Array {
  const total = w * h
  if (w <= 0 || h <= 0 || binaryMask.length < total) {
    return new Float32Array(Math.max(0, total))
  }

  // 1. Fermeture légère : comble les trous d'1 px entourés d'au moins 5 voisins
  const closed = new Uint8Array(total)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      if (binaryMask[idx] > 0) {
        closed[idx] = 1
        continue
      }
      let neighbors = 0
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue
          if (binaryMask[ny * w + nx] > 0) neighbors++
        }
      }
      closed[idx] = neighbors >= 5 ? 1 : 0
    }
  }

  // 2. Gaussien séparable 5-taps [1, 4, 6, 4, 1] / 16
  const weights = [1, 4, 6, 4, 1]
  const horiz = new Float32Array(total)
  for (let y = 0; y < h; y++) {
    const rowOff = y * w
    for (let x = 0; x < w; x++) {
      let acc = 0
      let wSum = 0
      for (let k = -2; k <= 2; k++) {
        const sx = x + k
        if (sx < 0 || sx >= w) continue
        const wk = weights[k + 2]
        acc += closed[rowOff + sx] * wk
        wSum += wk
      }
      horiz[rowOff + x] = wSum > 0 ? acc / wSum : 0
    }
  }

  const out = new Float32Array(total)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let acc = 0
      let wSum = 0
      for (let k = -2; k <= 2; k++) {
        const sy = y + k
        if (sy < 0 || sy >= h) continue
        const wk = weights[k + 2]
        acc += horiz[sy * w + x] * wk
        wSum += wk
      }
      out[y * w + x] = wSum > 0 ? acc / wSum : 0
    }
  }

  return out
}

/**
 * Applique un filtre bilatéral 3x3 sur le DSM pour réduire le bruit LiDAR tout en préservant les arêtes de faîtage.
 */
export function smoothDsmInsideMask(
  dsm: ArrayLike<number>,
  dsmW: number,
  dsmH: number
): Float32Array {
  const total = dsmW * dsmH
  const out = new Float32Array(total)
  const spatialWeights = [
    [1, 2, 1],
    [2, 4, 2],
    [1, 2, 1],
  ]
  const invTwoSigmaZSq = 1 / (2 * 0.9 * 0.9)

  for (let y = 0; y < dsmH; y++) {
    for (let x = 0; x < dsmW; x++) {
      const idx = y * dsmW + x
      const center = dsm[idx]
      if (!Number.isFinite(center) || center <= -1000 || center >= 10000) {
        out[idx] = NaN
        continue
      }
      let acc = 0
      let wSum = 0
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= dsmH) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= dsmW) continue
          const v = dsm[ny * dsmW + nx]
          if (!Number.isFinite(v) || v <= -1000 || v >= 10000) continue
          const dz = v - center
          const w = spatialWeights[dy + 1][dx + 1] * Math.exp(-(dz * dz) * invTwoSigmaZSq)
          acc += v * w
          wSum += w
        }
      }
      out[idx] = wSum > 0 ? acc / wSum : center
    }
  }
  return out
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)))
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function sampleThermalColor(tRaw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw))
  // Rampe solaire lisible : #1E3A5F -> #2563EB -> #0EA5E9 -> #F59E0B -> #FDE047
  const stops: Array<{ pos: number; rgb: [number, number, number] }> = [
    { pos: 0.0, rgb: [30, 58, 95] },
    { pos: 0.25, rgb: [37, 99, 235] },
    { pos: 0.5, rgb: [14, 165, 233] },
    { pos: 0.78, rgb: [245, 158, 11] },
    { pos: 1.0, rgb: [253, 224, 71] },
  ]
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i]
    const b = stops[i + 1]
    if (t >= a.pos && t <= b.pos) {
      const localT = (t - a.pos) / Math.max(1e-6, b.pos - a.pos)
      return [
        clampByte(lerp(a.rgb[0], b.rgb[0], localT)),
        clampByte(lerp(a.rgb[1], b.rgb[1], localT)),
        clampByte(lerp(a.rgb[2], b.rgb[2], localT)),
      ]
    }
  }
  return [253, 224, 71]
}

function sampleBilinearValid(
  data: ArrayLike<number>,
  w: number,
  h: number,
  fx: number,
  fy: number,
  isValid: (v: number) => boolean
): number | null {
  if (w <= 0 || h <= 0) return null
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = Math.max(0, Math.min(1, fx - x0))
  const ty = Math.max(0, Math.min(1, fy - y0))

  const samples: Array<{ val: number; weight: number }> = [
    { val: data[y0 * w + x0], weight: (1 - tx) * (1 - ty) },
    { val: data[y0 * w + x1], weight: tx * (1 - ty) },
    { val: data[y1 * w + x0], weight: (1 - tx) * ty },
    { val: data[y1 * w + x1], weight: tx * ty },
  ]

  let sum = 0
  let weightSum = 0
  for (const s of samples) {
    if (Number.isFinite(s.val) && isValid(s.val)) {
      sum += s.val * s.weight
      weightSum += s.weight
    }
  }
  if (weightSum <= 0) return null
  return sum / weightSum
}

function setPixel(
  rgba: Uint8Array,
  w: number,
  h: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return
  const idx = (y * w + x) * 4
  if (a >= 255) {
    rgba[idx] = r
    rgba[idx + 1] = g
    rgba[idx + 2] = b
    rgba[idx + 3] = 255
    return
  }
  const alpha = a / 255
  rgba[idx] = clampByte(rgba[idx] * (1 - alpha) + r * alpha)
  rgba[idx + 1] = clampByte(rgba[idx + 1] * (1 - alpha) + g * alpha)
  rgba[idx + 2] = clampByte(rgba[idx + 2] * (1 - alpha) + b * alpha)
  rgba[idx + 3] = 255
}

function drawLine(
  rgba: Uint8Array,
  w: number,
  h: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  g: number,
  b: number,
  a = 255
) {
  let cx = Math.round(x0)
  let cy = Math.round(y0)
  const tx = Math.round(x1)
  const ty = Math.round(y1)
  const dx = Math.abs(tx - cx)
  const dy = Math.abs(ty - cy)
  const sx = cx < tx ? 1 : -1
  const sy = cy < ty ? 1 : -1
  let err = dx - dy

  while (true) {
    setPixel(rgba, w, h, cx, cy, r, g, b, a)
    if (cx === tx && cy === ty) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      cx += sx
    }
    if (e2 < dx) {
      err += dx
      cy += sy
    }
  }
}

function drawNorthBadge(rgba: Uint8Array, outW: number, outH: number) {
  const boxSize = 38
  const xStart = outW - boxSize - 16
  const yStart = 16
  if (xStart < 0 || yStart + boxSize >= outH) return

  for (let y = yStart; y < yStart + boxSize; y++) {
    for (let x = xStart; x < xStart + boxSize; x++) {
      const isBorder =
        x === xStart || x === xStart + boxSize - 1 || y === yStart || y === yStart + boxSize - 1
      if (isBorder) {
        setPixel(rgba, outW, outH, x, y, 220, 229, 235, 255)
      } else {
        setPixel(rgba, outW, outH, x, y, 255, 255, 255, 236)
      }
    }
  }

  const cx = xStart + Math.floor(boxSize / 2)
  const topY = yStart + 7
  const midY = yStart + 20
  drawLine(rgba, outW, outH, cx, topY, cx, midY, 20, 45, 66)
  drawLine(rgba, outW, outH, cx, topY, cx - 4, topY + 5, 20, 45, 66)
  drawLine(rgba, outW, outH, cx, topY, cx + 4, topY + 5, 20, 45, 66)

  const nx = cx - 3
  const ny = yStart + 24
  drawLine(rgba, outW, outH, nx, ny, nx, ny + 6, 20, 45, 66)
  drawLine(rgba, outW, outH, nx, ny, nx + 6, ny + 6, 20, 45, 66)
  drawLine(rgba, outW, outH, nx + 6, ny, nx + 6, ny + 6, 20, 45, 66)
}

function drawThermalLegendBadge(rgba: Uint8Array, outW: number, outH: number) {
  const boxW = 148
  const boxH = 22
  const x0 = 16
  const y0 = outH - boxH - 16
  if (x0 + boxW >= outW || y0 < 0) return

  for (let y = y0; y < y0 + boxH; y++) {
    for (let x = x0; x < x0 + boxW; x++) {
      const isBorder = x === x0 || x === x0 + boxW - 1 || y === y0 || y === y0 + boxH - 1
      if (isBorder) {
        setPixel(rgba, outW, outH, x, y, 220, 229, 235, 255)
      } else {
        setPixel(rgba, outW, outH, x, y, 255, 255, 255, 236)
      }
    }
  }

  const barX = x0 + 8
  const barY = y0 + 6
  const barW = boxW - 16
  const barH = 10
  for (let y = barY; y < barY + barH; y++) {
    for (let x = barX; x < barX + barW; x++) {
      const t = (x - barX) / Math.max(1, barW - 1)
      const [r, g, b] = sampleThermalColor(t)
      setPixel(rgba, outW, outH, x, y, r, g, b, 255)
    }
  }
}

function computeIsotropicViewport(
  bbox: { minX: number; minY: number; maxX: number; maxY: number },
  srcWidth: number,
  srcHeight: number,
  outWidth: number,
  outHeight: number,
  paddingRatio: number,
  minSpanRatio = 0
): { viewX: number; viewY: number; viewW: number; viewH: number } {
  const bw = Math.max(1, bbox.maxX - bbox.minX + 1)
  const bh = Math.max(1, bbox.maxY - bbox.minY + 1)
  const cx = (bbox.minX + bbox.maxX + 1) / 2
  const cy = (bbox.minY + bbox.maxY + 1) / 2

  const targetAspect = outWidth / outHeight
  let viewW = Math.max(bw * (1 + paddingRatio * 2), srcWidth * minSpanRatio)
  let viewH = Math.max(bh * (1 + paddingRatio * 2), srcHeight * minSpanRatio)

  if (viewW / viewH < targetAspect) {
    viewW = viewH * targetAspect
  } else {
    viewH = viewW / targetAspect
  }

  return {
    viewX: cx - viewW / 2,
    viewY: cy - viewH / 2,
    viewW,
    viewH,
  }
}

export interface ProjectedMaskPanel {
  /** Continuous coordinates inside mask grid [0..maskWidth, 0..maskHeight] */
  px: number
  py: number
  pitchDeg: number
  azimuthDeg: number
  orientation: "P" | "L"
  acKwhYear: number
  segmentIndex: number
}

export function projectPanelsToMask(params: {
  rawPanelLayout: RawGoogleSolarPanelLayout | null | undefined
  targetMask: Uint8Array
  maskWidth: number
  maskHeight: number
  geoBbox: number[] | null
  projectedCrs: number | null
  centerCoords: { lat: number; lng: number }
  pixelSizeMeters: number
}): ProjectedMaskPanel[] {
  const layout = params.rawPanelLayout
  if (!layout || layout.panels.length === 0) return []

  const hasGeoBbox = Boolean(
    params.geoBbox &&
      params.geoBbox.length >= 4 &&
      Number.isFinite(params.geoBbox[0]) &&
      Number.isFinite(params.geoBbox[1]) &&
      Number.isFinite(params.geoBbox[2]) &&
      Number.isFinite(params.geoBbox[3]) &&
      params.geoBbox[2] > params.geoBbox[0] &&
      params.geoBbox[3] > params.geoBbox[1]
  )

  const canUseUtm = Boolean(
    hasGeoBbox &&
      params.projectedCrs &&
      ((params.projectedCrs >= 32601 && params.projectedCrs <= 32660) ||
        (params.projectedCrs >= 32701 && params.projectedCrs <= 32760))
  )

  const minE = hasGeoBbox ? params.geoBbox![0] : 0
  const minN = hasGeoBbox ? params.geoBbox![1] : 0
  const maxE = hasGeoBbox ? params.geoBbox![2] : 0
  const maxN = hasGeoBbox ? params.geoBbox![3] : 0

  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((params.centerCoords.lat * Math.PI) / 180)
  const scaleFactor =
    (SOLAR_CONSTANTS.STANDARD_PANEL_POWER_WC / Math.max(1, layout.panelCapacityWatts)) *
    GOOGLE_SOLAR_DC_TO_AC_DERATE

  const out: ProjectedMaskPanel[] = []

  for (const p of layout.panels) {
    let px: number
    let py: number

    if (canUseUtm && params.projectedCrs) {
      const utm = latLngToUtm(p.lat, p.lng, params.projectedCrs)
      if (!utm) continue
      px = ((utm.easting - minE) / (maxE - minE)) * params.maskWidth
      py = ((maxN - utm.northing) / (maxN - minN)) * params.maskHeight
    } else {
      const dxMeters = (p.lng - params.centerCoords.lng) * metersPerDegLng
      const dyMeters = (p.lat - params.centerCoords.lat) * metersPerDegLat
      px = params.maskWidth / 2 + dxMeters / params.pixelSizeMeters
      py = params.maskHeight / 2 - dyMeters / params.pixelSizeMeters
    }

    const rPx = Math.round(px)
    const rPy = Math.round(py)
    if (rPx < 0 || rPx >= params.maskWidth || rPy < 0 || rPy >= params.maskHeight) {
      continue
    }

    // Tolérance de 1 pixel en bordure de pan tout en excluant les bâtiments voisins
    let insideIsolated = false
    for (let dy = -1; dy <= 1 && !insideIsolated; dy++) {
      const ny = rPy + dy
      if (ny < 0 || ny >= params.maskHeight) continue
      for (let dx = -1; dx <= 1; dx++) {
        const nx = rPx + dx
        if (nx < 0 || nx >= params.maskWidth) continue
        if (params.targetMask[ny * params.maskWidth + nx] > 0) {
          insideIsolated = true
          break
        }
      }
    }
    if (!insideIsolated) continue

    const seg = layout.segments[p.segmentIndex]
    const pitchDeg = seg ? Math.round(seg.pitchDegrees * 10) / 10 : 25
    const azimuthDeg = seg ? Math.round(seg.azimuthDegrees * 10) / 10 : 180

    out.push({
      px,
      py,
      pitchDeg,
      azimuthDeg,
      orientation: p.orientation === "LANDSCAPE" ? "L" : "P",
      acKwhYear: Math.max(50, Math.round(p.yearlyEnergyDcKwh * scaleFactor)),
      segmentIndex: p.segmentIndex,
    })
  }

  return out
}

function drawSolarPanelsOverlay(params: {
  rgba: Uint8Array
  outWidth: number
  outHeight: number
  viewX: number
  viewY: number
  viewW: number
  viewH: number
  maskWidth: number
  maskHeight: number
  spanMetersX: number
  spanMetersZ: number
  panels: ProjectedMaskPanel[]
  maxPanelsToDraw: number
  panelWidthMeters: number
  panelHeightMeters: number
  fillAlpha?: number
}) {
  const count = Math.min(params.maxPanelsToDraw, params.panels.length)
  if (count <= 0) return

  const pxPerMeterX =
    params.outWidth / Math.max(0.5, (params.viewW / params.maskWidth) * params.spanMetersX)
  const pxPerMeterY =
    params.outHeight / Math.max(0.5, (params.viewH / params.maskHeight) * params.spanMetersZ)
  const pxPerMeter = (pxPerMeterX + pxPerMeterY) * 0.5
  const fillAlpha = params.fillAlpha ?? 232

  for (let i = 0; i < count; i++) {
    const p = params.panels[i]
    const cx = ((p.px - params.viewX) / params.viewW) * params.outWidth
    const cy = ((p.py - params.viewY) / params.viewH) * params.outHeight

    const pitchRad = (p.pitchDeg * Math.PI) / 180
    const azRad = (p.azimuthDeg * Math.PI) / 180
    // Dans le repère écran (X = Est, Y = Sud = +Z) :
    // "right" = (-cos A, -sin A), "upslope" projeté = (-cos P * sin A, +cos P * cos A)
    const rx = -Math.cos(azRad)
    const ry = -Math.sin(azRad)
    const cosP = Math.max(0.25, Math.cos(pitchRad))
    const ux = -Math.sin(azRad) * cosP
    const uy = Math.cos(azRad) * cosP

    const rawW = (p.orientation === "L" ? params.panelHeightMeters : params.panelWidthMeters) * 0.92
    const rawH = (p.orientation === "L" ? params.panelWidthMeters : params.panelHeightMeters) * 0.92

    const halfW = (rawW * pxPerMeter) / 2
    const halfH = (rawH * pxPerMeter) / 2

    const minX = Math.max(0, Math.floor(cx - halfW - halfH - 2))
    const maxX = Math.min(params.outWidth - 1, Math.ceil(cx + halfW + halfH + 2))
    const minY = Math.max(0, Math.floor(cy - halfW - halfH - 2))
    const maxY = Math.min(params.outHeight - 1, Math.ceil(cy + halfW + halfH + 2))

    const uNormSq = Math.max(1e-4, ux * ux + uy * uy)

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx
        const dy = y - cy
        const projRight = dx * rx + dy * ry
        const projUp = (dx * ux + dy * uy) / uNormSq
        const distR = Math.abs(projRight)
        const distU = Math.abs(projUp)

        if (distR <= halfW && distU <= halfH) {
          const isRim = halfW - distR < 1.1 || (halfH - distU) * cosP < 1.1
          if (isRim) {
            setPixel(params.rgba, params.outWidth, params.outHeight, x, y, 203, 213, 225, 255)
          } else {
            // Légère nuance spéculaire sur la moitié supérieure du module monocristallin
            const shine = projUp > 0 ? 1 : 0
            setPixel(
              params.rgba,
              params.outWidth,
              params.outHeight,
              x,
              y,
              15 + shine * 8,
              34 + shine * 12,
              58 + shine * 16,
              fillAlpha
            )
          }
        }
      }
    }
  }
}

export function computeWorldCropWindow(params: {
  bbox: { minX: number; minY: number; maxX: number; maxY: number }
  maskWidth: number
  maskHeight: number
  paddingRatio?: number
}): { cropX0: number; cropY0: number; cropW: number; cropH: number } {
  const paddingRatio = params.paddingRatio ?? 0.22
  const bw = Math.max(4, params.bbox.maxX - params.bbox.minX + 1)
  const bh = Math.max(4, params.bbox.maxY - params.bbox.minY + 1)
  const padX = Math.max(3, Math.round(bw * paddingRatio))
  const padY = Math.max(3, Math.round(bh * paddingRatio))

  const cropX0 = Math.max(0, params.bbox.minX - padX)
  const cropY0 = Math.max(0, params.bbox.minY - padY)
  const cropX1 = Math.min(params.maskWidth, params.bbox.maxX + 1 + padX)
  const cropY1 = Math.min(params.maskHeight, params.bbox.maxY + 1 + padY)

  return {
    cropX0,
    cropY0,
    cropW: Math.max(8, cropX1 - cropX0),
    cropH: Math.max(8, cropY1 - cropY0),
  }
}

/**
 * Construit le payload 3D JSON anonymisé (coordonnées locales uniquement, zéro GPS/adresse).
 */
export function buildSolar3DModelPayload(params: {
  targetMask: Uint8Array
  smoothMask: Float32Array
  maskWidth: number
  maskHeight: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number }
  cropWindow: { cropX0: number; cropY0: number; cropW: number; cropH: number }
  smoothDsm: Float32Array | null
  dsmWidth: number
  dsmHeight: number
  fluxData: ArrayLike<number>
  fluxWidth: number
  fluxHeight: number
  fluxMinKwh: number
  fluxMaxKwh: number
  spanMetersX: number
  spanMetersZ: number
  projectedPanels: ProjectedMaskPanel[]
  rawPanelLayout: RawGoogleSolarPanelLayout | null | undefined
  segment?: string | null
  imageryQuality: GoogleSolarImageryQuality | null
  imageryDate: string | null
}): Solar3DModelPayload {
  const { cropX0, cropY0, cropW, cropH } = params.cropWindow
  const maxSide = 76
  const aspect = cropW / Math.max(1, cropH)
  const gridWidth =
    aspect >= 1
      ? maxSide
      : Math.max(24, Math.round(maxSide * aspect))
  const gridHeight =
    aspect >= 1
      ? Math.max(24, Math.round(maxSide / aspect))
      : maxSide

  const totalCells = gridWidth * gridHeight
  const hasDsm = Boolean(
    params.smoothDsm &&
      params.dsmWidth > 0 &&
      params.dsmHeight > 0 &&
      params.smoothDsm.length >= params.dsmWidth * params.dsmHeight
  )

  // Collecte des hauteurs DSM à l'intérieur du masque isolé et juste autour (anneau sol)
  const roofZValues: number[] = []
  const exteriorZValues: number[] = []

  if (hasDsm && params.smoothDsm) {
    for (let my = cropY0; my < cropY0 + cropH; my++) {
      if (my < 0 || my >= params.maskHeight) continue
      const dy = Math.max(
        0,
        Math.min(params.dsmHeight - 1, Math.floor((my / params.maskHeight) * params.dsmHeight))
      )
      for (let mx = cropX0; mx < cropX0 + cropW; mx++) {
        if (mx < 0 || mx >= params.maskWidth) continue
        const dx = Math.max(
          0,
          Math.min(params.dsmWidth - 1, Math.floor((mx / params.maskWidth) * params.dsmWidth))
        )
        const z = params.smoothDsm[dy * params.dsmWidth + dx]
        if (!Number.isFinite(z) || z <= -1000 || z >= 10000) continue
        if (params.targetMask[my * params.maskWidth + mx] > 0) {
          roofZValues.push(z)
        } else if (params.smoothMask[my * params.maskWidth + mx] < 0.08) {
          exteriorZValues.push(z)
        }
      }
    }
  }

  roofZValues.sort((a, b) => a - b)
  exteriorZValues.sort((a, b) => a - b)

  const minRoofRawZ =
    roofZValues.length > 0 ? roofZValues[Math.floor(roofZValues.length * 0.02)] : 10
  let groundZ =
    exteriorZValues.length > 0
      ? exteriorZValues[Math.floor(exteriorZValues.length * 0.15)]
      : minRoofRawZ - 4.5

  // Contraint une hauteur d'égout réaliste [2.8 m .. 9.5 m] pour éviter l'écrasement par végétation/haies
  const rawEaveHeight = minRoofRawZ - groundZ
  if (rawEaveHeight < 2.8) {
    groundZ = minRoofRawZ - 3.6
  } else if (rawEaveHeight > 9.5) {
    groundZ = minRoofRawZ - 7.5
  }

  const heightsU16 = new Uint16Array(totalCells)
  const maskU8 = new Uint8Array(totalCells)
  const fluxU8 = new Uint8Array(totalCells)

  let minRoofHeightMeters = Infinity
  let maxRoofHeightMeters = 0

  for (let gy = 0; gy < gridHeight; gy++) {
    const my = cropY0 + (gy / Math.max(1, gridHeight - 1)) * (cropH - 1)
    const fluxY = (my / params.maskHeight) * params.fluxHeight
    const dsmY = (my / params.maskHeight) * params.dsmHeight

    for (let gx = 0; gx < gridWidth; gx++) {
      const mx = cropX0 + (gx / Math.max(1, gridWidth - 1)) * (cropW - 1)
      const fluxX = (mx / params.maskWidth) * params.fluxWidth
      const dsmX = (mx / params.maskWidth) * params.dsmWidth

      const mSample =
        sampleBilinearValid(params.smoothMask, params.maskWidth, params.maskHeight, mx, my, () => true) ??
        0
      const maskByte = clampByte(mSample * 255)
      const idx = gy * gridWidth + gx
      maskU8[idx] = maskByte

      const fluxVal = sampleBilinearValid(
        params.fluxData,
        params.fluxWidth,
        params.fluxHeight,
        fluxX,
        fluxY,
        (v) => v > 0 && v !== -9999
      )
      const normFlux =
        fluxVal !== null
          ? (fluxVal - params.fluxMinKwh) / Math.max(1, params.fluxMaxKwh - params.fluxMinKwh)
          : 0.35
      fluxU8[idx] = clampByte(normFlux * 255)

      let relHeightM = mSample > 0.35 ? 4.2 : 0.1
      if (hasDsm && params.smoothDsm) {
        const dsmVal = sampleBilinearValid(
          params.smoothDsm,
          params.dsmWidth,
          params.dsmHeight,
          dsmX,
          dsmY,
          (v) => v > -1000 && v < 10000
        )
        if (dsmVal !== null) {
          relHeightM = Math.max(0, Math.min(35, dsmVal - groundZ))
        }
      }

      if (mSample >= 0.5) {
        if (relHeightM < minRoofHeightMeters) minRoofHeightMeters = relHeightM
        if (relHeightM > maxRoofHeightMeters) maxRoofHeightMeters = relHeightM
      }
      heightsU16[idx] = Math.max(0, Math.min(65535, Math.round(relHeightM * 1000)))
    }
  }

  if (!Number.isFinite(minRoofHeightMeters)) minRoofHeightMeters = 3.5
  if (maxRoofHeightMeters < minRoofHeightMeters) maxRoofHeightMeters = minRoofHeightMeters + 2

  // Conversion stricte des panneaux en coordonnées métriques locales centrées sur (0, 0)
  const panels: Solar3DPanelPlacement[] = params.projectedPanels.map((p) => {
    const u = (p.px - cropX0) / Math.max(1, cropW)
    const v = (p.py - cropY0) / Math.max(1, cropH)
    const x = Math.round((u - 0.5) * params.spanMetersX * 100) / 100
    const z = Math.round((v - 0.5) * params.spanMetersZ * 100) / 100

    let y = (minRoofHeightMeters + maxRoofHeightMeters) * 0.5
    if (hasDsm && params.smoothDsm) {
      const dsmVal = sampleBilinearValid(
        params.smoothDsm,
        params.dsmWidth,
        params.dsmHeight,
        (p.px / params.maskWidth) * params.dsmWidth,
        (p.py / params.maskHeight) * params.dsmHeight,
        (val) => val > -1000 && val < 10000
      )
      if (dsmVal !== null) {
        y = Math.max(1.5, dsmVal - groundZ)
      }
    }

    return {
      x,
      y: Math.round(y * 100) / 100,
      z,
      pitchDeg: p.pitchDeg,
      azimuthDeg: p.azimuthDeg,
      orientation: p.orientation,
      acKwhYear: p.acKwhYear,
      segmentIndex: p.segmentIndex,
    }
  })

  const isB2B = params.segment === "B2B"
  const capDefault = isB2B ? 48 : 16
  const goodPanelsCount = panels.filter((p) => p.acKwhYear >= 260).length
  const defaultPanelsCount =
    panels.length === 0
      ? 0
      : Math.min(
          panels.length,
          Math.max(Math.min(panels.length, 8), Math.min(capDefault, goodPanelsCount || panels.length))
        )

  return {
    version: 1,
    gridWidth,
    gridHeight,
    spanMetersX: Math.round(params.spanMetersX * 100) / 100,
    spanMetersZ: Math.round(params.spanMetersZ * 100) / 100,
    minRoofHeightMeters: Math.round(minRoofHeightMeters * 100) / 100,
    maxRoofHeightMeters: Math.round(maxRoofHeightMeters * 100) / 100,
    heightsU16Base64: encodeUint16ToBase64(heightsU16),
    maskU8Base64: encodeUint8ToBase64(maskU8),
    fluxU8Base64: encodeUint8ToBase64(fluxU8),
    fluxMinKwh: params.fluxMinKwh,
    fluxMaxKwh: params.fluxMaxKwh,
    imageryQuality: params.imageryQuality,
    imageryDate: params.imageryDate,
    panelWidthMeters: params.rawPanelLayout?.panelWidthMeters ?? 1.045,
    panelHeightMeters: params.rawPanelLayout?.panelHeightMeters ?? 1.879,
    panelPowerWc: SOLAR_CONSTANTS.STANDARD_PANEL_POWER_WC,
    defaultPanelsCount,
    panels,
  }
}

/**
 * Génère une texture RGB pure (sans annotations) calée exactement 1:1 sur `cropWindow` pour Three.js.
 */
export function renderAerialTexturePng(params: {
  rgbR: ArrayLike<number>
  rgbG: ArrayLike<number>
  rgbB: ArrayLike<number>
  rgbWidth: number
  rgbHeight: number
  maskWidth: number
  maskHeight: number
  cropWindow: { cropX0: number; cropY0: number; cropW: number; cropH: number }
  maxSide?: number
}): Buffer {
  const { cropX0, cropY0, cropW, cropH } = params.cropWindow
  const maxSide = params.maxSide ?? 512
  const aspect = cropW / Math.max(1, cropH)
  const outWidth = aspect >= 1 ? maxSide : Math.max(128, Math.round(maxSide * aspect))
  const outHeight = aspect >= 1 ? Math.max(128, Math.round(maxSide / aspect)) : maxSide
  const rgba = new Uint8Array(outWidth * outHeight * 4)

  for (let y = 0; y < outHeight; y++) {
    const maskY = cropY0 + (y / Math.max(1, outHeight - 1)) * (cropH - 1)
    const rgbY = (maskY / params.maskHeight) * params.rgbHeight
    for (let x = 0; x < outWidth; x++) {
      const maskX = cropX0 + (x / Math.max(1, outWidth - 1)) * (cropW - 1)
      const rgbX = (maskX / params.maskWidth) * params.rgbWidth

      const r = clampByte(sampleBilinearValid(params.rgbR, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 220)
      const g = clampByte(sampleBilinearValid(params.rgbG, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 226)
      const b = clampByte(sampleBilinearValid(params.rgbB, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 232)
      setPixel(rgba, outWidth, outHeight, x, y, r, g, b, 255)
    }
  }

  return encodeRgbaToPng(rgba, outWidth, outHeight)
}

/**
 * Rend une carte thermique solaire HD 800x534 100 % anonymisée (bâtiment isolé lissé sur fond
 * neutre, ombre portée architecturale, relief DSM, calepinage panneaux et légende thermique).
 */
export function renderFluxHeatmapPng(params: {
  targetMask: Uint8Array
  smoothMask?: Float32Array | null
  maskWidth: number
  maskHeight: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number }
  fluxData: ArrayLike<number>
  fluxWidth: number
  fluxHeight: number
  dsmData?: ArrayLike<number> | null
  dsmWidth?: number
  dsmHeight?: number
  panels?: ProjectedMaskPanel[]
  defaultPanelsCount?: number
  panelWidthMeters?: number
  panelHeightMeters?: number
  pixelSizeMeters?: number
  outWidth?: number
  outHeight?: number
}): { png: Buffer; fluxMinKwh: number; fluxMaxKwh: number } {
  const outWidth = params.outWidth ?? 800
  const outHeight = params.outHeight ?? 534
  const rgba = new Uint8Array(outWidth * outHeight * 4)
  const smoothMask =
    params.smoothMask && params.smoothMask.length >= params.maskWidth * params.maskHeight
      ? params.smoothMask
      : smoothBuildingMask(params.targetMask, params.maskWidth, params.maskHeight)

  // Fond studio neutre #F4F7FA avec repère métrique discret #E8EEF3
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const isGrid = x % 48 === 0 || y % 48 === 0
      setPixel(
        rgba,
        outWidth,
        outHeight,
        x,
        y,
        isGrid ? 232 : 244,
        isGrid ? 238 : 247,
        isGrid ? 243 : 250,
        255
      )
    }
  }

  // Collecte des valeurs valides de flux uniquement dans le masque isolé
  const validFluxValues: number[] = []
  for (let my = params.bbox.minY; my <= params.bbox.maxY; my++) {
    for (let mx = params.bbox.minX; mx <= params.bbox.maxX; mx++) {
      if (!params.targetMask[my * params.maskWidth + mx]) continue
      const fx = (mx / params.maskWidth) * params.fluxWidth
      const fy = (my / params.maskHeight) * params.fluxHeight
      const sx = Math.max(0, Math.min(params.fluxWidth - 1, Math.round(fx)))
      const sy = Math.max(0, Math.min(params.fluxHeight - 1, Math.round(fy)))
      const val = params.fluxData[sy * params.fluxWidth + sx]
      if (Number.isFinite(val) && val > 0 && val !== -9999) {
        validFluxValues.push(val)
      }
    }
  }

  validFluxValues.sort((a, b) => a - b)
  const p05 =
    validFluxValues.length > 0
      ? validFluxValues[Math.floor(validFluxValues.length * 0.05)]
      : 550
  const p98 =
    validFluxValues.length > 0
      ? validFluxValues[Math.min(validFluxValues.length - 1, Math.floor(validFluxValues.length * 0.98))]
      : 1120

  const fluxMinKwh = Math.round(Math.max(350, Math.min(750, p05)))
  const fluxMaxKwh = Math.round(Math.max(fluxMinKwh + 150, Math.min(1300, p98)))

  const { viewX, viewY, viewW, viewH } = computeIsotropicViewport(
    params.bbox,
    params.maskWidth,
    params.maskHeight,
    outWidth,
    outHeight,
    0.24
  )

  const hasDsm = Boolean(
    params.dsmData &&
      params.dsmWidth &&
      params.dsmHeight &&
      params.dsmData.length >= params.dsmWidth * params.dsmHeight
  )

  // Passe 1 : ombre portée architecturale douce décalée (+7px, +9px)
  const shadowShiftX = (7 / outWidth) * viewW
  const shadowShiftY = (9 / outHeight) * viewH
  for (let y = 0; y < outHeight; y++) {
    const sMy = viewY + ((y + 0.5) / outHeight) * viewH - shadowShiftY
    for (let x = 0; x < outWidth; x++) {
      const sMx = viewX + ((x + 0.5) / outWidth) * viewW - shadowShiftX
      const sm =
        sampleBilinearValid(smoothMask, params.maskWidth, params.maskHeight, sMx, sMy, () => true) ?? 0
      if (sm > 0.28) {
        const sAlpha = Math.round(smoothstep(0.28, 0.72, sm) * 40)
        setPixel(rgba, outWidth, outHeight, x, y, 20, 45, 66, sAlpha)
      }
    }
  }

  // Passe 2 : toiture lissée anti-aliasée + relief 2.5D DSM
  for (let y = 0; y < outHeight; y++) {
    const maskYf = viewY + ((y + 0.5) / outHeight) * viewH
    for (let x = 0; x < outWidth; x++) {
      const maskXf = viewX + ((x + 0.5) / outWidth) * viewW
      const mSample =
        sampleBilinearValid(smoothMask, params.maskWidth, params.maskHeight, maskXf, maskYf, () => true) ?? 0

      if (mSample <= 0.34) continue

      const edgeCover = smoothstep(0.34, 0.62, mSample)
      const isOuterStroke = mSample >= 0.36 && mSample <= 0.52

      const fluxX = (maskXf / params.maskWidth) * params.fluxWidth
      const fluxY = (maskYf / params.maskHeight) * params.fluxHeight
      const fluxVal = sampleBilinearValid(
        params.fluxData,
        params.fluxWidth,
        params.fluxHeight,
        fluxX,
        fluxY,
        (v) => v > 0 && v !== -9999
      )

      const t =
        fluxVal !== null
          ? (fluxVal - fluxMinKwh) / Math.max(1, fluxMaxKwh - fluxMinKwh)
          : 0.45
      let [r, g, b] = sampleThermalColor(t)

      if (hasDsm && params.dsmData && params.dsmWidth && params.dsmHeight) {
        const dsmX = (maskXf / params.maskWidth) * params.dsmWidth
        const dsmY = (maskYf / params.maskHeight) * params.dsmHeight
        const zL = sampleBilinearValid(
          params.dsmData,
          params.dsmWidth,
          params.dsmHeight,
          dsmX - 0.8,
          dsmY,
          (v) => v > -1000 && v < 10000
        )
        const zR = sampleBilinearValid(
          params.dsmData,
          params.dsmWidth,
          params.dsmHeight,
          dsmX + 0.8,
          dsmY,
          (v) => v > -1000 && v < 10000
        )
        const zU = sampleBilinearValid(
          params.dsmData,
          params.dsmWidth,
          params.dsmHeight,
          dsmX,
          dsmY - 0.8,
          (v) => v > -1000 && v < 10000
        )
        const zD = sampleBilinearValid(
          params.dsmData,
          params.dsmWidth,
          params.dsmHeight,
          dsmX,
          dsmY + 0.8,
          (v) => v > -1000 && v < 10000
        )
        if (zL !== null && zR !== null && zU !== null && zD !== null) {
          const hill = Math.max(-0.18, Math.min(0.18, ((zL - zR) * 0.7 + (zU - zD) * 0.7) * 0.14))
          const factor = 1 + hill
          r = clampByte(r * factor)
          g = clampByte(g * factor)
          b = clampByte(b * factor)
        }
      }

      if (isOuterStroke) {
        // Liseré fin #142D42 anti-aliasé sur le contour
        r = clampByte(lerp(r, 20, 0.55))
        g = clampByte(lerp(g, 45, 0.55))
        b = clampByte(lerp(b, 66, 0.55))
      }

      setPixel(rgba, outWidth, outHeight, x, y, r, g, b, Math.round(edgeCover * 255))
    }
  }

  // Passe 3 : superposition vectorielle des panneaux photovoltaïques recommandés
  if (params.panels && params.panels.length > 0 && (params.defaultPanelsCount ?? params.panels.length) > 0) {
    const pxSizeM = params.pixelSizeMeters ?? 0.1
    drawSolarPanelsOverlay({
      rgba,
      outWidth,
      outHeight,
      viewX,
      viewY,
      viewW,
      viewH,
      maskWidth: params.maskWidth,
      maskHeight: params.maskHeight,
      spanMetersX: params.maskWidth * pxSizeM,
      spanMetersZ: params.maskHeight * pxSizeM,
      panels: params.panels,
      maxPanelsToDraw: params.defaultPanelsCount ?? params.panels.length,
      panelWidthMeters: params.panelWidthMeters ?? 1.045,
      panelHeightMeters: params.panelHeightMeters ?? 1.879,
      fillAlpha: 228,
    })
  }

  drawThermalLegendBadge(rgba, outWidth, outHeight)
  drawNorthBadge(rgba, outWidth, outHeight)

  return {
    png: encodeRgbaToPng(rgba, outWidth, outHeight),
    fluxMinKwh,
    fluxMaxKwh,
  }
}

/**
 * Rend la vue aérienne RGB HD 800x534 avec contour ambre lissé, calepinage panneaux et viseur SPW.
 */
export function renderAerialWithMaskOverlayPng(params: {
  rgbR: ArrayLike<number>
  rgbG: ArrayLike<number>
  rgbB: ArrayLike<number>
  rgbWidth: number
  rgbHeight: number
  targetMask: Uint8Array
  smoothMask?: Float32Array | null
  maskWidth: number
  maskHeight: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null
  panels?: ProjectedMaskPanel[]
  defaultPanelsCount?: number
  panelWidthMeters?: number
  panelHeightMeters?: number
  pixelSizeMeters?: number
  outWidth?: number
  outHeight?: number
}): Buffer {
  const outWidth = params.outWidth ?? 800
  const outHeight = params.outHeight ?? 534
  const rgba = new Uint8Array(outWidth * outHeight * 4)
  const smoothMask =
    params.smoothMask && params.smoothMask.length >= params.maskWidth * params.maskHeight
      ? params.smoothMask
      : smoothBuildingMask(params.targetMask, params.maskWidth, params.maskHeight)

  const fallbackBbox = params.bbox ?? {
    minX: Math.floor(params.maskWidth * 0.25),
    minY: Math.floor(params.maskHeight * 0.25),
    maxX: Math.floor(params.maskWidth * 0.75),
    maxY: Math.floor(params.maskHeight * 0.75),
  }

  const { viewX, viewY, viewW, viewH } = computeIsotropicViewport(
    fallbackBbox,
    params.maskWidth,
    params.maskHeight,
    outWidth,
    outHeight,
    0.5,
    0.55
  )

  for (let y = 0; y < outHeight; y++) {
    const maskYf = viewY + ((y + 0.5) / outHeight) * viewH
    const rgbY = (maskYf / params.maskHeight) * params.rgbHeight

    for (let x = 0; x < outWidth; x++) {
      const maskXf = viewX + ((x + 0.5) / outWidth) * viewW
      const rgbX = (maskXf / params.maskWidth) * params.rgbWidth

      const rSample = sampleBilinearValid(params.rgbR, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)
      const gSample = sampleBilinearValid(params.rgbG, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)
      const bSample = sampleBilinearValid(params.rgbB, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)

      let r = clampByte(rSample ?? 232)
      let g = clampByte(gSample ?? 238)
      let b = clampByte(bSample ?? 242)

      const mSample =
        sampleBilinearValid(smoothMask, params.maskWidth, params.maskHeight, maskXf, maskYf, () => true) ?? 0

      if (mSample >= 0.36 && mSample <= 0.62) {
        const rimAlpha = 1 - Math.abs(mSample - 0.49) / 0.13
        const blend = Math.max(0.25, Math.min(0.95, rimAlpha))
        r = clampByte(lerp(r, 245, blend))
        g = clampByte(lerp(g, 158, blend))
        b = clampByte(lerp(b, 11, blend))
      } else if (mSample > 0.62) {
        r = clampByte(r * 0.92 + 245 * 0.08)
        g = clampByte(g * 0.92 + 158 * 0.08)
        b = clampByte(b * 0.92 + 11 * 0.08)
      }

      setPixel(rgba, outWidth, outHeight, x, y, r, g, b, 255)
    }
  }

  if (params.panels && params.panels.length > 0 && (params.defaultPanelsCount ?? params.panels.length) > 0) {
    const pxSizeM = params.pixelSizeMeters ?? 0.1
    drawSolarPanelsOverlay({
      rgba,
      outWidth,
      outHeight,
      viewX,
      viewY,
      viewW,
      viewH,
      maskWidth: params.maskWidth,
      maskHeight: params.maskHeight,
      spanMetersX: params.maskWidth * pxSizeM,
      spanMetersZ: params.maskHeight * pxSizeM,
      panels: params.panels,
      maxPanelsToDraw: params.defaultPanelsCount ?? params.panels.length,
      panelWidthMeters: params.panelWidthMeters ?? 1.045,
      panelHeightMeters: params.panelHeightMeters ?? 1.879,
      fillAlpha: 215,
    })
  }

  const spwPxX = Math.round(((params.maskWidth * 0.5 - viewX) / viewW) * outWidth)
  const spwPxY = Math.round(((params.maskHeight * 0.5 - viewY) / viewH) * outHeight)
  drawLine(rgba, outWidth, outHeight, spwPxX - 8, spwPxY, spwPxX + 8, spwPxY, 255, 255, 255)
  drawLine(rgba, outWidth, outHeight, spwPxX, spwPxY - 8, spwPxX, spwPxY + 8, 255, 255, 255)
  drawLine(rgba, outWidth, outHeight, spwPxX - 6, spwPxY, spwPxX + 6, spwPxY, 20, 45, 66)
  drawLine(rgba, outWidth, outHeight, spwPxX, spwPxY - 6, spwPxX, spwPxY + 6, 20, 45, 66)

  drawNorthBadge(rgba, outWidth, outHeight)

  return encodeRgbaToPng(rgba, outWidth, outHeight)
}

export interface GeneratedSolarVisualsResult {
  status: "ok" | "not_found" | "not_configured" | "error"
  fluxPng?: Buffer
  aerialPng?: Buffer | null
  aerialTexturePng?: Buffer | null
  model3d?: Solar3DModelPayload | null
  panelsCount?: number
  defaultPanelsCount?: number
  imageryQuality?: GoogleSolarImageryQuality | null
  imageryDate?: string | null
  radiusMeters?: number
  isolatedMaskAreaM2?: number | null
  fluxMinKwh?: number | null
  fluxMaxKwh?: number | null
  error?: string
}

async function fetchLayerGeoTiff(
  rawUrl: string,
  apiKey: string,
  fetchFn: typeof fetch,
  timeoutMs: number
) {
  const url = new URL(rawUrl)
  url.searchParams.set("key", apiKey)
  const res = await fetchFn(url.toString(), {
    method: "GET",
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) {
    throw new Error(`GeoTIFF HTTP ${res.status}`)
  }
  const buf = await res.arrayBuffer()
  const tiff = await fromArrayBuffer(buf)
  const image = await tiff.getImage()
  const rasters = await image.readRasters()

  let resolution: number[] | null = null
  try {
    resolution = image.getResolution()
  } catch {
    resolution = null
  }

  let bbox: number[] | null = null
  try {
    bbox = image.getBoundingBox()
  } catch {
    bbox = null
  }

  let projectedCrs: number | null = null
  try {
    const geoKeys = image.getGeoKeys() as { ProjectedCSTypeGeoKey?: number } | null
    if (geoKeys && typeof geoKeys.ProjectedCSTypeGeoKey === "number") {
      projectedCrs = geoKeys.ProjectedCSTypeGeoKey
    }
  } catch {
    projectedCrs = null
  }

  return {
    width: image.getWidth(),
    height: image.getHeight(),
    rasters,
    resolution,
    bbox,
    projectedCrs,
  }
}

function formatGoogleDateObj(dateObj: unknown): string | null {
  if (!dateObj || typeof dateObj !== "object") return null
  const d = dateObj as { year?: unknown; month?: unknown; day?: unknown }
  const year = Number(d.year)
  if (!Number.isInteger(year) || year < 1990 || year > 2100) return null
  const month = Number(d.month)
  const day = Number(d.day)
  if (!Number.isInteger(month) || month < 1 || month > 12) return `${year}`
  const mStr = String(month).padStart(2, "0")
  if (!Number.isInteger(day) || day < 1 || day > 31) return `${year}-${mStr}`
  return `${year}-${mStr}-${String(day).padStart(2, "0")}`
}

/**
 * Interroge Google Solar `dataLayers:get` et produit :
 * - `model3d` : payload 3D interactif anonymisé (maillage DSM + flux + panneaux 3D locaux)
 * - `fluxPng` : carte thermique HD 800x534 anonymisée avec calepinage panneaux
 * - `aerialPng` : vue aérienne RGB HD avec contour ambre + panneaux (admin + acheteurs)
 * - `aerialTexturePng` : texture RGB pure pour drapage sur le relief 3D (admin + acheteurs)
 */
export async function generateGoogleSolarVisualBuffers(params: {
  coordinates: { lat: number; lng: number }
  segment?: string | null
  expectedGroundAreaM2?: number | null
  rawPanelLayout?: RawGoogleSolarPanelLayout | null
  apiKeyOverride?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}): Promise<GeneratedSolarVisualsResult> {
  const apiKey = (params.apiKeyOverride ?? process.env.GOOGLE_SOLAR_API_KEY ?? "").trim()
  if (!apiKey) {
    return { status: "not_configured" }
  }

  const fetchFn = params.fetchImpl ?? fetch
  const timeoutMs = Math.max(3000, Math.min(params.timeoutMs ?? 20000, 45000))
  const isB2B = params.segment === "B2B"
  const radiusMeters = isB2B ? 60 : 28
  const pixelSizeMeters = isB2B ? "0.25" : "0.1"

  try {
    const url = new URL(GOOGLE_SOLAR_DATA_LAYERS_ENDPOINT)
    url.searchParams.set("location.latitude", String(params.coordinates.lat))
    url.searchParams.set("location.longitude", String(params.coordinates.lng))
    url.searchParams.set("radiusMeters", String(radiusMeters))
    url.searchParams.set("view", "IMAGERY_AND_ANNUAL_FLUX_LAYERS")
    url.searchParams.set("requiredQuality", "BASE")
    url.searchParams.set("pixelSizeMeters", pixelSizeMeters)
    url.searchParams.set("key", apiKey)

    const res = await fetchFn(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(Math.min(timeoutMs, 10000)),
    })

    if (res.status === 404) {
      return { status: "not_found" }
    }
    if (!res.ok) {
      return { status: "error", error: `Google Solar DataLayers HTTP ${res.status}` }
    }

    const data = await res.json()
    const rawQuality =
      typeof data?.imageryQuality === "string" ? data.imageryQuality.toUpperCase() : ""
    const imageryQuality: GoogleSolarImageryQuality | null =
      rawQuality === "HIGH" || rawQuality === "MEDIUM" || rawQuality === "BASE" ? rawQuality : null
    const imageryDate = formatGoogleDateObj(data?.imageryDate)

    if (typeof data?.maskUrl !== "string" || typeof data?.annualFluxUrl !== "string") {
      return { status: "not_found", error: "Couches mask ou annualFlux manquantes" }
    }

    const [maskLayer, fluxLayer, rgbLayer, dsmLayer] = await Promise.all([
      fetchLayerGeoTiff(data.maskUrl, apiKey, fetchFn, timeoutMs),
      fetchLayerGeoTiff(data.annualFluxUrl, apiKey, fetchFn, timeoutMs),
      typeof data?.rgbUrl === "string"
        ? fetchLayerGeoTiff(data.rgbUrl, apiKey, fetchFn, timeoutMs).catch(() => null)
        : Promise.resolve(null),
      typeof data?.dsmUrl === "string"
        ? fetchLayerGeoTiff(data.dsmUrl, apiKey, fetchFn, timeoutMs).catch(() => null)
        : Promise.resolve(null),
    ])

    const maskData = maskLayer.rasters[0] as ArrayLike<number>
    const fluxData = fluxLayer.rasters[0] as ArrayLike<number>

    let pxSizeM = imageryQuality === "HIGH" ? 0.1 : 0.25
    let pixelAreaM2 = pxSizeM * pxSizeM
    if (
      Array.isArray(maskLayer.resolution) &&
      maskLayer.resolution.length >= 2 &&
      Number.isFinite(maskLayer.resolution[0]) &&
      Number.isFinite(maskLayer.resolution[1])
    ) {
      const candidate = Math.abs(maskLayer.resolution[0] * maskLayer.resolution[1])
      if (candidate >= 0.005 && candidate <= 4) {
        pixelAreaM2 = candidate
        pxSizeM = Math.sqrt(candidate)
      }
    }

    const expectedGround =
      typeof params.expectedGroundAreaM2 === "number" && params.expectedGroundAreaM2 > 0
        ? params.expectedGroundAreaM2
        : null
    const maxPixels = expectedGround ? Math.round((expectedGround * 1.65) / pixelAreaM2) : undefined
    const maxRadiusFromSeedPx = expectedGround
      ? Math.max(18, Math.round(Math.sqrt((expectedGround * 2.2) / pixelAreaM2) * 0.75))
      : undefined

    const isolated = isolateCenterBuildingMask(maskData, maskLayer.width, maskLayer.height, {
      maxPixels,
      maxRadiusFromSeedPx,
    })

    if (!isolated.bbox || isolated.pixelCount === 0) {
      return {
        status: "not_found",
        error: "Aucun bâtiment détecté au centre de la zone demandée",
      }
    }

    const isolatedMaskAreaM2 = Math.round(isolated.pixelCount * pixelAreaM2 * 10) / 10
    const smoothMask = smoothBuildingMask(isolated.mask, maskLayer.width, maskLayer.height)
    const smoothDsm = dsmLayer
      ? smoothDsmInsideMask(dsmLayer.rasters[0] as ArrayLike<number>, dsmLayer.width, dsmLayer.height)
      : null

    const projectedPanels = projectPanelsToMask({
      rawPanelLayout: params.rawPanelLayout,
      targetMask: isolated.mask,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      geoBbox: maskLayer.bbox,
      projectedCrs: maskLayer.projectedCrs,
      centerCoords: params.coordinates,
      pixelSizeMeters: pxSizeM,
    })

    const cropWindow = computeWorldCropWindow({
      bbox: isolated.bbox,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      paddingRatio: 0.22,
    })

    const hasMaskGeoBbox = Boolean(
      maskLayer.bbox &&
        maskLayer.bbox.length >= 4 &&
        maskLayer.bbox[2] > maskLayer.bbox[0] &&
        maskLayer.bbox[3] > maskLayer.bbox[1]
    )
    const fullSpanMetersX = hasMaskGeoBbox
      ? maskLayer.bbox![2] - maskLayer.bbox![0]
      : maskLayer.width * pxSizeM
    const fullSpanMetersZ = hasMaskGeoBbox
      ? maskLayer.bbox![3] - maskLayer.bbox![1]
      : maskLayer.height * pxSizeM

    const cropSpanMetersX = (cropWindow.cropW / maskLayer.width) * fullSpanMetersX
    const cropSpanMetersZ = (cropWindow.cropH / maskLayer.height) * fullSpanMetersZ

    // Calcul du range de flux min/max préalable via passe rapide ou via renderFluxHeatmapPng
    // On calcule fluxMinKwh/fluxMaxKwh d'abord puis construit le 3D model et les PNGs avec les mêmes bornes
    const preliminaryFluxValues: number[] = []
    for (let my = isolated.bbox.minY; my <= isolated.bbox.maxY; my++) {
      for (let mx = isolated.bbox.minX; mx <= isolated.bbox.maxX; mx++) {
        if (!isolated.mask[my * maskLayer.width + mx]) continue
        const sx = Math.max(0, Math.min(fluxLayer.width - 1, Math.round((mx / maskLayer.width) * fluxLayer.width)))
        const sy = Math.max(0, Math.min(fluxLayer.height - 1, Math.round((my / maskLayer.height) * fluxLayer.height)))
        const val = fluxData[sy * fluxLayer.width + sx]
        if (Number.isFinite(val) && val > 0 && val !== -9999) preliminaryFluxValues.push(val)
      }
    }
    preliminaryFluxValues.sort((a, b) => a - b)
    const p05 =
      preliminaryFluxValues.length > 0
        ? preliminaryFluxValues[Math.floor(preliminaryFluxValues.length * 0.05)]
        : 550
    const p98 =
      preliminaryFluxValues.length > 0
        ? preliminaryFluxValues[
            Math.min(preliminaryFluxValues.length - 1, Math.floor(preliminaryFluxValues.length * 0.98))
          ]
        : 1120
    const preFluxMin = Math.round(Math.max(350, Math.min(750, p05)))
    const preFluxMax = Math.round(Math.max(preFluxMin + 150, Math.min(1300, p98)))

    const model3d = buildSolar3DModelPayload({
      targetMask: isolated.mask,
      smoothMask,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      bbox: isolated.bbox,
      cropWindow,
      smoothDsm,
      dsmWidth: dsmLayer?.width ?? 0,
      dsmHeight: dsmLayer?.height ?? 0,
      fluxData,
      fluxWidth: fluxLayer.width,
      fluxHeight: fluxLayer.height,
      fluxMinKwh: preFluxMin,
      fluxMaxKwh: preFluxMax,
      spanMetersX: cropSpanMetersX,
      spanMetersZ: cropSpanMetersZ,
      projectedPanels,
      rawPanelLayout: params.rawPanelLayout,
      segment: params.segment,
      imageryQuality,
      imageryDate,
    })

    const { png: fluxPng, fluxMinKwh, fluxMaxKwh } = renderFluxHeatmapPng({
      targetMask: isolated.mask,
      smoothMask,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      bbox: isolated.bbox,
      fluxData,
      fluxWidth: fluxLayer.width,
      fluxHeight: fluxLayer.height,
      dsmData: smoothDsm ?? (dsmLayer ? (dsmLayer.rasters[0] as ArrayLike<number>) : null),
      dsmWidth: dsmLayer?.width,
      dsmHeight: dsmLayer?.height,
      panels: projectedPanels,
      defaultPanelsCount: model3d.defaultPanelsCount,
      panelWidthMeters: model3d.panelWidthMeters,
      panelHeightMeters: model3d.panelHeightMeters,
      pixelSizeMeters: pxSizeM,
    })

    let aerialPng: Buffer | null = null
    let aerialTexturePng: Buffer | null = null
    if (rgbLayer && rgbLayer.rasters.length >= 3) {
      const rgbR = rgbLayer.rasters[0] as ArrayLike<number>
      const rgbG = rgbLayer.rasters[1] as ArrayLike<number>
      const rgbB = rgbLayer.rasters[2] as ArrayLike<number>

      aerialPng = renderAerialWithMaskOverlayPng({
        rgbR,
        rgbG,
        rgbB,
        rgbWidth: rgbLayer.width,
        rgbHeight: rgbLayer.height,
        targetMask: isolated.mask,
        smoothMask,
        maskWidth: maskLayer.width,
        maskHeight: maskLayer.height,
        bbox: isolated.bbox,
        panels: projectedPanels,
        defaultPanelsCount: model3d.defaultPanelsCount,
        panelWidthMeters: model3d.panelWidthMeters,
        panelHeightMeters: model3d.panelHeightMeters,
        pixelSizeMeters: pxSizeM,
      })

      aerialTexturePng = renderAerialTexturePng({
        rgbR,
        rgbG,
        rgbB,
        rgbWidth: rgbLayer.width,
        rgbHeight: rgbLayer.height,
        maskWidth: maskLayer.width,
        maskHeight: maskLayer.height,
        cropWindow,
      })
    }

    return {
      status: "ok",
      fluxPng,
      aerialPng,
      aerialTexturePng,
      model3d,
      panelsCount: model3d.panels.length,
      defaultPanelsCount: model3d.defaultPanelsCount,
      imageryQuality,
      imageryDate,
      radiusMeters,
      isolatedMaskAreaM2,
      fluxMinKwh,
      fluxMaxKwh,
    }
  } catch (err: any) {
    const rawMsg = typeof err?.message === "string" ? err.message : "Erreur Google Solar DataLayers"
    const safeMsg = rawMsg.replace(/key=[^&\s]+/gi, "key=***").slice(0, 180)
    return {
      status: "error",
      error: safeMsg,
    }
  }
}
