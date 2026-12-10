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
const CREATIVES_DIR = path.resolve(process.cwd(), "campagnes-meta", "creatives-v6")

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const shouldActivate = args.has("--active")
const shouldPauseV5 = args.has("--pause-v5")
const isDryRun = args.has("--dry-run") || !shouldApply
const TARGET_STATUS = shouldActivate ? "ACTIVE" : "PAUSED"

const V5_ADS = [
  { id: "120252062563920465", name: "V5_AD1_PRINTEMPS2027_3DEVIS_4X5" },
  { id: "120252062564990465", name: "V5_AD2_CONCURRENCE_3OFFRES_4X5" },
]

const CAROUSEL_SPEC = {
  name: "V6_CAROUSEL_3DEVIS_1850_1X1",
  utmContent: "V6_CAROUSEL_3DEVIS_1850_1X1",
  primaryText:
    "Même toiture. Mêmes panneaux Tier-1. Pourtant, jusqu'à 1 850 € d'écart entre un 1er devis isolé et 3 offres RESCERT mises en concurrence en Wallonie.\n\nGlissez les 4 cartes pour voir le comparatif poste par poste (6,4 kWc · TVA 6 % & RGIE inclus) 👉\n\nPourquoi le prix baisse sans jamais rogner sur la qualité ? Parce que les installateurs agréés RESCERT de votre province savent qu'ils sont mis en concurrence sur un cahier des charges identique : ils réduisent d'eux-mêmes leur marge commerciale dès la première offre (-18 % en moyenne).\n\nAegis Solaire est de votre côté — votre tiers de confiance indépendant :\n✅ Agrément RESCERT vérifié, matériel Tier-1, conformité RGIE & Synergrid C10/11\n✅ 100 % gratuit, zéro surcoût sur vos devis et aucune obligation de signer\n✅ Zéro centre d'appels · Option « 1er contact écrit » respectée\n\nComparez jusqu'à 3 devis RESCERT locaux en 45 secondes 👇",
  cards: [
    {
      file: "v6_carousel_01_devis1_isole_1080x1080.png",
      headline: "Devis #1 isolé : 11 650 € (trop cher ?)",
      description: "Glissez pour comparer 3 offres →",
      ctaType: "GET_QUOTE",
    },
    {
      file: "v6_carousel_02_devis2_rescert_1080x1080.png",
      headline: "Devis #2 RESCERT : 10 350 € (-1 300 €)",
      description: "Même matériel Tier-1 · Voir #3 →",
      ctaType: "GET_QUOTE",
    },
    {
      file: "v6_carousel_03_devis3_retenu_1080x1080.png",
      headline: "Devis #3 retenu : 9 800 € (-1 850 €)",
      description: "Tier-1 · RGIE · Garantie décennale",
      ctaType: "GET_QUOTE",
    },
    {
      file: "v6_carousel_04_garanties_cta_1080x1080.png",
      headline: "Comparez 3 devis RESCERT en 45 s",
      description: "100 % gratuit · 0 centre d'appels",
      ctaType: "GET_QUOTE",
    },
  ],
}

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

async function ensureAdStatus(adId, desiredStatus) {
  const json = await postMeta(adId, { status: desiredStatus })
  if (json.error) {
    throw new Error(`Mise à jour statut ad ${adId} -> ${desiredStatus}: ${json.error.message}`)
  }
  return json
}

async function createCarouselAd(spec, cardHashes) {
  const urlTags = `utm_source=meta&utm_medium=cpc&utm_campaign={{campaign.name}}&utm_content=${spec.utmContent}&utm_term={{placement}}`

  const childAttachments = spec.cards.map((card, idx) => ({
    image_hash: cardHashes[idx],
    link: BASE_URL,
    name: card.headline,
    description: card.description,
    call_to_action: {
      type: card.ctaType,
      value: { link: BASE_URL },
    },
  }))

  const objectStorySpec = {
    page_id: PAGE_ID,
    instagram_user_id: INSTAGRAM_USER_ID,
    link_data: {
      link: BASE_URL,
      caption: "aegissolaire.com",
      message: spec.primaryText,
      child_attachments: childAttachments,
      // Ordre narratif 1 -> 4 strictement verrouillé, sans carte de fin générique Meta
      multi_share_optimized: false,
      multi_share_end_card: false,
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
    status: TARGET_STATUS,
  })
  if (adJson.error) {
    return { ok: false, stage: "ad", creativeId: creativeJson.id, error: adJson.error }
  }

  return { ok: true, creativeId: creativeJson.id, adId: adJson.id, status: TARGET_STATUS }
}

async function main() {
  console.log("═══ DÉPLOIEMENT META ADS PACK V6 (CARROUSEL COMPARATIF 4 CARTES -1 850 €) ═══\n")

  for (const card of CAROUSEL_SPEC.cards) {
    const p = path.join(CREATIVES_DIR, card.file)
    if (!fs.existsSync(p)) {
      console.error(`Fichier créatif manquant : ${p}`)
      console.error("Lance d'abord : node scripts/generate-creatives-v6-carousel.mjs")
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
    `Compte   : ${acct.name} (${AD_ACCOUNT_ID}) | spend_cap=${(Number(acct.spend_cap) / 100).toFixed(2)} EUR | spent=${(Number(acct.amount_spent) / 100).toFixed(2)} EUR`
  )
  console.log(`Campagne : ${camp.name} [${camp.status}] | daily_budget=${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j (INCHANGÉ)`)
  console.log(`AdSet    : ${ADSET_FEED_ID} (${existingBefore.list.length} annonces existantes)\n`)

  const existing = existingBefore.byName.get(CAROUSEL_SPEC.name)

  if (isDryRun) {
    console.log("[DRY-RUN] Plan prêt (aucune mutation envoyée) :")
    console.log(`- CARROUSEL : ${CAROUSEL_SPEC.name} -> statut cible ${TARGET_STATUS}${existing ? ` [existe déjà: ${existing.id}]` : " [à créer]"}`)
    console.log("- OPTIONS   : multi_share_optimized=false | multi_share_end_card=false (ordre 1->4 garanti)")
    for (let i = 0; i < CAROUSEL_SPEC.cards.length; i++) {
      const c = CAROUSEL_SPEC.cards[i]
      console.log(`  * Carte ${i + 1}/4 : ${c.file} | "${c.headline}" | "${c.description}"`)
    }
    if (shouldPauseV5) {
      for (const v5 of V5_ADS) {
        const cur = existingBefore.byName.get(v5.name)
        console.log(`- PAUSE V5  : ${v5.name} (${v5.id}) [actuel: ${cur?.status || "inconnu"}]`)
      }
    }
    console.log("\nCommandes disponibles :")
    console.log("  1) Créer en PAUSED (prêt à activer le 10-11/12) : node scripts/deploy-meta-v6-carousel.mjs --apply")
    console.log("  2) Créer et ACTIVER directement                  : node scripts/deploy-meta-v6-carousel.mjs --apply --active")
    console.log("  3) Activer V6 + mettre V5 en PAUSED              : node scripts/deploy-meta-v6-carousel.mjs --apply --active --pause-v5")
    return
  }

  if (shouldPauseV5) {
    for (const v5 of V5_ADS) {
      const cur = existingBefore.byName.get(v5.name)
      if (!cur || cur.status !== "PAUSED") {
        await ensureAdStatus(v5.id, "PAUSED")
        console.log(`✓ V5 mise en PAUSED : ${v5.name} (${v5.id})`)
      } else {
        console.log(`✓ V5 déjà PAUSED : ${v5.name} (${v5.id})`)
      }
    }
  }

  if (existing) {
    if (existing.status !== TARGET_STATUS) {
      await ensureAdStatus(existing.id, TARGET_STATUS)
    }
    console.log(`↺ Annonce carrousel déjà existante : ${CAROUSEL_SPEC.name} (${existing.id}) -> statut ${TARGET_STATUS}`)
  } else {
    const hashes = []
    for (const card of CAROUSEL_SPEC.cards) {
      const fullPath = path.join(CREATIVES_DIR, card.file)
      const hash = await uploadImageAsset(fullPath, card.file)
      hashes.push(hash)
      console.log(`✓ Image téléversée : ${card.file} -> image_hash=${hash}`)
    }

    const res = await createCarouselAd(CAROUSEL_SPEC, hashes)
    if (!res.ok) {
      console.error(
        `✕ Échec création ${CAROUSEL_SPEC.name} (${res.stage}) : code=${res.error?.code} subcode=${res.error?.error_subcode} | ${res.error?.error_user_msg || res.error?.message}`
      )
      process.exit(2)
    }
    console.log(`✓ Carrousel créé (${res.status}) : ${CAROUSEL_SPEC.name} -> ad_id=${res.adId} (creative=${res.creativeId})`)
  }

  const afterAds = await listExistingAdsInAdSet()
  console.log("\n═══ ANNONCES ACTIVES / V6 DANS L'ADSET ═══")
  for (const ad of afterAds.list) {
    if (ad.status === "ACTIVE" || ad.name.startsWith("V6_")) {
      console.log(` - [${ad.status}/${ad.effective_status}] ${ad.name} (${ad.id})`)
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
