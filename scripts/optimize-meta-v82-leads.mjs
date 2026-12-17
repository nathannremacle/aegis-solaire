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
const CAMPAIGN_ID = "120251604763090465"
const ADSET_ID = "120251604763100465"
const TARGET_DAILY_BUDGET_CENTS = 2000 // 20,00 EUR/j inchange

// 2 creatives distinctes et complementaires (budget 20 EUR/j non dilue)
const KEEP_ACTIVE_NAMES = new Set([
  "V8_AD1_DEVIS_CLOSEUP_5340_4X5", // Pilier prouve (4 leads uniques, 24.63 EUR CPL, 10.94 EUR CPM, 0 litige)
  "V8_1_AD2_STABILO_ACTION_4X5",   // Challenger visuel distinct (0.87% CTR, 1.30 EUR CPC, 11.40 EUR CPM)
])

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isDryRun = args.has("--dry-run") || !shouldApply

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

async function listAds() {
  const json = await fetchMeta(`${ADSET_ID}/ads`, {
    fields: "id,name,status,effective_status",
    limit: "100",
  })
  if (json.error) {
    throw new Error(`Lecture ads AdSet ${ADSET_ID}: ${json.error.message}`)
  }
  return json.data || []
}

async function main() {
  console.log("=== OPTIMISATION META ADS V8.2 (45-64 + FACEBOOK FEED + 2 CREAS DISTINCTES) ===")
  console.log(`Mode : ${isDryRun ? "DRY-RUN (aucune ecriture)" : "APPLY (production live)"}\n`)

  const [camp, adsetBefore, adsBefore, zips] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(ADSET_ID, { fields: "name,status,effective_status,targeting" }),
    listAds(),
    fetchHighLiquidityZips(),
  ])

  const targetSpec = {
    age_min: 45,
    age_max: 64,
    geo_locations: {
      regions: [{ key: "296" }], // Bruxelles-Capitale
      zips: zips.map((z) => ({ key: z.key })), // 136 zips BW + Namur
      location_types: ["home"],
    },
    excluded_geo_locations: {
      regions: [{ key: "4136" }], // Flandre
      countries: ["LU"],
    },
    publisher_platforms: ["facebook"],
    facebook_positions: ["feed"],
    targeting_automation: {
      advantage_audience: 0,
    },
  }

  const adsToPause = adsBefore.filter((a) => a.status === "ACTIVE" && !KEEP_ACTIVE_NAMES.has(a.name))
  const adsToActivate = adsBefore.filter((a) => a.status !== "ACTIVE" && KEEP_ACTIVE_NAMES.has(a.name))

  console.log(`Campagne : ${camp.name} [${camp.status}] | Budget=${(Number(camp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${adsetBefore.name} [${adsetBefore.status}/${adsetBefore.effective_status}]`
  )
  console.log(
    `  AVANT  : age=${adsetBefore.targeting?.age_min}-${adsetBefore.targeting?.age_max} | platforms=${(adsetBefore.targeting?.publisher_platforms || []).join(",")} | zips=${adsetBefore.targeting?.geo_locations?.zips?.length || 0}`
  )
  console.log(
    `  APRES  : age=45-64 | platforms=facebook (feed uniquement) | BXL + ${zips.length} zips BW/Namur | advantage_audience=0`
  )
  console.log(
    `A PAUSER : ${adsToPause.map((a) => `${a.name} (${a.id})`).join(", ") || "aucune"}`
  )
  console.log(
    `A ACTIVER: ${adsToActivate.map((a) => `${a.name} (${a.id})`).join(", ") || "deja toutes actives"}`
  )
  console.log(
    `ACTIVE   : ${[...KEEP_ACTIVE_NAMES].join(", ")}\n`
  )

  if (isDryRun) {
    console.log("[DRY-RUN] Aucune ecriture effectuee. Relancez avec --apply pour appliquer en prod.")
    return
  }

  // 1. Mise a jour AdSet (age 45-64 + facebook feed uniquement + BXL + 136 zips)
  const updRes = await postMeta(ADSET_ID, {
    name: "BXL_BW_Namur_Proprietaires_45-64_FBFeed",
    targeting: targetSpec,
    status: "ACTIVE",
  })
  if (updRes.error) {
    throw new Error(`Erreur update AdSet ${ADSET_ID}: ${JSON.stringify(updRes.error)}`)
  }
  console.log(`✓ AdSet ${ADSET_ID} mis a jour -> BXL_BW_Namur_Proprietaires_45-64_FBFeed`)

  // 2. Garantir budget 20,00 EUR/j
  if (Number(camp.daily_budget) !== TARGET_DAILY_BUDGET_CENTS) {
    const budRes = await postMeta(CAMPAIGN_ID, { daily_budget: String(TARGET_DAILY_BUDGET_CENTS) })
    if (budRes.error) {
      throw new Error(`Erreur budget campagne: ${JSON.stringify(budRes.error)}`)
    }
    console.log("✓ Budget campagne aligne sur 20,00 EUR/j")
  } else {
    console.log("✓ Budget campagne deja a 20,00 EUR/j")
  }

  // 3. Pauser le quasi-doublon V8_1_AD1 (et toute autre annonce active non retenue)
  for (const ad of adsToPause) {
    const pRes = await postMeta(ad.id, { status: "PAUSED" })
    if (pRes.error) {
      throw new Error(`Erreur pause ${ad.name} (${ad.id}): ${JSON.stringify(pRes.error)}`)
    }
    console.log(`✓ PAUSED : ${ad.name} (${ad.id})`)
  }

  // 4. Garantir que les 2 annonces retenues sont ACTIVE
  for (const ad of adsToActivate) {
    const aRes = await postMeta(ad.id, { status: "ACTIVE" })
    if (aRes.error) {
      throw new Error(`Erreur activation ${ad.name} (${ad.id}): ${JSON.stringify(aRes.error)}`)
    }
    console.log(`✓ ACTIVE : ${ad.name} (${ad.id})`)
  }

  // 5. Relecture finale pour preuve
  const [afterCamp, afterAdset, afterAds] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(ADSET_ID, { fields: "name,status,effective_status,targeting" }),
    listAds(),
  ])
  const activeAfter = afterAds.filter((a) => a.status === "ACTIVE")

  console.log("\n=== ETAT FINAL VERIFIE EN PRODUCTION META (V8.2) ===")
  console.log(`Campagne : ${afterCamp.name} [${afterCamp.status}] | Budget=${(Number(afterCamp.daily_budget) / 100).toFixed(2)} EUR/j`)
  console.log(
    `AdSet    : ${afterAdset.name} [${afterAdset.status}/${afterAdset.effective_status}] | age=${afterAdset.targeting?.age_min}-${afterAdset.targeting?.age_max} | platforms=${(afterAdset.targeting?.publisher_platforms || []).join(",")} | fb_pos=${(afterAdset.targeting?.facebook_positions || []).join(",")} | loc_types=${JSON.stringify(afterAdset.targeting?.geo_locations?.location_types || [])} | zips=${afterAdset.targeting?.geo_locations?.zips?.length || 0} | adv_aud=${afterAdset.targeting?.targeting_automation?.advantage_audience}`
  )
  console.log(`Annonces ACTIVE (${activeAfter.length}) :`)
  for (const a of activeAfter) {
    console.log(` - [${a.status}/${a.effective_status}] ${a.name} (${a.id})`)
  }
}

main().catch((err) => {
  console.error("Erreur fatale optimize-meta-v82-leads:", err)
  process.exit(1)
})
