"use client"

import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import {
  decodeBase64ToUint16,
  decodeBase64ToUint8,
  type Solar3DModelPayload,
} from "@/lib/solar-3d-types"
import { cn } from "@/lib/utils"

export type Solar3DViewMode = "thermal" | "maquette" | "aerial"
export type Solar3DCameraPreset = "iso" | "top"

export interface SolarRoof3DViewerProps {
  model: Solar3DModelPayload
  viewMode: Solar3DViewMode
  aerialTextureUrl?: string | null
  panelCount: number
  sunHour: number
  cameraPreset: Solar3DCameraPreset
  cameraResetNonce: number
  className?: string
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function sampleThermalRgb(tRaw: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, tRaw))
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
        Math.round(lerp(a.rgb[0], b.rgb[0], localT)),
        Math.round(lerp(a.rgb[1], b.rgb[1], localT)),
        Math.round(lerp(a.rgb[2], b.rgb[2], localT)),
      ]
    }
  }
  return [253, 224, 71]
}

function sampleGridBilinear(data: Uint8Array, w: number, h: number, fx: number, fy: number): number {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(fx)))
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(fy)))
  const x1 = Math.min(w - 1, x0 + 1)
  const y1 = Math.min(h - 1, y0 + 1)
  const tx = Math.max(0, Math.min(1, fx - x0))
  const ty = Math.max(0, Math.min(1, fy - y0))

  const v00 = data[y0 * w + x0]
  const v10 = data[y0 * w + x1]
  const v01 = data[y1 * w + x0]
  const v11 = data[y1 * w + x1]

  return (
    v00 * (1 - tx) * (1 - ty) +
    v10 * tx * (1 - ty) +
    v01 * (1 - tx) * ty +
    v11 * tx * ty
  )
}

function createThermalCanvasTexture(
  fluxU8: Uint8Array,
  gridW: number,
  gridH: number
): THREE.CanvasTexture {
  const texW = 512
  const texH = 512
  const canvas = document.createElement("canvas")
  canvas.width = texW
  canvas.height = texH
  const ctx = canvas.getContext("2d")!
  const img = ctx.createImageData(texW, texH)
  const d = img.data

  for (let y = 0; y < texH; y++) {
    const gy = (y / Math.max(1, texH - 1)) * (gridH - 1)
    for (let x = 0; x < texW; x++) {
      const gx = (x / Math.max(1, texW - 1)) * (gridW - 1)
      const val = sampleGridBilinear(fluxU8, gridW, gridH, gx, gy) / 255
      let [r, g, b] = sampleThermalRgb(val)

      // Courbes iso-flux très subtiles pour une lecture ingénierie lisible
      const contourDist = Math.min(
        Math.abs(val - 0.25),
        Math.abs(val - 0.5),
        Math.abs(val - 0.75)
      )
      if (contourDist < 0.008) {
        r = Math.min(255, r + 18)
        g = Math.min(255, g + 18)
        b = Math.min(255, b + 18)
      }

      const idx = (y * texW + x) * 4
      d[idx] = r
      d[idx + 1] = g
      d[idx + 2] = b
      d[idx + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function createSolarPanelTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas")
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext("2d")!

  // Fond silicium monocristallin bleu nuit profond
  const grad = ctx.createLinearGradient(0, 0, 256, 256)
  grad.addColorStop(0, "#0E203D")
  grad.addColorStop(0.5, "#0B1931")
  grad.addColorStop(1, "#13294B")
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)

  // Grille des cellules photovoltaïques
  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)"
  ctx.lineWidth = 2
  const cols = 6
  const rows = 10
  for (let c = 1; c < cols; c++) {
    const x = (c / cols) * 256
    ctx.beginPath()
    ctx.moveTo(x, 8)
    ctx.lineTo(x, 248)
    ctx.stroke()
  }
  for (let r = 1; r < rows; r++) {
    const y = (r / rows) * 256
    ctx.beginPath()
    ctx.moveTo(8, y)
    ctx.lineTo(248, y)
    ctx.stroke()
  }

  // Cadre aluminium fin anodisé
  ctx.strokeStyle = "#CBD5E1"
  ctx.lineWidth = 10
  ctx.strokeRect(5, 5, 246, 246)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  return texture
}

function createNorthBadgeSprite(): THREE.Sprite {
  const canvas = document.createElement("canvas")
  canvas.width = 128
  canvas.height = 128
  const ctx = canvas.getContext("2d")!

  ctx.fillStyle = "rgba(255, 255, 255, 0.92)"
  ctx.beginPath()
  ctx.arc(64, 64, 50, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 5
  ctx.strokeStyle = "#DCE5EB"
  ctx.stroke()

  ctx.fillStyle = "#142D42"
  ctx.beginPath()
  ctx.moveTo(64, 22)
  ctx.lineTo(78, 52)
  ctx.lineTo(64, 44)
  ctx.lineTo(50, 52)
  ctx.closePath()
  ctx.fill()

  ctx.font = "bold 40px Arial, sans-serif"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  ctx.fillText("N", 64, 84)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })
  const sprite = new THREE.Sprite(mat)
  sprite.scale.set(2.4, 2.4, 1)
  return sprite
}

function computeSunPosition(sunHour: number, radius: number): THREE.Vector3 {
  // Trajectoire solaire réaliste en Wallonie (~50.6° N, midi solaire ~13h30 CEST)
  const clampedHour = Math.max(7.5, Math.min(20.5, sunHour))
  const t = (clampedHour - 7.5) / 13 // 0 (matin Est) -> 0.5 (midi Sud) -> 1 (soir Ouest)
  const azimuthFromNorthDeg = 75 + t * 210 // 75° ENE -> 180° S -> 285° ONO
  const elevationDeg = Math.max(12, Math.sin(Math.max(0.05, Math.min(0.95, t)) * Math.PI) * 62)

  const azRad = (azimuthFromNorthDeg * Math.PI) / 180
  const elRad = (elevationDeg * Math.PI) / 180
  const dist = Math.max(28, radius * 2.2)

  // Dans le repère Three.js : +X = Est, +Y = Haut, +Z = Sud (-Z = Nord)
  const x = dist * Math.cos(elRad) * Math.sin(azRad)
  const y = dist * Math.sin(elRad)
  const z = -dist * Math.cos(elRad) * Math.cos(azRad)
  return new THREE.Vector3(x, y, z)
}

export function SolarRoof3DViewer({
  model,
  viewMode,
  aerialTextureUrl,
  panelCount,
  sunHour,
  cameraPreset,
  cameraResetNonce,
  className,
}: SolarRoof3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [webglError, setWebglError] = useState<string | null>(null)
  const [aerialLoaded, setAerialLoaded] = useState(false)

  const sceneRefs = useRef<{
    renderer: THREE.WebGLRenderer
    camera: THREE.PerspectiveCamera
    controls: OrbitControls
    sunLight: THREE.DirectionalLight
    isolatedGroup: THREE.Group
    roofMesh: THREE.Mesh
    roofMatThermal: THREE.MeshStandardMaterial
    roofMatMaquette: THREE.MeshStandardMaterial
    aerialMesh: THREE.Mesh
    aerialMat: THREE.MeshStandardMaterial
    panelMeshes: THREE.Mesh[]
    radius: number
    avgRoofY: number
  } | null>(null)

  // 1. Montage et construction complète de la scène 3D à partir du modèle
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: "high-performance",
      })
    } catch {
      setWebglError("Rendu WebGL 3D indisponible sur ce navigateur.")
      return
    }

    setWebglError(null)
    setAerialLoaded(false)

    const width = Math.max(240, container.clientWidth || 560)
    const height = Math.max(200, container.clientHeight || 360)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04

    container.innerHTML = ""
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.background = new THREE.Color("#F4F7FA")
    const spanMax = Math.max(model.spanMetersX, model.spanMetersZ, 12)
    scene.fog = new THREE.Fog("#F4F7FA", spanMax * 2.8, spanMax * 6.5)

    const avgRoofY = (model.minRoofHeightMeters + model.maxRoofHeightMeters) * 0.5
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.25, spanMax * 12)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxPolarAngle = Math.PI * 0.47
    controls.minPolarAngle = 0.08
    controls.minDistance = Math.max(6, spanMax * 0.45)
    controls.maxDistance = spanMax * 3.4
    controls.target.set(0, avgRoofY * 0.45, 0)

    // Éclairage studio + soleil dynamique
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 0.88)
    scene.add(hemiLight)

    const sunLight = new THREE.DirectionalLight(0xfff8eb, 1.38)
    sunLight.position.copy(computeSunPosition(sunHour, spanMax))
    sunLight.castShadow = true
    sunLight.shadow.mapSize.set(2048, 2048)
    const shadowBound = spanMax * 0.85
    sunLight.shadow.camera.left = -shadowBound
    sunLight.shadow.camera.right = shadowBound
    sunLight.shadow.camera.top = shadowBound
    sunLight.shadow.camera.bottom = -shadowBound
    sunLight.shadow.camera.near = 2
    sunLight.shadow.camera.far = spanMax * 5
    sunLight.shadow.bias = -0.0004
    sunLight.shadow.normalBias = 0.035
    scene.add(sunLight)

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.32)
    rimLight.position.set(-spanMax, spanMax * 0.9, -spanMax)
    scene.add(rimLight)

    // Socle studio architectural + grille métrique + boussole Nord (-Z)
    const groundShadowMat = new THREE.ShadowMaterial({ opacity: 0.16 })
    const groundPlane = new THREE.Mesh(
      new THREE.CircleGeometry(spanMax * 1.45, 48),
      groundShadowMat
    )
    groundPlane.rotation.x = -Math.PI / 2
    groundPlane.position.y = -0.02
    groundPlane.receiveShadow = true
    scene.add(groundPlane)

    const gridSize = Math.ceil(spanMax * 1.6)
    const gridHelper = new THREE.GridHelper(gridSize, Math.max(8, Math.round(gridSize / 2)), 0xcbd5e1, 0xe2e8f0)
    gridHelper.position.y = -0.015
    scene.add(gridHelper)

    const northSprite = createNorthBadgeSprite()
    northSprite.position.set(0, 1.2, -spanMax * 0.68)
    scene.add(northSprite)

    // Décodage des buffers hauteur, masque et flux solaire
    const heightsMm = decodeBase64ToUint16(model.heightsU16Base64)
    const maskU8 = decodeBase64ToUint8(model.maskU8Base64)
    const fluxU8 = decodeBase64ToUint8(model.fluxU8Base64)
    const W = model.gridWidth
    const H = model.gridHeight

    const fullPositions = new Float32Array(W * H * 3)
    const fullUvs = new Float32Array(W * H * 2)

    for (let gy = 0; gy < H; gy++) {
      const vFrac = gy / Math.max(1, H - 1)
      const z = (vFrac - 0.5) * model.spanMetersZ
      for (let gx = 0; gx < W; gx++) {
        const uFrac = gx / Math.max(1, W - 1)
        const x = (uFrac - 0.5) * model.spanMetersX
        const idx = gy * W + gx
        const y = Math.max(0.05, heightsMm[idx] / 1000)

        fullPositions[idx * 3] = x
        fullPositions[idx * 3 + 1] = y
        fullPositions[idx * 3 + 2] = z

        fullUvs[idx * 2] = uFrac
        fullUvs[idx * 2 + 1] = 1 - vFrac
      }
    }

    // 1A. Groupe isolé anonymisé (Toit découpé + Murs verticaux extrudés jusqu'à y=0)
    const isolatedGroup = new THREE.Group()
    scene.add(isolatedGroup)

    const roofIndices: number[] = []
    const isBuildingTri = (a: number, b: number, c: number) =>
      maskU8[a] >= 115 && maskU8[b] >= 115 && maskU8[c] >= 115

    const edgeCounts = new Map<string, { a: number; b: number; count: number }>()
    const registerEdge = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`
      const existing = edgeCounts.get(key)
      if (existing) {
        existing.count++
      } else {
        edgeCounts.set(key, { a, b, count: 1 })
      }
    }

    for (let gy = 0; gy < H - 1; gy++) {
      for (let gx = 0; gx < W - 1; gx++) {
        const i00 = gy * W + gx
        const i10 = gy * W + (gx + 1)
        const i01 = (gy + 1) * W + gx
        const i11 = (gy + 1) * W + (gx + 1)

        if (isBuildingTri(i00, i01, i10)) {
          roofIndices.push(i00, i01, i10)
          registerEdge(i00, i01)
          registerEdge(i01, i10)
          registerEdge(i10, i00)
        }
        if (isBuildingTri(i10, i01, i11)) {
          roofIndices.push(i10, i01, i11)
          registerEdge(i10, i01)
          registerEdge(i01, i11)
          registerEdge(i11, i10)
        }
      }
    }

    const roofGeo = new THREE.BufferGeometry()
    roofGeo.setAttribute("position", new THREE.BufferAttribute(fullPositions, 3))
    roofGeo.setAttribute("uv", new THREE.BufferAttribute(fullUvs, 2))
    roofGeo.setIndex(roofIndices)
    roofGeo.computeVertexNormals()

    const thermalTex = createThermalCanvasTexture(fluxU8, W, H)
    thermalTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())

    const roofMatThermal = new THREE.MeshStandardMaterial({
      map: thermalTex,
      roughness: 0.62,
      metalness: 0.04,
      side: THREE.DoubleSide,
    })

    const roofMatMaquette = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })

    const roofMesh = new THREE.Mesh(
      roofGeo,
      viewMode === "maquette" ? roofMatMaquette : roofMatThermal
    )
    roofMesh.castShadow = true
    roofMesh.receiveShadow = true
    isolatedGroup.add(roofMesh)

    // Murs verticaux extrudés sur les arêtes frontières du bâtiment isolé
    const wallPositions: number[] = []
    edgeCounts.forEach(({ a, b, count }) => {
      if (count !== 1) return
      const ax = fullPositions[a * 3]
      const ay = fullPositions[a * 3 + 1]
      const az = fullPositions[a * 3 + 2]
      const bx = fullPositions[b * 3]
      const by = fullPositions[b * 3 + 1]
      const bz = fullPositions[b * 3 + 2]

      // Quad vertical (aTop -> bTop -> bGround) + (aTop -> bGround -> aGround)
      wallPositions.push(
        ax, ay, az,
        bx, by, bz,
        bx, 0, bz,
        ax, ay, az,
        bx, 0, bz,
        ax, 0, az
      )
    })

    const wallGeo = new THREE.BufferGeometry()
    wallGeo.setAttribute("position", new THREE.Float32BufferAttribute(wallPositions, 3))
    wallGeo.computeVertexNormals()

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf4,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
    const wallMesh = new THREE.Mesh(wallGeo, wallMat)
    wallMesh.castShadow = true
    wallMesh.receiveShadow = true
    isolatedGroup.add(wallMesh)

    // 1B. Maillage terrain complet pour mode Aérienne 3D (drapé texture RGB privée)
    const fullIndices: number[] = []
    for (let gy = 0; gy < H - 1; gy++) {
      for (let gx = 0; gx < W - 1; gx++) {
        const i00 = gy * W + gx
        const i10 = gy * W + (gx + 1)
        const i01 = (gy + 1) * W + gx
        const i11 = (gy + 1) * W + (gx + 1)
        fullIndices.push(i00, i01, i10, i10, i01, i11)
      }
    }

    const aerialGeo = new THREE.BufferGeometry()
    aerialGeo.setAttribute("position", new THREE.BufferAttribute(fullPositions, 3))
    aerialGeo.setAttribute("uv", new THREE.BufferAttribute(fullUvs, 2))
    aerialGeo.setIndex(fullIndices)
    aerialGeo.computeVertexNormals()

    const aerialMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
    const aerialMesh = new THREE.Mesh(aerialGeo, aerialMat)
    aerialMesh.castShadow = true
    aerialMesh.receiveShadow = true
    aerialMesh.visible = false
    scene.add(aerialMesh)

    // Chargement paresseux de la texture aérienne privée uniquement si l'URL est fournie
    let activeAerialTex: THREE.Texture | null = null
    if (aerialTextureUrl) {
      const loader = new THREE.TextureLoader()
      loader.load(
        aerialTextureUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
          activeAerialTex = tex
          aerialMat.map = tex
          aerialMat.needsUpdate = true
          setAerialLoaded(true)
        },
        undefined,
        () => {
          setAerialLoaded(false)
        }
      )
    }

    // 1C. Panneaux photovoltaïques 3D posés sur les pans exacts
    const panelGroup = new THREE.Group()
    scene.add(panelGroup)

    const panelTex = createSolarPanelTexture()
    panelTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    const panelFaceMat = new THREE.MeshStandardMaterial({
      map: panelTex,
      roughness: 0.25,
      metalness: 0.35,
    })
    const panelEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.55,
    })
    const panelMaterials = [
      panelEdgeMat,
      panelEdgeMat,
      panelEdgeMat,
      panelEdgeMat,
      panelFaceMat,
      panelEdgeMat,
    ]

    const portraitW = model.panelWidthMeters * 0.94
    const portraitH = model.panelHeightMeters * 0.94
    const portraitGeo = new THREE.BoxGeometry(portraitW, portraitH, 0.045)
    const landscapeGeo = new THREE.BoxGeometry(portraitH, portraitW, 0.045)

    const panelMeshes: THREE.Mesh[] = model.panels.map((p, idx) => {
      const mesh = new THREE.Mesh(
        p.orientation === "L" ? landscapeGeo : portraitGeo,
        panelMaterials
      )
      mesh.castShadow = true
      mesh.receiveShadow = true

      const A = (p.azimuthDeg * Math.PI) / 180
      const P = (p.pitchDeg * Math.PI) / 180

      const normal = new THREE.Vector3(
        Math.sin(P) * Math.sin(A),
        Math.cos(P),
        -Math.sin(P) * Math.cos(A)
      ).normalize()
      const right = new THREE.Vector3(-Math.cos(A), 0, -Math.sin(A)).normalize()
      const up = new THREE.Vector3(
        -Math.cos(P) * Math.sin(A),
        Math.sin(P),
        Math.cos(P) * Math.cos(A)
      ).normalize()

      const basis = new THREE.Matrix4().makeBasis(right, up, normal)
      mesh.quaternion.setFromRotationMatrix(basis)
      mesh.position
        .set(p.x, p.y, p.z)
        .addScaledVector(normal, 0.14)

      mesh.visible = idx < panelCount
      panelGroup.add(mesh)
      return mesh
    })

    // Caméra initiale isométrique Sud-Est
    camera.position.set(spanMax * 0.65, spanMax * 0.72 + avgRoofY * 0.5, spanMax * 0.88)
    controls.update()

    sceneRefs.current = {
      renderer,
      camera,
      controls,
      sunLight,
      isolatedGroup,
      roofMesh,
      roofMatThermal,
      roofMatMaquette,
      aerialMesh,
      aerialMat,
      panelMeshes,
      radius: spanMax,
      avgRoofY,
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(240, Math.round(entry.contentRect.width))
        const h = Math.max(200, Math.round(entry.contentRect.height))
        camera.aspect = w / h
        camera.updateProjectionMatrix()
        renderer.setSize(w, h)
      }
    })
    resizeObserver.observe(container)

    let rafId = 0
    const animate = () => {
      rafId = requestAnimationFrame(animate)
      controls.update()
      renderer.render(scene, camera)
    }
    animate()

    return () => {
      cancelAnimationFrame(rafId)
      resizeObserver.disconnect()
      controls.dispose()
      roofGeo.dispose()
      wallGeo.dispose()
      aerialGeo.dispose()
      portraitGeo.dispose()
      landscapeGeo.dispose()
      groundPlane.geometry.dispose()
      gridHelper.geometry.dispose()
      thermalTex.dispose()
      panelTex.dispose()
      activeAerialTex?.dispose()
      roofMatThermal.dispose()
      roofMatMaquette.dispose()
      wallMat.dispose()
      aerialMat.dispose()
      panelFaceMat.dispose()
      panelEdgeMat.dispose()
      groundShadowMat.dispose()
      northSprite.material.map?.dispose()
      northSprite.material.dispose()
      renderer.dispose()
      sceneRefs.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, aerialTextureUrl])

  // 2. Mise à jour instantanée du mode de vue (Thermique / Maquette / Aérienne 3D)
  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs) return
    const useAerial = viewMode === "aerial" && aerialLoaded && Boolean(aerialTextureUrl)
    refs.aerialMesh.visible = useAerial
    refs.isolatedGroup.visible = !useAerial
    if (!useAerial) {
      refs.roofMesh.material =
        viewMode === "maquette" ? refs.roofMatMaquette : refs.roofMatThermal
    }
  }, [viewMode, aerialLoaded, aerialTextureUrl])

  // 3. Mise à jour instantanée du nombre de panneaux visibles
  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs) return
    for (let i = 0; i < refs.panelMeshes.length; i++) {
      refs.panelMeshes[i].visible = i < panelCount
    }
  }, [panelCount])

  // 4. Mise à jour instantanée de l'heure d'ensoleillement & ombres portées
  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs) return
    refs.sunLight.position.copy(computeSunPosition(sunHour, refs.radius))
  }, [sunHour])

  // 5. Repositionnement caméra (Iso 3/4 vs Vue de dessus Nord en haut)
  useEffect(() => {
    const refs = sceneRefs.current
    if (!refs) return
    const { camera, controls, radius, avgRoofY } = refs
    controls.target.set(0, avgRoofY * 0.45, 0)
    if (cameraPreset === "top") {
      camera.position.set(0.01, radius * 1.45 + avgRoofY * 0.5, 0.05)
    } else {
      camera.position.set(radius * 0.65, radius * 0.72 + avgRoofY * 0.5, radius * 0.88)
    }
    controls.update()
  }, [cameraPreset, cameraResetNonce])

  if (webglError) {
    return (
      <div
        className={cn(
          "rounded-lg border border-border bg-secondary/40 flex items-center justify-center p-4 text-xs text-muted-foreground text-center",
          className
        )}
      >
        {webglError}
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "relative w-full h-full cursor-grab active:cursor-grabbing select-none overflow-hidden",
        className
      )}
    />
  )
}
