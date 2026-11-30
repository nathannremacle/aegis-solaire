import { deflateSync } from "node:zlib"
import { fromArrayBuffer } from "geotiff"
import type { GoogleSolarImageryQuality } from "./google-solar"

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

  // BFS 4-voisins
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)))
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
  if (x < 0 || y < 0 || x >= w || y >= h) return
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
  b: number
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
    setPixel(rgba, w, h, cx, cy, r, g, b)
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
  const boxSize = 36
  const xStart = outW - boxSize - 14
  const yStart = 14
  if (xStart < 0 || yStart + boxSize >= outH) return

  // Fond pastille blanche semi-opaque + bordure #DCE5EB
  for (let y = yStart; y < yStart + boxSize; y++) {
    for (let x = xStart; x < xStart + boxSize; x++) {
      const isBorder =
        x === xStart || x === xStart + boxSize - 1 || y === yStart || y === yStart + boxSize - 1
      if (isBorder) {
        setPixel(rgba, outW, outH, x, y, 220, 229, 235, 255)
      } else {
        setPixel(rgba, outW, outH, x, y, 255, 255, 255, 230)
      }
    }
  }

  // Flèche Nord (#142D42)
  const cx = xStart + Math.floor(boxSize / 2)
  const topY = yStart + 6
  const midY = yStart + 19
  drawLine(rgba, outW, outH, cx, topY, cx, midY, 20, 45, 66)
  drawLine(rgba, outW, outH, cx, topY, cx - 4, topY + 5, 20, 45, 66)
  drawLine(rgba, outW, outH, cx, topY, cx + 4, topY + 5, 20, 45, 66)

  // Lettre "N" minimaliste (6x7 px) sous la flèche
  const nx = cx - 3
  const ny = yStart + 23
  drawLine(rgba, outW, outH, nx, ny, nx, ny + 6, 20, 45, 66)
  drawLine(rgba, outW, outH, nx, ny, nx + 6, ny + 6, 20, 45, 66)
  drawLine(rgba, outW, outH, nx + 6, ny, nx + 6, ny + 6, 20, 45, 66)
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

/**
 * Rend une carte thermique solaire 100 % anonymisée (bâtiment isolé sur fond neutre #F0F5F8,
 * zéro voisin, zéro rue) encodée en PNG 600x400 (ratio 3:2).
 */
export function renderFluxHeatmapPng(params: {
  targetMask: Uint8Array
  maskWidth: number
  maskHeight: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number }
  fluxData: ArrayLike<number>
  fluxWidth: number
  fluxHeight: number
  dsmData?: ArrayLike<number> | null
  dsmWidth?: number
  dsmHeight?: number
  outWidth?: number
  outHeight?: number
}): { png: Buffer; fluxMinKwh: number; fluxMaxKwh: number } {
  const outWidth = params.outWidth ?? 600
  const outHeight = params.outHeight ?? 400
  const rgba = new Uint8Array(outWidth * outHeight * 4)

  // Fond neutre Fintech Slate (#F0F5F8) avec grille très subtile (#E6EDF1)
  for (let y = 0; y < outHeight; y++) {
    for (let x = 0; x < outWidth; x++) {
      const isGrid = x % 40 === 0 || y % 40 === 0
      setPixel(
        rgba,
        outWidth,
        outHeight,
        x,
        y,
        isGrid ? 230 : 240,
        isGrid ? 237 : 245,
        isGrid ? 241 : 248,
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
    0.22
  )

  const hasDsm = Boolean(
    params.dsmData &&
      params.dsmWidth &&
      params.dsmHeight &&
      params.dsmData.length >= params.dsmWidth * params.dsmHeight
  )

  const isMaskAt = (mx: number, my: number): boolean => {
    if (mx < 0 || my < 0 || mx >= params.maskWidth || my >= params.maskHeight) return false
    return params.targetMask[my * params.maskWidth + mx] === 1
  }

  for (let y = 0; y < outHeight; y++) {
    const maskYf = viewY + ((y + 0.5) / outHeight) * viewH
    const my = Math.floor(maskYf)
    for (let x = 0; x < outWidth; x++) {
      const maskXf = viewX + ((x + 0.5) / outWidth) * viewW
      const mx = Math.floor(maskXf)
      if (!isMaskAt(mx, my)) continue

      // Contour net #142D42 sur la bordure du bâtiment
      const isEdge =
        !isMaskAt(mx - 1, my) ||
        !isMaskAt(mx + 1, my) ||
        !isMaskAt(mx, my - 1) ||
        !isMaskAt(mx, my + 1)

      if (isEdge) {
        setPixel(rgba, outWidth, outHeight, x, y, 20, 45, 66, 255)
        continue
      }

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

      // Relief subtil d'ombrage via DSM pour faire ressortir les arêtes de toiture
      if (hasDsm && params.dsmData && params.dsmWidth && params.dsmHeight) {
        const dx = Math.max(
          0,
          Math.min(params.dsmWidth - 2, Math.floor((maskXf / params.maskWidth) * params.dsmWidth))
        )
        const dy = Math.max(
          0,
          Math.min(params.dsmHeight - 2, Math.floor((maskYf / params.maskHeight) * params.dsmHeight))
        )
        const z0 = params.dsmData[dy * params.dsmWidth + dx]
        const zx = params.dsmData[dy * params.dsmWidth + (dx + 1)]
        const zy = params.dsmData[(dy + 1) * params.dsmWidth + dx]
        if (
          Number.isFinite(z0) &&
          Number.isFinite(zx) &&
          Number.isFinite(zy) &&
          z0 !== -9999 &&
          zx !== -9999 &&
          zy !== -9999
        ) {
          const slopeShade = Math.max(-0.12, Math.min(0.12, ((z0 - zx) + (z0 - zy)) * 0.08))
          const factor = 1 + slopeShade
          r = clampByte(r * factor)
          g = clampByte(g * factor)
          b = clampByte(b * factor)
        }
      }

      setPixel(rgba, outWidth, outHeight, x, y, r, g, b, 255)
    }
  }

  drawNorthBadge(rgba, outWidth, outHeight)

  return {
    png: encodeRgbaToPng(rgba, outWidth, outHeight),
    fluxMinKwh,
    fluxMaxKwh,
  }
}

/**
 * Rend la vue aérienne RGB Google Solar avec contour ambre du masque isolé + viseur central,
 * destinée exclusivement aux administrateurs et aux installateurs ayant acheté le dossier.
 */
export function renderAerialWithMaskOverlayPng(params: {
  rgbR: ArrayLike<number>
  rgbG: ArrayLike<number>
  rgbB: ArrayLike<number>
  rgbWidth: number
  rgbHeight: number
  targetMask: Uint8Array
  maskWidth: number
  maskHeight: number
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null
  outWidth?: number
  outHeight?: number
}): Buffer {
  const outWidth = params.outWidth ?? 600
  const outHeight = params.outHeight ?? 400
  const rgba = new Uint8Array(outWidth * outHeight * 4)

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

  const isMaskAt = (mx: number, my: number): boolean => {
    if (mx < 0 || my < 0 || mx >= params.maskWidth || my >= params.maskHeight) return false
    return params.targetMask[my * params.maskWidth + mx] === 1
  }

  for (let y = 0; y < outHeight; y++) {
    const maskYf = viewY + ((y + 0.5) / outHeight) * viewH
    const my = Math.floor(maskYf)
    const rgbY = (maskYf / params.maskHeight) * params.rgbHeight

    for (let x = 0; x < outWidth; x++) {
      const maskXf = viewX + ((x + 0.5) / outWidth) * viewW
      const mx = Math.floor(maskXf)
      const rgbX = (maskXf / params.maskWidth) * params.rgbWidth

      const rSample = sampleBilinearValid(params.rgbR, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)
      const gSample = sampleBilinearValid(params.rgbG, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)
      const bSample = sampleBilinearValid(params.rgbB, params.rgbWidth, params.rgbHeight, rgbX, rgbY, () => true)

      let r = clampByte(rSample ?? 232)
      let g = clampByte(gSample ?? 238)
      let b = clampByte(bSample ?? 242)

      if (isMaskAt(mx, my)) {
        const isBorder =
          !isMaskAt(mx - 1, my) ||
          !isMaskAt(mx + 1, my) ||
          !isMaskAt(mx, my - 1) ||
          !isMaskAt(mx, my + 1) ||
          !isMaskAt(mx - 2, my) ||
          !isMaskAt(mx + 2, my) ||
          !isMaskAt(mx, my - 2) ||
          !isMaskAt(mx, my + 2)

        if (isBorder) {
          // Contour ambre net (#F59E0B)
          r = 245
          g = 158
          b = 11
        } else {
          // Voile ambre léger (14%) pour vérifier visuellement la découpe du bâtiment
          r = clampByte(r * 0.86 + 245 * 0.14)
          g = clampByte(g * 0.86 + 158 * 0.14)
          b = clampByte(b * 0.86 + 11 * 0.14)
        }
      }

      setPixel(rgba, outWidth, outHeight, x, y, r, g, b, 255)
    }
  }

  // Viseur discret sur le point géocodé SPW ICAR (centre du masque)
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
  return {
    width: image.getWidth(),
    height: image.getHeight(),
    rasters,
    resolution,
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
 * Interroge Google Solar `dataLayers:get` et produit deux PNG 600x400 :
 * - `fluxPng` : carte thermique anonymisée (bâtiment isolé sur fond neutre)
 * - `aerialPng` : vue aérienne RGB avec contour 3D (strictement réservée admin + acheteurs)
 */
export async function generateGoogleSolarVisualBuffers(params: {
  coordinates: { lat: number; lng: number }
  segment?: string | null
  expectedGroundAreaM2?: number | null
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

    let pixelAreaM2 = imageryQuality === "HIGH" ? 0.01 : 0.0625
    if (
      Array.isArray(maskLayer.resolution) &&
      maskLayer.resolution.length >= 2 &&
      Number.isFinite(maskLayer.resolution[0]) &&
      Number.isFinite(maskLayer.resolution[1])
    ) {
      const candidate = Math.abs(maskLayer.resolution[0] * maskLayer.resolution[1])
      if (candidate >= 0.005 && candidate <= 4) {
        pixelAreaM2 = candidate
      }
    }

    // Garde-fou pour les rangées mitoyennes : évite que le BFS traverse tout un îlot de maisons jointives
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

    const { png: fluxPng, fluxMinKwh, fluxMaxKwh } = renderFluxHeatmapPng({
      targetMask: isolated.mask,
      maskWidth: maskLayer.width,
      maskHeight: maskLayer.height,
      bbox: isolated.bbox,
      fluxData,
      fluxWidth: fluxLayer.width,
      fluxHeight: fluxLayer.height,
      dsmData: dsmLayer ? (dsmLayer.rasters[0] as ArrayLike<number>) : null,
      dsmWidth: dsmLayer?.width,
      dsmHeight: dsmLayer?.height,
    })

    let aerialPng: Buffer | null = null
    if (rgbLayer && rgbLayer.rasters.length >= 3) {
      aerialPng = renderAerialWithMaskOverlayPng({
        rgbR: rgbLayer.rasters[0] as ArrayLike<number>,
        rgbG: rgbLayer.rasters[1] as ArrayLike<number>,
        rgbB: rgbLayer.rasters[2] as ArrayLike<number>,
        rgbWidth: rgbLayer.width,
        rgbHeight: rgbLayer.height,
        targetMask: isolated.mask,
        maskWidth: maskLayer.width,
        maskHeight: maskLayer.height,
        bbox: isolated.bbox,
      })
    }

    return {
      status: "ok",
      fluxPng,
      aerialPng,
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
