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

const SPEC = {
  name: "V10_UGC_AUDIT_ACOMPTE_24H_4X5",
  utmContent: "V10_UGC_AUDIT_ACOMPTE_24H_4X5",
  videoFile: "V10_UGC_AUDIT_ACOMPTE_24H_4X5.mp4",
  thumbFile: "C5_THUMB_4x5.jpg",
  link: "https://www.aegissolaire.com/verifier-mon-devis",
  ctaType: "LEARN_MORE",
  headline: "Vérifiez votre devis avant acompte",
  description: "Audit gratuit 24 h · 100 % confidentiel",
  primaryText:
    "Vous avez déjà un devis solaire en main et on vous presse de verser l'acompte ?\n\nAvant de virer 1 €, faites contrôler gratuitement votre devis en 24 h ouvrées par la Cellule Technique Aegis Solaire : prix au kWc, matériel Tier-1, agrément RESCERT et conformité RGIE.\n\n• Document 100 % confidentiel (jamais transmis aux concurrents)\n• Option contre-offre limitée à 2 installateurs RESCERT max\n• 100 % gratuit · 0 centre d'appels · 1er contact écrit 👇",
}

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const shouldActivate = args.has("--activate")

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
  console.log("=== DÉPLOIEMENT META ADS V10 UGC — CONCEPT #5 AUDIT AVANT ACOMPTE ===")
  console.log(`Mode : ${shouldApply ? "APPLY (production Meta)" : "DRY-RUN"}\n`)

  const vp = path.join(CREATIVES_DIR, SPEC.videoFile)
  const tp = path.join(CREATIVES_DIR, SPEC.thumbFile)
  if (!fs.existsSync(vp)) throw new Error(`Vidéo introuvable: ${vp}`)
  if (!fs.existsSync(tp)) throw new Error(`Miniature introuvable: ${tp}`)
  console.log(
    `✓ Fichiers prêts : ${SPEC.videoFile} (${(fs.statSync(vp).size / 1024 / 1024).toFixed(2)} MB) + ${SPEC.thumbFile} -> ${SPEC.link}`
  )

  const [camp, adsRes] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(`${ADSET_FEED_ID}/ads`, { fields: "id,name,status,effective_status", limit: "100" }),
  ])
  const existingAd = (adsRes.data || []).find((a) => a.name === SPEC.name)
  console.log(`\nCampagne : ${camp.name} [${camp.status}] (${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j)`)
  console.log(`AdSet    : BXL_BW_Namur_Proprietaires_45-64_FBFeed (${ADSET_FEED_ID})`)

  if (!shouldApply) {
    console.log(
      existingAd
        ? `• Annonce existante : ${existingAd.name} (${existingAd.id}) [${existingAd.status}/${existingAd.effective_status}]`
        : `• Annonce à créer : ${SPEC.name} [${shouldActivate ? "ACTIVE" : "PAUSED"}]`
    )
    console.log("\n[DRY-RUN] Aucune mutation envoyée. Relancez avec --apply.")
    return
  }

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

  const targetStatus = shouldActivate ? "ACTIVE" : "PAUSED"
  let adId
  if (existingAd) {
    const upd = await postMeta(existingAd.id, {
      creative: { creative_id: creativeJson.id },
      status: targetStatus,
    })
    if (upd.error) throw new Error(`Mise à jour ad ${existingAd.id}: ${JSON.stringify(upd.error)}`)
    adId = existingAd.id
    console.log(`  ✓ Annonce mise à jour in-place : ${SPEC.name} (${adId}) [${targetStatus}]`)
  } else {
    const adJson = await postMeta(`${AD_ACCOUNT_ID}/ads`, {
      name: SPEC.name,
      adset_id: ADSET_FEED_ID,
      creative: { creative_id: creativeJson.id },
      tracking_specs: [{ "action.type": ["offsite_conversion"], fb_pixel: [PIXEL_ID] }],
      status: targetStatus,
    })
    if (adJson.error) throw new Error(`Création ad ${SPEC.name}: ${JSON.stringify(adJson.error)}`)
    adId = adJson.id
    console.log(`  ✓ Annonce publiée ${targetStatus} : ${SPEC.name} (${adId})`)
  }

  const [campAfter, adAfter] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,effective_status,daily_budget" }),
    fetchMeta(adId, { fields: "name,status,effective_status,creative{id,name}" }),
  ])

  console.log("\n=== ÉTAT FINAL META ADS V10 AUDIT ===")
  console.log(`Campagne : ${campAfter.name} [${campAfter.status}/${campAfter.effective_status}] (${(Number(campAfter.daily_budget) / 100).toFixed(2)} EUR/j)`)
  console.log(
    `Ad       : ${adAfter.name} (${adAfter.id}) [${adAfter.status}/${adAfter.effective_status}] | creative=${adAfter.creative?.id} | videoId=${videoId} | thumbHash=${thumbHash}`
  )
}

main().catch((err) => {
  console.error("Erreur fatale deploy-meta-v10-audit:", err)
  process.exit(1)
})
