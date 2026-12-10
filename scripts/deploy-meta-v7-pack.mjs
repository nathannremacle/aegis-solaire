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
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v7")
const TARGET_DAILY_BUDGET_CENTS = 2000 // 20,00 EUR/jour

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isDryRun = args.has("--dry-run") || !shouldApply

const V7_ADS_SPEC = [
  {
    name: "V7_AD1_ECART_REEL_5KWC_4X5",
    file: "V7_AD1_ECART_REEL_5KWC_4X5.png",
    utmContent: "V7_AD1_ECART_REEL_5KWC_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "3 devis RESCERT comparés : dès 5 340 €",
    description: "12 panneaux Tier-1 · TVA 6 % & RGIE · 0 centre d'appels",
    primaryText:
      "Pourquoi deux voisins paient-ils 1 450 € d'écart pour exactement les mêmes 12 panneaux Tier-1 (5 kWc, pose, RGIE et TVA 6 % inclus) ?\n\nQuand vous demandez un seul devis isolé, le commercial applique sa marge pleine.\n\nSur Aegis Solaire, les installateurs agréés RESCERT de votre secteur (Bruxelles, Brabant wallon, Namur) savent qu'ils sont comparés sur un cahier des charges identique. Résultat : ils réduisent d'eux-mêmes leur marge dès la 1re offre — sans aucun compromis sur la qualité.\n\n✅ 100 % gratuit et sans engagement\n✅ 1er contact par écrit respecté · Arrêt en 1 clic\n✅ Contrôle gratuit de votre devis avant tout acompte 👇",
  },
  {
    name: "V7_AD2_BRUXELLES_BRUGEL_4X5",
    file: "V7_AD2_BRUXELLES_BRUGEL_4X5.png",
    utmContent: "V7_AD2_BRUXELLES_BRUGEL_4X5",
    targetStatus: "ACTIVE",
    ctaType: "LEARN_MORE",
    headline: "Bruxelles 2026 : ~6 800 € de CV Brugel",
    description: "RESCERT obligatoire vérifié · 3 devis gratuits · 45 s",
    primaryText:
      "Propriétaire à Bruxelles (1000–1299) ? Depuis janvier 2026, la règle BRUGEL est stricte : sans installateur certifié RESCERT, vous perdez le droit à vos Certificats Verts.\n\nSur une installation résidentielle de 5 kWc (taux officiel 2,055 CV/MWh), vos Certificats Verts représentent environ 6 800 € sur 10 ans en plus de vos économies sur le réseau Sibelga — soit un amortissement en 3 à 4 ans.\n\nAegis Solaire vérifie l'agrément RESCERT en amont et met jusqu'à 3 installateurs bruxellois en concurrence sur un cahier des charges Tier-1 strict.\n\n✅ 100 % gratuit · 1er contact par écrit · Arrêt en 1 clic\n✅ Audit gratuit de votre devis avant tout acompte 👇",
  },
  {
    name: "V7_AD3_BOUCLIER_ACOMPTE_4X5",
    file: "V7_AD3_BOUCLIER_ACOMPTE_4X5.png",
    utmContent: "V7_AD3_BOUCLIER_ACOMPTE_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "Comparez 3 devis RESCERT avant acompte",
    description: "Audit gratuit de votre devis · 1er contact écrit · 45 s",
    primaryText:
      "Ne signez jamais un devis solaire sous pression à domicile. Entre un devis commercial isolé (6 790 € TTC) et 3 offres RESCERT mises en concurrence (5 340 € TTC), l'écart atteint régulièrement 1 450 € pour le même matériel Tier-1.\n\nAegis Solaire est 100 % de votre côté :\n✅ Mise en concurrence de jusqu'à 3 artisans RESCERT locaux\n✅ Contrôle technique gratuit de votre devis avant de verser le moindre acompte\n✅ Zéro centre d'appels · 1er contact par écrit · Désinscription en 1 clic\n\nEstimez votre tarif juste en 45 secondes 👇",
  },
  {
    name: "V7_AD5_BATTERIE_10KWH_4X5",
    file: "V7_AD5_BATTERIE_10KWH_4X5.png",
    utmContent: "V7_AD5_BATTERIE_10KWH_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "Panneaux + batterie 10 kWh : -1 850 €",
    description: "Dès ~7 600 € TTC · Autonomie ~70 % · 3 devis RESCERT",
    primaryText:
      "Vous envisagez des panneaux solaires avec batterie domestique 10 kWh pour viser ~70 % d'autonomie en Wallonie ou à Bruxelles ?\n\nSur un pack 12 panneaux Tier-1 (5,3 kWc) + batterie 10 kWh (pose, RGIE et TVA 6 % inclus), nous constatons jusqu'à 1 850 € d'écart entre un 1er devis isolé (9 450 €) et 3 offres RESCERT comparées (~7 600 €).\n\nAegis Solaire met jusqu'à 3 installateurs RESCERT en concurrence sur votre dossier — sans aucun compromis matériel et sans démarchage agressif.\n\n✅ 100 % gratuit · 1er contact par écrit · Arrêt en 1 clic 👇",
  },
]

const V7_NAMES = new Set(V7_ADS_SPEC.map((s) => s.name))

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
  const urlTags = `utm_source=meta&utm_medium=cpc&utm_campaign={{campaign.name}}&utm_content=${spec.utmContent}&utm_term={{placement}}`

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
  console.log("═══ DÉPLOIEMENT META ADS PACK V7 (BRUXELLES + BW + NAMUR · 4 CRÉAS V7) ═══")
  console.log(`Mode : ${isDryRun ? "DRY-RUN (aucune mutation)" : "APPLY (déploiement production live)"}\n`)

  for (const spec of V7_ADS_SPEC) {
    const p = path.join(CREATIVES_DIR, spec.file)
    if (!fs.existsSync(p)) {
      throw new Error(`Fichier créatif manquant : ${p}`)
    }
  }

  const [camp, existingBefore, highLiquidityZips] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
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
    (ad) => ad.status === "ACTIVE" && !V7_NAMES.has(ad.name)
  )

  console.log(`Campagne : ${camp.name} [${camp.status}] | Budget=${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(`Zones    : Bruxelles (296) + ${highLiquidityZips.length} zips BW & Namur (13xx-14xx, 5xxx)`)
  console.log(`Legacy à mettre en PAUSE (${activeLegacyAds.length}) : ${activeLegacyAds.map((a) => `${a.name} (${a.id})`).join(", ") || "aucune"}`)
  console.log(`Annonces V7 cibles (${V7_ADS_SPEC.length}) : ${V7_ADS_SPEC.map((s) => s.name).join(", ")}\n`)

  if (isDryRun) {
    console.log("[DRY-RUN] Relancez avec --apply pour exécuter le déploiement complet.")
    return
  }

  // 1. Mettre à jour le ciblage de l'AdSet sur Bruxelles + BW + Namur
  const adSetUpd = await postMeta(ADSET_FEED_ID, {
    name: "BXL_BW_Namur_Proprietaires_30-64",
    targeting: targetSpecLiquidity,
    status: "ACTIVE",
  })
  if (adSetUpd.error) {
    throw new Error(`Erreur update AdSet ${ADSET_FEED_ID}: ${JSON.stringify(adSetUpd.error)}`)
  }
  console.log(`✓ AdSet ${ADSET_FEED_ID} recalibré -> BXL_BW_Namur_Proprietaires_30-64 (Bruxelles 296 + ${highLiquidityZips.length} zips BW/Namur)`)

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

  // 3. Mettre en PAUSE les anciennes annonces actives (V6_CAROUSEL, V2_AD1, V3_AD2...)
  for (const oldAd of activeLegacyAds) {
    const pRes = await postMeta(oldAd.id, { status: "PAUSED" })
    if (pRes.error) {
      throw new Error(`Erreur pause ${oldAd.name} (${oldAd.id}): ${JSON.stringify(pRes.error)}`)
    }
    console.log(`✓ PAUSED : ${oldAd.name} (${oldAd.id})`)
  }

  // 4. Upload images + création idempotente et activation des 4 annonces V7
  for (const spec of V7_ADS_SPEC) {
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
  console.error("Erreur fatale deploy-meta-v7-pack:", err)
  process.exit(1)
})
