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
const V8_AD1_ID = "120252140690490465"
const V8_1_AD2_ID = "120252185809310465"

if (!ACCESS_TOKEN) {
  console.error("META_MARKETING_TOKEN manquant dans .env.local")
  process.exit(1)
}

const args = new Set(process.argv.slice(2))
const shouldApply = args.has("--apply")
const isResume = args.has("--resume")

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

async function main() {
  const action = isResume ? "RESUME (reprise post-Noel sur V8_1_AD2 solo)" : "PAUSE (bouclier Noel + coupure V8_AD1)"
  console.log(`=== META ADS — ${action} ===`)
  console.log(`Mode : ${shouldApply ? "APPLY (production live)" : "DRY-RUN (aucune ecriture)"}\n`)

  const [campBefore, adsetBefore, adsBefore] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(ADSET_ID, { fields: "name,status,effective_status" }),
    fetchMeta(`${ADSET_ID}/ads`, { fields: "id,name,status,effective_status", limit: 50 }),
  ])

  console.log(`Avant -> Campagne: ${campBefore.name} [${campBefore.status}] (${(Number(campBefore.daily_budget) / 100).toFixed(2)} EUR/j)`)
  console.log(`Avant -> AdSet   : ${adsetBefore.name} [${adsetBefore.status}/${adsetBefore.effective_status}]`)
  for (const a of adsBefore.data || []) {
    if (a.id === V8_AD1_ID || a.id === V8_1_AD2_ID || a.status === "ACTIVE") {
      console.log(`  - ${a.name} (${a.id}) [${a.status}/${a.effective_status}]`)
    }
  }
  console.log("")

  if (!shouldApply) {
    console.log("[DRY-RUN] Relancez avec --apply pour executer.")
    return
  }

  if (isResume) {
    const rAd = await postMeta(V8_1_AD2_ID, { status: "ACTIVE" })
    if (rAd.error) throw new Error(`Erreur activation V8_1_AD2: ${JSON.stringify(rAd.error)}`)
    const rAd1 = await postMeta(V8_AD1_ID, { status: "PAUSED" })
    if (rAd1.error) throw new Error(`Erreur pause V8_AD1: ${JSON.stringify(rAd1.error)}`)
    const rCamp = await postMeta(CAMPAIGN_ID, { status: "ACTIVE" })
    if (rCamp.error) throw new Error(`Erreur reprise campagne: ${JSON.stringify(rCamp.error)}`)
    console.log("✓ Reprise effectuee : campagne ACTIVE, V8_1_AD2 solo ACTIVE, V8_AD1 PAUSED.")
  } else {
    // 1. Pauser V8_AD1 (CPL > 30 EUR, fatigue curieux, s1->s2 2,8 %)
    const r1 = await postMeta(V8_AD1_ID, { status: "PAUSED" })
    if (r1.error) throw new Error(`Erreur pause V8_AD1: ${JSON.stringify(r1.error)}`)
    console.log(`✓ PAUSED annonce : V8_AD1_DEVIS_CLOSEUP_5340_4X5 (${V8_AD1_ID})`)

    // 2. Garder V8_1_AD2 ACTIVE en interne pour reprise solo propre au 27/12 ou 02/01
    const r2 = await postMeta(V8_1_AD2_ID, { status: "ACTIVE" })
    if (r2.error) throw new Error(`Erreur prep V8_1_AD2: ${JSON.stringify(r2.error)}`)
    console.log(`✓ PRETE (ACTIVE interne) : V8_1_AD2_STABILO_ACTION_4X5 (${V8_1_AD2_ID})`)

    // 3. Pauser la campagne pour eviter ~120 EUR de depense creuse (21-26 decembre)
    const r3 = await postMeta(CAMPAIGN_ID, { status: "PAUSED" })
    if (r3.error) throw new Error(`Erreur pause campagne: ${JSON.stringify(r3.error)}`)
    console.log(`✓ PAUSED campagne : ${CAMPAIGN_ID} (budget conserve a 20,00 EUR/j pour reprise 1 clic)`)
  }

  const [campAfter, adsAfter] = await Promise.all([
    fetchMeta(CAMPAIGN_ID, { fields: "name,status,daily_budget" }),
    fetchMeta(`${ADSET_ID}/ads`, { fields: "id,name,status,effective_status", limit: 50 }),
  ])
  console.log(`\n=== ETAT FINAL VERIFIE ===`)
  console.log(`Campagne : ${campAfter.name} [${campAfter.status}] (${(Number(campAfter.daily_budget) / 100).toFixed(2)} EUR/j)`)
  for (const a of adsAfter.data || []) {
    if (a.id === V8_AD1_ID || a.id === V8_1_AD2_ID) {
      console.log(`  - ${a.name} (${a.id}) [${a.status}/${a.effective_status}]`)
    }
  }
}

main().catch((err) => {
  console.error("Erreur fatale pause-christmas-v82:", err)
  process.exit(1)
})
