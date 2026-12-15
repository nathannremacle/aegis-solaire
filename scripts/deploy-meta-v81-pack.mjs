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
const BASE_URL = "https://www.aegissolaire.com/devis-panneaux-solaires"
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v8")
const TARGET_DAILY_BUDGET_CENTS = 2000 // 20,00 EUR/jour concentrés sur V8_AD1 + 2 variantes V8.1

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isDryRun = args.has("--dry-run") || !shouldApply

// Gagnant V8 protégé intact + 2 itérations V8.1 orientées CTR lien (au-dessus du pli + sticker action)
const PRESERVED_WINNER_NAMES = new Set(["V8_AD1_DEVIS_CLOSEUP_5340_4X5"])

const V81_ADS_SPEC = [
  {
    name: "V8_1_AD1_CLOSEUP_ACTION_4X5",
    file: "V8_1_AD1_CLOSEUP_ACTION_4X5.png",
    utmContent: "V8_1_AD1_CLOSEUP_ACTION_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "Testez votre devis en 45 s (RESCERT)",
    description: "Gratuit · 0 centre d'appels",
    primaryText:
      "Devis solaire à 6 790 € ? Vérifiez en 45 s si vous payez 1 450 € de trop (3 offres RESCERT comparées) 👇\n\nÀ matériel Tier-1 identique (12 panneaux 5 kWc, pose, RGIE et TVA 6 % incluse), un commercial isolé laisse sa marge au maximum.\n\nAegis Solaire est de votre côté :\n→ Jusqu’à 3 installateurs agréés RESCERT mis en concurrence sur le même cahier des charges\n→ En moyenne -18 % sur la facture finale sans aucun compromis matériel\n→ Contrôle gratuit de votre devis avant tout acompte\n→ 100 % gratuit · 0 centre d’appels · 1er contact écrit respecté · Arrêt en 1 clic",
  },
  {
    name: "V8_1_AD2_STABILO_ACTION_4X5",
    file: "V8_1_AD2_STABILO_ACTION_4X5.png",
    utmContent: "V8_1_AD2_STABILO_ACTION_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "3 devis RESCERT dès 5 340 € (-18 %)",
    description: "Gratuit · 1er contact écrit",
    primaryText:
      "Même maison, mêmes 12 panneaux : 5 340 € vs 6 790 €. Simulez votre juste prix RESCERT en 45 s 👇\n\nPourquoi un écart de 1 450 € en Wallonie et à Bruxelles ? Quand les installateurs savent qu’ils sont comparés à armes égales sur un cahier des charges Tier-1 identique, ils baissent leur marge dès le premier devis.\n\n• Jusqu’à 3 offres RESCERT comparées sans rogner sur la qualité\n• Contrôle gratuit de votre devis avant tout acompte\n• 100 % gratuit · 0 centre d’appels · 1er contact écrit respecté · Arrêt en 1 clic",
  },
]

const KEEP_ACTIVE_NAMES = new Set([
  ...PRESERVED_WINNER_NAMES,
  ...V81_ADS_SPEC.map((s) => s.name),
])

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

async function fetchHighLiquidityZips() {
  const prefixes = ["13", "14", "50", "51", "53", "55", "56"]
  const zipMap = new Map()
  for (const prefix of prefixes) {
    const json = await fetchMeta("search", {
      type: "adgeolocation",
      location_types: JSON.stringify(["zip"]),
      country_code: "BE",
      q: prefix,
      limit: "1000",
    })
    if (json.error) {
      throw new Error(`Meta search zips (${prefix}): ${JSON.stringify(json.error)}`)
    }
    for (const item of json.data || []) {
      if (item.type === "zip" && /^(13|14|50|51|53|55|56)\d{2}$/.test(item.name)) {
        zipMap.set(item.key, { key: item.key, name: item.name })
      }
    }
  }
  return [...zipMap.values()]
}

async function listExistingAdsInAdSet() {
  const json = await fetchMeta(`${ADSET_FEED_ID}/ads`, {
    fields: "id,name,status,effective_status,creative{id,name,url_tags}",
    limit: "100",
  })
  if (json.error) {
    throw new Error(`Lecture ads AdSet ${ADSET_FEED_ID}: ${json.error.message}`)
  }
  const byName = new Map()
  for (const ad of json.data || []) {
    byName.set(ad.name, ad)
  }
  return { list: json.data || [], byName }
}

async function uploadImageAsset(filePath, filename) {
  const bytes = fs.readFileSync(filePath).toString("base64")
  const json = await postMeta(`${AD_ACCOUNT_ID}/adimages`, {
    name: filename,
    bytes,
  })
  if (json.error) {
    throw new Error(`Upload image ${filename}: ${json.error.message} (code ${json.error.code})`)
  }
  const imagesObj = json.images || {}
  const firstKey = Object.keys(imagesObj)[0]
  return imagesObj[firstKey]?.hash || imagesObj[filename]?.hash
}

async function createAdWithCreative(spec, imageHash) {
  const urlTags = `utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content=${spec.utmContent}&utm_term={{placement}}`

  const objectStorySpec = {
    page_id: PAGE_ID,
    instagram_user_id: INSTAGRAM_USER_ID,
    link_data: {
      image_hash: imageHash,
      link: BASE_URL,
      caption: "aegissolaire.com",
      message: spec.primaryText,
      name: spec.headline,
      description: spec.description,
      call_to_action: {
        type: spec.ctaType,
        value: { link: BASE_URL },
      },
    },
  }

  const creativeJson = await postMeta(`${AD_ACCOUNT_ID}/adcreatives`, {
    name: `${spec.name}_CREATIVE`,
    object_story_spec: JSON.stringify(objectStorySpec),
    url_tags: urlTags,
  })
  if (creativeJson.error) {
    return { ok: false, stage: "adcreative", error: creativeJson.error }
  }

  const adJson = await postMeta(`${AD_ACCOUNT_ID}/ads`, {
    name: spec.name,
    adset_id: ADSET_FEED_ID,
    creative: JSON.stringify({ creative_id: creativeJson.id }),
    tracking_specs: JSON.stringify([{ "action.type": ["offsite_conversion"], fb_pixel: [PIXEL_ID] }]),
    status: spec.targetStatus,
  })
  if (adJson.error) {
    return { ok: false, stage: "ad", creativeId: creativeJson.id, error: adJson.error }
  }

  return { ok: true, creativeId: creativeJson.id, adId: adJson.id, status: spec.targetStatus }
}

async function main() {
  console.log("═══ DÉPLOIEMENT META ADS PACK V8.1 (ITÉRATIONS HAUT CTR LIEN + PROTECTION V8_AD1) ═══")
  console.log(`Mode : ${isDryRun ? "DRY-RUN (aucune mutation)" : "APPLY (déploiement production live)"}\n`)

  for (const spec of V81_ADS_SPEC) {
    const p = path.join(CREATIVES_DIR, spec.file)
    if (!fs.existsSync(p)) {
      throw new Error(`Fichier créatif manquant : ${p}`)
    }
    const stat = fs.statSync(p)
    const firstFold = spec.primaryText.split("\n")[0]
    console.log(
      `✓ Asset prêt : ${spec.file} (${(stat.size / 1024).toFixed(0)} Ko) | fold1="${firstFold}" (${firstFold.length} car.) | headline="${spec.headline}" (${spec.headline.length} car.) | desc="${spec.description}" (${spec.description.length} car.)`
    )
  }
  console.log("")

  const [camp, adsetBefore, existingBefore, highLiquidityZips] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(ADSET_FEED_ID, { fields: "name,status,effective_status,targeting" }),
    listExistingAdsInAdSet(),
    fetchHighLiquidityZips(),
  ])

  const targetSpecLiquidity = {
    age_min: 30,
    age_max: 64,
    geo_locations: {
      regions: [{ key: "296" }], // Bruxelles-Capitale
      zips: highLiquidityZips.map((z) => ({ key: z.key })),
      location_types: ["home"], // Verrouillé sur résidents uniquement (évite débordements Hainaut via frequently_in)
    },
    excluded_geo_locations: {
      regions: [{ key: "4136" }], // Flandre
      countries: ["LU"],
    },
    publisher_platforms: ["facebook", "instagram"],
    facebook_positions: ["feed"],
    instagram_positions: ["stream"],
    targeting_automation: {
      advantage_audience: 0,
    },
  }

  const adsToPause = existingBefore.list.filter(
    (ad) => ad.status === "ACTIVE" && !KEEP_ACTIVE_NAMES.has(ad.name)
  )

  console.log(`Campagne   : ${camp.name} [${camp.status}] | Budget=${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet      : ${adsetBefore.name} [${adsetBefore.status}/${adsetBefore.effective_status}] | location_types=${JSON.stringify(adsetBefore.targeting?.geo_locations?.location_types || [])} -> ["home"] | Zips=${highLiquidityZips.length}`
  )
  console.log(`PROTÉGÉE   : V8_AD1_DEVIS_CLOSEUP_5340_4X5 (reste ACTIVE sans modification)`)
  console.log(
    `À PAUSE    : ${adsToPause.length} annonce(s) -> ${adsToPause.map((a) => `${a.name} (${a.id})`).join(", ") || "aucune"}`
  )
  console.log(`À ACTIVER  : ${V81_ADS_SPEC.length} annonces V8.1 -> ${V81_ADS_SPEC.map((s) => s.name).join(", ")}\n`)

  if (isDryRun) {
    console.log("[DRY-RUN] Aucune écriture effectuée. Lancez avec --apply pour publier sur Meta.")
    return
  }

  // 1. Verrouiller location_types=["home"] sur BXL + 136 zips BW & Namur
  const adSetUpd = await postMeta(ADSET_FEED_ID, {
    name: "BXL_BW_Namur_Proprietaires_30-64",
    targeting: targetSpecLiquidity,
    status: "ACTIVE",
  })
  if (adSetUpd.error) {
    throw new Error(`Erreur update AdSet ${ADSET_FEED_ID}: ${JSON.stringify(adSetUpd.error)}`)
  }
  console.log(`✓ AdSet ${ADSET_FEED_ID} verrouillé sur location_types=["home"] (BXL + ${highLiquidityZips.length} zips BW/Namur)`)

  // 2. Garantir daily_budget à 20,00 EUR/j
  if (Number(camp.daily_budget) !== TARGET_DAILY_BUDGET_CENTS) {
    const budUpd = await postMeta(CAMPAIGN_ID, { daily_budget: String(TARGET_DAILY_BUDGET_CENTS) })
    if (budUpd.error) {
      throw new Error(`Erreur budget campagne: ${JSON.stringify(budUpd.error)}`)
    }
    console.log("✓ Budget campagne aligné sur 20,00 EUR/j")
  } else {
    console.log("✓ Budget campagne déjà à 20,00 EUR/j")
  }

  // 3. Mettre en PAUSE V8_AD2 et V8_AD3 (et toute autre annonce active hors V8_AD1 / V8.1)
  for (const oldAd of adsToPause) {
    const pRes = await postMeta(oldAd.id, { status: "PAUSED" })
    if (pRes.error) {
      throw new Error(`Erreur pause ${oldAd.name} (${oldAd.id}): ${JSON.stringify(pRes.error)}`)
    }
    console.log(`✓ PAUSED : ${oldAd.name} (${oldAd.id})`)
  }

  // 4. Upload images + création idempotente et activation des 2 annonces V8.1
  for (const spec of V81_ADS_SPEC) {
    const existing = existingBefore.byName.get(spec.name)
    if (existing) {
      if (existing.status !== spec.targetStatus) {
        await postMeta(existing.id, { status: spec.targetStatus })
      }
      console.log(`↺ Déjà présente : ${spec.name} (${existing.id}) -> ${spec.targetStatus}`)
      continue
    }

    const fullPath = path.join(CREATIVES_DIR, spec.file)
    const imageHash = await uploadImageAsset(fullPath, spec.file)
    console.log(`✓ Image téléversée : ${spec.file} -> hash=${imageHash}`)

    const res = await createAdWithCreative(spec, imageHash)
    if (!res.ok) {
      throw new Error(`Échec création ${spec.name} (${res.stage}): ${JSON.stringify(res.error)}`)
    }
    console.log(`✓ Annonce ACTIVE créée : ${spec.name} -> ad_id=${res.adId} (creative=${res.creativeId})`)
  }

  // 5. Relecture finale pour preuve
  const [afterCamp, afterAdset, afterAds] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(ADSET_FEED_ID, { fields: "name,status,effective_status,targeting" }),
    listExistingAdsInAdSet(),
  ])

  const activeAfter = afterAds.list.filter((a) => a.status === "ACTIVE")
  console.log("\n═══ ÉTAT FINAL VÉRIFIÉ EN PRODUCTION META (V8.1) ═══")
  console.log(`Campagne : ${afterCamp.name} [${afterCamp.status}] | Budget=${(Number(afterCamp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${afterAdset.name} [${afterAdset.status}/${afterAdset.effective_status}] | location_types=${JSON.stringify(afterAdset.targeting?.geo_locations?.location_types || [])} | Zips=${(afterAdset.targeting?.geo_locations?.zips || []).length}`
  )
  console.log(`Annonces ACTIVE (${activeAfter.length}) :`)
  for (const ad of activeAfter) {
    console.log(` - [${ad.status}/${ad.effective_status}] ${ad.name} (${ad.id}) | url_tags=${ad.creative?.url_tags || "N/A"}`)
  }
}

main().catch((err) => {
  console.error("Erreur fatale deploy-meta-v81-pack:", err)
  process.exit(1)
})
