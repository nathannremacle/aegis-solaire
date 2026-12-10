import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, "campagnes-meta", "creatives-v7")
const USER_SCENES_DIR = path.join(OUT_DIR, "_scenes")
const LEGACY_SCENES_DIR = path.join(ROOT, "campagnes-meta", "creatives-v2", "_scenes")

function toDataUri(absPath, mime) {
  const buf = fs.readFileSync(absPath)
  return `data:${mime};base64,${buf.toString("base64")}`
}

const SCENE_BW_HOUSE = toDataUri(
  path.join(USER_SCENES_DIR, "scene_v7_ad1_brabant_wallon_house.jpg"),
  "image/jpeg"
)
const SCENE_BXL_HOUSE = toDataUri(
  path.join(USER_SCENES_DIR, "scene_v7_ad2_brussels_townhouse.jpg"),
  "image/jpeg"
)
const SCENE_TABLE_QUOTES = toDataUri(
  path.join(LEGACY_SCENES_DIR, "scene_ad1_quotes_wallonia.jpg"),
  "image/jpeg"
)
const SCENE_SME_WAREHOUSE = toDataUri(
  path.join(USER_SCENES_DIR, "scene_v7_ad4_sme_warehouse_ev.jpg"),
  "image/jpeg"
)
const SCENE_TWILIGHT_HOUSE = toDataUri(
  path.join(LEGACY_SCENES_DIR, "scene_v3_ad2_walloon_twilight.png"),
  "image/png"
)

const SVG_CHECK = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`
const SVG_X = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
const SVG_SHIELD = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>`
const SVG_STAR = `<svg width="16" height="16" viewBox="0 0 24 24" fill="#F59E0B"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
const SVG_STARS_5 = `<span style="display:inline-flex;align-items:center;gap:2px;vertical-align:middle;">${SVG_STAR.repeat(5)}</span>`
const SVG_RED_STRIKE = `<svg viewBox="0 0 220 34" style="position:absolute;left:-6px;top:11px;width:calc(100% + 12px);height:28px;pointer-events:none;" fill="none"><path d="M4 22 C 62 15, 148 12, 216 9" stroke="#DC2626" stroke-width="5" stroke-linecap="round"/></svg>`
const SVG_GREEN_CIRCLE = `<svg viewBox="0 0 320 76" style="position:absolute;inset:-6px -14px;width:calc(100% + 28px);height:calc(100% + 12px);pointer-events:none;" fill="none"><path d="M22 36 C 18 10, 294 6, 304 34 C 312 60, 224 72, 146 70 C 56 68, 12 52, 26 24" stroke="#15803D" stroke-width="3.8" stroke-linecap="round"/></svg>`
const SVG_DARK_STRIKE = `<svg viewBox="0 0 240 44" style="position:absolute;left:-10px;top:4px;width:calc(100% + 20px);height:42px;pointer-events:none;" fill="none"><path d="M6 31 C 68 21, 152 16, 232 10" stroke="#1F2937" stroke-width="5.2" stroke-linecap="round" opacity="0.88"/></svg>`

const SHARED_HEAD = `
<meta charset="utf-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=DM+Sans:wght@600;700;800&family=Inter:wght@500;600;700;800&display=swap" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #0F172A;
    color: #0F172A;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
  }
  .heading {
    font-family: 'DM Sans', 'Inter', sans-serif;
    letter-spacing: -0.03em;
    font-variant-numeric: tabular-nums;
  }
  .num {
    font-family: 'DM Sans', 'Inter', sans-serif;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.025em;
  }
  .hand {
    font-family: 'Caveat', cursive;
  }
</style>
`

/**
 * V7_AD1 — Architectural Comparison Card (sur la photo réelle Brabant wallon) :
 * Zéro collage artificiel de papier sur l'herbe, zéro boîte logo dans le coin,
 * toiture solaire 100 % nette & lumineuse, vrais prix 2026 (5 kWc, TVA 6 % & RGIE inclus),
 * format 2 cartes comparatives nettes éprouvé par V4_AD2 (2,71 % CTR).
 */
function buildAd1Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#0F172A;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_BW_HOUSE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 68%;" />
    <!-- Dégradé calibré : protège le texte en haut sans voiler les panneaux solaires au centre -->
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.70) 24%, rgba(15,23,42,0.0) 40%, rgba(15,23,42,0.0) 64%, rgba(15,23,42,0.88) 84%, rgba(15,23,42,0.96) 100%);"></div>

    <div style="position:relative;z-index:2;padding:44px 52px 0;">
      <div style="display:inline-flex;align-items:center;gap:9px;padding:8px 18px;border-radius:999px;background:rgba(15,23,42,0.72);border:1.5px solid rgba(251,191,36,0.72);margin-bottom:20px;">
        <span style="width:8px;height:8px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
        <span class="num" style="font-size:15px;font-weight:800;color:#FDE68A;letter-spacing:0.06em;">BW · NAMUR · BRUXELLES · BARÈME 2026</span>
      </div>

      <h1 class="heading" style="font-size:58px;line-height:1.06;font-weight:800;color:#FFFFFF;">
        Panneaux solaires :<br/>
        <span style="color:#FBBF24;">pourquoi payer 1 450 € de trop ?</span>
      </h1>
      <p style="margin-top:12px;font-size:21px;color:#E2E8F0;font-weight:500;line-height:1.35;">
        12 panneaux Tier-1 (<strong style="color:#FFFFFF;">5 kWc</strong>), pose, RGIE &amp; TVA 6 % : comparez <strong style="color:#FFFFFF;">3 offres RESCERT</strong> en 45&nbsp;s.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 48px 34px;display:flex;flex-direction:column;gap:18px;">
      <div style="display:grid;grid-template-columns:1fr 1.18fr;gap:18px;align-items:stretch;">
        <!-- Carte gauche : 1er devis commercial isolé -->
        <div style="background:rgba(255,255,255,0.96);border-radius:18px;padding:24px 26px;box-shadow:0 18px 36px rgba(0,0,0,0.34);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:14px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.06em;">1er devis isolé</div>
          <div style="margin:10px 0 8px;">
            <span style="position:relative;display:inline-block;">
              <span class="num" style="font-size:48px;font-weight:800;color:#64748B;">6 790 €</span>
              ${SVG_RED_STRIKE}
            </span>
          </div>
          <div style="font-size:16px;font-weight:600;color:#475569;line-height:1.35;">
            12 panneaux 5 kWc · sans mise en concurrence
          </div>
        </div>

        <!-- Carte droite : Comparé RESCERT via Aegis -->
        <div style="background:#FFFFFF;border:3px solid #10B981;border-radius:18px;padding:24px 26px;box-shadow:0 22px 42px rgba(0,0,0,0.42);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="display:inline-flex;align-items:center;gap:6px;background:#ECFDF5;color:#059669;padding:5px 12px;border-radius:8px;font-size:14px;font-weight:800;letter-spacing:0.04em;">
              ${SVG_CHECK} <span>COMPARÉ RESCERT</span>
            </span>
            <span style="font-size:13px;font-weight:800;color:#475569;letter-spacing:0.04em;">VIA AEGIS SOLAIRE</span>
          </div>
          <div class="num" style="margin:8px 0 8px;font-size:52px;font-weight:800;color:#059669;line-height:1.05;">
            5 340 €
          </div>
          <div>
            <span style="display:inline-block;background:#059669;color:#FFFFFF;padding:6px 14px;border-radius:8px;font-size:15px;font-weight:800;">
              -1 450 € · Pose, RGIE &amp; TVA 6 % inclus
            </span>
          </div>
        </div>
      </div>

      <div style="background:rgba(15,23,42,0.78);border:1px solid rgba(251,191,36,0.38);border-radius:14px;padding:13px 22px;display:flex;align-items:center;justify-content:space-between;color:#F8FAFC;font-size:17px;font-weight:700;">
        <span style="display:inline-flex;align-items:center;gap:10px;">
          ${SVG_STARS_5}
          <span>100 % gratuit · 1er contact écrit · 0 centre d&apos;appels</span>
        </span>
        <span style="color:#FBBF24;font-weight:800;">Aegis Solaire &rarr;</span>
      </div>
    </div>
  </body></html>`
}

/**
 * V7_AD2 — Bombe réglementaire Bruxelles 2026 (RESCERT obligatoire dès janv. 2026 pour les CV Brugel !)
 * Calcul officiel BRUGEL avril 2026 pour 5 kWc : 4,65 MWh × 2,055 CV/MWh × 73 €/CV × 10 ans ≈ 6 975 € (~6 800 €).
 * Ciel propre sans noircir le toit solaire, 3 cartes KPI alignées (ADN V2_AD2 à 3,86 % CTR).
 */
function buildAd2Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#0F172A;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_BXL_HOUSE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 72%;" />
    <!-- Dégradé haut court : texte ultra-lisible sans assombrir le toit solaire bruxellois -->
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(15,23,42,0.78) 23%, rgba(15,23,42,0.0) 37%, rgba(15,23,42,0.0) 68%, rgba(15,23,42,0.88) 86%, rgba(15,23,42,0.96) 100%);"></div>

    <div style="position:relative;z-index:2;padding:42px 52px 0;">
      <div style="display:inline-flex;align-items:center;gap:9px;padding:8px 18px;border-radius:999px;background:rgba(15,23,42,0.78);border:1.5px solid rgba(251,191,36,0.72);margin-bottom:18px;">
        <span style="width:8px;height:8px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
        <span class="num" style="font-size:15px;font-weight:800;color:#FDE68A;letter-spacing:0.06em;">BRUXELLES (1000–1299) · RÈGLE BRUGEL 2026</span>
      </div>

      <h1 class="heading" style="font-size:54px;line-height:1.07;font-weight:800;color:#FFFFFF;">
        Sans installateur RESCERT :<br/>
        <span style="color:#FBBF24;">0 € de Certificats Verts à Bruxelles.</span>
      </h1>
      <p style="margin-top:10px;font-size:21px;color:#E2E8F0;font-weight:500;line-height:1.35;">
        Depuis <strong style="color:#FFFFFF;">2026</strong>, l&apos;agrément RESCERT est obligatoire pour toucher vos <strong style="color:#FFFFFF;">~6 800 €</strong> de CV Brugel.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 44px 34px;display:flex;flex-direction:column;gap:18px;">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:16px;align-items:stretch;">
        <div style="background:rgba(255,255,255,0.96);border-radius:16px;padding:22px 20px;box-shadow:0 16px 32px rgba(0,0,0,0.32);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:13px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">CV Brugel (10 ans)</div>
          <div class="num" style="font-size:40px;font-weight:800;color:#059669;margin:6px 0;">~6 800 €</div>
          <div style="font-size:15px;font-weight:600;color:#475569;">5 kWc · 2,055 CV/MWh</div>
        </div>

        <div style="background:rgba(255,255,255,0.96);border-radius:16px;padding:22px 20px;box-shadow:0 16px 32px rgba(0,0,0,0.32);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:13px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Amortissement</div>
          <div class="num" style="font-size:40px;font-weight:800;color:#0F172A;margin:6px 0;">3 à 4 ans</div>
          <div style="font-size:15px;font-weight:600;color:#475569;">CV + économies Sibelga</div>
        </div>

        <div style="background:rgba(255,255,255,0.96);border-radius:16px;padding:22px 20px;box-shadow:0 16px 32px rgba(0,0,0,0.32);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:13px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Concurrence</div>
          <div class="num" style="font-size:40px;font-weight:800;color:#D97706;margin:6px 0;">Max 3</div>
          <div style="font-size:15px;font-weight:600;color:#475569;">devis RESCERT vérifiés</div>
        </div>
      </div>

      <div style="text-align:center;color:#F8FAFC;font-size:19px;font-weight:600;">
        &#9733; Tiers de confiance indépendant · 1er contact écrit · Arrêt en 1 clic · Aegis Solaire
      </div>
    </div>
  </body></html>`
}

/**
 * V7_AD3 — Pattern-Interrupt Tactile sur table réelle (ADN champion V2_AD1 à 9,42 €/lead + V4_AD1 à 2,93 % CTR) :
 * Vraie scène intérieure table en bois + 2 feuilles de devis réalistes 2026 (AVEC TVA 6 % et RGIE, ZERO mot "Marge"),
 * + angle Bouclier Avant Acompte / Audit gratuit.
 */
function buildAd3Html() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#EEF2F4;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_TABLE_QUOTES}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 46%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.88) 25%, rgba(255,255,255,0.0) 44%, rgba(15,23,42,0.16) 66%, rgba(15,23,42,0.86) 100%);"></div>

    <div style="position:relative;z-index:2;padding:42px 52px 0;">
      <div style="display:inline-flex;align-items:center;gap:8px;padding:7px 16px;border-radius:999px;background:#FFFFFF;border:1.5px solid #CBD5E1;margin-bottom:18px;">
        <span style="color:#059669;display:inline-flex;">${SVG_SHIELD}</span>
        <span class="num" style="font-size:14px;font-weight:800;color:#142D42;letter-spacing:0.06em;">BOUCLIER PROSPECT · AUDIT GRATUIT AVANT ACOMPTE</span>
      </div>

      <h1 class="heading" style="font-size:56px;line-height:1.05;font-weight:800;color:#0F172A;">
        Ne signez jamais un acompte<br/>
        <span style="color:#B45309;">avant d&apos;avoir comparé 3 devis.</span>
      </h1>
      <p style="margin-top:10px;font-size:21px;color:#334155;font-weight:600;line-height:1.32;">
        Aegis Solaire défend votre budget : <strong style="color:#0F172A;">3 offres RESCERT</strong> comparées + contrôle gratuit.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 44px 32px;display:flex;flex-direction:column;gap:20px;">
      <!-- 2 feuilles de devis papier réalistes posées au premier plan de la table en bois -->
      <div style="display:grid;grid-template-columns:1fr 1.06fr;gap:22px;align-items:end;">
        <!-- Feuille Gauche : Devis isolé réaliste (TVA 6 % incluse) -->
        <div style="transform:rotate(-1.6deg);background:#FDFCF9;border:1px solid #CBD5E1;border-radius:6px;padding:22px 24px 24px;box-shadow:0 24px 44px rgba(15,23,42,0.44);">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #E2E8F0;padding-bottom:10px;margin-bottom:12px;">
            <span style="font-size:14px;font-weight:800;color:#1E293B;letter-spacing:0.04em;">DEVIS A · COMMERCIAL ISOLÉ</span>
            <span style="color:#DC2626;display:inline-flex;">${SVG_X}</span>
          </div>
          <div style="font-size:14px;font-weight:700;color:#334155;margin-bottom:8px;">12 panneaux Tier-1 (5,3 kWc)</div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#475569;padding:5px 0;border-bottom:1px solid #E2E8F0;">
            <span>Panneaux + onduleur</span><span class="num" style="font-weight:700;">3 950 €</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#475569;padding:5px 0;border-bottom:1px solid #E2E8F0;">
            <span>Pose, structure &amp; RGIE</span><span class="num" style="font-weight:700;">2 455 €</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#475569;padding:5px 0;border-bottom:1px solid #CBD5E1;">
            <span>TVA 6 % (maison &gt; 10 ans)</span><span class="num" style="font-weight:700;">385 €</span>
          </div>
          <div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:15px;font-weight:700;color:#475569;">Total TTC</span>
            <span style="position:relative;display:inline-block;">
              <span class="num" style="font-size:38px;font-weight:800;color:#1F2937;">6 790 €</span>
              ${SVG_DARK_STRIKE}
            </span>
          </div>
          <div style="margin-top:10px;display:inline-block;background:#FEE2E2;color:#B91C1C;padding:4px 10px;border-radius:6px;font-size:13px;font-weight:800;">
            Surfacturé sans concurrence
          </div>
        </div>

        <!-- Feuille Droite : Devis comparé RESCERT -->
        <div style="transform:rotate(1.3deg);background:#FFFFFF;border:3px solid #16A34A;border-radius:6px;padding:22px 24px 20px;box-shadow:0 28px 50px rgba(15,23,42,0.50);">
          <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #DCFCE7;padding-bottom:10px;margin-bottom:12px;">
            <span style="font-size:14px;font-weight:800;color:#142D42;letter-spacing:0.04em;">DEVIS B · COMPARÉ RESCERT</span>
            <span style="color:#15803D;display:inline-flex;">${SVG_CHECK}</span>
          </div>
          <div style="font-size:14px;font-weight:700;color:#0F172A;margin-bottom:8px;">Même matériel Tier-1 (5,3 kWc)</div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#334155;padding:5px 0;border-bottom:1px solid #E2E8F0;">
            <span>Panneaux + onduleur</span><span class="num" style="font-weight:700;">3 290 €</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#334155;padding:5px 0;border-bottom:1px solid #E2E8F0;">
            <span>Pose, structure &amp; RGIE</span><span class="num" style="font-weight:700;">1 748 €</span>
          </div>
          <div style="display:flex;justify-content:space-between;font-size:14px;color:#334155;padding:5px 0;border-bottom:1px solid #CBD5E1;">
            <span>TVA 6 % (maison &gt; 10 ans)</span><span class="num" style="font-weight:700;">302 €</span>
          </div>
          <div style="margin-top:12px;display:flex;align-items:baseline;justify-content:space-between;">
            <span style="font-size:15px;font-weight:700;color:#0F172A;">Total TTC</span>
            <span class="num" style="font-size:42px;font-weight:800;color:#15803D;">5 340 €</span>
          </div>
          <div style="margin-top:8px;display:flex;justify-content:center;">
            <div style="position:relative;display:inline-block;padding:4px 16px;">
              <span class="hand" style="font-size:32px;font-weight:700;color:#15803D;">- 1 450 € vérifiés !</span>
              ${SVG_GREEN_CIRCLE}
            </div>
          </div>
        </div>
      </div>

      <div style="background:rgba(255,255,255,0.94);border-radius:999px;padding:12px 24px;text-align:center;font-size:18px;font-weight:700;color:#0F172A;box-shadow:0 8px 20px rgba(0,0,0,0.22);">
        Contrôle gratuit avant acompte · 1er contact écrit · Arrêt 1 clic · Aegis Solaire
      </div>
    </div>
  </body></html>`
}

/**
 * V7_AD4 — B2B PME & Entrepôts (> 20 kWc) sur la nouvelle photo entrepôt + bornes EV :
 * 3 cartes KPI alignées au millimètre (même échelle visuelle, 0 URL brute, arguments CFO/dirigeant).
 */
function buildAd4B2bHtml() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1080px;background:#0F172A;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_SME_WAREHOUSE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 60%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(15,23,42,0.74) 24%, rgba(15,23,42,0.0) 40%, rgba(15,23,42,0.0) 64%, rgba(15,23,42,0.90) 84%, rgba(15,23,42,0.96) 100%);"></div>

    <div style="position:relative;z-index:2;padding:38px 46px 0;">
      <div style="display:inline-flex;align-items:center;gap:9px;padding:7px 16px;border-radius:999px;background:rgba(15,23,42,0.78);border:1.5px solid rgba(251,191,36,0.72);margin-bottom:16px;">
        <span style="width:8px;height:8px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
        <span class="num" style="font-size:14px;font-weight:800;color:#FDE68A;letter-spacing:0.06em;">ENTREPRISES &amp; PME · TOITURES &gt; 20 kWc</span>
      </div>

      <h1 class="heading" style="font-size:50px;line-height:1.07;font-weight:800;color:#FFFFFF;">
        Toiture PME &amp; Entrepôt :<br/>
        <span style="color:#FBBF24;">défendez votre €/kWc et votre TRI.</span>
      </h1>
    </div>

    <div style="position:relative;z-index:2;padding:0 42px 30px;display:flex;flex-direction:column;gap:16px;">
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;align-items:stretch;">
        <div style="background:rgba(255,255,255,0.96);border-radius:14px;padding:18px 20px;box-shadow:0 12px 26px rgba(0,0,0,0.3);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:12px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Facture réseau</div>
          <div class="num" style="font-size:34px;font-weight:800;color:#059669;margin:6px 0;">-25 à -35 %</div>
          <div style="font-size:14px;font-weight:600;color:#475569;">économies dès l&apos;an 1</div>
        </div>
        <div style="background:rgba(255,255,255,0.96);border-radius:14px;padding:18px 20px;box-shadow:0 12px 26px rgba(0,0,0,0.3);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:12px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Amortissement</div>
          <div class="num" style="font-size:34px;font-weight:800;color:#0F172A;margin:6px 0;">3,5 – 5,5 ans</div>
          <div style="font-size:14px;font-weight:600;color:#475569;">DPI 2026 &amp; fiscalité BE</div>
        </div>
        <div style="background:rgba(255,255,255,0.96);border-radius:14px;padding:18px 20px;box-shadow:0 12px 26px rgba(0,0,0,0.3);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:12px;font-weight:800;color:#475569;text-transform:uppercase;letter-spacing:0.04em;">Conformité GRD</div>
          <div class="num" style="font-size:34px;font-weight:800;color:#D97706;margin:6px 0;">C10/11</div>
          <div style="font-size:14px;font-weight:600;color:#475569;">Cabine HT · ORES / Sibelga</div>
        </div>
      </div>

      <div style="text-align:center;color:#F8FAFC;font-size:18px;font-weight:600;">
        Bureaux d&apos;études RESCERT en concurrence · Audit gratuit avant acompte · Aegis Solaire
      </div>
    </div>
  </body></html>`
}

/**
 * V7_AD5 — Panier Haute Valeur : Panneaux + Batterie 10 kWh (Wallonie & Bruxelles) :
 * Capitalise sur V4_AD2 (2,71 % CTR, 17,55 € CPL) + fort taux d'achat marketplace (panier ~7 600–9 450 €).
 */
function buildAd5BatteryHtml() {
  return `<!doctype html><html><head>${SHARED_HEAD}</head>
  <body style="width:1080px;height:1350px;background:#0F172A;position:relative;display:flex;flex-direction:column;justify-content:space-between;">
    <img src="${SCENE_TWILIGHT_HOUSE}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center 55%;" />
    <div style="position:absolute;inset:0;background:linear-gradient(180deg, rgba(15,23,42,0.88) 0%, rgba(15,23,42,0.68) 26%, rgba(15,23,42,0.0) 44%, rgba(15,23,42,0.0) 64%, rgba(15,23,42,0.88) 84%, rgba(15,23,42,0.96) 100%);"></div>

    <div style="position:relative;z-index:2;padding:44px 52px 0;">
      <div style="display:inline-flex;align-items:center;gap:9px;padding:8px 18px;border-radius:999px;background:rgba(15,23,42,0.74);border:1.5px solid rgba(251,191,36,0.72);margin-bottom:20px;">
        <span style="width:8px;height:8px;border-radius:50%;background:#FBBF24;display:inline-block;"></span>
        <span class="num" style="font-size:15px;font-weight:800;color:#FDE68A;letter-spacing:0.06em;">WALLONIE &amp; BRUXELLES · AUTONOMIE ~70 %</span>
      </div>

      <h1 class="heading" style="font-size:56px;line-height:1.06;font-weight:800;color:#FFFFFF;">
        Panneaux + batterie <span class="num">10 kWh</span> :<br/>
        <span style="color:#FBBF24;">pourquoi payer 1 850 € de trop ?</span>
      </h1>
      <p style="margin-top:12px;font-size:20.5px;color:#E2E8F0;font-weight:500;line-height:1.35;">
        12 panneaux Tier-1 (<strong style="color:#FFFFFF;">5,3 kWc</strong>) + batterie <strong style="color:#FFFFFF;">10 kWh</strong> · Pose, RGIE &amp; TVA 6 % : 3 offres RESCERT.
      </p>
    </div>

    <div style="position:relative;z-index:2;padding:0 48px 34px;display:flex;flex-direction:column;gap:18px;">
      <div style="display:grid;grid-template-columns:1fr 1.18fr;gap:18px;align-items:stretch;">
        <div style="background:rgba(255,255,255,0.96);border-radius:18px;padding:24px 26px;box-shadow:0 18px 36px rgba(0,0,0,0.34);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="font-size:14px;font-weight:800;color:#64748B;text-transform:uppercase;letter-spacing:0.06em;">1er devis isolé</div>
          <div style="margin:10px 0 8px;">
            <span style="position:relative;display:inline-block;">
              <span class="num" style="font-size:48px;font-weight:800;color:#64748B;">9 450 €</span>
              ${SVG_RED_STRIKE}
            </span>
          </div>
          <div style="font-size:16px;font-weight:600;color:#475569;line-height:1.35;">
            12 panneaux + batterie 10 kWh · sans concurrence
          </div>
        </div>

        <div style="background:#FFFFFF;border:3px solid #10B981;border-radius:18px;padding:24px 26px;box-shadow:0 22px 42px rgba(0,0,0,0.42);display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="display:inline-flex;align-items:center;gap:6px;background:#ECFDF5;color:#059669;padding:5px 12px;border-radius:8px;font-size:14px;font-weight:800;letter-spacing:0.04em;">
              ${SVG_CHECK} <span>COMPARÉ RESCERT</span>
            </span>
            <span style="font-size:13px;font-weight:800;color:#475569;letter-spacing:0.04em;">VIA AEGIS SOLAIRE</span>
          </div>
          <div class="num" style="margin:8px 0 8px;font-size:52px;font-weight:800;color:#059669;line-height:1.05;">
            7 600 €
          </div>
          <div>
            <span style="display:inline-block;background:#059669;color:#FFFFFF;padding:6px 14px;border-radius:8px;font-size:15px;font-weight:800;">
              -1 850 € · Pose, RGIE &amp; TVA 6 % inclus
            </span>
          </div>
        </div>
      </div>

      <div style="background:rgba(15,23,42,0.78);border:1px solid rgba(251,191,36,0.38);border-radius:14px;padding:13px 22px;display:flex;align-items:center;justify-content:space-between;color:#F8FAFC;font-size:17px;font-weight:700;">
        <span style="display:inline-flex;align-items:center;gap:10px;">
          ${SVG_STARS_5}
          <span>100 % gratuit · 1er contact écrit · Arrêt 1 clic</span>
        </span>
        <span style="color:#FBBF24;font-weight:800;">Aegis Solaire &rarr;</span>
      </div>
    </div>
  </body></html>`
}

const SPECS = [
  { name: "V7_AD1_ECART_REEL_5KWC_4X5.png", width: 1080, height: 1350, html: buildAd1Html() },
  { name: "V7_AD2_BRUXELLES_BRUGEL_4X5.png", width: 1080, height: 1350, html: buildAd2Html() },
  { name: "V7_AD3_BOUCLIER_ACOMPTE_4X5.png", width: 1080, height: 1350, html: buildAd3Html() },
  { name: "V7_AD4_PME_B2B_TRI_1X1.png", width: 1080, height: 1080, html: buildAd4B2bHtml() },
  { name: "V7_AD5_BATTERIE_10KWH_4X5.png", width: 1080, height: 1350, html: buildAd5BatteryHtml() },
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
