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
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v2")

const TARGET_DAILY_BUDGET_CENTS = 2000 // 20,00 EUR/jour (-20 % sans reset d'apprentissage)

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isDryRun = args.has("--dry-run") || !shouldApply

const ADS_TO_PAUSE = [
  { id: "120251681581910465", name: "V2_AD2_RENTABILITE_2026_GPT" },
]

const V5_ADS_SPEC = [
  {
    name: "V5_AD1_PRINTEMPS2027_3DEVIS_4X5",
    file: "v5_ad1_printemps2027_3devis_4x5.png",
    utmContent: "V5_AD1_PRINTEMPS2027_3DEVIS_4X5",
    targetStatus: "ACTIVE",
    ctaType: "GET_QUOTE",
    headline: "Pose printemps 2027 : comparez 3 devis RESCERT",
    description: "Jusqu'à -1 850 € · Gratuit · 45 s · 0 démarchage",
    primaryText:
      "Vous envisagez des panneaux solaires en Wallonie pour le printemps 2027 ? C'est dès décembre que vous obtenez les meilleurs tarifs avant le pic de demandes.\n\nSur une même toiture et à matériel Tier-1 identique, nous constatons jusqu'à 1 850 € d'écart entre un 1er devis isolé et des offres mises en concurrence (-18 % en moyenne).\n\nAegis Solaire est de votre côté : en tant que tiers de confiance indépendant, nous mettons jusqu'à 3 installateurs agréés RESCERT de votre région en compétition sur un cahier des charges strict (RESCERT, RGIE, Synergrid C10/11, assurance décennale) — sans aucun compromis sur la qualité.\n\n✅ 100 % gratuit, zéro surcoût sur votre devis et aucune obligation de signer\n✅ Zéro centre d'appels · Option « 1er contact écrit » respectée\n✅ Simulation personnalisée en 45 secondes 👇",
  },
  {
    name: "V5_AD2_CONCURRENCE_3OFFRES_4X5",
    file: "v5_ad2_concurrence_3offres_4x5.png",
    utmContent: "V5_AD2_CONCURRENCE_3OFFRES_4X5",
    targetStatus: "ACTIVE",
    ctaType: "LEARN_MORE",
    headline: "3 devis RESCERT comparés : jusqu'à -1 850 €",
    description: "Même toiture, matériel Tier-1 · Gratuit · 45 s",
    primaryText:
      "Ne négociez plus seul face à un commercial. En Wallonie, les installateurs qui savent qu'ils sont mis en concurrence réduisent d'eux-mêmes leur marge dès la première proposition — jusqu'à 1 850 € d'écart constaté à équipement équivalent.\n\nAegis Solaire est votre allié indépendant : nous comparons jusqu'à 3 installateurs certifiés RESCERT de votre province sur un cahier des charges Tier-1 identique (panneaux et onduleurs Tier-1, conformité RGIE, garantie décennale). Vous obtenez le meilleur prix sans aucune contrepartie sur la qualité.\n\n✅ Service 100 % gratuit et sans engagement\n✅ Zéro revente à des tiers · Zéro centre d'appels · 1er contact écrit respecté\n✅ Comparez jusqu'à 3 offres locales en 45 secondes 👇",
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
  const body = new URLSearchParams({
    access_token: ACCESS_TOKEN,
    ...fields,
  })
  const res = await fetch(`https://graph.facebook.com/v22.0/${endpoint}`, {
    method: "POST",
    body,
  })
  return res.json()
}

async function listExistingAdsInAdSet() {
  const json = await fetchMeta(`${ADSET_FEED_ID}/ads`, {
    fields: "id,name,status,effective_status,creative{id,name}",
    limit: "100",
  })
  if (json.error) {
    throw new Error(`Lecture ads AdSet ${ADSET_FEED_ID}: ${json.error.message}`)
  }
  const map = new Map()
  for (const ad of json.data || []) {
    map.set(ad.name, ad)
  }
  return { list: json.data || [], byName: map }
}

async function ensureCampaignDailyBudget() {
  const before = await fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" })
  if (before.error) {
    throw new Error(`Lecture campagne ${CAMPAIGN_ID}: ${before.error.message}`)
  }
  if (Number(before.daily_budget) === TARGET_DAILY_BUDGET_CENTS) {
    console.log(`✓ daily_budget campagne déjà à 20,00 EUR/j (2000)`)
    return before
  }
  const upd = await postMeta(CAMPAIGN_ID, { daily_budget: String(TARGET_DAILY_BUDGET_CENTS) })
  if (upd.error) {
    throw new Error(`Échec mise à jour daily_budget: ${upd.error.error_user_msg || upd.error.message}`)
  }
  const after = await fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" })
  if (String(after.daily_budget) !== String(TARGET_DAILY_BUDGET_CENTS)) {
    throw new Error(`daily_budget inattendu après mise à jour: ${after.daily_budget}`)
  }
  console.log(
    `✓ daily_budget campagne passé de ${(Number(before.daily_budget) / 100).toFixed(2)} EUR/j à 20,00 EUR/j (daily_budget=${after.daily_budget})`
  )
  return after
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

async function ensureAdStatus(adId, desiredStatus) {
  const json = await postMeta(adId, { status: desiredStatus })
  if (json.error) {
    throw new Error(`Mise à jour statut ad ${adId} -> ${desiredStatus}: ${json.error.message}`)
  }
  return json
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
  console.log("═══ DÉPLOIEMENT META ADS PACK V5 (100 % CONCURRENCE / 3 DEVIS RESCERT) ═══\n")

  for (const spec of V5_ADS_SPEC) {
    const p = path.join(CREATIVES_DIR, spec.file)
    if (!fs.existsSync(p)) {
      console.error(`Fichier créatif manquant : ${p}`)
      process.exit(1)
    }
  }

  const [acct, camp, existingBefore] = await Promise.all([
    fetchMeta(AD_ACCOUNT_ID, { fields: "name,spend_cap,amount_spent" }),
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    listExistingAdsInAdSet(),
  ])

  if (acct.error) throw new Error(`Lecture compte ${AD_ACCOUNT_ID}: ${acct.error.message}`)
  if (camp.error) throw new Error(`Lecture campagne ${CAMPAIGN_ID}: ${camp.error.message}`)

  console.log(
    `Compte   : ${acct.name} (${AD_ACCOUNT_ID}) | spend_cap=${Number(acct.spend_cap) / 100} EUR | spent=${Number(acct.amount_spent) / 100} EUR`
  )
  console.log(`Campagne : ${camp.name} [${camp.status}] | daily_budget=${Number(camp.daily_budget) / 100} EUR/j`)
  console.log(`AdSet 1  : ${ADSET_FEED_ID} (${existingBefore.list.length} annonces existantes)\n`)

  if (isDryRun) {
    console.log("[DRY-RUN] Plan prêt (aucune mutation envoyée) :")
    console.log(`- BUDGET campagne -> 20,00 EUR/j (daily_budget=${TARGET_DAILY_BUDGET_CENTS})`)
    for (const oldAd of ADS_TO_PAUSE) {
      const current = existingBefore.byName.get(oldAd.name)
      console.log(`- PAUSE  ${oldAd.name} (${oldAd.id}) [actuel: ${current?.status || "inconnu"}]`)
    }
    for (const spec of V5_ADS_SPEC) {
      const exists = existingBefore.byName.get(spec.name)
      console.log(
        `- CREATE ${spec.name} (${spec.file}) -> statut cible ${spec.targetStatus}${exists ? ` [existe déjà: ${exists.id}]` : " [à créer]"}`
      )
    }
    console.log("\nPour appliquer en production : node scripts/deploy-meta-v5-concurrence.mjs --apply")
    return
  }

  // 1. Mettre en PAUSED l'annonce à 0 % de conversion finale
  for (const oldAd of ADS_TO_PAUSE) {
    const current = existingBefore.byName.get(oldAd.name)
    if (!current || current.status !== "PAUSED") {
      await ensureAdStatus(oldAd.id, "PAUSED")
      console.log(`✓ Annonce mise en PAUSED : ${oldAd.name} (${oldAd.id})`)
    } else {
      console.log(`✓ Annonce déjà PAUSED : ${oldAd.name} (${oldAd.id})`)
    }
  }

  // 2. Ajuster daily_budget à 20,00 EUR/j (-20 %, zéro reset de ciblage)
  await ensureCampaignDailyBudget()

  // 3. Upload images + création idempotente des annonces V5
  for (const spec of V5_ADS_SPEC) {
    const existing = existingBefore.byName.get(spec.name)
    if (existing) {
      if (existing.status !== spec.targetStatus) {
        await ensureAdStatus(existing.id, spec.targetStatus)
      }
      console.log(`↺ Annonce déjà existante : ${spec.name} (${existing.id}) -> statut ${spec.targetStatus}`)
      continue
    }

    const fullPath = path.join(CREATIVES_DIR, spec.file)
    const imageHash = await uploadImageAsset(fullPath, spec.file)
    console.log(`✓ Image téléversée : ${spec.file} -> image_hash=${imageHash}`)

    const res = await createAdWithCreative(spec, imageHash)
    if (!res.ok) {
      console.error(
        `✕ Échec création ${spec.name} (${res.stage}) : code=${res.error?.code} subcode=${res.error?.error_subcode} | ${res.error?.error_user_msg || res.error?.message}`
      )
      process.exit(2)
    }
    console.log(`✓ Annonce créée (${res.status}) : ${spec.name} -> ad_id=${res.adId} (creative=${res.creativeId})`)
  }

  // 4. Relecture finale
  const [afterCamp, afterAds, afterAdset] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    listExistingAdsInAdSet(),
    fetchMeta(ADSET_FEED_ID, { fields: "name,status,effective_status,targeting" }),
  ])
  const t = afterAdset.targeting || {}
  console.log("\n═══ ÉTAT FINAL VÉRIFIÉ (CIBLAGE/PLACEMENTS INCHANGÉS) ═══")
  console.log(`Campagne : ${afterCamp.name} [${afterCamp.status}] | Budget=${(Number(afterCamp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${afterAdset.name} [${afterAdset.status}/${afterAdset.effective_status}] | Platforms=${(t.publisher_platforms || []).join(",")} | FB=${(t.facebook_positions || []).join(",")} | IG=${(t.instagram_positions || []).join(",")}`
  )
  for (const ad of afterAds.list) {
    if (ad.status === "ACTIVE" || ad.name.startsWith("V2_AD2") || ad.name.startsWith("V5_")) {
      console.log(` - [${ad.status}/${ad.effective_status}] ${ad.name} (${ad.id})`)
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
