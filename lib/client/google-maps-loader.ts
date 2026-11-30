"use client"

export interface GoogleLatLngLiteral {
  lat: number
  lng: number
  altitude?: number
}

export interface GoogleMaps2DMap {
  setMapTypeId: (id: string) => void
  fitBounds: (bounds: GoogleLatLngBoundsLiteral, padding?: number) => void
  setZoom: (zoom: number) => void
  getZoom: () => number | undefined
}

export interface GoogleLatLngBoundsLiteral {
  south: number
  west: number
  north: number
  east: number
}

export interface GoogleGroundOverlay {
  setMap: (map: GoogleMaps2DMap | null) => void
  setOpacity: (opacity: number) => void
}

export interface GooglePolygon2D {
  setMap: (map: GoogleMaps2DMap | null) => void
  setOptions: (opts: {
    fillColor?: string
    fillOpacity?: number
    strokeColor?: string
    strokeOpacity?: number
    strokeWeight?: number
  }) => void
  addListener: (event: string, handler: () => void) => { remove: () => void }
}

export interface Maps2DLibrary {
  Map: new (
    el: HTMLElement,
    opts: {
      center: { lat: number; lng: number }
      zoom: number
      mapTypeId: string
      tilt?: number
      disableDefaultUI?: boolean
      zoomControl?: boolean
      streetViewControl?: boolean
      mapTypeControl?: boolean
      fullscreenControl?: boolean
      gestureHandling?: string
    }
  ) => GoogleMaps2DMap
  GroundOverlay: new (
    url: string,
    bounds: GoogleLatLngBoundsLiteral,
    opts?: { opacity?: number; clickable?: boolean }
  ) => GoogleGroundOverlay
  Polygon: new (opts: {
    paths: Array<{ lat: number; lng: number }>
    strokeColor: string
    strokeOpacity: number
    strokeWeight: number
    fillColor: string
    fillOpacity: number
    clickable?: boolean
    map?: GoogleMaps2DMap | null
  }) => GooglePolygon2D
}

export interface Maps3DElementInstance extends HTMLElement {
  center: GoogleLatLngLiteral
  range: number
  tilt: number
  heading: number
  mode: string
}

export interface Polygon3DElementInstance extends HTMLElement {
  outerCoordinates: GoogleLatLngLiteral[]
  fillColor: string
  strokeColor: string
  strokeWidth: number
  altitudeMode: string
  extruded: boolean
  drawsOccludedSegments: boolean
}

export interface Maps3DLibrary {
  Map3DElement: new (options: {
    center: GoogleLatLngLiteral
    range: number
    tilt: number
    heading: number
    mode: string
  }) => Maps3DElementInstance
  Polygon3DElement?: new (options: {
    altitudeMode?: string
    fillColor?: string
    strokeColor?: string
    strokeWidth?: number
    extruded?: boolean
    drawsOccludedSegments?: boolean
  }) => Polygon3DElementInstance
  AltitudeMode?: {
    RELATIVE_TO_MESH?: string
    CLAMP_TO_GROUND?: string
  }
  MapMode?: {
    SATELLITE?: string
    HYBRID?: string
  }
}

interface GoogleMapsGlobalNamespace {
  maps?: {
    importLibrary?: {
      (name: "maps"): Promise<Maps2DLibrary>
      (name: "maps3d"): Promise<Maps3DLibrary>
    }
  }
}

let scriptLoadPromise: Promise<void> | null = null

export function getPublicGoogleMapsApiKey(): string {
  return (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "").trim()
}

export function loadGoogleMapsLibraries(apiKey: string): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"))
  const win = window as unknown as { google?: GoogleMapsGlobalNamespace }
  if (win.google?.maps?.importLibrary) {
    return Promise.resolve()
  }
  if (scriptLoadPromise) return scriptLoadPromise

  scriptLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-aegis-gmaps="1"]')
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true })
      existing.addEventListener("error", () => reject(new Error("Google Maps JS error")), {
        once: true,
      })
      return
    }

    const script = document.createElement("script")
    script.dataset.aegisGmaps = "1"
    script.async = true
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=beta&libraries=maps,maps3d`
    script.onload = () => resolve()
    script.onerror = () => {
      scriptLoadPromise = null
      reject(new Error("Impossible de charger Google Maps JS API"))
    }
    document.head.appendChild(script)
  })

  return scriptLoadPromise
}

export async function importMaps2D(apiKey: string): Promise<Maps2DLibrary> {
  await loadGoogleMapsLibraries(apiKey)
  const win = window as unknown as { google?: GoogleMapsGlobalNamespace }
  const importLibrary = win.google?.maps?.importLibrary
  if (!importLibrary) throw new Error("google.maps.importLibrary indisponible")
  return importLibrary("maps")
}

export async function importMaps3D(apiKey: string): Promise<Maps3DLibrary> {
  await loadGoogleMapsLibraries(apiKey)
  const win = window as unknown as { google?: GoogleMapsGlobalNamespace }
  const importLibrary = win.google?.maps?.importLibrary
  if (!importLibrary) throw new Error("google.maps.importLibrary indisponible")
  return importLibrary("maps3d")
}
