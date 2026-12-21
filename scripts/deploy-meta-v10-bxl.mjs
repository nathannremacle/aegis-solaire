import fs from "node:fs"
import path from "node:path"

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const p = path.resolve(process.cwd(), file)
    if (!fs.existsSync(p)) continue
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([^#=\s]+)\s*=\s*(.*)\s*$/)
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "")
      }
    }
  }
}

loadEnv()

const ACCESS_TOKEN = process.env.META_MARKETING_TOKEN
const AD_ACCOUNT_ID = "act_1596485538374624"
const CAMPAIGN_ID = "120251604763090465"
const PAGE_ID = "1135722802965073"
const INSTAGRAM_USER_ID = "17841416430125462"
const PIXEL_ID = "1672474437601117"
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v10-ugc")

const ADSET_NAME = "BXL_Only_Proprietaires_45-64_FBFeed"

const SPEC = {
  name: "V10_UGC_BXL_BRUGEL_6800_4X5",
  utmContent: "V10_UGC_BXL_BRUGEL_6800_4X5",
  videoFile: "V10_UGC_BXL_BRUGEL_6800_4X5.mp4",
  thumbFile: "C4_THUMB_4x5.jpg",
  link: "https://www.aegissolaire.com/devis-panneaux-solaires",
  ctaType: "LEARN_MORE",
  headline: "Bruxelles : ne perdez pas 6 800 €",
  description: "RESCERT 2026 vérifié · 3 devis · 45 s",
  primaryText:
    "Propriétaire à Bruxelles (1000–1299) ? Depuis janvier 2026, la règle BRUGEL sur Sibelga est stricte : sans installateur certifié RESCERT valide = 0 € de Certificats Verts.\n\nPour 5 kWc (2,055 CV/MWh), cela représente ~6 800 € sur 10 ans en plus de vos économies d'électricité. Aegis Solaire vérifie l'agrément RESCERT en amont et met jusqu'à 3 installateurs bruxellois en concurrence sur un cahier des charges Tier-1 strict.\n\n• 100 % gratuit · 1er contact par écrit · Arrêt 1 clic\n• Vérifiez votre éligibilité et vos 3 offres en 45 s 👇",
}

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const shouldActivateBxl = args.has("--activate-bxl")

async function fetchMeta(endpoint, params = {}) {
  const url = new URL(`https://graph.facebook.com/v22.0/${endpoint}`)
  url.searchParams.set("access_token", ACCESS_TOKEN)
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v))
  }
  const res = await fetch(url)
  return res.json()
}

async function postMeta(endpoint, fields) {
  const body = new URLSearchParams({ access_token: ACCESS_TOKEN })
  for (const [k, v] of Object.entries(fields)) {
    body.set(k, typeof v === "string" ? v : JSON.stringify(v))
  }
  const res = await fetch(`https://graph.facebook.com/v22.0/${endpoint}`, {
    method: "POST",
    body,
  })
  return res.json()
}

async function uploadImageAsset(filePath, filename) {
  const bytes = fs.readFileSync(filePath).toString("base64")
  const json = await postMeta(`${AD_ACCOUNT_ID}/adimages`, { name: filename, bytes })
  if (json.error) {
    throw new Error(`Upload thumbnail ${filename}: ${json.error.message} (code ${json.error.code})`)
  }
  const imagesObj = json.images || {}
  const firstKey = Object.keys(imagesObj)[0]
  return imagesObj[firstKey]?.hash || imagesObj[filename]?.hash
}

async function uploadVideoAsset(filePath, filename) {
  const formData = new FormData()
  formData.append("access_token", ACCESS_TOKEN)
  formData.append("title", filename)
  formData.append("source", new Blob([fs.readFileSync(filePath)], { type: "video/mp4" }), filename)
  const res = await fetch(`https://graph.facebook.com/v22.0/${AD_ACCOUNT_ID}/advideos`, {
    method: "POST",
    body: formData,
  })
  const json = await res.json()
  if (json.error) {
    throw new Error(`Upload video ${filename}: ${json.error.message} (code ${json.error.code})`)
  }
  return json.id
}

async function waitForVideoReady(videoId) {
  for (let attempt = 0; attempt < 48; attempt++) {
    const j = await fetchMeta(videoId, { fields: "status" })
    const videoStatus = j.status?.video_status
    if (videoStatus === "ready") return true
    if (videoStatus === "error") {
      throw new Error(`Traitement vidéo Meta en échec (${videoId}): ${JSON.stringify(j.status)}`)
    }
    await new Promise((r) => setTimeout(r, 2500))
  }
  throw new Error(`Timeout encodage vidéo Meta (${videoId})`)
}

async function main() {
  console.log("=== DÉPLOIEMENT META ADS V10 UGC — CONCEPT #4 BRUXELLES (BRUGEL 2026) ===")
  console.log(`Mode : ${shouldApply ? "APPLY (production Meta)" : "DRY-RUN"}\n`)

  const vp = path.join(CREATIVES_DIR, SPEC.videoFile)
  const tp = path.join(CREATIVES_DIR, SPEC.thumbFile)
  if (!fs.existsSync(vp)) throw new Error(`Vidéo introuvable: ${vp}`)
  if (!fs.existsSync(tp)) throw new Error(`Miniature introuvable: ${tp}`)
  console.log(
    `✓ Fichiers prêts : ${SPEC.videoFile} (${(fs.statSync(vp).size / 1024 / 1024).toFixed(2)} MB) + ${SPEC.thumbFile} -> ${SPEC.link}`
  )

  const [camp, adsetsRes] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(`${CAMPAIGN_ID}/adsets`, { fields: "id,name,status,effective_status", limit: "50" }),
  ])
  console.log(`\nCampagne : ${camp.name} [${camp.status}] (${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j)`)
  let bxlAdset = (adsetsRes.data || []).find((a) => a.name === ADSET_NAME)

  if (!shouldApply) {
    console.log(
      bxlAdset
        ? `• AdSet existant : ${bxlAdset.name} (${bxlAdset.id}) [${bxlAdset.status}/${bxlAdset.effective_status}]`
        : `• AdSet à créer : ${ADSET_NAME} (Bruxelles 296 uniquement, 45-64, FB Feed, PAUSED)`
    )
    console.log("\n[DRY-RUN] Aucune mutation envoyée. Relancez avec --apply.")
    return
  }

  if (!bxlAdset) {
    const targeting = {
      age_min: 45,
      age_max: 64,
      geo_locations: {
        regions: [{ key: "296" }], // Bruxelles-Capitale uniquement (1000-1299)
        location_types: ["home"],
      },
      excluded_geo_locations: {
        regions: [{ key: "4136" }, { key: "4137" }], // Exclut Flandre et Wallonie
        countries: ["LU"],
      },
      publisher_platforms: ["facebook"],
      facebook_positions: ["feed"],
      targeting_automation: { advantage_audience: 0 },
    }

    const createAdset = await postMeta(`${AD_ACCOUNT_ID}/adsets`, {
      campaign_id: CAMPAIGN_ID,
      name: ADSET_NAME,
      optimization_goal: "OFFSITE_CONVERSIONS",
      billing_event: "IMPRESSIONS",
      promoted_object: { pixel_id: PIXEL_ID, custom_event_type: "LEAD" },
      attribution_spec: [
        { event_type: "CLICK_THROUGH", window_days: 7 },
        { event_type: "VIEW_THROUGH", window_days: 1 },
        { event_type: "ENGAGED_VIDEO_VIEW", window_days: 1 },
      ],
      targeting,
      status: shouldActivateBxl ? "ACTIVE" : "PAUSED",
    })
    if (createAdset.error) {
      throw new Error(`Création AdSet ${ADSET_NAME}: ${JSON.stringify(createAdset.error)}`)
    }
    bxlAdset = { id: createAdset.id, name: ADSET_NAME }
    console.log(
      `✓ AdSet créé : ${ADSET_NAME} (${bxlAdset.id}) [${shouldActivateBxl ? "ACTIVE" : "PAUSED"}] (Bruxelles 296 uniquement)`
    )
  } else if (shouldActivateBxl && bxlAdset.status !== "ACTIVE") {
    const act = await postMeta(bxlAdset.id, { status: "ACTIVE" })
    if (act.error) throw new Error(`Activation AdSet ${bxlAdset.id}: ${JSON.stringify(act.error)}`)
    console.log(`✓ AdSet ${ADSET_NAME} (${bxlAdset.id}) passé en ACTIVE`)
  } else {
    console.log(`• AdSet existant réutilisé : ${ADSET_NAME} (${bxlAdset.id}) [${bxlAdset.status}]`)
  }

  const adsRes = await fetchMeta(`${bxlAdset.id}/ads`, {
    fields: "id,name,status,effective_status,creative{id,name}",
    limit: "50",
  })
  const existingAd = (adsRes.data || []).find((a) => a.name === SPEC.name)

  console.log(`\n↑ Upload miniature ${SPEC.thumbFile}...`)
  const thumbHash = await uploadImageAsset(tp, SPEC.thumbFile)
  console.log(`  thumbHash=${thumbHash}`)

  console.log(`↑ Upload vidéo ${SPEC.videoFile}...`)
  const videoId = await uploadVideoAsset(vp, SPEC.videoFile)
  console.log(`  videoId=${videoId} (attente encodage Meta...)`)
  await waitForVideoReady(videoId)
  console.log(`  ✓ Vidéo encodée et prête (${videoId})`)

  const urlTags = `utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content=${SPEC.utmContent}&utm_term={{placement}}`
  const creativeJson = await postMeta(`${AD_ACCOUNT_ID}/adcreatives`, {
    name: `${SPEC.name}_SUBS_CREATIVE`,
    object_story_spec: {
      page_id: PAGE_ID,
      instagram_user_id: INSTAGRAM_USER_ID,
      video_data: {
        video_id: videoId,
        image_hash: thumbHash,
        message: SPEC.primaryText,
        title: SPEC.headline,
        link_description: SPEC.description,
        call_to_action: {
          type: SPEC.ctaType,
          value: { link: SPEC.link },
        },
      },
    },
    url_tags: urlTags,
  })
  if (creativeJson.error) {
    throw new Error(`Création adcreative ${SPEC.name}: ${JSON.stringify(creativeJson.error)}`)
  }

  let adId
  if (existingAd) {
    const upd = await postMeta(existingAd.id, {
      creative: { creative_id: creativeJson.id },
      status: "ACTIVE",
    })
    if (upd.error) throw new Error(`Mise à jour ad ${existingAd.id}: ${JSON.stringify(upd.error)}`)
    adId = existingAd.id
    console.log(`  ✓ Annonce mise à jour in-place : ${SPEC.name} (${adId})`)
  } else {
    const adJson = await postMeta(`${AD_ACCOUNT_ID}/ads`, {
      name: SPEC.name,
      adset_id: bxlAdset.id,
      creative: { creative_id: creativeJson.id },
      tracking_specs: [{ "action.type": ["offsite_conversion"], fb_pixel: [PIXEL_ID] }],
      status: "ACTIVE",
    })
    if (adJson.error) throw new Error(`Création ad ${SPEC.name}: ${JSON.stringify(adJson.error)}`)
    adId = adJson.id
    console.log(`  ✓ Annonce publiée ACTIVE : ${SPEC.name} (${adId})`)
  }

  const [campAfter, adsetAfter, adAfter] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,effective_status,daily_budget" }),
    fetchMeta(bxlAdset.id, { fields: "name,status,effective_status,targeting" }),
    fetchMeta(adId, { fields: "name,status,effective_status,creative{id,name}" }),
  ])

  console.log("\n=== ÉTAT FINAL META ADS V10 BXL ===")
  console.log(`Campagne : ${campAfter.name} [${campAfter.status}/${campAfter.effective_status}] (${(Number(campAfter.daily_budget) / 100).toFixed(2)} EUR/j)`)
  console.log(
    `AdSet    : ${adsetAfter.name} (${adsetAfter.id}) [${adsetAfter.status}/${adsetAfter.effective_status}] | regions=${JSON.stringify(adsetAfter.targeting?.geo_locations?.regions)} | excl=${JSON.stringify(adsetAfter.targeting?.excluded_geo_locations?.regions)}`
  )
  console.log(
    `Ad       : ${adAfter.name} (${adAfter.id}) [${adAfter.status}/${adAfter.effective_status}] | creative=${adAfter.creative?.id} | videoId=${videoId} | thumbHash=${thumbHash}`
  )
}

main().catch((err) => {
  console.error("Erreur fatale deploy-meta-v10-bxl:", err)
  process.exit(1)
})
