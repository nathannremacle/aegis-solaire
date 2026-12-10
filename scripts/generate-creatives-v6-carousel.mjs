import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, "campagnes-meta", "creatives-v6")
const SCENES_DIR = path.join(ROOT, "campagnes-meta", "creatives-v2", "_scenes")

fs.mkdirSync(OUT_DIR, { recursive: true })

function toDataUri(absOrRelPath, mime) {
  const fullPath = path.isAbsolute(absOrRelPath) ? absOrRelPath : path.join(ROOT, absOrRelPath)
  const buf = fs.readFileSync(fullPath)
  return `data:${mime};base64,${buf.toString("base64")}`
}

const ROOF_THUMB = toDataUri(path.join(SCENES_DIR, "scene_v3_ad1_walloon_golden.png"), "image/png")
const LOGO_PNG = toDataUri("public/logo.png", "image/png")

const SVG_CHECK = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
const SVG_SHIELD = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/></svg>`
const SVG_EURO = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10h12"/><path d="M4 14h9"/><path d="M19 6a7.7 7.7 0 0 0-5.2-2A7.9 7.9 0 0 0 6 12c0 4.4 3.5 8 7.8 8 2 0 3.8-.8 5.2-2"/></svg>`
const SVG_PHONE_OFF = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="22" y1="2" x2="2" y2="22"/></svg>`
const SVG_CLOCK = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
const SVG_ARROW = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`
const SVG_STAR = `<svg width="18" height="18" viewBox="0 0 24 24" fill="#F59E0B"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
const SVG_STARS_5 = `<span style="display:inline-flex;align-items:center;gap:2px;">${SVG_STAR.repeat(5)}</span>`
const SVG_ALERT = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`

const SHARED_HEAD = `
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,700;9..40,800&family=Inter:wght@500;600;700;800&family=JetBrains+Mono:wght@600;700;800&display=swap" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1080px;
    height: 1080px;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #F8FAFC;
    color: #0F172A;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
    position: relative;
  }
  .bg-grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(15, 23, 42, 0.035) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(15, 23, 42, 0.035) 1px, transparent 1px);
    background-size: 40px 40px;
    pointer-events: none;
  }
  .heading {
    font-family: 'DM Sans', 'Inter', sans-serif;
    letter-spacing: -0.03em;
  }
  .mono {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    font-feature-settings: "zero" 0;
  }
  .num-display {
    font-family: 'DM Sans', 'Inter', sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.03em;
  }
  .card-shell {
    position: relative;
    z-index: 2;
    width: 1080px;
    height: 1080px;
    padding: 46px 52px 44px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }
  .eyebrow-pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    background: #0F172A;
    color: #FFFFFF;
    padding: 9px 18px;
    border-radius: 999px;
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .step-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: #FFFFFF;
    border: 1.5px solid #CBD5E1;
    color: #0F172A;
    padding: 8px 16px;
    border-radius: 999px;
    font-size: 16px;
    font-weight: 800;
  }
  .dots {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 999px;
    background: #CBD5E1;
  }
  .dot.active {
    width: 24px;
    background: #2563EB;
  }
  .dossier-strip {
    display: flex;
    align-items: center;
    gap: 16px;
    background: #FFFFFF;
    border: 1.5px solid #E2E8F0;
    border-radius: 16px;
    padding: 12px 16px;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
  }
  .roof-thumb {
    width: 84px;
    height: 60px;
    border-radius: 10px;
    object-fit: cover;
    object-position: center 44%;
    border: 1px solid #CBD5E1;
    flex-shrink: 0;
  }
  .quote-card {
    background: #FFFFFF;
    border-radius: 22px;
    padding: 28px 32px;
    box-shadow: 0 12px 32px -6px rgba(15, 23, 42, 0.10), 0 2px 6px rgba(15, 23, 42, 0.05);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .line-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 13px 0;
    border-bottom: 1px dashed #E2E8F0;
    font-size: 21px;
    color: #334155;
    font-weight: 600;
  }
  .line-row:last-of-type {
    border-bottom: none;
  }
  .swipe-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: #0F172A;
    color: #FFFFFF;
    border-radius: 16px;
    padding: 18px 26px;
  }
</style>
`

function renderDots(step) {
  return [1, 2, 3, 4]
    .map((n) => `<span class="dot ${n === step ? "active" : ""}"></span>`)
    .join("")
}

function renderDossierStrip(highlightText) {
  return `
    <div class="dossier-strip">
      <img src="${ROOF_THUMB}" class="roof-thumb" alt="Toiture wallonne 16 panneaux" />
      <div style="display:flex;flex-direction:column;gap:4px;flex:1;">
        <div style="font-size:14px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.06em;">
          Dossier témoin · Même maison en Wallonie
        </div>
        <div style="font-size:19px;font-weight:700;color:#0F172A;">
          <span class="num-display">16</span> panneaux Tier-1 (<span class="num-display">6,4&nbsp;kWc</span>) · Onduleur Tier-1 · Contrôle RGIE
        </div>
      </div>
      <div class="mono" style="background:#EFF6FF;color:#2563EB;border:1px solid #BFDBFE;padding:7px 14px;border-radius:10px;font-size:15px;font-weight:800;white-space:nowrap;">
        ${highlightText}
      </div>
    </div>
  `
}

// CARTE 1 / 4 — Hook + Devis #1 isolé (11 650 €)
function buildCard1() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body>
    <div class="bg-grid"></div>
    <div class="card-shell">
      <div class="top-bar">
        <div class="eyebrow-pill">
          <span style="width:9px;height:9px;border-radius:50%;background:#F59E0B;"></span>
          <span>WALLONIE · COMPARATIF RÉEL 3 DEVIS</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
          <img src="${LOGO_PNG}" style="height:30px;width:auto;" />
          <div class="step-pill mono">1/4</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        <h1 class="heading" style="font-size:56px;line-height:1.06;font-weight:800;color:#0F172A;">
          Même toiture. Mêmes panneaux.<br/>
          <span style="color:#DC2626;">Jusqu&apos;à 1&nbsp;850&nbsp;€ d&apos;écart.</span>
        </h1>
        <p style="font-size:22px;color:#475569;font-weight:600;line-height:1.35;">
          Voici <strong style="color:#0F172A;">3 devis réels comparés</strong> sur un cahier des charges Tier-1 identique.
        </p>
      </div>

      ${renderDossierStrip("TVA 6 % incl.")}

      <div class="quote-card" style="border:2px solid #FECACA;border-top:7px solid #DC2626;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div class="mono" style="font-size:15px;font-weight:800;color:#DC2626;letter-spacing:0.06em;text-transform:uppercase;">
              DEVIS #1 · COMMERCIAL ISOLÉ
            </div>
            <div style="font-size:24px;font-weight:800;color:#0F172A;margin-top:2px;">
              Premier devis demandé seul
            </div>
          </div>
          <div style="display:inline-flex;align-items:center;gap:7px;background:#FEF2F2;color:#B91C1C;border:1.5px solid #FECACA;padding:8px 14px;border-radius:10px;font-size:16px;font-weight:800;">
            ${SVG_ALERT}
            <span>Marge commerciale pleine</span>
          </div>
        </div>

        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:6px 22px;">
          <div class="line-row">
            <span>16 panneaux photovoltaïques Tier-1 (6,4&#8239;kWc)</span>
            <span class="mono" style="color:#0F172A;font-weight:700;">7&#8239;900&#8239;€</span>
          </div>
          <div class="line-row">
            <span>Onduleur Tier-1 + coffret électrique &amp; RGIE</span>
            <span class="mono" style="color:#0F172A;font-weight:700;">2&#8239;150&#8239;€</span>
          </div>
          <div class="line-row">
            <span>Pose &amp; marge commerciale (sans concurrent)</span>
            <span class="mono" style="color:#DC2626;font-weight:800;">1&#8239;600&#8239;€</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:4px;">
          <div>
            <div style="font-size:15px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.05em;">Total TTC (TVA 6&#8239;%)</div>
            <div style="font-size:17px;font-weight:600;color:#64748B;margin-top:2px;">Aucun autre installateur en face pour ajuster le prix</div>
          </div>
          <div class="num-display" style="font-size:56px;font-weight:800;color:#0F172A;text-decoration:line-through;text-decoration-color:#DC2626;text-decoration-thickness:4px;">
            11&nbsp;650&nbsp;€
          </div>
        </div>
      </div>

      <div class="swipe-footer">
        <div class="dots">${renderDots(1)}</div>
        <div style="display:inline-flex;align-items:center;gap:10px;font-size:21px;font-weight:800;color:#FBBF24;">
          <span>Glissez pour voir les Devis #2 et #3</span>
          ${SVG_ARROW}
        </div>
      </div>
    </div>
  </body></html>`
}

// CARTE 2 / 4 — Devis #2 RESCERT mis en concurrence (10 350 €, -1 300 €)
function buildCard2() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body>
    <div class="bg-grid"></div>
    <div class="card-shell">
      <div class="top-bar">
        <div class="eyebrow-pill" style="background:#2563EB;">
          <span style="width:9px;height:9px;border-radius:50%;background:#FFFFFF;"></span>
          <span>MISE EN CONCURRENCE RESCERT</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
          <img src="${LOGO_PNG}" style="height:30px;width:auto;" />
          <div class="step-pill mono">2/4</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:10px;">
        <h1 class="heading" style="font-size:52px;line-height:1.08;font-weight:800;color:#0F172A;">
          Dès qu&apos;un installateur sait<br/>
          <span style="color:#2563EB;">qu&apos;il est comparé à armes égales…</span>
        </h1>
        <p style="font-size:22px;color:#475569;font-weight:600;line-height:1.35;">
          Il réduit d&apos;emblée sa marge commerciale, sur le <strong style="color:#0F172A;">même équipement Tier-1</strong>.
        </p>
      </div>

      ${renderDossierStrip("Matériel 100 % identique")}

      <div class="quote-card" style="border:2px solid #BFDBFE;border-top:7px solid #2563EB;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <div class="mono" style="font-size:15px;font-weight:800;color:#2563EB;letter-spacing:0.06em;text-transform:uppercase;">
              DEVIS #2 · INSTALLATEUR RESCERT LOCAL
            </div>
            <div style="font-size:24px;font-weight:800;color:#0F172A;margin-top:2px;">
              Offre soumise en concurrence directe
            </div>
          </div>
          <div class="mono" style="display:inline-flex;align-items:center;gap:7px;background:#EFF6FF;color:#1D4ED8;border:1.5px solid #93C5FD;padding:8px 16px;border-radius:10px;font-size:18px;font-weight:800;">
            <span>-1&#8239;300&#8239;€ vs #1</span>
          </div>
        </div>

        <div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:14px;padding:6px 22px;">
          <div class="line-row">
            <span>16 panneaux Tier-1 (même modèle · 6,4&#8239;kWc)</span>
            <span class="mono" style="color:#0F172A;font-weight:700;">6&#8239;950&#8239;€</span>
          </div>
          <div class="line-row">
            <span>Onduleur Tier-1 + coffret électrique &amp; RGIE</span>
            <span class="mono" style="color:#0F172A;font-weight:700;">1&#8239;900&#8239;€</span>
          </div>
          <div class="line-row">
            <span>Pose certifiée RESCERT &amp; garantie décennale</span>
            <span class="mono" style="color:#2563EB;font-weight:800;">1&#8239;500&#8239;€</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:4px;">
          <div>
            <div style="font-size:15px;font-weight:700;color:#64748B;text-transform:uppercase;letter-spacing:0.05em;">Total TTC (TVA 6&#8239;%)</div>
            <div class="mono" style="font-size:18px;font-weight:700;color:#94A3B8;text-decoration:line-through;margin-top:2px;">vs Devis #1 : 11&#8239;650&#8239;€</div>
          </div>
          <div style="display:flex;align-items:baseline;gap:14px;">
            <div class="num-display" style="font-size:56px;font-weight:800;color:#0F172A;">10&nbsp;350&nbsp;€</div>
          </div>
        </div>
      </div>

      <div class="swipe-footer">
        <div class="dots">${renderDots(2)}</div>
        <div style="display:inline-flex;align-items:center;gap:10px;font-size:21px;font-weight:800;color:#34D399;">
          <span>Glissez : le Devis #3 descend encore plus bas</span>
          ${SVG_ARROW}
        </div>
      </div>
    </div>
  </body></html>`
}

// CARTE 3 / 4 — Devis #3 Retenu via Aegis Solaire (9 800 €, -1 850 €) + Mini graphique comparatif 3 offres
function buildCard3() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body>
    <div class="bg-grid"></div>
    <div class="card-shell">
      <div class="top-bar">
        <div class="eyebrow-pill" style="background:#059669;">
          ${SVG_CHECK}
          <span>OFFRE RETENUE · ZÉRO COMPROMIS QUALITÉ</span>
        </div>
        <div style="display:flex;align-items:center;gap:14px;">
          <img src="${LOGO_PNG}" style="height:30px;width:auto;" />
          <div class="step-pill mono">3/4</div>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;">
        <h1 class="heading" style="font-size:52px;line-height:1.06;font-weight:800;color:#0F172A;">
          <span style="color:#059669;">-1&nbsp;850&nbsp;€ sur la même toiture.</span><br/>
          Sans rogner sur la qualité.
        </h1>
      </div>

      <div class="quote-card" style="border:3px solid #059669;box-shadow:0 16px 38px -8px rgba(5, 150, 105, 0.22);gap:14px;padding:24px 30px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
          <div style="display:flex;align-items:center;gap:12px;">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#059669;color:#FFFFFF;">${SVG_CHECK}</span>
            <div>
              <div class="mono" style="font-size:15px;font-weight:800;color:#059669;letter-spacing:0.06em;text-transform:uppercase;">
                DEVIS #3 · RETENU VIA AEGIS SOLAIRE
              </div>
              <div style="font-size:22px;font-weight:800;color:#0F172A;">Installateur agréé RESCERT · Province locale</div>
            </div>
          </div>
          <div class="num-display" style="background:#059669;color:#FFFFFF;padding:10px 18px;border-radius:12px;font-size:24px;font-weight:800;">
            -1&nbsp;850&nbsp;€
          </div>
        </div>

        <div style="background:#F0FDF4;border:1px solid #BBF7D0;border-radius:14px;padding:4px 20px;">
          <div class="line-row" style="border-color:#DCFCE7;padding:10px 0;font-size:19px;">
            <span>16 panneaux Tier-1 (même modèle · 6,4&#8239;kWc)</span>
            <span class="mono" style="color:#065F46;font-weight:800;">6&#8239;550&#8239;€</span>
          </div>
          <div class="line-row" style="border-color:#DCFCE7;padding:10px 0;font-size:19px;">
            <span>Onduleur Tier-1 + coffret &amp; réception RGIE</span>
            <span class="mono" style="color:#065F46;font-weight:800;">1&#8239;850&#8239;€</span>
          </div>
          <div class="line-row" style="padding:10px 0;font-size:19px;">
            <span>Pose directe RESCERT + garantie décennale</span>
            <span class="mono" style="color:#065F46;font-weight:800;">1&#8239;400&#8239;€</span>
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;">
          <div>
            <div style="font-size:14px;font-weight:800;color:#065F46;text-transform:uppercase;letter-spacing:0.05em;">Total TTC final (TVA 6&#8239;%)</div>
            <div class="mono" style="font-size:18px;font-weight:700;color:#64748B;margin-top:2px;">
              au lieu de <span style="text-decoration:line-through;color:#DC2626;">11&#8239;650&#8239;€</span> (-16&#8239;%)
            </div>
          </div>
          <div class="num-display" style="font-size:58px;font-weight:800;color:#059669;line-height:1;">
            9&nbsp;800&nbsp;€
          </div>
        </div>
      </div>

      <!-- Mini récap 3 barres comparatives (proportions mathématiques exactes) -->
      <div style="background:#FFFFFF;border:1.5px solid #E2E8F0;border-radius:18px;padding:18px 24px;display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:14px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.06em;">
          Synthèse comparative · même installation 6,4&#8239;kWc
        </div>
        <div style="display:grid;grid-template-columns:165px 1fr 120px;align-items:center;gap:14px;">
          <span style="font-size:16px;font-weight:700;color:#64748B;">#1 Isolé</span>
          <div style="height:14px;background:#F1F5F9;border-radius:999px;overflow:hidden;"><div style="width:100%;height:100%;background:#FCA5A5;border-radius:999px;"></div></div>
          <span class="mono" style="font-size:17px;font-weight:800;color:#94A3B8;text-align:right;text-decoration:line-through;">11&#8239;650&#8239;€</span>
        </div>
        <div style="display:grid;grid-template-columns:165px 1fr 120px;align-items:center;gap:14px;">
          <span style="font-size:16px;font-weight:700;color:#334155;">#2 RESCERT</span>
          <div style="height:14px;background:#F1F5F9;border-radius:999px;overflow:hidden;"><div style="width:88.8%;height:100%;background:#93C5FD;border-radius:999px;"></div></div>
          <span class="mono" style="font-size:17px;font-weight:800;color:#334155;text-align:right;">10&#8239;350&#8239;€</span>
        </div>
        <div style="display:grid;grid-template-columns:165px 1fr 120px;align-items:center;gap:14px;">
          <span style="font-size:16px;font-weight:800;color:#059669;display:inline-flex;align-items:center;gap:6px;">#3 Retenu ${SVG_CHECK}</span>
          <div style="height:14px;background:#F1F5F9;border-radius:999px;overflow:hidden;"><div style="width:84.1%;height:100%;background:#059669;border-radius:999px;"></div></div>
          <span class="mono" style="font-size:18px;font-weight:800;color:#059669;text-align:right;">9&#8239;800&#8239;€</span>
        </div>
      </div>

      <div class="swipe-footer">
        <div class="dots">${renderDots(3)}</div>
        <div style="display:inline-flex;align-items:center;gap:10px;font-size:21px;font-weight:800;color:#FBBF24;">
          <span>Glissez : comment lancer votre comparatif</span>
          ${SVG_ARROW}
        </div>
      </div>
    </div>
  </body></html>`
}

// CARTE 4 / 4 — L'Allié Protecteur + Garanties + CTA Direct
function buildCard4() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="background:#0F172A;color:#FFFFFF;">
    <div class="bg-grid" style="background-image:linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px);"></div>
    <div class="card-shell">
      <div class="top-bar">
        <div style="background:#FFFFFF;padding:10px 20px;border-radius:14px;display:inline-flex;align-items:center;">
          <img src="${LOGO_PNG}" style="height:32px;width:auto;" />
        </div>
        <div class="step-pill mono" style="background:rgba(255,255,255,0.10);border-color:rgba(255,255,255,0.22);color:#FFFFFF;">4/4</div>
      </div>

      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="mono" style="font-size:15px;font-weight:800;color:#FBBF24;letter-spacing:0.08em;text-transform:uppercase;">
          VOTRE TIERS DE CONFIANCE EN WALLONIE
        </div>
        <h1 class="heading" style="font-size:56px;line-height:1.06;font-weight:800;color:#FFFFFF;">
          Aegis Solaire est<br/>
          <span style="color:#FBBF24;">de votre côté.</span>
        </h1>
        <p style="font-size:23px;color:#CBD5E1;font-weight:500;line-height:1.38;max-width:920px;">
          Ne négociez plus seul. Nous mettons jusqu&apos;à <strong style="color:#FFFFFF;">3 installateurs RESCERT</strong> de votre province en concurrence pour obtenir le meilleur prix — sans compromis sur la qualité.
        </p>
      </div>

      <!-- Grille Bento 2x2 de garanties -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;">
        <div style="background:rgba(255,255,255,0.06);border:1.5px solid rgba(255,255,255,0.14);border-radius:20px;padding:24px 26px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(16,185,129,0.18);color:#34D399;">
            ${SVG_SHIELD}
          </div>
          <div style="font-size:22px;font-weight:800;color:#FFFFFF;">Qualité verrouillée</div>
          <div style="font-size:17px;color:#CBD5E1;line-height:1.4;font-weight:500;">
            Agrément <strong style="color:#FFFFFF;">RESCERT</strong> vérifié, matériel Tier-1, conformité RGIE &amp; Synergrid C10/11.
          </div>
        </div>

        <div style="background:rgba(255,255,255,0.06);border:1.5px solid rgba(255,255,255,0.14);border-radius:20px;padding:24px 26px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(245,158,11,0.18);color:#FBBF24;">
            ${SVG_EURO}
          </div>
          <div style="font-size:22px;font-weight:800;color:#FFFFFF;"><span class="num-display">100&nbsp;%</span> gratuit pour vous</div>
          <div style="font-size:17px;color:#CBD5E1;line-height:1.4;font-weight:500;">
            Zéro surcoût sur vos devis, aucune obligation de signer : vous gardez 100&nbsp;% du choix.
          </div>
        </div>

        <div style="background:rgba(255,255,255,0.06);border:1.5px solid rgba(255,255,255,0.14);border-radius:20px;padding:24px 26px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(59,130,246,0.22);color:#60A5FA;">
            ${SVG_PHONE_OFF}
          </div>
          <div style="font-size:22px;font-weight:800;color:#FFFFFF;">Zéro centre d&apos;appels</div>
          <div style="font-size:17px;color:#CBD5E1;line-height:1.4;font-weight:500;">
            Zéro revente à des tiers. Option <strong style="color:#FFFFFF;">« 1er contact écrit »</strong> strictement respectée.
          </div>
        </div>

        <div style="background:rgba(255,255,255,0.06);border:1.5px solid rgba(255,255,255,0.14);border-radius:20px;padding:24px 26px;display:flex;flex-direction:column;gap:10px;">
          <div style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(16,185,129,0.18);color:#34D399;">
            ${SVG_CLOCK}
          </div>
          <div style="font-size:22px;font-weight:800;color:#FFFFFF;">Simulation en <span class="num-display">45&nbsp;s</span></div>
          <div style="font-size:17px;color:#CBD5E1;line-height:1.4;font-weight:500;">
            Jusqu&apos;à <span class="num-display" style="color:#FFFFFF;font-weight:700;">3</span> offres locales comparables sous <span class="num-display" style="color:#FFFFFF;font-weight:700;">48&nbsp;h</span> en Wallonie.
          </div>
        </div>
      </div>

      <!-- Bloc CTA fort -->
      <div style="display:flex;flex-direction:column;gap:14px;">
        <div style="background:#2563EB;border-radius:18px;padding:24px 32px;display:flex;align-items:center;justify-content:space-between;box-shadow:0 12px 30px rgba(37,99,235,0.38);">
          <span style="font-size:26px;font-weight:800;color:#FFFFFF;letter-spacing:-0.01em;">
            Comparer jusqu&apos;à 3 devis RESCERT gratuitement
          </span>
          <span style="display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:rgba(255,255,255,0.18);color:#FFFFFF;">
            ${SVG_ARROW}
          </span>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;padding:0 6px;">
          <div style="display:flex;align-items:center;gap:10px;">
            ${SVG_STARS_5}
            <span class="mono" style="font-size:17px;font-weight:700;color:#E2E8F0;">4,9/5 · Propriétaires en Wallonie</span>
          </div>
          <div class="dots">${renderDots(4)}</div>
        </div>
      </div>
    </div>
  </body></html>`
}

async function main() {
  const cards = [
    { name: "v6_carousel_01_devis1_isole_1080x1080.png", html: buildCard1() },
    { name: "v6_carousel_02_devis2_rescert_1080x1080.png", html: buildCard2() },
    { name: "v6_carousel_03_devis3_retenu_1080x1080.png", html: buildCard3() },
    { name: "v6_carousel_04_garanties_cta_1080x1080.png", html: buildCard4() },
  ]

  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 })
    for (const card of cards) {
      await page.setContent(card.html, { waitUntil: "networkidle" })
      await page.evaluate(() => document.fonts?.ready)
      await page.waitForTimeout(250)
      const outPath = path.join(OUT_DIR, card.name)
      await page.screenshot({ path: outPath, type: "png" })
      console.log("Carousel PNG V6 generated:", outPath)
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
