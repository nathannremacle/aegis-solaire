import { SOLAR_CONSTANTS } from "./solar-assumptions"
import type { AddressCoordinatesPrecision } from "./address-spw"

export const GOOGLE_SOLAR_ATTRIBUTION = "Source: Includes solar data from Google"
export const GOOGLE_SOLAR_DC_TO_AC_DERATE = 0.85
export const B2B_FLAT_ROOF_KWC_PER_M2 = 0.11

const GOOGLE_SOLAR_ENDPOINT = "https://solar.googleapis.com/v1/buildingInsights:findClosest"

export type GoogleSolarImageryQuality = "HIGH" | "MEDIUM" | "BASE"

export type GoogleSolarStatus =
  | "ok"
  | "not_found"
  | "not_configured"
  | "skipped_non_roof"
  | "skipped_low_precision"
  | "error"

export type GoogleSolarOrientationLabel =
  | "Plein Sud"
  | "Sud-Est"
  | "Sud-Ouest"
  | "Est"
  | "Ouest"
  | "Nord-Est"
  | "Nord-Ouest"
  | "Nord"
  | "Toit plat"

export interface GoogleSolarSegmentSummary {
  areaM2: number
  pitchDegrees: number
  azimuthDegrees: number
  orientationLabel: GoogleSolarOrientationLabel
  sunshineMedianHours: number | null
}

export interface GoogleSolarExistingArraysSummary {
  status: "detected" | "none_detected" | "unavailable"
  count: number
  latestCaptureDate: string | null
}

export type GoogleSolarSurfaceMismatchFlag =
  | "declared_much_larger"
  | "declared_much_smaller"
  | "coherent"
  | null

export interface GoogleSolarVisualsMetadata {
  generatedAt: string
  imageryQuality: GoogleSolarImageryQuality | null
  imageryDate: string | null
  radiusMeters: number
  fluxAnonymizedUrl: string
  aerialPrivatePath: string | null
  hasPrivateAerial: boolean
  isolatedMaskAreaM2: number | null
  fluxMinKwh: number | null
  fluxMaxKwh: number | null
  modelPath?: string | null
  has3dModel?: boolean
  aerialTexturePath?: string | null
  hasAerialTexture?: boolean
  privateGeoPath?: string | null
  hasPrivateGeo?: boolean
  panelsCount?: number | null
  defaultPanelsCount?: number | null
}

export interface GoogleSolarGeoBox {
  sw: { lat: number; lng: number }
  ne: { lat: number; lng: number }
}

export interface RawGoogleSolarSegmentGeometry {
  pitchDegrees: number
  azimuthDegrees: number
  planeHeightAtCenterMeters: number | null
  areaMeters2: number | null
  boundingBox?: GoogleSolarGeoBox | null
}

export interface RawGoogleSolarPanelItem {
  lat: number
  lng: number
  orientation: "PORTRAIT" | "LANDSCAPE"
  yearlyEnergyDcKwh: number
  segmentIndex: number
}

export interface RawGoogleSolarPanelLayout {
  panelWidthMeters: number
  panelHeightMeters: number
  panelCapacityWatts: number
  buildingCenter?: { lat: number; lng: number } | null
  buildingBoundingBox?: GoogleSolarGeoBox | null
  segments: RawGoogleSolarSegmentGeometry[]
  panels: RawGoogleSolarPanelItem[]
}

export interface GoogleSolarRoofSnapshot {
  status: GoogleSolarStatus
  checkedAt: string
  imageryQuality: GoogleSolarImageryQuality | null
  imageryDate: string | null
  wholeRoofAreaM2: number | null
  favorableRoofAreaM2?: number | null
  groundFootprintM2: number | null
  maxArrayAreaM2: number | null
  maxArrayPanelsCount: number | null
  googlePanelCapacityWatts: number | null
  estimatedMaxPowerKwc: number | null
  estimatedFavorablePowerKwc?: number | null
  estimatedMaxPanels480Wc: number | null
  maxSunshineHoursPerYear: number | null
  estimatedAnnualAcKwhPerKwc: number | null
  isFlatRoofDetected: boolean
  dominantAzimuthDegrees: number | null
  dominantPitchDegrees: number | null
  dominantOrientationLabel: GoogleSolarOrientationLabel | null
  roofSegmentsCount: number
  topSegments: GoogleSolarSegmentSummary[]
  existingArrays: GoogleSolarExistingArraysSummary
  surfaceMismatchFlag: GoogleSolarSurfaceMismatchFlag
  visuals?: GoogleSolarVisualsMetadata | null
  attribution: string
  error?: string
}

export function isGoogleSolarConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SOLAR_API_KEY?.trim())
}

export function azimuthToFrenchOrientation(
  azimuthDegrees: number,
  pitchDegrees?: number | null
): GoogleSolarOrientationLabel {
  if (typeof pitchDegrees === "number" && Number.isFinite(pitchDegrees) && pitchDegrees < 8) {
    return "Toit plat"
  }
  const az = ((Number(azimuthDegrees) % 360) + 360) % 360
  if (az >= 157.5 && az < 202.5) return "Plein Sud"
  if (az >= 112.5 && az < 157.5) return "Sud-Est"
  if (az >= 202.5 && az < 247.5) return "Sud-Ouest"
  if (az >= 67.5 && az < 112.5) return "Est"
  if (az >= 247.5 && az < 292.5) return "Ouest"
  if (az >= 22.5 && az < 67.5) return "Nord-Est"
  if (az >= 292.5 && az < 337.5) return "Nord-Ouest"
  return "Nord"
}

function formatGoogleDate(dateObj: unknown): string | null {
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

function toFinitePositive(val: unknown): number | null {
  const num = Number(val)
  return Number.isFinite(num) && num > 0 ? num : null
}

function round1(val: number): number {
  return Math.round(val * 10) / 10
}

function buildEmptySnapshot(
  status: GoogleSolarStatus,
  opts?: { checkedAt?: string; error?: string }
): GoogleSolarRoofSnapshot {
  return {
    status,
    checkedAt: opts?.checkedAt ?? new Date().toISOString(),
    imageryQuality: null,
    imageryDate: null,
    wholeRoofAreaM2: null,
    groundFootprintM2: null,
    maxArrayAreaM2: null,
    maxArrayPanelsCount: null,
    googlePanelCapacityWatts: null,
    estimatedMaxPowerKwc: null,
    estimatedMaxPanels480Wc: null,
    maxSunshineHoursPerYear: null,
    estimatedAnnualAcKwhPerKwc: null,
    isFlatRoofDetected: false,
    dominantAzimuthDegrees: null,
    dominantPitchDegrees: null,
    dominantOrientationLabel: null,
    roofSegmentsCount: 0,
    topSegments: [],
    existingArrays: {
      status: "unavailable",
      count: 0,
      latestCaptureDate: null,
    },
    surfaceMismatchFlag: null,
    attribution: GOOGLE_SOLAR_ATTRIBUTION,
    ...(opts?.error ? { error: opts.error } : {}),
  }
}

/**
 * Normalise une réponse Google Solar `buildingInsights:findClosest` selon la physique wallonne
 * (modules 480 Wc, rendement DC->AC 0,85, densité toit plat B2B 0,110 kWc/m²)
 * en excluant strictement toute coordonnée GPS / polygone / GeoJSON pour conformité ToS & anonymat.
 */
export function normalizeGoogleSolarBuildingInsights(
  raw: any,
  opts?: {
    segment?: string | null
    roofMaterial?: string | null
    declaredSurfaceAreaM2?: number | null
    checkedAt?: string
    existingVisuals?: GoogleSolarVisualsMetadata | null
  }
): GoogleSolarRoofSnapshot {
  const checkedAt = opts?.checkedAt ?? new Date().toISOString()
  const solarPotential = raw?.solarPotential && typeof raw.solarPotential === "object" ? raw.solarPotential : null

  if (!solarPotential) {
    return buildEmptySnapshot("not_found", { checkedAt })
  }

  const rawQuality = typeof raw?.imageryQuality === "string" ? raw.imageryQuality.toUpperCase() : ""
  const imageryQuality: GoogleSolarImageryQuality | null =
    rawQuality === "HIGH" || rawQuality === "MEDIUM" || rawQuality === "BASE" ? rawQuality : null

  const imageryDate = formatGoogleDate(raw?.imageryDate)

  const wholeStats = solarPotential.wholeRoofStats ?? {}
  const wholeRoofAreaRaw = toFinitePositive(wholeStats.areaMeters2)
  const groundFootprintRaw = toFinitePositive(wholeStats.groundAreaMeters2)
  const maxArrayAreaRaw = toFinitePositive(solarPotential.maxArrayAreaMeters2)
  const maxArrayPanelsRaw = toFinitePositive(solarPotential.maxArrayPanelsCount)
  const maxSunshineRaw = toFinitePositive(solarPotential.maxSunshineHoursPerYear)

  const wholeRoofAreaM2 = wholeRoofAreaRaw !== null ? round1(wholeRoofAreaRaw) : null
  const groundFootprintM2 = groundFootprintRaw !== null ? round1(groundFootprintRaw) : null
  const maxArrayAreaM2 = maxArrayAreaRaw !== null ? round1(maxArrayAreaRaw) : null
  const maxArrayPanelsCount = maxArrayPanelsRaw !== null ? Math.round(maxArrayPanelsRaw) : null
  const maxSunshineHoursPerYear = maxSunshineRaw !== null ? Math.round(maxSunshineRaw) : null

  const googlePanelCapacityWatts =
    toFinitePositive(solarPotential.panelCapacityWatts) ?? 400

  const rawSegments = Array.isArray(solarPotential.roofSegmentStats)
    ? solarPotential.roofSegmentStats
    : []

  const parsedSegments: Array<GoogleSolarSegmentSummary & { _score: number }> = []
  for (const seg of rawSegments) {
    const areaRaw = toFinitePositive(seg?.stats?.areaMeters2)
    if (areaRaw === null || areaRaw < 4) continue
    const pitchRaw = Number(seg?.pitchDegrees)
    const azimuthRaw = Number(seg?.azimuthDegrees)
    const pitchDegrees = Number.isFinite(pitchRaw) ? Math.max(0, Math.min(90, round1(pitchRaw))) : 0
    const azimuthDegrees = Number.isFinite(azimuthRaw)
      ? Math.round(((azimuthRaw % 360) + 360) % 360)
      : 180

    const quantiles = Array.isArray(seg?.stats?.sunshineQuantiles) ? seg.stats.sunshineQuantiles : []
    const q5 = toFinitePositive(quantiles[5]) ?? (quantiles.length > 0 ? toFinitePositive(quantiles[Math.floor(quantiles.length / 2)]) : null)
    const sunshineMedianHours = q5 !== null ? Math.round(q5) : null
    const orientationLabel = azimuthToFrenchOrientation(azimuthDegrees, pitchDegrees)
    const areaM2 = round1(areaRaw)

    parsedSegments.push({
      areaM2,
      pitchDegrees,
      azimuthDegrees,
      orientationLabel,
      sunshineMedianHours,
      _score: areaM2 * (sunshineMedianHours ?? 800),
    })
  }

  parsedSegments.sort((a, b) => b._score - a._score)

  const topSegments: GoogleSolarSegmentSummary[] = parsedSegments
    .slice(0, 3)
    .map(({ _score: _ignored, ...rest }) => rest)

  const dominantSegment = topSegments[0] ?? null
  const isFlatRoofDetected = Boolean(
    (dominantSegment && dominantSegment.pitchDegrees < 8) ||
      (opts?.roofMaterial && /plat|epdm/i.test(opts.roofMaterial))
  )

  const rawMaxKwc =
    maxArrayPanelsCount !== null && maxArrayPanelsCount > 0
      ? (maxArrayPanelsCount * googlePanelCapacityWatts) / 1000
      : 0

  let scaledKwc =
    rawMaxKwc > 0
      ? rawMaxKwc * (SOLAR_CONSTANTS.STANDARD_PANEL_POWER_WC / googlePanelCapacityWatts)
      : 0

  if (
    opts?.segment === "B2B" &&
    isFlatRoofDetected &&
    wholeRoofAreaM2 !== null &&
    wholeRoofAreaM2 > 0
  ) {
    const flatCapKwc = wholeRoofAreaM2 * B2B_FLAT_ROOF_KWC_PER_M2
    scaledKwc = scaledKwc > 0 ? Math.min(scaledKwc, flatCapKwc) : flatCapKwc
  }

  const estimatedMaxPowerKwc = scaledKwc > 0 ? round1(scaledKwc) : null
  const estimatedMaxPanels480Wc =
    estimatedMaxPowerKwc !== null && estimatedMaxPowerKwc > 0
      ? Math.floor((estimatedMaxPowerKwc * 1000) / SOLAR_CONSTANTS.STANDARD_PANEL_POWER_WC)
      : null

  // Surface favorable : somme des pans non orientés Nord / Nord-Est / Nord-Ouest
  const favorableSegments = parsedSegments.filter(
    (s) =>
      s.orientationLabel !== "Nord" &&
      s.orientationLabel !== "Nord-Est" &&
      s.orientationLabel !== "Nord-Ouest"
  )
  const favorableRoofAreaM2 =
    parsedSegments.length > 0
      ? round1(favorableSegments.reduce((acc, s) => acc + s.areaM2, 0))
      : null
  const favorableDensity = isFlatRoofDetected
    ? B2B_FLAT_ROOF_KWC_PER_M2
    : opts?.segment === "B2B"
      ? 0.125
      : 0.14
  const estimatedFavorablePowerKwc =
    favorableRoofAreaM2 !== null && favorableRoofAreaM2 > 0
      ? round1(
          Math.min(
            estimatedMaxPowerKwc ?? Infinity,
            favorableRoofAreaM2 * favorableDensity
          )
        )
      : null

  // Calcul du productible annuel AC/kWc depuis solarPanelConfigs
  let estimatedAnnualAcKwhPerKwc: number | null = null
  const panelConfigs = Array.isArray(solarPotential.solarPanelConfigs)
    ? solarPotential.solarPanelConfigs
    : []
  const validConfigs = panelConfigs.filter(
    (cfg: any) =>
      toFinitePositive(cfg?.panelsCount) !== null && toFinitePositive(cfg?.yearlyEnergyDcKwh) !== null
  )
  if (validConfigs.length > 0) {
    const targetPanels = Math.min(
      maxArrayPanelsCount ?? (opts?.segment === "B2B" ? 60 : 14),
      opts?.segment === "B2B" ? 60 : 14
    )
    let chosen = validConfigs[0]
    let bestDiff = Math.abs(Number(chosen.panelsCount) - targetPanels)
    for (const cfg of validConfigs) {
      const diff = Math.abs(Number(cfg.panelsCount) - targetPanels)
      if (diff < bestDiff) {
        bestDiff = diff
        chosen = cfg
      }
    }
    const cfgKwc = (Number(chosen.panelsCount) * googlePanelCapacityWatts) / 1000
    if (cfgKwc > 0) {
      const rawAcYield = (Number(chosen.yearlyEnergyDcKwh) * GOOGLE_SOLAR_DC_TO_AC_DERATE) / cfgKwc
      if (Number.isFinite(rawAcYield) && rawAcYield > 0) {
        estimatedAnnualAcKwhPerKwc = Math.round(Math.min(1150, Math.max(550, rawAcYield)))
      }
    }
  }

  // Détection ML des panneaux existants (DETECTED_ARRAYS) — sans copier polygonGeojson
  const detectedRaw = raw?.detectedArrays
  const detectionStatusStr =
    typeof detectedRaw?.detectionStatus === "string" ? detectedRaw.detectionStatus : ""
  let existingArrays: GoogleSolarExistingArraysSummary
  if (detectionStatusStr === "DETECTION_STATUS_ARRAYS_DETECTED") {
    const arrCount = Array.isArray(detectedRaw?.arrays) ? detectedRaw.arrays.length : 0
    existingArrays = {
      status: "detected",
      count: Math.max(1, arrCount),
      latestCaptureDate: formatGoogleDate(detectedRaw?.latestCaptureDate),
    }
  } else if (
    detectionStatusStr === "DETECTION_STATUS_NO_ARRAYS_DETECTED" ||
    detectionStatusStr === "DETECTION_STATUS_ARRAYS_NOT_DETECTED"
  ) {
    existingArrays = {
      status: "none_detected",
      count: 0,
      latestCaptureDate: formatGoogleDate(detectedRaw?.latestCaptureDate),
    }
  } else {
    existingArrays = {
      status: "unavailable",
      count: 0,
      latestCaptureDate: formatGoogleDate(detectedRaw?.latestCaptureDate),
    }
  }

  // Contrôle d'incohérence entre surface déclarée et emprise toiture 3D
  // Pour "declared_much_smaller", on se base sur les pans favorables (un prospect n'estime pas le pan Nord)
  let surfaceMismatchFlag: GoogleSolarSurfaceMismatchFlag = null
  const declared = toFinitePositive(opts?.declaredSurfaceAreaM2)
  if (declared !== null && wholeRoofAreaM2 !== null && wholeRoofAreaM2 > 0) {
    const referenceAreaM2 =
      favorableRoofAreaM2 !== null && favorableRoofAreaM2 >= 10
        ? favorableRoofAreaM2
        : wholeRoofAreaM2
    const usableRef = Math.min(maxArrayAreaM2 ?? referenceAreaM2, referenceAreaM2)
    if (declared > wholeRoofAreaM2 * 2.2 && declared - wholeRoofAreaM2 >= 35) {
      surfaceMismatchFlag = "declared_much_larger"
    } else if (
      referenceAreaM2 > declared * 2.4 &&
      usableRef > declared * 1.5 &&
      referenceAreaM2 - declared >= 45
    ) {
      surfaceMismatchFlag = "declared_much_smaller"
    } else {
      surfaceMismatchFlag = "coherent"
    }
  }

  return {
    status: "ok",
    checkedAt,
    imageryQuality,
    imageryDate,
    wholeRoofAreaM2,
    favorableRoofAreaM2,
    groundFootprintM2,
    maxArrayAreaM2,
    maxArrayPanelsCount,
    googlePanelCapacityWatts,
    estimatedMaxPowerKwc,
    estimatedFavorablePowerKwc,
    estimatedMaxPanels480Wc,
    maxSunshineHoursPerYear,
    estimatedAnnualAcKwhPerKwc,
    isFlatRoofDetected,
    dominantAzimuthDegrees: dominantSegment ? dominantSegment.azimuthDegrees : null,
    dominantPitchDegrees: dominantSegment ? dominantSegment.pitchDegrees : null,
    dominantOrientationLabel: dominantSegment ? dominantSegment.orientationLabel : null,
    roofSegmentsCount: parsedSegments.length,
    topSegments,
    existingArrays,
    surfaceMismatchFlag,
    ...(opts?.existingVisuals ? { visuals: opts.existingVisuals } : {}),
    attribution: GOOGLE_SOLAR_ATTRIBUTION,
  }
}

function parseGeoBox(box: any): GoogleSolarGeoBox | null {
  const swLat = Number(box?.sw?.latitude)
  const swLng = Number(box?.sw?.longitude)
  const neLat = Number(box?.ne?.latitude)
  const neLng = Number(box?.ne?.longitude)
  if (
    !Number.isFinite(swLat) ||
    !Number.isFinite(swLng) ||
    !Number.isFinite(neLat) ||
    !Number.isFinite(neLng) ||
    neLat <= swLat ||
    neLng <= swLng
  ) {
    return null
  }
  return {
    sw: { lat: swLat, lng: swLng },
    ne: { lat: neLat, lng: neLng },
  }
}

/**
 * Extrait la géométrie brute des segments et des panneaux individuels depuis `buildingInsights`
 * (exclusivement en mémoire serveur pour construire le modèle 3D local ; jamais stocké en base).
 */
export function extractRawGoogleSolarPanelLayout(raw: any): RawGoogleSolarPanelLayout | null {
  const sp = raw?.solarPotential && typeof raw.solarPotential === "object" ? raw.solarPotential : null
  if (!sp) return null

  const panelWidthMeters = toFinitePositive(sp.panelWidthMeters) ?? 1.045
  const panelHeightMeters = toFinitePositive(sp.panelHeightMeters) ?? 1.879
  const panelCapacityWatts = toFinitePositive(sp.panelCapacityWatts) ?? 400

  const cLat = Number(raw?.center?.latitude)
  const cLng = Number(raw?.center?.longitude)
  const buildingCenter =
    Number.isFinite(cLat) && Number.isFinite(cLng) ? { lat: cLat, lng: cLng } : null
  const buildingBoundingBox = parseGeoBox(raw?.boundingBox)

  const rawSegments = Array.isArray(sp.roofSegmentStats) ? sp.roofSegmentStats : []
  const segments: RawGoogleSolarSegmentGeometry[] = rawSegments.map((seg: any) => {
    const pitchRaw = Number(seg?.pitchDegrees)
    const azRaw = Number(seg?.azimuthDegrees)
    const planeHeightRaw = Number(seg?.planeHeightAtCenterMeters)
    const areaRaw = toFinitePositive(seg?.stats?.areaMeters2)
    return {
      pitchDegrees: Number.isFinite(pitchRaw) ? Math.max(0, Math.min(85, pitchRaw)) : 0,
      azimuthDegrees: Number.isFinite(azRaw) ? ((azRaw % 360) + 360) % 360 : 180,
      planeHeightAtCenterMeters: Number.isFinite(planeHeightRaw) ? planeHeightRaw : null,
      areaMeters2: areaRaw,
      boundingBox: parseGeoBox(seg?.boundingBox),
    }
  })

  const rawPanels = Array.isArray(sp.solarPanels) ? sp.solarPanels : []
  const panels: RawGoogleSolarPanelItem[] = []
  for (const p of rawPanels) {
    if (panels.length >= 200) break
    const lat = Number(p?.center?.latitude)
    const lng = Number(p?.center?.longitude)
    const yearlyEnergyDcKwh = Number(p?.yearlyEnergyDcKwh)
    const segmentIndex = Number(p?.segmentIndex)
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(yearlyEnergyDcKwh) ||
      yearlyEnergyDcKwh <= 0 ||
      !Number.isInteger(segmentIndex) ||
      segmentIndex < 0 ||
      segmentIndex >= segments.length
    ) {
      continue
    }
    const orientation: "PORTRAIT" | "LANDSCAPE" =
      p?.orientation === "LANDSCAPE" ? "LANDSCAPE" : "PORTRAIT"
    panels.push({
      lat,
      lng,
      orientation,
      yearlyEnergyDcKwh,
      segmentIndex,
    })
  }

  return {
    panelWidthMeters,
    panelHeightMeters,
    panelCapacityWatts,
    buildingCenter,
    buildingBoundingBox,
    segments,
    panels,
  }
}

/**
 * Interroge Google Solar API (`buildingInsights:findClosest`) côté serveur et retourne
 * à la fois le snapshot normalisé et la géométrie brute des panneaux en mémoire.
 */
export async function analyzeRoofWithGoogleSolarDetailed(params: {
  coordinates?: { lat: number; lng: number } | null
  coordinatesPrecision?: AddressCoordinatesPrecision | null
  surfaceType?: string | null
  surfaceArea?: number | null
  roofMaterial?: string | null
  segment?: string | null
  timeoutMs?: number
  apiKeyOverride?: string
  fetchImpl?: typeof fetch
  existingVisuals?: GoogleSolarVisualsMetadata | null
}): Promise<{
  snapshot: GoogleSolarRoofSnapshot
  rawPanelLayout: RawGoogleSolarPanelLayout | null
}> {
  const checkedAt = new Date().toISOString()

  const normSurfaceType = (params.surfaceType ?? "").trim().toLowerCase()
  if (normSurfaceType && normSurfaceType !== "toiture") {
    return {
      snapshot: buildEmptySnapshot("skipped_non_roof", { checkedAt }),
      rawPanelLayout: null,
    }
  }

  const coords = params.coordinates
  const precision = params.coordinatesPrecision ?? null
  if (
    !coords ||
    !Number.isFinite(coords.lat) ||
    !Number.isFinite(coords.lng) ||
    precision === "street" ||
    precision === "locality" ||
    precision === "none"
  ) {
    return {
      snapshot: buildEmptySnapshot("skipped_low_precision", { checkedAt }),
      rawPanelLayout: null,
    }
  }

  const apiKey = (params.apiKeyOverride ?? process.env.GOOGLE_SOLAR_API_KEY ?? "").trim()
  if (!apiKey) {
    return {
      snapshot: buildEmptySnapshot("not_configured", { checkedAt }),
      rawPanelLayout: null,
    }
  }

  const fetchFn = params.fetchImpl ?? fetch
  const timeoutMs = Math.max(1000, Math.min(params.timeoutMs ?? 4000, 15000))

  try {
    const url = new URL(GOOGLE_SOLAR_ENDPOINT)
    url.searchParams.set("location.latitude", String(coords.lat))
    url.searchParams.set("location.longitude", String(coords.lng))
    url.searchParams.set("requiredQuality", "BASE")
    url.searchParams.set("additionalInsights", "DETECTED_ARRAYS")
    url.searchParams.set("key", apiKey)

    const res = await fetchFn(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (res.status === 404) {
      return {
        snapshot: buildEmptySnapshot("not_found", { checkedAt }),
        rawPanelLayout: null,
      }
    }

    if (!res.ok) {
      return {
        snapshot: buildEmptySnapshot("error", {
          checkedAt,
          error: `Google Solar HTTP ${res.status}`,
        }),
        rawPanelLayout: null,
      }
    }

    const json = await res.json()
    return {
      snapshot: normalizeGoogleSolarBuildingInsights(json, {
        segment: params.segment,
        roofMaterial: params.roofMaterial,
        declaredSurfaceAreaM2: params.surfaceArea,
        checkedAt,
        existingVisuals: params.existingVisuals ?? null,
      }),
      rawPanelLayout: extractRawGoogleSolarPanelLayout(json),
    }
  } catch (err: any) {
    const rawMsg = typeof err?.message === "string" ? err.message : "Erreur réseau Google Solar"
    const safeMsg = rawMsg.replace(/key=[^&\s]+/gi, "key=***").slice(0, 160)
    return {
      snapshot: buildEmptySnapshot("error", {
        checkedAt,
        error: safeMsg,
      }),
      rawPanelLayout: null,
    }
  }
}

/**
 * Interroge Google Solar API (`buildingInsights:findClosest`) côté serveur uniquement.
 * Court-circuite les implantations hors toiture (parking, terrain) et les coordonnées peu précises.
 * Ne jette jamais d'exception et ne journalise jamais la clé API.
 */
export async function analyzeRoofWithGoogleSolar(params: {
  coordinates?: { lat: number; lng: number } | null
  coordinatesPrecision?: AddressCoordinatesPrecision | null
  surfaceType?: string | null
  surfaceArea?: number | null
  roofMaterial?: string | null
  segment?: string | null
  timeoutMs?: number
  apiKeyOverride?: string
  fetchImpl?: typeof fetch
  existingVisuals?: GoogleSolarVisualsMetadata | null
}): Promise<GoogleSolarRoofSnapshot> {
  const { snapshot } = await analyzeRoofWithGoogleSolarDetailed(params)
  return snapshot
}

export function extractGoogleSolarFromMetadata(leadOrMeta: unknown): GoogleSolarRoofSnapshot | null {
  if (!leadOrMeta || typeof leadOrMeta !== "object") return null
  const obj = leadOrMeta as Record<string, any>

  const candidate =
    obj?.qualification_metadata?.verifications?.googleSolar ??
    obj?.qualificationMetadata?.verifications?.googleSolar ??
    obj?.verifications?.googleSolar ??
    obj?.googleSolar ??
    null

  if (!candidate || typeof candidate !== "object" || typeof candidate.status !== "string") {
    return null
  }
  return candidate as GoogleSolarRoofSnapshot
}

export function isGoogleSolarUsable(
  solar: GoogleSolarRoofSnapshot | null | undefined
): solar is GoogleSolarRoofSnapshot {
  return Boolean(
    solar &&
      solar.status === "ok" &&
      typeof solar.wholeRoofAreaM2 === "number" &&
      Number.isFinite(solar.wholeRoofAreaM2) &&
      solar.wholeRoofAreaM2 > 0
  )
}

export function formatGoogleSolarCompactSpec(solar: GoogleSolarRoofSnapshot): string {
  const parts: string[] = []
  if (typeof solar.wholeRoofAreaM2 === "number" && solar.wholeRoofAreaM2 > 0) {
    parts.push(`${Math.round(solar.wholeRoofAreaM2)} m² mesurés`)
  }
  if (solar.dominantOrientationLabel) {
    const orientPart =
      typeof solar.dominantPitchDegrees === "number" && !solar.isFlatRoofDetected
        ? `${solar.dominantOrientationLabel} (${Math.round(solar.dominantPitchDegrees)}°)`
        : solar.dominantOrientationLabel
    parts.push(orientPart)
  }
  if (typeof solar.estimatedMaxPowerKwc === "number" && solar.estimatedMaxPowerKwc > 0) {
    parts.push(`max ${solar.estimatedMaxPowerKwc.toFixed(1).replace(".", ",")} kWc`)
  }
  return parts.join(" · ") || "Toiture analysée en 3D"
}
