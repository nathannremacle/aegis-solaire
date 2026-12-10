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
const PRIMARY_ADSET_ID = "120251604763100465"
const BLEEDING_AD_ID = "120252093109400465" // V6_CAROUSEL_3DEVIS_1850_1X1
const RECOMMENDED_URL_TAGS =
  "utm_source=meta&utm_medium=paid_social&utm_campaign={{campaign.name}}&utm_adset={{adset.name}}&utm_content={{ad.name}}"

const APPLY_MODE = process.argv.includes("--apply")

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

async function metaGet(endpoint, params = {}) {
  const url = new URL(`https://graph.facebook.com/v22.0/${endpoint}`)
  url.searchParams.set("access_token", ACCESS_TOKEN)
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, String(v))
  }
  const res = await fetch(url)
  return res.json()
}

async function metaPost(endpoint, payload) {
  const body = new URLSearchParams({ access_token: ACCESS_TOKEN })
  for (const [k, v] of Object.entries(payload)) {
    body.set(k, typeof v === "string" ? v : JSON.stringify(v))
  }
  const res = await fetch(`https://graph.facebook.com/v22.0/${endpoint}`, {
    method: "POST",
    body,
  })
  return res.json()
}

async function fetchHighLiquidityZips() {
  // Brabant wallon (13xx, 14xx) + Namur (50xx, 51xx, 53xx, 55xx, 56xx)
  const prefixes = ["13", "14", "50", "51", "53", "55", "56"]
  const zipMap = new Map()
  for (const prefix of prefixes) {
    const json = await metaGet("search", {
      type: "adgeolocation",
      location_types: JSON.stringify(["zip"]),
      country_code: "BE",
      q: prefix,
      limit: "1000",
    })
    if (json.error) {
      throw new Error(`Erreur Meta search zips (${prefix}): ${JSON.stringify(json.error)}`)
    }
    for (const item of json.data || []) {
      if (item.type === "zip" && /^(13|14|50|51|53|55|56)\d{2}$/.test(item.name)) {
        zipMap.set(item.key, { key: item.key, name: item.name })
      }
    }
  }
  return [...zipMap.values()]
}

async function main() {
  console.log("═══ RECALIBRAGE LIQUIDITÉ META ADS — BRUXELLES + BW + NAMUR (36+ CRÉDITS ACTIFS) ═══")
  console.log(`Mode : ${APPLY_MODE ? "APPLY (mutations réelles Meta)" : "DRY-RUN (lecture seule, aucune mutation)"}\n`)

  // 1. Lire l'état actuel des AdSets & Ads de la campagne principale
  const [adSetsRes, adsRes] = await Promise.all([
    metaGet(`${CAMPAIGN_ID}/adsets`, {
      fields: "id,name,status,targeting",
      limit: 50,
    }),
    metaGet(`${CAMPAIGN_ID}/ads`, {
      fields: "id,name,status,adset_id,creative{id,name,url_tags}",
      limit: 50,
    }),
  ])

  if (adSetsRes.error) {
    throw new Error(`Erreur lecture AdSets: ${JSON.stringify(adSetsRes.error)}`)
  }
  if (adsRes.error) {
    throw new Error(`Erreur lecture Ads: ${JSON.stringify(adsRes.error)}`)
  }

  const primaryAdSet = (adSetsRes.data || []).find((a) => a.id === PRIMARY_ADSET_ID)
  console.log("1. État AdSet principal :", {
    id: primaryAdSet?.id || PRIMARY_ADSET_ID,
    name: primaryAdSet?.name || "N/A",
    status: primaryAdSet?.status || "N/A",
    currentRegions: primaryAdSet?.targeting?.geo_locations?.regions || [],
  })

  const activeAds = (adsRes.data || []).filter((ad) => ad.status === "ACTIVE")
  console.log(`2. Annonces actuellement ACTIVE (${activeAds.length}) :`)
  for (const ad of activeAds) {
    console.log(
      `   - ${ad.id} | ${ad.name} | url_tags=${ad.creative?.url_tags || "(MANQUANT)"}`
    )
  }

  // 2. Récupérer les zips Brabant wallon + Namur + région Bruxelles (key: "296")
  const highLiquidityZips = await fetchHighLiquidityZips()
  console.log(
    `\n3. Zones haute liquidité résolues : Bruxelles (région 296) + ${highLiquidityZips.length} codes postaux BW & Namur (13xx-14xx, 5xxx)`
  )

  const targetSpecLiquidity = {
    age_min: 30,
    age_max: 64,
    geo_locations: {
      regions: [{ key: "296" }], // Bruxelles-Capitale (LightsElec, Solarity, SAVenergie)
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

  const reachJson = await metaGet(`${AD_ACCOUNT_ID}/reachestimate`, {
    targeting_spec: JSON.stringify(targetSpecLiquidity),
  })
  if (reachJson.error) {
    console.warn("Avertissement reachestimate:", JSON.stringify(reachJson.error))
  } else {
    console.log(
      `4. Portée estimée (BXL + BW + Namur, 30-64 ans, Feed FB+IG) : ${reachJson.data?.users_lower_bound?.toLocaleString("fr-BE")} - ${reachJson.data?.users_upper_bound?.toLocaleString("fr-BE")} (estimate_ready=${reachJson.data?.estimate_ready})`
    )
  }

  const adsMissingUtm = activeAds.filter(
    (ad) => ad.id !== BLEEDING_AD_ID && !ad.creative?.url_tags
  )

  console.log("\n5. Plan d'actions calculé :")
  console.log(`   [A] PAUSE annonce hémorragique V6_CAROUSEL (${BLEEDING_AD_ID})`)
  console.log(
    `   [B] UPDATE ciblage AdSet ${PRIMARY_ADSET_ID} -> Bruxelles (296) + ${highLiquidityZips.length} zips BW/Namur (rename suggestion: BXL_BW_Namur_Proprietaires_30-64)`
  )
  console.log(
    `   [C] CORRIGER url_tags sur ${adsMissingUtm.length} annonce(s) active(s) -> "${RECOMMENDED_URL_TAGS}"`
  )

  if (!APPLY_MODE) {
    console.log("\n[DRY-RUN] Aucune modification envoyée à Meta. Relancez avec --apply pour exécuter.")
    return
  }

  // Exécution réelle uniquement avec --apply
  const pauseRes = await metaPost(BLEEDING_AD_ID, { status: "PAUSED" })
  if (pauseRes.error) {
    throw new Error(`Erreur pause ${BLEEDING_AD_ID}: ${JSON.stringify(pauseRes.error)}`)
  }
  console.log(`✓ [A] Annonce ${BLEEDING_AD_ID} mise en PAUSE.`)

  const adSetUpdateRes = await metaPost(PRIMARY_ADSET_ID, {
    name: "BXL_BW_Namur_Proprietaires_30-64",
    targeting: targetSpecLiquidity,
    status: "ACTIVE",
  })
  if (adSetUpdateRes.error) {
    throw new Error(`Erreur update AdSet ${PRIMARY_ADSET_ID}: ${JSON.stringify(adSetUpdateRes.error)}`)
  }
  console.log(`✓ [B] AdSet ${PRIMARY_ADSET_ID} recalibré sur Bruxelles + BW + Namur.`)

  for (const ad of adsMissingUtm) {
    if (!ad.creative?.id) continue
    const utmRes = await metaPost(ad.id, { url_tags: RECOMMENDED_URL_TAGS })
    if (utmRes.error) {
      console.warn(`! [C] Échec url_tags direct sur ad ${ad.id}:`, JSON.stringify(utmRes.error))
    } else {
      console.log(`✓ [C] url_tags appliqué sur ${ad.name} (${ad.id}).`)
    }
  }
}

main().catch((err) => {
  console.error("Erreur fatale recalibrate-meta-liquidity:", err)
  process.exit(1)
})
