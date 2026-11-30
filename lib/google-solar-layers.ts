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
  sampleIronPaletteRgb,
  type Solar3DModelPayload,
  type Solar3DPanelPlacement,
  type UnlockedSolarGeoPayload,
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

/**
 * Projette des coordonnées UTM (EPSG:32601..32660 ou 32701..32760) vers WGS84 (latitude/longitude).
 */
export function utmToLatLng(
  easting: number,
  northing: number,
  epsgCode: number
): { lat: number; lng: number } | null {
  if (!Number.isFinite(easting) || !Number.isFinite(northing) || !Number.isInteger(epsgCode)) {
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
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2))

  const x = easting - 500000
  const y = northing - falseNorthing
  const lon0 = (((zone - 1) * 6 - 180 + 3) * Math.PI) / 180

  const M = y / k0
  const mu =
    M /
    (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 * e2 * e2) / 256))

  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * Math.pow(e1, 3)) / 32) * Math.sin(2 * mu) +
    ((21 * Math.pow(e1, 2)) / 16 - (55 * Math.pow(e1, 4)) / 32) * Math.sin(4 * mu) +
    ((151 * Math.pow(e1, 3)) / 96) * Math.sin(6 * mu) +
    ((1097 * Math.pow(e1, 4)) / 512) * Math.sin(8 * mu)

  const sinPhi1 = Math.sin(phi1)
  const cosPhi1 = Math.cos(phi1)
  const tanPhi1 = Math.tan(phi1)

  const N1 = a / Math.sqrt(1 - e2 * sinPhi1 * sinPhi1)
  const T1 = tanPhi1 * tanPhi1
  const C1 = ep2 * cosPhi1 * cosPhi1
  const R1 = (a * (1 - e2)) / Math.pow(1 - e2 * sinPhi1 * sinPhi1, 1.5)
  const D = x / (N1 * k0)

  const latRad =
    phi1 -
    ((N1 * tanPhi1) / R1) *
      ((D * D) / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * Math.pow(D, 4)) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * Math.pow(D, 6)) /
          720)

  const lngRad =
    lon0 +
    (D -
      ((1 + 2 * T1 + C1) * Math.pow(D, 3)) / 6 +
      ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * Math.pow(D, 5)) / 120) /
      cosPhi1

  return {
    lat: (latRad * 180) / Math.PI,
    lng: (lngRad * 180) / Math.PI,
  }
}

export interface BuildingMaskIsolationResult {
  mask: Uint8Array
  pixelCount: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null
}

/**
 * Localise le pixel de toiture le plus proche du point cible et isole uniquement la composante
 * connexe 4-voisins correspondante, tout en respectant l'emprise `clipMask` des bâtiments mitoyens.
 */
export function isolateCenterBuildingMask(
  maskData: ArrayLike<number>,
  width: number,
  height: number,
  opts?: {
    maxPixels?: number
    maxRadiusFromSeedPx?: number
    clipMask?: Uint8Array | null
    seedPx?: { x: number; y: number } | null
  }
): BuildingMaskIsolationResult {
  const total = width * height
  const isolated = new Uint8Array(total)
  if (width <= 0 || height <= 0 || maskData.length < total) {
    return { mask: isolated, pixelCount: 0, bbox: null }
  }

  const clip = opts?.clipMask && opts.clipMask.length >= total ? opts.clipMask : null
  const isAllowedMaskPixel = (idx: number): boolean =>
    (maskData[idx] ?? 0) > 0 && (!clip || clip[idx] > 0)

  const cx =
    opts?.seedPx && Number.isFinite(opts.seedPx.x)
      ? Math.max(0, Math.min(width - 1, Math.round(opts.seedPx.x)))
      : Math.floor(width / 2)
  const cy =
    opts?.seedPx && Number.isFinite(opts.seedPx.y)
      ? Math.max(0, Math.min(height - 1, Math.round(opts.seedPx.y)))
      : Math.floor(height / 2)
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
      if (isAllowedMaskPixel(y * width + x)) {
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
      if (isolated[nIdx] || !isAllowedMaskPixel(nIdx)) return false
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
  return sampleIronPaletteRgb(tRaw)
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

function createGeoTransform(params: {
  maskWidth: number
  maskHeight: number
  geoBbox: number[] | null
  projectedCrs: number | null
  centerCoords: { lat: number; lng: number }
  pixelSizeMeters: number
}) {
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
  const spanE = maxE - minE
  const spanN = maxN - minN

  const metersPerDegLat = 111320
  const metersPerDegLng = 111320 * Math.cos((params.centerCoords.lat * Math.PI) / 180)

  const latLngToMaskPx = (lat: number, lng: number): { px: number; py: number } | null => {
    if (canUseUtm && params.projectedCrs) {
      const utm = latLngToUtm(lat, lng, params.projectedCrs)
      if (!utm) return null
      return {
        px: ((utm.easting - minE) / spanE) * params.maskWidth,
        py: ((maxN - utm.northing) / spanN) * params.maskHeight,
      }
    }
    const dxMeters = (lng - params.centerCoords.lng) * metersPerDegLng
    const dyMeters = (lat - params.centerCoords.lat) * metersPerDegLat
    return {
      px: params.maskWidth / 2 + dxMeters / params.pixelSizeMeters,
      py: params.maskHeight / 2 - dyMeters / params.pixelSizeMeters,
    }
  }

  const maskPxToLatLng = (px: number, py: number): { lat: number; lng: number } => {
    if (canUseUtm && params.projectedCrs) {
      const e = minE + (px / params.maskWidth) * spanE
      const n = maxN - (py / params.maskHeight) * spanN
      const wgs = utmToLatLng(e, n, params.projectedCrs)
      if (wgs) return wgs
    }
    const dxMeters = (px - params.maskWidth / 2) * params.pixelSizeMeters
    const dyMeters = (params.maskHeight / 2 - py) * params.pixelSizeMeters
    return {
      lat: params.centerCoords.lat + dyMeters / metersPerDegLat,
      lng: params.centerCoords.lng + dxMeters / metersPerDegLng,
    }
  }

  return { canUseUtm, minE, minN, maxE, maxN, spanE, spanN, metersPerDegLat, metersPerDegLng, latLngToMaskPx, maskPxToLatLng }
}

/**
 * Construit un masque d'emprise strict orienté (OBB alignés sur l'azimut réel des pans)
 * à partir de `buildingInsights` afin de couper net les maisons mitoyennes sans crénelure.
 */
export function buildAllowedBuildingClipMask(params: {
  rawPanelLayout: RawGoogleSolarPanelLayout | null | undefined
  maskWidth: number
  maskHeight: number
  geoBbox: number[] | null
  projectedCrs: number | null
  centerCoords: { lat: number; lng: number }
  pixelSizeMeters: number
}): {
  clipMask: Uint8Array | null
  seedPx: { x: number; y: number } | null
} {
  const layout = params.rawPanelLayout
  if (!layout) return { clipMask: null, seedPx: null }

  const tx = createGeoTransform(params)
  const seedPx = layout.buildingCenter
    ? (() => {
        const pt = tx.latLngToMaskPx(layout.buildingCenter.lat, layout.buildingCenter.lng)
        return pt ? { x: pt.px, y: pt.py } : null
      })()
    : null

  const pxPerMeter = 1 / Math.max(0.05, params.pixelSizeMeters)

  const buildingRect = layout.buildingBoundingBox
    ? (() => {
        const swPx = tx.latLngToMaskPx(layout.buildingBoundingBox.sw.lat, layout.buildingBoundingBox.sw.lng)
        const nePx = tx.latLngToMaskPx(layout.buildingBoundingBox.ne.lat, layout.buildingBoundingBox.ne.lng)
        if (!swPx || !nePx) return null
        const padPx = 1.2 * pxPerMeter
        return {
          minX: Math.max(0, Math.floor(Math.min(swPx.px, nePx.px) - padPx)),
          maxX: Math.min(params.maskWidth - 1, Math.ceil(Math.max(swPx.px, nePx.px) + padPx)),
          minY: Math.max(0, Math.floor(Math.min(swPx.py, nePx.py) - padPx)),
          maxY: Math.min(params.maskHeight - 1, Math.ceil(Math.max(swPx.py, nePx.py) + padPx)),
        }
      })()
    : null

  // Azimut de référence d'un pan en pente (>= 8°) pour orienter proprement d'éventuels pans plats
  const pitchedSegs = layout.segments
    .filter((s) => s.pitchDegrees >= 8 && (s.areaMeters2 ?? 0) > 0)
    .sort((a, b) => (b.areaMeters2 ?? 0) - (a.areaMeters2 ?? 0))
  const fallbackAzimuthDeg = pitchedSegs[0]?.azimuthDegrees ?? layout.segments[0]?.azimuthDegrees ?? 180

  const segObbs: Array<{
    cx: number
    cy: number
    halfR: number
    halfW: number
    rx: number
    ry: number
    ux: number
    uy: number
  }> = []

  for (const seg of layout.segments) {
    if (!seg.boundingBox) continue
    const sw = tx.latLngToMaskPx(seg.boundingBox.sw.lat, seg.boundingBox.sw.lng)
    const ne = tx.latLngToMaskPx(seg.boundingBox.ne.lat, seg.boundingBox.ne.lng)
    if (!sw || !ne) continue

    const cx = (sw.px + ne.px) / 2
    const cy = (sw.py + ne.py) / 2
    const wPx = Math.abs(ne.px - sw.px)
    const hPx = Math.abs(ne.py - sw.py)

    const effectiveAz = seg.pitchDegrees >= 8 ? seg.azimuthDegrees : fallbackAzimuthDeg
    const rad = (effectiveAz * Math.PI) / 180
    const c = Math.abs(Math.cos(rad))
    const s = Math.abs(Math.sin(rad))
    const det = c * c - s * s
    const gAreaPx =
      ((seg.areaMeters2 ?? 10) * Math.cos((seg.pitchDegrees * Math.PI) / 180)) *
      pxPerMeter *
      pxPerMeter

    let lr: number
    let lw: number
    if (Math.abs(det) > 0.2) {
      lr = (wPx * c - hPx * s) / det
      lw = (hPx * c - wPx * s) / det
    } else {
      const sum = (wPx + hPx) / Math.max(0.5, c + s)
      const disc = Math.max(0, sum * sum - 4 * gAreaPx)
      lr = (sum - Math.sqrt(disc)) / 2
      lw = sum - lr
    }

    const minDimPx = 2.6 * pxPerMeter
    const padEachSidePx = 0.75 * pxPerMeter
    lr = Math.max(minDimPx, Math.min(wPx + hPx, lr)) + padEachSidePx * 2
    lw = Math.max(minDimPx, Math.min(wPx + hPx, lw)) + padEachSidePx * 2

    segObbs.push({
      cx,
      cy,
      halfR: lr / 2,
      halfW: lw / 2,
      rx: -Math.cos(rad),
      ry: -Math.sin(rad),
      ux: -Math.sin(rad),
      uy: Math.cos(rad),
    })
  }

  if (!buildingRect && segObbs.length === 0) {
    return { clipMask: null, seedPx }
  }

  const clipMask = new Uint8Array(params.maskWidth * params.maskHeight)
  const loopMinX = buildingRect ? buildingRect.minX : 0
  const loopMaxX = buildingRect ? buildingRect.maxX : params.maskWidth - 1
  const loopMinY = buildingRect ? buildingRect.minY : 0
  const loopMaxY = buildingRect ? buildingRect.maxY : params.maskHeight - 1

  if (segObbs.length > 0) {
    for (let y = loopMinY; y <= loopMaxY; y++) {
      const rowOff = y * params.maskWidth
      for (let x = loopMinX; x <= loopMaxX; x++) {
        for (const obb of segObbs) {
          const dx = x - obb.cx
          const dy = y - obb.cy
          if (
            Math.abs(dx * obb.rx + dy * obb.ry) <= obb.halfR &&
            Math.abs(dx * obb.ux + dy * obb.uy) <= obb.halfW
          ) {
            clipMask[rowOff + x] = 1
            break
          }
        }
      }
    }
  } else if (buildingRect) {
    for (let y = buildingRect.minY; y <= buildingRect.maxY; y++) {
      const rowOff = y * params.maskWidth
      for (let x = buildingRect.minX; x <= buildingRect.maxX; x++) {
        clipMask[rowOff + x] = 1
      }
    }
  }

  return { clipMask, seedPx }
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

  const tx = createGeoTransform(params)
  const scaleFactor =
    (SOLAR_CONSTANTS.STANDARD_PANEL_POWER_WC / Math.max(1, layout.panelCapacityWatts)) *
    GOOGLE_SOLAR_DC_TO_AC_DERATE

  const out: ProjectedMaskPanel[] = []

  for (const p of layout.panels) {
    const pt = tx.latLngToMaskPx(p.lat, p.lng)
    if (!pt) continue
    const { px, py } = pt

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
  targetAspect?: number
}): { cropX0: number; cropY0: number; cropW: number; cropH: number } {
  const paddingRatio = params.paddingRatio ?? 0.34
  const targetAspect = params.targetAspect ?? 1.5
  const bw = Math.max(4, params.bbox.maxX - params.bbox.minX + 1)
  const bh = Math.max(4, params.bbox.maxY - params.bbox.minY + 1)
  const cx = (params.bbox.minX + params.bbox.maxX + 1) / 2
  const cy = (params.bbox.minY + params.bbox.maxY + 1) / 2

  let desiredW = Math.max(8, bw * (1 + paddingRatio * 2))
  let desiredH = Math.max(8, bh * (1 + paddingRatio * 2))

  if (desiredW / desiredH < targetAspect) {
    desiredW = desiredH * targetAspect
  } else {
    desiredH = desiredW / targetAspect
  }

  const cropW = Math.min(params.maskWidth, Math.max(8, Math.round(desiredW)))
  const cropH = Math.min(params.maskHeight, Math.max(8, Math.round(desiredH)))

  let cropX0 = Math.round(cx - cropW / 2)
  let cropY0 = Math.round(cy - cropH / 2)
  if (cropX0 < 0) cropX0 = 0
  if (cropY0 < 0) cropY0 = 0
  if (cropX0 + cropW > params.maskWidth) cropX0 = Math.max(0, params.maskWidth - cropW)
  if (cropY0 + cropH > params.maskHeight) cropY0 = Math.max(0, params.maskHeight - cropH)

  return {
    cropX0,
    cropY0,
    cropW,
    cropH,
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
 * Génère une texture RGB pure HD 900x600 (sans annotations) calée 1:1 sur `cropWindow`,
 * avec léger masque flou (unsharp mask) pour raviver les tuiles, faîtages et Velux.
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
  const maxSide = params.maxSide ?? 900
  const aspect = cropW / Math.max(1, cropH)
  const outWidth = aspect >= 1 ? maxSide : Math.max(240, Math.round(maxSide * aspect))
  const outHeight = aspect >= 1 ? Math.max(240, Math.round(maxSide / aspect)) : maxSide
  const totalPx = outWidth * outHeight
  const rArr = new Uint8Array(totalPx)
  const gArr = new Uint8Array(totalPx)
  const bArr = new Uint8Array(totalPx)

  for (let y = 0; y < outHeight; y++) {
    const maskY = cropY0 + (y / Math.max(1, outHeight - 1)) * (cropH - 1)
    const rgbY = (maskY / params.maskHeight) * params.rgbHeight
    for (let x = 0; x < outWidth; x++) {
      const maskX = cropX0 + (x / Math.max(1, outWidth - 1)) * (cropW - 1)
      const rgbX = (maskX / params.maskWidth) * params.rgbWidth
      const idx = y * outWidth + x
      rArr[idx] = clampByte(sampleBilinearValid(params.rgbR, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 220)
      gArr[idx] = clampByte(sampleBilinearValid(params.rgbG, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 226)
      bArr[idx] = clampByte(sampleBilinearValid(params.rgbB, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true) ?? 232)
    }
  }

  // Unsharp mask léger (amount = 0.32) pour faire ressortir les ardoises et Velux
  const rgba = new Uint8Array(totalPx * 4)
  const amount = 0.32
  for (let y = 0; y < outHeight; y++) {
    const yUp = Math.max(0, y - 1)
    const yDn = Math.min(outHeight - 1, y + 1)
    for (let x = 0; x < outWidth; x++) {
      const xLt = Math.max(0, x - 1)
      const xRt = Math.min(outWidth - 1, x + 1)
      const idx = y * outWidth + x
      const blurChannel = (arr: Uint8Array) =>
        (arr[yUp * outWidth + xLt] +
          arr[yUp * outWidth + x] * 2 +
          arr[yUp * outWidth + xRt] +
          arr[y * outWidth + xLt] * 2 +
          arr[idx] * 4 +
          arr[y * outWidth + xRt] * 2 +
          arr[yDn * outWidth + xLt] +
          arr[yDn * outWidth + x] * 2 +
          arr[yDn * outWidth + xRt]) /
        16

      const r = clampByte(rArr[idx] + amount * (rArr[idx] - blurChannel(rArr)))
      const g = clampByte(gArr[idx] + amount * (gArr[idx] - blurChannel(gArr)))
      const b = clampByte(bArr[idx] + amount * (bArr[idx] - blurChannel(bArr)))
      const p = idx * 4
      rgba[p] = r
      rgba[p + 1] = g
      rgba[p + 2] = b
      rgba[p + 3] = 255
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
 * Rend la vue aérienne RGB HD 800x534 façon Google Project Sunroof (fusion lumineuse
 * douce préservant la texture des ardoises et Velux, sans contour tremblant).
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
  fluxData?: ArrayLike<number> | null
  fluxWidth?: number
  fluxHeight?: number
  fluxMinKwh?: number
  fluxMaxKwh?: number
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
    0.42,
    0.48
  )

  const hasFlux = Boolean(params.fluxData && params.fluxWidth && params.fluxHeight)
  const fMin = params.fluxMinKwh ?? 450
  const fMax = params.fluxMaxKwh ?? 1120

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

      if (mSample > 0.36) {
        const cover = smoothstep(0.36, 0.68, mSample)
        let hr = 254
        let hg = 180
        let hb = 0
        let blendWeight = 0.16 * cover

        if (hasFlux && params.fluxData && params.fluxWidth && params.fluxHeight) {
          const fluxVal = sampleBilinearValid(
            params.fluxData,
            params.fluxWidth,
            params.fluxHeight,
            (maskXf / params.maskWidth) * params.fluxWidth,
            (maskYf / params.maskHeight) * params.fluxHeight,
            (v) => v > 0 && v !== -9999
          )
          const t =
            fluxVal !== null
              ? (fluxVal - fMin) / Math.max(1, fMax - fMin)
              : 0.45
          ;[hr, hg, hb] = sampleThermalColor(t)
          // Fusion lumineuse préservant la texture des ardoises et Velux sous la chaleur
          const lumBoost = 0.62 + 0.65 * ((0.299 * r + 0.587 * g + 0.114 * b) / 255)
          hr = clampByte(hr * lumBoost)
          hg = clampByte(hg * lumBoost)
          hb = clampByte(hb * lumBoost)
          blendWeight = 0.40 * cover
        }

        r = clampByte(lerp(r, hr, blendWeight))
        g = clampByte(lerp(g, hg, blendWeight))
        b = clampByte(lerp(b, hb, blendWeight))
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

/**
 * Calcule les bornes géographiques exactes de `cropWindow` et les 4 sommets WGS84
 * de chaque panneau solaire (réservés exclusivement aux admins et acheteurs du lead).
 */
export function buildUnlockedSolarGeoPayload(params: {
  cropWindow: { cropX0: number; cropY0: number; cropW: number; cropH: number }
  maskWidth: number
  maskHeight: number
  geoBbox: number[] | null
  projectedCrs: number | null
  centerCoords: { lat: number; lng: number }
  pixelSizeMeters: number
  projectedPanels: ProjectedMaskPanel[]
  panelWidthMeters: number
  panelHeightMeters: number
}): UnlockedSolarGeoPayload {
  const tx = createGeoTransform({
    maskWidth: params.maskWidth,
    maskHeight: params.maskHeight,
    geoBbox: params.geoBbox,
    projectedCrs: params.projectedCrs,
    centerCoords: params.centerCoords,
    pixelSizeMeters: params.pixelSizeMeters,
  })

  const roundCoord = (v: number) => Math.round(v * 1e7) / 1e7
  const nw = tx.maskPxToLatLng(params.cropWindow.cropX0, params.cropWindow.cropY0)
  const se = tx.maskPxToLatLng(
    params.cropWindow.cropX0 + params.cropWindow.cropW,
    params.cropWindow.cropY0 + params.cropWindow.cropH
  )

  const pxPerMeterX = tx.canUseUtm
    ? params.maskWidth / Math.max(0.5, tx.spanE)
    : 1 / Math.max(0.05, params.pixelSizeMeters)
  const pxPerMeterY = tx.canUseUtm
    ? params.maskHeight / Math.max(0.5, tx.spanN)
    : 1 / Math.max(0.05, params.pixelSizeMeters)

  const panelCorners = params.projectedPanels.map((p) => {
    const azRad = (p.azimuthDeg * Math.PI) / 180
    const pitchRad = (p.pitchDeg * Math.PI) / 180
    const cosP = Math.max(0.28, Math.cos(pitchRad))

    const hwM =
      ((p.orientation === "L" ? params.panelHeightMeters : params.panelWidthMeters) * 0.92) / 2
    const hhM =
      ((p.orientation === "L" ? params.panelWidthMeters : params.panelHeightMeters) *
        0.92 *
        cosP) /
      2

    // Repère écran (px = Est, py = Sud) :
    // "right" = (-cos A, -sin A), "upslope" projeté = (-sin A, cos A) [déjà multiplié par cosP dans hhM]
    const rx = -Math.cos(azRad)
    const ry = -Math.sin(azRad)
    const ux = -Math.sin(azRad)
    const uy = Math.cos(azRad)

    const offsets: Array<[number, number]> = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]

    return offsets.map(([sr, su]) => {
      const dxMeters = sr * hwM * rx + su * hhM * ux
      const dyMetersScreen = sr * hwM * ry + su * hhM * uy
      const cPx = p.px + dxMeters * pxPerMeterX
      const cPy = p.py + dyMetersScreen * pxPerMeterY
      const ll = tx.maskPxToLatLng(cPx, cPy)
      return {
        lat: roundCoord(ll.lat),
        lng: roundCoord(ll.lng),
      }
    })
  })

  return {
    center: {
      lat: roundCoord(params.centerCoords.lat),
      lng: roundCoord(params.centerCoords.lng),
    },
    cropBounds: {
      south: roundCoord(Math.min(nw.lat, se.lat)),
      west: roundCoord(Math.min(nw.lng, se.lng)),
      north: roundCoord(Math.max(nw.lat, se.lat)),
      east: roundCoord(Math.max(nw.lng, se.lng)),
    },
    panelCorners,
  }
}

export interface GeneratedSolarVisualsResult {
  status: "ok" | "not_found" | "not_configured" | "error"
  fluxPng?: Buffer
  aerialPng?: Buffer | null
  aerialTexturePng?: Buffer | null
  model3d?: Solar3DModelPayload | null
  privateGeo?: UnlockedSolarGeoPayload | null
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
  const queryCoords = params.rawPanelLayout?.buildingCenter ?? params.coordinates

  try {
    const url = new URL(GOOGLE_SOLAR_DATA_LAYERS_ENDPOINT)
    url.searchParams.set("location.latitude", String(queryCoords.lat))
    url.searchParams.set("location.longitude", String(queryCoords.lng))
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

    const { clipMask, seedPx } = buildAllowedBuildingClipMask({
      rawPanelLayout: params.rawPanelLayout,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      geoBbox: maskLayer.bbox,
      projectedCrs: maskLayer.projectedCrs,
      centerCoords: queryCoords,
      pixelSizeMeters: pxSizeM,
    })

    let isolated = isolateCenterBuildingMask(maskData, maskLayer.width, maskLayer.height, {
      maxPixels,
      maxRadiusFromSeedPx,
      clipMask,
      seedPx,
    })

    // Filet de sécurité si le clipping bbox strict ne correspondait pas au masque raster
    if (isolated.pixelCount < 12 && clipMask) {
      isolated = isolateCenterBuildingMask(maskData, maskLayer.width, maskLayer.height, {
        maxPixels,
        maxRadiusFromSeedPx,
        seedPx,
      })
    }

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
      centerCoords: queryCoords,
      pixelSizeMeters: pxSizeM,
    })

    const cropWindow = computeWorldCropWindow({
      bbox: isolated.bbox,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      paddingRatio: 0.34,
      targetAspect: 1.5,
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

    const privateGeo = buildUnlockedSolarGeoPayload({
      cropWindow,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      geoBbox: maskLayer.bbox,
      projectedCrs: maskLayer.projectedCrs,
      centerCoords: queryCoords,
      pixelSizeMeters: pxSizeM,
      projectedPanels,
      panelWidthMeters: model3d.panelWidthMeters,
      panelHeightMeters: model3d.panelHeightMeters,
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
        fluxData,
        fluxWidth: fluxLayer.width,
        fluxHeight: fluxLayer.height,
        fluxMinKwh,
        fluxMaxKwh,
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
      privateGeo,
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
