import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, "campagnes-meta", "creatives-v2")
const SCENES_DIR = path.join(OUT_DIR, "_scenes")

function toDataUri(absOrRelPath, mime) {
  const fullPath = path.isAbsolute(absOrRelPath) ? absOrRelPath : path.join(ROOT, absOrRelPath)
  const buf = fs.readFileSync(fullPath)
  return `data:${mime};base64,${buf.toString("base64")}`
}

const SCENE_V5_AD1 = toDataUri(path.join(SCENES_DIR, "scene_v5_ad1_table_hiver_wallonie.png"), "image/png")
const SCENE_V5_AD2 = toDataUri(path.join(SCENES_DIR, "scene_v5_ad2_maison_hiver_wallonie.png"), "image/png")
const LOGO_PNG = toDataUri("public/logo.png", "image/png")

const SVG_CHECK = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
const SVG_STAR = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#F59E0B"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
const SVG_STARS_5 = `<span style="display:inline-flex;align-items:center;gap:2px;">${SVG_STAR.repeat(5)}</span>`
const SVG_ARROW = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`

const SHARED_HEAD = `
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,600;0,9..40,700;0,9..40,800;1,9..40,700&family=Inter:wght@500;600;700;800&display=swap" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #0F172A;
    color: #FFFFFF;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .heading {
    font-family: 'DM Sans', 'Inter', 'Segoe UI', sans-serif;
    font-variant-numeric: tabular-nums;
  }
  .num {
    font-family: 'DM Sans', 'Inter', 'Segoe UI', sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.025em;
  }
</style>
`

function buildV5Ad1Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#F8FAFC;position:relative;color:#0F172A;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_V5_AD1}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 50%;" />
    <!-- Voile clair haut pour typographie sombre ultra lisible + assombrissement doux en bas pour contraste des cartes -->
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.78) 28%, rgba(255,255,255,0.0) 44%, rgba(15,23,42,0.08) 62%, rgba(15,23,42,0.82) 86%, rgba(15,23,42,0.95) 100%);"></div>

    <!-- Header haut lumineux -->
    <div style="position:relative;z-index:2;padding:44px 54px 0;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
        <div style="display:inline-flex;align-items:center;gap:10px;background:#0F172A;border:1.5px solid #0F172A;padding:10px 22px;border-radius:999px;">
          <span style="width:9px;height:9px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
          <span class="num" style="font-size:18px;font-weight:800;color:#FFFFFF;letter-spacing:0.06em;">WALLONIE · POSE PRINTEMPS 2027</span>
        </div>
        <div style="background:rgba(255,255,255,0.98);padding:10px 22px;border-radius:14px;border:1px solid #E2E8F0;box-shadow:0 8px 20px rgba(15,23,42,0.12);">
          <img src="${LOGO_PNG}" style="height:34px;width:auto;display:block;" />
        </div>
      </div>

      <h1 class="heading" style="font-size:62px;line-height:1.05;font-weight:800;letter-spacing:-0.03em;color:#0F172A;">
        Pose au printemps&nbsp;?<br/>
        <span style="color:#B45309;">Comparez 3 devis<br/>dès décembre.</span>
      </h1>
      <p style="margin-top:14px;font-size:24px;color:#334155;font-weight:600;max-width:900px;line-height:1.35;">
        Même toiture, même matériel Tier-1&nbsp;: <strong style="color:#0F172A;font-weight:800;">jusqu&apos;à 1&nbsp;850&nbsp;€ d&apos;écart constaté.</strong>
      </p>
    </div>

    <!-- Bas 2 cartes comparatives côte à côte -->
    <div style="position:relative;z-index:2;padding:0 54px 44px;display:flex;flex-direction:column;gap:18px;">
      <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:16px;align-items:stretch;">
        <div style="background:rgba(255,255,255,0.96);color:#0F172A;border:1px solid #E2E8F0;border-radius:20px;padding:24px 24px;box-shadow:0 16px 32px rgba(0,0,0,0.28);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:15px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.06em;">1er devis isolé</div>
          <div style="margin:12px 0;font-size:32px;font-weight:800;color:#475569;line-height:1.15;">Marge pleine<br/><span style="color:#DC2626;font-size:24px;font-weight:700;">sans concurrence</span></div>
          <div style="font-size:18px;font-weight:600;color:#64748B;">Vous négociez seul face à un commercial</div>
        </div>

        <div style="background:#FFFFFF;color:#0F172A;border:3px solid #059669;border-radius:20px;padding:22px 26px;box-shadow:0 18px 36px rgba(5,150,105,0.34);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="display:inline-flex;align-items:center;gap:6px;background:#ECFDF5;color:#059669;padding:5px 12px;border-radius:8px;font-size:15px;font-weight:800;letter-spacing:0.04em;">
              ${SVG_CHECK}
              <span>3 DEVIS RESCERT COMPARÉS</span>
            </span>
          </div>
          <div class="num" style="font-size:48px;font-weight:800;color:#059669;line-height:1.05;margin:10px 0 6px;">-18&nbsp;% en moyenne</div>
          <div class="num" style="display:inline-flex;align-items:center;gap:6px;background:#059669;color:#FFFFFF;padding:7px 14px;border-radius:10px;font-size:18px;font-weight:700;align-self:flex-start;">
            <span>Jusqu&apos;à 1&nbsp;850&nbsp;€ d&apos;écart · Tier-1 &amp; RGIE</span>
          </div>
        </div>
      </div>

      <div style="background:rgba(15,23,42,0.92);backdrop-filter:blur(10px);border:1.5px solid rgba(245,158,11,0.45);border-radius:16px;padding:18px 26px;display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${SVG_STARS_5}
          <span class="num" style="font-size:20px;font-weight:700;color:#FFFFFF;">4,9/5 · 100&nbsp;% gratuit · 0 centre d&apos;appels</span>
        </div>
        <div style="display:inline-flex;align-items:center;gap:8px;color:#FBBF24;font-size:20px;font-weight:700;white-space:nowrap;">
          <span>Aegis Solaire</span>
          ${SVG_ARROW}
        </div>
      </div>
    </div>
  </body></html>`
}

function buildV5Ad2Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#0F172A;position:relative;color:#FFFFFF;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_V5_AD2}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 50%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.48) 30%, rgba(15,23,42,0.0) 45%, rgba(15,23,42,0.14) 60%, rgba(15,23,42,0.94) 80%, #0F172A 100%);"></div>

    <!-- Header haut dans le ciel bleu nuit -->
    <div style="position:relative;z-index:2;padding:44px 54px 0;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
        <div style="display:inline-flex;align-items:center;gap:10px;background:rgba(15,23,42,0.78);backdrop-filter:blur(8px);border:1.5px solid #F59E0B;padding:10px 22px;border-radius:999px;">
          <span style="width:9px;height:9px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
          <span style="font-size:18px;font-weight:800;color:#FBBF24;letter-spacing:0.06em;">WALLONIE · MISE EN CONCURRENCE RESCERT</span>
        </div>
        <div style="background:rgba(255,255,255,0.96);padding:10px 22px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,0.28);">
          <img src="${LOGO_PNG}" style="height:34px;width:auto;display:block;" />
        </div>
      </div>

      <h1 class="heading" style="font-size:60px;line-height:1.06;font-weight:800;letter-spacing:-0.03em;color:#FFFFFF;text-shadow:0 4px 24px rgba(15,23,42,0.68);">
        3 devis RESCERT comparés.<br/>
        <span style="color:#FBBF24;">Jusqu&apos;à 1&nbsp;850&nbsp;€ de moins.</span>
      </h1>
      <p style="margin-top:14px;font-size:24px;color:#E2E8F0;font-weight:500;max-width:920px;line-height:1.36;text-shadow:0 2px 12px rgba(15,23,42,0.75);">
        Aegis Solaire met les installateurs agréés de votre province en concurrence — <strong style="color:#FFFFFF;font-weight:700;">zéro compromis sur la qualité.</strong>
      </p>
    </div>

    <!-- Bas carte d'audit comparative 3 offres -->
    <div style="position:relative;z-index:2;padding:0 54px 44px;display:flex;flex-direction:column;gap:16px;">
      <div style="background:rgba(255,255,255,0.98);color:#0F172A;border-radius:22px;padding:24px 28px;box-shadow:0 20px 44px rgba(0,0,0,0.42);display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid #E2E8F0;">
          <span style="font-size:15px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.06em;">Comparatif sur cahier des charges Tier-1 identique</span>
          <span class="num" style="font-size:15px;font-weight:700;color:#059669;">3 offres locales</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;">
          <span style="font-size:20px;font-weight:600;color:#64748B;">Offre #1 · Commercial isolé</span>
          <span class="num" style="font-size:26px;font-weight:800;color:#94A3B8;text-decoration:line-through;text-decoration-color:#DC2626;text-decoration-thickness:3px;">9&nbsp;450&nbsp;€</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-radius:12px;background:#F8FAFC;border:1px solid #E2E8F0;">
          <span style="font-size:20px;font-weight:600;color:#334155;">Offre #2 · Installateur RESCERT local</span>
          <span class="num" style="font-size:26px;font-weight:800;color:#334155;">8&nbsp;390&nbsp;€</span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-radius:14px;background:#ECFDF5;border:2.5px solid #059669;">
          <div style="display:inline-flex;align-items:center;gap:10px;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:50%;background:#059669;color:#FFFFFF;">${SVG_CHECK}</span>
            <span style="font-size:21px;font-weight:800;color:#065F46;">Offre #3 · Retenue via Aegis Solaire</span>
          </div>
          <div style="display:inline-flex;align-items:center;gap:12px;">
            <span class="num" style="font-size:32px;font-weight:800;color:#059669;">7&nbsp;600&nbsp;€</span>
            <span class="num" style="background:#059669;color:#FFFFFF;padding:5px 12px;border-radius:8px;font-size:17px;font-weight:800;">-1&nbsp;850&nbsp;€</span>
          </div>
        </div>

        <div class="num" style="font-size:14px;font-weight:600;color:#64748B;text-align:right;">
          Exemple constaté pack panneaux + batterie · TVA 6&nbsp;% &amp; contrôle RGIE inclus
        </div>
      </div>

      <div style="background:rgba(15,23,42,0.92);backdrop-filter:blur(10px);border:1.5px solid rgba(245,158,11,0.45);border-radius:16px;padding:18px 26px;display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:12px;">
          ${SVG_STARS_5}
          <span style="font-size:20px;font-weight:700;color:#FFFFFF;">4,9/5 · 1er contact écrit respecté</span>
        </div>
        <div class="num" style="display:inline-flex;align-items:center;gap:8px;color:#FBBF24;font-size:20px;font-weight:700;white-space:nowrap;">
          <span>45&nbsp;s · Gratuit</span>
          ${SVG_ARROW}
        </div>
      </div>
    </div>
  </body></html>`
}

async function main() {
  const specs = [
    { name: "v5_ad1_printemps2027_3devis_4x5.png", html: buildV5Ad1Html() },
    { name: "v5_ad2_concurrence_3offres_4x5.png", html: buildV5Ad2Html() },
  ]
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 })
    for (const spec of specs) {
      await page.setContent(spec.html, { waitUntil: "networkidle" })
      await page.evaluate(() => document.fonts?.ready)
      await page.waitForTimeout(250)
      const outPath = path.join(OUT_DIR, spec.name)
      await page.screenshot({ path: outPath, type: "png" })
      console.log("Static PNG V5 generated:", outPath)
    }
    await page.close()
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
