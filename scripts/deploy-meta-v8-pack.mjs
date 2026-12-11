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
const TARGET_DAILY_BUDGET_CENTS = 2000 // 20,00 EUR/jour concentrés sur 3 créas V8

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isDryRun = args.has("--dry-run") || !shouldApply

// Phase 1 V8 : 3 créas natives / pattern-interrupt uniquement (pas de dilution du budget 20 €/j)
const V8_ADS_SPEC = [
  {
    name: "V8_AD1_DEVIS_CLOSEUP_5340_4X5",
    file: "V8_RAW_DEVIS_CLOSEUP_5340_4X5.jpg",
    utmContent: "V8_AD1_DEVIS_CLOSEUP_5340_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "5 340 € au lieu de 6 790 € (5 kWc)",
    description: "3 devis RESCERT · 100 % gratuit · 45 s",
    primaryText:
      "Un premier devis à 6 790 € pour 12 panneaux solaires ?\nÀ matériel Tier-1 identique, le juste prix RESCERT tourne autour de 5 340 €.\n\nPourquoi un tel écart sur une même toiture en Wallonie ou à Bruxelles ? Parce qu’un commercial qui sait qu’il est seul sur votre dossier laisse sa marge au maximum.\n\nAegis Solaire est de votre côté :\n→ Jusqu’à 3 installateurs agréés RESCERT mis en concurrence sur le même cahier des charges (Tier-1, pose, RGIE, TVA 6 % incluse)\n→ En moyenne -18 % sur la facture finale (1 450 € à 1 850 € d’écart constaté)\n→ Contrôle gratuit de votre devis avant tout acompte\n→ 100 % gratuit · 0 centre d’appels · 1er contact écrit respecté · Arrêt en 1 clic\n\nPas besoin de connaître vos kWh : indiquez simplement votre facture mensuelle d’électricité (45 s) 👇",
  },
  {
    name: "V8_AD2_NOTE_IPHONE_5340_4X5",
    file: "V9_NOTE_IPHONE_NATIVE_1080x1350.png",
    utmContent: "V8_AD2_NOTE_IPHONE_5340_4X5",
    targetStatus: "ACTIVE",
    ctaType: "LEARN_MORE",
    headline: "Ne signez pas avant de comparer 3 prix",
    description: "1er contact écrit · Contrôle gratuit",
    primaryText:
      "Un commercial vous pousse à signer votre acompte solaire avant le 31 décembre ?\nPrenez 45 secondes pour vérifier le vrai prix RESCERT avant de virer 1 €.\n\nEn fin d’année, beaucoup de propriétaires signent trop vite par peur de rater une remise. Sauf qu’un devis sans mise en concurrence inclut presque toujours ~18 % de marge en trop :\n• 5 kWc (12 panneaux Tier-1, TVA 6 %) : 5 340 € comparé vs 6 790 € isolé (-1 450 €)\n• 5,3 kWc + batterie 10 kWh : ~7 600 € comparé vs 9 450 € isolé (-1 850 €)\n\nAegis Solaire met jusqu’à 3 installateurs certifiés RESCERT face à face sur le même cahier des charges, et vérifie gratuitement votre devis avant signature.\n\n100 % gratuit · 0 centre d’appels · 1er contact écrit respecté · Arrêt en 1 clic 👇",
  },
  {
    name: "V8_AD3_FACTURE_BATTERIE_4X5",
    file: "V8_RAW_FACTURE_HIVER_BATTERIE_4X5.jpg",
    utmContent: "V8_AD3_FACTURE_BATTERIE_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "Solaire + batterie 10 kWh : ~7 600 €",
    description: "-1 850 € en moyenne · 0 centre d'appels",
    primaryText:
      "Acompte d’électricité de décembre qui fait mal ?\nAvant d’installer solaire + batterie 10 kWh, regardez l’écart réel : ~7 600 € vs 9 450 €.\n\nSur un pack 12 panneaux Tier-1 (5,3 kWc) + batterie domestique 10 kWh (pose, RGIE et TVA 6 % compris), mettre jusqu’à 3 installateurs agréés RESCERT en concurrence sur le même cahier des charges fait économiser ~1 850 € dès l’achat, sans aucun compromis matériel.\n\n• 100 % gratuit et sans engagement\n• Contrôle gratuit de votre devis avant acompte\n• 0 centre d’appels · 1er contact écrit respecté · Arrêt en 1 clic\n\nSélectionnez simplement votre tranche de facture mensuelle en 45 s 👇",
  },
]

const V8_NAMES = new Set(V8_ADS_SPEC.map((s) => s.name))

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
  console.log("═══ DÉPLOIEMENT META ADS PACK V8 (3 CRÉAS NATIVES / PATTERN-INTERRUPT) ═══")
  console.log(`Mode : ${isDryRun ? "DRY-RUN (aucune mutation)" : "APPLY (déploiement production live)"}\n`)

  for (const spec of V8_ADS_SPEC) {
    const p = path.join(CREATIVES_DIR, spec.file)
    if (!fs.existsSync(p)) {
      throw new Error(`Fichier créatif manquant : ${p}`)
    }
    const stat = fs.statSync(p)
    console.log(
      `✓ Asset prêt : ${spec.file} (${(stat.size / 1024).toFixed(0)} Ko) | headline="${spec.headline}" (${spec.headline.length} car.) | desc="${spec.description}" (${spec.description.length} car.) | CTA=${spec.ctaType}`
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
      location_types: ["home"],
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

  const activeLegacyAds = existingBefore.list.filter(
    (ad) => ad.status === "ACTIVE" && !V8_NAMES.has(ad.name)
  )

  console.log(`Campagne : ${camp.name} [${camp.status}] | Budget=${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${adsetBefore.name} [${adsetBefore.status}/${adsetBefore.effective_status}] | Zones actuelles: regions=${(adsetBefore.targeting?.geo_locations?.regions || []).map((r) => r.name).join(",")}, zips=${(adsetBefore.targeting?.geo_locations?.zips || []).length}`
  )
  console.log(`Cible    : Bruxelles (296) + ${highLiquidityZips.length} zips BW & Namur (13xx-14xx, 50xx-56xx)`)
  console.log(
    `À PAUSE  : ${activeLegacyAds.length} annonce(s) -> ${activeLegacyAds.map((a) => `${a.name} (${a.id})`).join(", ") || "aucune"}`
  )
  console.log(`À ACTIVER: ${V8_ADS_SPEC.length} annonces V8 -> ${V8_ADS_SPEC.map((s) => s.name).join(", ")}\n`)

  if (isDryRun) {
    console.log("[DRY-RUN] Aucune écriture effectuée. Lancez avec --apply pour publier sur Meta.")
    return
  }

  // 1. Verrouiller le ciblage de l'AdSet sur Bruxelles + BW + Namur (Feed FB/IG)
  const adSetUpd = await postMeta(ADSET_FEED_ID, {
    name: "BXL_BW_Namur_Proprietaires_30-64",
    targeting: targetSpecLiquidity,
    status: "ACTIVE",
  })
  if (adSetUpd.error) {
    throw new Error(`Erreur update AdSet ${ADSET_FEED_ID}: ${JSON.stringify(adSetUpd.error)}`)
  }
  console.log(`✓ AdSet ${ADSET_FEED_ID} vérifié -> BXL_BW_Namur_Proprietaires_30-64`)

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

  // 3. Mettre en PAUSE toutes les annonces actives précédentes (V7_*)
  for (const oldAd of activeLegacyAds) {
    const pRes = await postMeta(oldAd.id, { status: "PAUSED" })
    if (pRes.error) {
      throw new Error(`Erreur pause ${oldAd.name} (${oldAd.id}): ${JSON.stringify(pRes.error)}`)
    }
    console.log(`✓ PAUSED : ${oldAd.name} (${oldAd.id})`)
  }

  // 4. Upload images + création idempotente et activation des 3 annonces V8
  for (const spec of V8_ADS_SPEC) {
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
  console.log("\n═══ ÉTAT FINAL VÉRIFIÉ EN PRODUCTION META ═══")
  console.log(`Campagne : ${afterCamp.name} [${afterCamp.status}] | Budget=${(Number(afterCamp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${afterAdset.name} [${afterAdset.status}/${afterAdset.effective_status}] | Regions=${JSON.stringify(afterAdset.targeting?.geo_locations?.regions || [])} | Zips=${(afterAdset.targeting?.geo_locations?.zips || []).length}`
  )
  console.log(`Annonces ACTIVE (${activeAfter.length}) :`)
  for (const ad of activeAfter) {
    console.log(` - [${ad.status}/${ad.effective_status}] ${ad.name} (${ad.id}) | url_tags=${ad.creative?.url_tags || "N/A"}`)
  }
}

main().catch((err) => {
  console.error("Erreur fatale deploy-meta-v8-pack:", err)
  process.exit(1)
})
