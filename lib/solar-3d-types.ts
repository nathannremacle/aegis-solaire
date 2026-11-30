import type { GoogleSolarImageryQuality } from "./google-solar"

export interface Solar3DPanelPlacement {
  /** Local meters from building center (+X = East) */
  x: number
  /** Height above local ground (m, +Y = Up) */
  y: number
  /** Local meters from building center (+Z = South, -Z = North) */
  z: number
  pitchDeg: number
  azimuthDeg: number
  /** "P" = PORTRAIT, "L" = LANDSCAPE */
  orientation: "P" | "L"
  /** Estimated annual AC kWh scaled to standard 480 Wc panel */
  acKwhYear: number
  segmentIndex: number
}

export interface Solar3DModelPayload {
  version: 1
  gridWidth: number
  gridHeight: number
  spanMetersX: number
  spanMetersZ: number
  minRoofHeightMeters: number
  maxRoofHeightMeters: number
  /** Base64 of little-endian Uint16Array (millimeters above groundZ=0, 0..65535) */
  heightsU16Base64: string
  /** Base64 of Uint8Array (0..255 smoothed isolated building mask) */
  maskU8Base64: string
  /** Base64 of Uint8Array (0..255 normalized annual flux between fluxMinKwh and fluxMaxKwh) */
  fluxU8Base64: string
  fluxMinKwh: number
  fluxMaxKwh: number
  imageryQuality: GoogleSolarImageryQuality | null
  imageryDate: string | null
  panelWidthMeters: number
  panelHeightMeters: number
  panelPowerWc: number
  defaultPanelsCount: number
  panels: Solar3DPanelPlacement[]
}

export interface SolarModelApiResponse extends Solar3DModelPayload {
  /** Présent uniquement pour les admins et les partenaires ayant débloqué le lead */
  unlockedCoordinates?: { lat: number; lng: number } | null
}

/**
 * Encode un Uint8Array en base64 (compatible Node.js et navigateur).
 */
export function encodeUint8ToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("base64")
  }
  let binary = ""
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(bytes.length, i + chunkSize))
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

/**
 * Décode une chaîne base64 en Uint8Array (compatible Node.js et navigateur).
 */
export function decodeBase64ToUint8(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    const buf = Buffer.from(b64, "base64")
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
  }
  const binary = atob(b64)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i)
  }
  return out
}

/**
 * Encode un Uint16Array en base64 little-endian explicite.
 */
export function encodeUint16ToBase64(arr: Uint16Array): string {
  const bytes = new Uint8Array(arr.length * 2)
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i] & 0xffff
    bytes[i * 2] = v & 0xff
    bytes[i * 2 + 1] = (v >>> 8) & 0xff
  }
  return encodeUint8ToBase64(bytes)
}

/**
 * Décode une chaîne base64 little-endian en Uint16Array.
 */
export function decodeBase64ToUint16(b64: string): Uint16Array {
  const bytes = decodeBase64ToUint8(b64)
  const count = Math.floor(bytes.length / 2)
  const out = new Uint16Array(count)
  for (let i = 0; i < count; i++) {
    out[i] = bytes[i * 2] | (bytes[i * 2 + 1] << 8)
  }
  return out
}
