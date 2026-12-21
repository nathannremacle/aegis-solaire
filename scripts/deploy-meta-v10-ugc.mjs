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
const ADSET_FEED_ID = "120251604763100465"
const PAGE_ID = "1135722802965073"
const INSTAGRAM_USER_ID = "17841416430125462"
const PIXEL_ID = "1672474437601117"
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v10-ugc")

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const shouldActivateCampaign = args.has("--activate-campaign")

const V10_UGC_SPECS = [
  {
    name: "V10_UGC_POV_DEVIS_5340_4X5",
    utmContent: "V10_UGC_POV_DEVIS_5340_4X5",
    videoFile: "V10_UGC_POV_DEVIS_5340_4X5.mp4",
    thumbFile: "C1_THUMB_4x5.jpg",
    link: "https://www.aegissolaire.com/devis-panneaux-solaires",
    ctaType: "GET_QUOTE",
    headline: "5 340 € au lieu de 6 790 € (5 kWc)",
    description: "3 devis RESCERT · Gratuit · 45 s",
    primaryText:
      "Mêmes 12 panneaux Tier-1 (5 kWc, TVA 6 % maison > 10 ans, pose + RGIE) : 5 340 € comparé vs 6 790 € isolé (-1 450 €).\n\nAegis Solaire ne vend pas de panneaux : nous mettons jusqu'à 3 installateurs certifiés RESCERT de votre région en concurrence sur le même cahier des charges pour faire baisser leur marge d'environ -18 %, sans aucun compromis qualité.\n\n✅ 100 % gratuit, aucun surcoût sur le devis\n✅ 0 centre d'appels · 1er contact écrit respecté · Arrêt 1 clic\n✅ Pas besoin de vos kWh : indiquez juste votre facture mensuelle (45 s) 👇",
  },
  {
    name: "V10_UGC_PIEGE_GRATUIT_4X5",
    utmContent: "V10_UGC_PIEGE_GRATUIT_4X5",
    videoFile: "V10_UGC_PIEGE_GRATUIT_4X5.mp4",
    thumbFile: "C3_THUMB_4x5.jpg",
    link: "https://www.aegissolaire.com/astuce",
    ctaType: "LEARN_MORE",
    headline: "Pourquoi -18 % sans baisse qualité ?",
    description: "0 centre d'appels · 3 pros RESCERT",
    primaryText:
      "« Si Aegis Solaire est 100 % gratuit, c'est quoi le piège ? »\n\nAucun : nous ne vendons pas de panneaux et ne prenons pas de commission cachée sur vos devis. Ce sont les installateurs certifiés RESCERT qui rémunèrent la mise en relation qualifiée — et comme ils savent qu'ils sont mis en concurrence (max 3 pros, matériel Tier-1, RGIE), ils réduisent leur marge d'environ -18 % dès la première offre.\n\n• 0 centre d'appels · 1er contact écrit activé par défaut\n• Arrêt en 1 clic · Contrôle gratuit avant acompte\nSimulez votre juste prix en 45 s (juste votre facture mensuelle) 👇",
  },
]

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
  for (let attempt = 0; attempt < 36; attempt++) {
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

async function createVideoAd(spec, videoId, thumbHash) {
  const urlTags = `utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content=${spec.utmContent}&utm_term={{placement}}`

  const objectStorySpec = {
    page_id: PAGE_ID,
    instagram_user_id: INSTAGRAM_USER_ID,
    video_data: {
      video_id: videoId,
      image_hash: thumbHash,
      message: spec.primaryText,
      title: spec.headline,
      link_description: spec.description,
      call_to_action: {
        type: spec.ctaType,
        value: { link: spec.link },
      },
    },
  }

  const creativeJson = await postMeta(`${AD_ACCOUNT_ID}/adcreatives`, {
    name: `${spec.name}_CREATIVE`,
    object_story_spec: objectStorySpec,
    url_tags: urlTags,
  })
  if (creativeJson.error) {
    throw new Error(`Création adcreative ${spec.name}: ${JSON.stringify(creativeJson.error)}`)
  }

  const adJson = await postMeta(`${AD_ACCOUNT_ID}/ads`, {
    name: spec.name,
    adset_id: ADSET_FEED_ID,
    creative: { creative_id: creativeJson.id },
    tracking_specs: [{ "action.type": ["offsite_conversion"], fb_pixel: [PIXEL_ID] }],
    status: "ACTIVE",
  })
  if (adJson.error) {
    throw new Error(`Création ad ${spec.name}: ${JSON.stringify(adJson.error)}`)
  }

  return { creativeId: creativeJson.id, adId: adJson.id }
}

async function main() {
  console.log("=== DÉPLOIEMENT META ADS V10 UGC (CONCEPT 1 + CONCEPT 3) ===")
  console.log(`Mode : ${shouldApply ? "APPLY (production Meta)" : "DRY-RUN"}\n`)

  for (const spec of V10_UGC_SPECS) {
    const vp = path.join(CREATIVES_DIR, spec.videoFile)
    const tp = path.join(CREATIVES_DIR, spec.thumbFile)
    if (!fs.existsSync(vp)) throw new Error(`Vidéo introuvable: ${vp}`)
    if (!fs.existsSync(tp)) throw new Error(`Miniature introuvable: ${tp}`)
    console.log(
      `✓ Fichier prêt : ${spec.videoFile} (${(fs.statSync(vp).size / 1024 / 1024).toFixed(2)} MB) + ${spec.thumbFile} -> ${spec.link}`
    )
  }

  const [camp, adsBefore] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(`${ADSET_FEED_ID}/ads`, { fields: "id,name,status,effective_status", limit: "100" }),
  ])

  console.log(`\nCampagne : ${camp.name} [${camp.status}] (${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j)`)
  const existingByName = new Map((adsBefore.data || []).map((a) => [a.name, a]))

  if (!shouldApply) {
    console.log("\n[DRY-RUN] Aucune mutation envoyée. Relancez avec --apply.")
    return
  }

  const deployed = []
  for (const spec of V10_UGC_SPECS) {
    const existing = existingByName.get(spec.name)
    if (existing) {
      console.log(`• Annonce ${spec.name} existe déjà (${existing.id}) -> activation ACTIVE...`)
      const upd = await postMeta(existing.id, { status: "ACTIVE" })
      if (upd.error) throw new Error(`Erreur activation ${existing.id}: ${JSON.stringify(upd.error)}`)
      deployed.push({ name: spec.name, adId: existing.id, reused: true })
      continue
    }

    const vp = path.join(CREATIVES_DIR, spec.videoFile)
    const tp = path.join(CREATIVES_DIR, spec.thumbFile)
    console.log(`\n↑ Upload miniature ${spec.thumbFile}...`)
    const thumbHash = await uploadImageAsset(tp, spec.thumbFile)
    console.log(`  thumbHash=${thumbHash}`)

    console.log(`↑ Upload vidéo ${spec.videoFile}...`)
    const videoId = await uploadVideoAsset(vp, spec.videoFile)
    console.log(`  videoId=${videoId} (attente encodage Meta...)`)
    await waitForVideoReady(videoId)
    console.log(`  ✓ Vidéo encodée et prête (${videoId})`)

    const res = await createVideoAd(spec, videoId, thumbHash)
    console.log(`  ✓ Annonce publiée ACTIVE : ${spec.name} (adId=${res.adId}, creativeId=${res.creativeId})`)
    deployed.push({ name: spec.name, videoId, thumbHash, ...res })
  }

  if (shouldActivateCampaign && camp.status !== "ACTIVE") {
    const act = await postMeta(CAMPAIGN_ID, { status: "ACTIVE" })
    if (act.error) throw new Error(`Erreur activation campagne: ${JSON.stringify(act.error)}`)
    console.log(`\n✓ Campagne ${CAMPAIGN_ID} passée en ACTIVE`)
  }

  const [campAfter, adsAfter] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(`${ADSET_FEED_ID}/ads`, { fields: "id,name,status,effective_status", limit: "100" }),
  ])

  console.log("\n=== ÉTAT FINAL META ADS V10 UGC ===")
  console.log(`Campagne : ${campAfter.name} [${campAfter.status}] (${(Number(campAfter.daily_budget) / 100).toFixed(2)} EUR/j)`)
  for (const a of (adsAfter.data || []).filter((x) => x.status === "ACTIVE")) {
    console.log(`  - [${a.status}/${a.effective_status}] ${a.name} (${a.id})`)
  }
}

main().catch((err) => {
  console.error("Erreur fatale deploy-meta-v10-ugc:", err)
  process.exit(1)
})
