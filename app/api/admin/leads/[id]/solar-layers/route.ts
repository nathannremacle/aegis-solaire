import { NextRequest, NextResponse } from "next/server"
import { revalidatePath, revalidateTag } from "next/cache"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { verifyWalloniaAddressSpw } from "@/lib/lead-verification-engine"
import {
  analyzeRoofWithGoogleSolarDetailed,
  isGoogleSolarConfigured,
  type GoogleSolarRoofSnapshot,
  type GoogleSolarVisualsMetadata,
  type RawGoogleSolarPanelLayout,
} from "@/lib/google-solar"
import { generateGoogleSolarVisualBuffers } from "@/lib/google-solar-layers"
import {
  appendLeadImages,
  getLeadImageItems,
  getLeadImagesFromMetadata,
  MAX_LEAD_IMAGES,
  syncLeadImagesMetadata,
  type LeadImageKind,
} from "@/lib/lead-images"
import { logAudit } from "@/lib/audit-log"
import type { AddressCoordinatesPrecision } from "@/lib/address-spw"

export const maxDuration = 60

const PUBLIC_BUCKET = "lead-media"
const PRIVATE_BUCKET = "lead-solar-private"
const MODEL_BUCKET = "lead-solar-models"
const MAX_PNG_BYTES = 10 * 1024 * 1024
const MAX_MODEL_BYTES = 2 * 1024 * 1024

async function ensureStorageBucket(
  supabase: ReturnType<typeof createServiceRoleClient>,
  bucketName: string,
  isPublic: boolean,
  allowedMimeTypes: string[],
  fileSizeLimit: number
) {
  try {
    const { data: buckets } = await supabase.storage.listBuckets()
    const found = (buckets || []).some((b) => b.name === bucketName)
    if (!found) {
      await supabase.storage.createBucket(bucketName, {
        public: isPublic,
        fileSizeLimit,
        allowedMimeTypes,
      })
    }
  } catch (err) {
    console.warn(`[solar-layers] ensureStorageBucket(${bucketName}) warning:`, err)
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAdminUser()
  if (!user) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const { id: leadId } = await params
  if (!leadId) {
    return NextResponse.json({ error: "Identifiant du lead manquant" }, { status: 400 })
  }

  if (!isGoogleSolarConfigured()) {
    return NextResponse.json(
      { error: "Clé serveur GOOGLE_SOLAR_API_KEY non configurée." },
      { status: 400 }
    )
  }

  const body = await request.json().catch(() => ({}))
  const requestedAttach = body?.attachFluxToGallery as boolean | undefined

  const supabase = createServiceRoleClient()
  const { data: lead, error: fetchError } = await supabase
    .from("leads")
    .select(
      "id, segment, postal_code, city, site_address, surface_type, surface_area, roof_material, qualification_metadata"
    )
    .eq("id", leadId)
    .single()

  if (fetchError || !lead) {
    return NextResponse.json({ error: "Lead introuvable" }, { status: 404 })
  }

  const normSurface = (lead.surface_type ?? "").trim().toLowerCase()
  if (normSurface && normSurface !== "toiture") {
    return NextResponse.json(
      { error: "Les visuels Google Solar ne s'appliquent qu'aux projets en toiture." },
      { status: 400 }
    )
  }

  const existingMeta =
    lead.qualification_metadata && typeof lead.qualification_metadata === "object"
      ? (lead.qualification_metadata as Record<string, unknown>)
      : {}
  const existingVerifs =
    existingMeta.verifications && typeof existingMeta.verifications === "object"
      ? (existingMeta.verifications as Record<string, unknown>)
      : {}

  let spwVerif =
    existingVerifs.walloniaAddress && typeof existingVerifs.walloniaAddress === "object"
      ? (existingVerifs.walloniaAddress as {
          coordinates?: { lat: number; lng: number } | null
          coordinatesPrecision?: AddressCoordinatesPrecision | null
          [key: string]: unknown
        })
      : null

  const needsSpwRefresh =
    !spwVerif?.coordinates ||
    spwVerif.coordinatesPrecision === "street" ||
    spwVerif.coordinatesPrecision === "locality" ||
    spwVerif.coordinatesPrecision === "none"

  let refreshedSpw = false
  if (needsSpwRefresh && (lead.postal_code || lead.site_address)) {
    spwVerif = (await verifyWalloniaAddressSpw({
      postalCode: lead.postal_code,
      city: lead.city,
      streetAddress: lead.site_address,
    })) as unknown as {
      coordinates?: { lat: number; lng: number } | null
      coordinatesPrecision?: AddressCoordinatesPrecision | null
      [key: string]: unknown
    }
    refreshedSpw = true
  }

  if (
    !spwVerif?.coordinates ||
    !Number.isFinite(spwVerif.coordinates.lat) ||
    !Number.isFinite(spwVerif.coordinates.lng) ||
    spwVerif.coordinatesPrecision === "street" ||
    spwVerif.coordinatesPrecision === "locality" ||
    spwVerif.coordinatesPrecision === "none"
  ) {
    return NextResponse.json(
      {
        error:
          "Coordonnées bâtiment trop imprécises pour générer la maquette 3D (vérifiez la rue et le numéro).",
      },
      { status: 400 }
    )
  }

  const existingGoogleSolar = existingVerifs.googleSolar as GoogleSolarRoofSnapshot | undefined
  const detailed = await analyzeRoofWithGoogleSolarDetailed({
    coordinates: spwVerif.coordinates,
    coordinatesPrecision: spwVerif.coordinatesPrecision ?? null,
    surfaceType: lead.surface_type,
    surfaceArea: lead.surface_area,
    roofMaterial: lead.roof_material,
    segment: lead.segment,
    timeoutMs: 6500,
    existingVisuals: existingGoogleSolar?.visuals ?? null,
  })

  let googleSolar: GoogleSolarRoofSnapshot
  let rawPanelLayout: RawGoogleSolarPanelLayout | null = null
  if (detailed.snapshot.status === "ok") {
    googleSolar = detailed.snapshot
    rawPanelLayout = detailed.rawPanelLayout
  } else if (existingGoogleSolar && existingGoogleSolar.status === "ok") {
    googleSolar = existingGoogleSolar
  } else {
    googleSolar = detailed.snapshot
  }

  const layersRes = await generateGoogleSolarVisualBuffers({
    coordinates: spwVerif.coordinates,
    segment: lead.segment,
    expectedGroundAreaM2: googleSolar.groundFootprintM2 ?? null,
    rawPanelLayout,
    timeoutMs: 25000,
  })

  if (layersRes.status !== "ok" || !layersRes.fluxPng) {
    return NextResponse.json(
      {
        error:
          layersRes.status === "not_found"
            ? layersRes.error || "Couches Google Solar indisponibles sur cette parcelle."
            : layersRes.error || "Erreur lors de la génération de la maquette 3D Google Solar.",
      },
      { status: layersRes.status === "not_found" ? 404 : 500 }
    )
  }

  await Promise.all([
    ensureStorageBucket(
      supabase,
      PUBLIC_BUCKET,
      true,
      ["image/jpeg", "image/png", "image/webp", "image/jpg"],
      MAX_PNG_BYTES
    ),
    ...(layersRes.aerialPng || layersRes.aerialTexturePng
      ? [
          ensureStorageBucket(
            supabase,
            PRIVATE_BUCKET,
            false,
            ["image/png", "image/webp"],
            MAX_PNG_BYTES
          ),
        ]
      : []),
    ...(layersRes.model3d || layersRes.privateGeo
      ? [
          ensureStorageBucket(
            supabase,
            MODEL_BUCKET,
            false,
            ["application/json"],
            MAX_MODEL_BYTES
          ),
        ]
      : []),
  ])

  const ts = Date.now()
  const fluxStoragePath = `leads/${leadId}/solar-flux-${ts}.png`
  const { error: fluxUploadError } = await supabase.storage
    .from(PUBLIC_BUCKET)
    .upload(fluxStoragePath, layersRes.fluxPng, {
      contentType: "image/png",
      upsert: true,
    })

  if (fluxUploadError) {
    console.error("[solar-layers] flux upload error:", fluxUploadError)
    return NextResponse.json(
      { error: `Échec upload carte thermique : ${fluxUploadError.message}` },
      { status: 500 }
    )
  }

  const { data: fluxPublicData } = supabase.storage
    .from(PUBLIC_BUCKET)
    .getPublicUrl(fluxStoragePath)
  const fluxAnonymizedUrl = fluxPublicData.publicUrl

  let aerialPrivatePath: string | null = null
  if (layersRes.aerialPng) {
    const candidatePrivatePath = `leads/${leadId}/solar-aerial-${ts}.png`
    const { error: aerialUploadError } = await supabase.storage
      .from(PRIVATE_BUCKET)
      .upload(candidatePrivatePath, layersRes.aerialPng, {
        contentType: "image/png",
        upsert: true,
      })

    if (aerialUploadError) {
      console.error("[solar-layers] private aerial upload error:", aerialUploadError)
    } else {
      aerialPrivatePath = candidatePrivatePath
    }
  }

  let aerialTexturePath: string | null = null
  if (layersRes.aerialTexturePng) {
    const candidateTexPath = `leads/${leadId}/solar-aerial-tex-${ts}.png`
    const { error: texUploadError } = await supabase.storage
      .from(PRIVATE_BUCKET)
      .upload(candidateTexPath, layersRes.aerialTexturePng, {
        contentType: "image/png",
        upsert: true,
      })

    if (texUploadError) {
      console.error("[solar-layers] private aerial texture upload error:", texUploadError)
    } else {
      aerialTexturePath = candidateTexPath
    }
  }

  let modelPath: string | null = null
  if (layersRes.model3d) {
    const candidateModelPath = `leads/${leadId}/solar-model-${ts}.json`
    const modelJsonBuf = Buffer.from(JSON.stringify(layersRes.model3d), "utf8")
    const { error: modelUploadError } = await supabase.storage
      .from(MODEL_BUCKET)
      .upload(candidateModelPath, modelJsonBuf, {
        contentType: "application/json",
        upsert: true,
      })

    if (modelUploadError) {
      console.error("[solar-layers] 3D model upload error:", modelUploadError)
    } else {
      modelPath = candidateModelPath
    }
  }

  let privateGeoPath: string | null = null
  if (layersRes.privateGeo) {
    const candidateGeoPath = `leads/${leadId}/solar-geo-private-${ts}.json`
    const geoJsonBuf = Buffer.from(JSON.stringify(layersRes.privateGeo), "utf8")
    const { error: geoUploadError } = await supabase.storage
      .from(MODEL_BUCKET)
      .upload(candidateGeoPath, geoJsonBuf, {
        contentType: "application/json",
        upsert: true,
      })

    if (geoUploadError) {
      console.error("[solar-layers] private geo upload error:", geoUploadError)
    } else {
      privateGeoPath = candidateGeoPath
    }
  }

  const visuals: GoogleSolarVisualsMetadata = {
    generatedAt: new Date().toISOString(),
    imageryQuality: layersRes.imageryQuality ?? googleSolar.imageryQuality ?? null,
    imageryDate: layersRes.imageryDate ?? googleSolar.imageryDate ?? null,
    radiusMeters: layersRes.radiusMeters ?? (lead.segment === "B2B" ? 60 : 28),
    fluxAnonymizedUrl,
    aerialPrivatePath,
    hasPrivateAerial: Boolean(aerialPrivatePath),
    isolatedMaskAreaM2: layersRes.isolatedMaskAreaM2 ?? null,
    fluxMinKwh: layersRes.fluxMinKwh ?? null,
    fluxMaxKwh: layersRes.fluxMaxKwh ?? null,
    modelPath,
    has3dModel: Boolean(modelPath),
    aerialTexturePath,
    hasAerialTexture: Boolean(aerialTexturePath),
    privateGeoPath,
    hasPrivateGeo: Boolean(privateGeoPath),
    panelsCount: layersRes.panelsCount ?? null,
    defaultPanelsCount: layersRes.defaultPanelsCount ?? null,
  }

  const nextGoogleSolar: GoogleSolarRoofSnapshot = {
    ...googleSolar,
    visuals,
  }

  let nextMeta: Record<string, unknown> = {
    ...existingMeta,
    verifications: {
      ...existingVerifs,
      ...(refreshedSpw && spwVerif ? { walloniaAddress: spwVerif } : {}),
      googleSolar: nextGoogleSolar,
    },
  }

  // Attache la carte thermique anonymisée à la galerie si demandé explicitement ou si galerie vide
  const existingImages = getLeadImagesFromMetadata(nextMeta)
  const shouldAttach =
    requestedAttach === true ||
    (requestedAttach !== false && existingImages.length === 0)

  if (shouldAttach && existingImages.length < MAX_LEAD_IMAGES) {
    const withoutOldSolarFlux = existingImages.filter((u) => !/\/solar-flux-\d+\.png$/i.test(u))
    const nextImages = appendLeadImages(withoutOldSolarFlux, [fluxAnonymizedUrl], {
      makeFirst: withoutOldSolarFlux.length === 0,
    })
    const metaOverrides: Record<string, LeadImageKind> = {
      [fluxAnonymizedUrl]: "real",
    }
    nextMeta = syncLeadImagesMetadata(nextMeta, nextImages, undefined, metaOverrides)
  }

  const { data: updatedLead, error: updateError } = await supabase
    .from("leads")
    .update({
      qualification_metadata: nextMeta,
      updated_at: new Date().toISOString(),
    })
    .eq("id", leadId)
    .select("id, qualification_metadata")
    .single()

  if (updateError || !updatedLead) {
    console.error("[solar-layers] db update error:", updateError)
    return NextResponse.json(
      { error: "Erreur lors de la sauvegarde des visuels Google Solar" },
      { status: 500 }
    )
  }

  revalidateTag("marketplace-feed", "max")
  revalidatePath("/admin/leads")
  revalidatePath("/partenaires/dashboard")

  try {
    await logAudit({
      adminEmail: user.email!,
      action: "lead_google_solar_layers_generated",
      entityType: "lead",
      entityId: leadId,
      details: {
        imageryQuality: visuals.imageryQuality,
        isolatedMaskAreaM2: visuals.isolatedMaskAreaM2,
        hasPrivateAerial: visuals.hasPrivateAerial,
        has3dModel: visuals.has3dModel,
        panelsCount: visuals.panelsCount,
        attachedToGallery: shouldAttach,
      },
    })
  } catch (auditErr) {
    console.error("[solar-layers] audit log failed:", auditErr)
  }

  return NextResponse.json({
    ok: true,
    googleSolar: nextGoogleSolar,
    visuals,
    images: getLeadImagesFromMetadata(updatedLead.qualification_metadata as Record<string, unknown>),
    imageItems: getLeadImageItems(updatedLead),
    qualification_metadata: updatedLead.qualification_metadata,
  })
}
