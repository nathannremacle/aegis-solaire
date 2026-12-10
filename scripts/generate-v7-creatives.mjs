import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, "campagnes-meta", "creatives-v7")
const SCENES_DIR = path.join(ROOT, "campagnes-meta", "creatives-v2", "_scenes")
const IMAGES_DIR = path.join(ROOT, "campagnes-meta", "images")

function toDataUri(absPath, mime) {
  const buf = fs.readFileSync(absPath)
  return `data:${mime};base64,${buf.toString("base64")}`
}

const SCENE_BW_HOUSE = toDataUri(
  path.join(SCENES_DIR, "scene_v5_ad2_maison_hiver_wallonie.png"),
  "image/png"
)
const SCENE_BXL_ROOF = toDataUri(
  path.join(SCENES_DIR, "scene_v3_ad1_walloon_golden.png"),
  "image/png"
)
const SCENE_SHIELD_TABLE = toDataUri(
  path.join(SCENES_DIR, "scene_v5_ad1_table_hiver_wallonie.png"),
  "image/png"
)
const SCENE_B2B_AUDIT = toDataUri(
  path.join(IMAGES_DIR, "ad_audit_technique.jpg"),
  "image/jpeg"
)
const LOGO_PNG = toDataUri(path.join(ROOT, "public", "logo.png"), "image/png")

const SVG_CHECK = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
const SVG_SHIELD = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>`
const SVG_ARROW = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`

const SHARED_HEAD = `
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@600;700;800&family=Inter:wght@500;600;700;800&family=JetBrains+Mono:wght@600;700;800&display=swap" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #142D42;
    color: #142D42;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .heading {
    font-family: 'DM Sans', 'Inter', sans-serif;
    letter-spacing: -0.03em;
  }
  .mono {
    font-family: 'JetBrains Mono', 'Inter', monospace;
    font-variant-numeric: tabular-nums;
  }
</style>
`

function headerBar(pillText) {
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
      <div style="display:inline-flex;align-items:center;gap:10px;background:#142D42;padding:10px 22px;border-radius:999px;">
        <span style="width:9px;height:9px;border-radius:50%;background:#EAB308;display:inline-block;"></span>
        <span class="mono" style="font-size:17px;font-weight:700;color:#FFFFFF;letter-spacing:0.04em;">${pillText}</span>
      </div>
      <div style="background:rgba(255,255,255,0.98);padding:10px 20px;border-radius:14px;border:1px solid #DCE5EB;box-shadow:0 8px 20px rgba(20,45,66,0.12);">
        <img src="${LOGO_PNG}" style="height:32px;width:auto;display:block;" />
      </div>
    </div>
  `
}

function buildAd1Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#EEF2F4;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_BW_HOUSE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 55%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(255,255,255,0.84) 30%, rgba(255,255,255,0.08) 48%, rgba(20,45,66,0.35) 68%, rgba(20,45,66,0.94) 100%);"></div>

    <div style="position:relative;z-index:2;padding:44px 52px 0;">
      ${headerBar("BW · NAMUR · BRUXELLES")}
      <h1 class="heading" style="font-size:60px;line-height:1.06;font-weight:800;color:#142D42;">
        Même toiture.<br/>
        <span style="color:#B45309;">Jusqu&apos;à <span class="mono">1 450 €</span> d&apos;écart.</span>
      </h1>
      <p style="margin-top:14px;font-size:24px;color:#305A76;font-weight:600;max-width:920px;line-height:1.35;">
        Pour <span class="mono" style="color:#142D42;font-weight:800;">5 kWc</span> (12 panneaux Tier-1), un devis isolé reste trop cher.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 52px 44px;display:flex;flex-direction:column;gap:18px;">
      <div style="display:grid;grid-template-columns:1fr 1.15fr;gap:16px;align-items:stretch;">
        <div style="background:rgba(255,255,255,0.96);border:1px solid #DCE5EB;border-radius:18px;padding:24px;display:flex;flex-direction:column;justify-content:space-between;">
          <span style="font-size:14px;font-weight:800;color:#4D6374;text-transform:uppercase;letter-spacing:0.06em;">1 devis commercial seul</span>
          <div class="mono" style="margin:10px 0;font-size:44px;font-weight:800;color:#B91C1C;">6 790 €</div>
          <span style="font-size:17px;font-weight:600;color:#4D6374;">Marge pleine · Sans point de comparaison</span>
        </div>

        <div style="background:#FFFFFF;border:3px solid #1D5D45;border-radius:18px;padding:24px;box-shadow:0 18px 34px rgba(0,0,0,0.28);display:flex;flex-direction:column;justify-content:space-between;">
          <span style="display:inline-flex;align-items:center;gap:6px;background:#E8F2ED;color:#1D5D45;padding:5px 12px;border-radius:8px;font-size:14px;font-weight:800;width:fit-content;">
            ${SVG_CHECK} <span>3 OFFRES RESCERT COMPARÉES</span>
          </span>
          <div class="mono" style="margin:10px 0;font-size:46px;font-weight:800;color:#1D5D45;">5 340 €</div>
          <span style="font-size:17px;font-weight:700;color:#142D42;">Matériel Tier-1 identique · Conformité RGIE</span>
        </div>
      </div>

      <div style="background:#EAB308;color:#142D42;border-radius:14px;padding:18px 26px;display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:22px;">
        <span>Simuler mon tarif RESCERT en 45 s (100 % gratuit)</span>
        <span>${SVG_ARROW}</span>
      </div>
    </div>
  </body></html>`
}

function buildAd2Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#EEF2F4;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_BXL_ROOF}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 52%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.85) 33%, rgba(255,255,255,0.05) 52%, rgba(20,45,66,0.92) 86%, rgba(20,45,66,0.97) 100%);"></div>

    <div style="position:relative;z-index:2;padding:44px 52px 0;">
      ${headerBar("BRUXELLES · CODES POSTAUX 1000–1299")}
      <h1 class="heading" style="font-size:58px;line-height:1.06;font-weight:800;color:#142D42;">
        Bruxelles <span class="mono">2026</span> :<br/>
        <span style="color:#1D5D45;">Certificats Verts Brugel<br/>+ 3 devis comparés.</span>
      </h1>
      <p style="margin-top:14px;font-size:23px;color:#305A76;font-weight:600;max-width:920px;line-height:1.35;">
        Ne signez pas un devis surcoté sur le réseau Sibelga : mettez <span class="mono" style="color:#142D42;font-weight:800;">3</span> installateurs RESCERT en concurrence.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 52px 44px;display:flex;flex-direction:column;gap:16px;">
      <div style="background:#FFFFFF;border-radius:18px;border:1px solid #DCE5EB;padding:24px 28px;display:grid;grid-template-columns:1fr 1fr;gap:20px;">
        <div>
          <div style="font-size:14px;font-weight:700;color:#4D6374;text-transform:uppercase;">Primes &amp; CV Brugel</div>
          <div class="mono" style="font-size:32px;font-weight:800;color:#1D5D45;margin-top:4px;">~750 €/an</div>
          <div style="font-size:15px;color:#4D6374;margin-top:4px;">Selon production sur 10 ans (5 kWc)</div>
        </div>
        <div style="border-left:1px solid #E6EDF1;padding-left:20px;">
          <div style="font-size:14px;font-weight:700;color:#4D6374;text-transform:uppercase;">Bouclier Aegis</div>
          <div class="mono" style="font-size:32px;font-weight:800;color:#142D42;margin-top:4px;">0 € frais</div>
          <div style="font-size:15px;color:#4D6374;margin-top:4px;">1er contact par écrit · Arrêt en 1 clic</div>
        </div>
      </div>

      <div style="background:#EAB308;color:#142D42;border-radius:14px;padding:18px 26px;display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:22px;">
        <span>Calculer mes Certificats Verts + 3 devis à Bruxelles</span>
        <span>${SVG_ARROW}</span>
      </div>
    </div>
  </body></html>`
}

function buildAd3Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#EEF2F4;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_SHIELD_TABLE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 48%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(20,45,66,0.92) 0%, rgba(20,45,66,0.82) 34%, rgba(20,45,66,0.18) 54%, rgba(20,45,66,0.95) 86%, rgba(20,45,66,0.98) 100%);"></div>

    <div style="position:relative;z-index:2;padding:44px 52px 0;">
      ${headerBar("BOUCLIER ANTI-SURFACTURATION")}
      <h1 class="heading" style="font-size:58px;line-height:1.06;font-weight:800;color:#FFFFFF;">
        Avant de verser un acompte :<br/>
        <span style="color:#FBBF24;">faites jouer la concurrence RESCERT.</span>
      </h1>
      <p style="margin-top:14px;font-size:23px;color:#E2E8F0;font-weight:500;max-width:920px;line-height:1.35;">
        Aegis Solaire est 100 % de votre côté : cahier des charges Tier-1 verrouillé et audit gratuit de vos devis avant signature.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 52px 44px;display:flex;flex-direction:column;gap:16px;">
      <div style="background:#FFFFFF;border-radius:18px;padding:24px 28px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;gap:10px;font-size:20px;font-weight:800;color:#142D42;">
          <span style="color:#1D5D45;display:inline-flex;">${SVG_SHIELD}</span>
          <span>Garanties verrouillées sur chaque dossier</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding-top:6px;">
          <div style="background:#F0F5F8;padding:12px;border-radius:10px;font-size:15px;font-weight:700;color:#142D42;">Agrément RESCERT vérifié</div>
          <div style="background:#F0F5F8;padding:12px;border-radius:10px;font-size:15px;font-weight:700;color:#142D42;">1er contact par écrit</div>
          <div style="background:#E8F2ED;padding:12px;border-radius:10px;font-size:15px;font-weight:700;color:#1D5D45;">Contrôle devis gratuit</div>
        </div>
      </div>

      <div style="background:#EAB308;color:#142D42;border-radius:14px;padding:18px 26px;display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:22px;">
        <span>Recevoir mes 3 offres comparées (Arrêt 1-clic)</span>
        <span>${SVG_ARROW}</span>
      </div>
    </div>
  </body></html>`
}

function buildAd4B2bHtml() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1080px;background:#142D42;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_B2B_AUDIT}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(20,45,66,0.92) 0%, rgba(20,45,66,0.78) 42%, rgba(20,45,66,0.92) 82%, rgba(20,45,66,0.98) 100%);"></div>

    <div style="position:relative;z-index:2;padding:40px 48px 0;">
      ${headerBar("PME & INDUSTRIE · > 20 kWc")}
      <h1 class="heading" style="font-size:52px;line-height:1.08;font-weight:800;color:#FFFFFF;">
        Sécurisez votre <span style="color:#FBBF24;">€/kWc</span><br/>
        et votre TRI en entreprise.
      </h1>
      <p style="margin-top:12px;font-size:21px;color:#E2E8F0;font-weight:500;max-width:900px;line-height:1.35;">
        Mise en concurrence des bureaux d&apos;études RESCERT tertiaires sur ORES, RESA, AIEG et Sibelga — sans engagement.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 48px 40px;display:flex;flex-direction:column;gap:14px;">
      <div style="background:#FFFFFF;border-radius:16px;padding:20px 24px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;">
        <div>
          <div style="font-size:13px;font-weight:700;color:#4D6374;text-transform:uppercase;">Audit Raccordement</div>
          <div style="font-size:19px;font-weight:800;color:#142D42;margin-top:4px;">Cabine HT &amp; C10/11</div>
        </div>
        <div style="border-left:1px solid #E6EDF1;padding-left:16px;">
          <div style="font-size:13px;font-weight:700;color:#4D6374;text-transform:uppercase;">Rentabilité</div>
          <div style="font-size:19px;font-weight:800;color:#1D5D45;margin-top:4px;">TRI 3,5 à 5,5 ans</div>
        </div>
        <div style="border-left:1px solid #E6EDF1;padding-left:16px;">
          <div style="font-size:13px;font-weight:700;color:#4D6374;text-transform:uppercase;">Fiscalité BE</div>
          <div style="font-size:19px;font-weight:800;color:#142D42;margin-top:4px;">DPI &amp; amortissement</div>
        </div>
      </div>

      <div style="background:#EAB308;color:#142D42;border-radius:14px;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;font-weight:800;font-size:21px;">
        <span>Lancer mon étude B2B (etude-solaire-entreprise)</span>
        <span>${SVG_ARROW}</span>
      </div>
    </div>
  </body></html>`
}

const SPECS = [
  { name: "V7_AD1_ECART_REEL_5KWC_4X5.png", width: 1080, height: 1350, html: buildAd1Html() },
  { name: "V7_AD2_BRUXELLES_BRUGEL_4X5.png", width: 1080, height: 1350, html: buildAd2Html() },
  { name: "V7_AD3_BOUCLIER_ACOMPTE_4X5.png", width: 1080, height: 1350, html: buildAd3Html() },
  { name: "V7_AD4_PME_B2B_TRI_1X1.png", width: 1080, height: 1080, html: buildAd4B2bHtml() },
]

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const browser = await chromium.launch()
  try {
    for (const spec of SPECS) {
      const page = await browser.newPage({
        viewport: { width: spec.width, height: spec.height },
        deviceScaleFactor: 1,
      })
      await page.setContent(spec.html, { waitUntil: "networkidle" })
      const outPath = path.join(OUT_DIR, spec.name)
      await page.screenshot({ path: outPath, type: "png" })
      await page.close()
      const sizeKb = Math.round(fs.statSync(outPath).size / 1024)
      console.log(`✓ ${spec.name} (${spec.width}x${spec.height}, ${sizeKb} KB)`)
    }
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error("Erreur génération V7 creatives:", err)
  process.exit(1)
})
