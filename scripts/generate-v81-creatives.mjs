import fs from "node:fs"
import path from "node:path"
import { chromium } from "playwright"

const ROOT = process.cwd()
const V8_DIR = path.join(ROOT, "campagnes-meta", "creatives-v8")

function toDataUri(absPath, mime) {
  const buf = fs.readFileSync(absPath)
  return `data:${mime};base64,${buf.toString("base64")}`
}

const PHOTO_CLOSEUP = toDataUri(
  path.join(V8_DIR, "V8_RAW_DEVIS_CLOSEUP_5340_4X5.jpg"),
  "image/jpeg"
)
const PHOTO_STABILO = toDataUri(
  path.join(V8_DIR, "V8_RAW_DEVIS_STABILO_5340_4X5.jpg"),
  "image/jpeg"
)

const SPECS = [
  {
    file: "V8_1_AD1_CLOSEUP_ACTION_4X5.png",
    html: `<!DOCTYPE html>
<html lang="fr-BE">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px;
      height: 1350px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1080px;
      height: 1350px;
      overflow: hidden;
    }
    .canvas img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .sticker-dark {
      position: absolute;
      top: 34px;
      left: 34px;
      background: rgba(17, 24, 39, 0.92);
      color: #F9FAFB;
      padding: 18px 26px;
      border-radius: 16px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.24);
      border: 1px solid rgba(255, 255, 255, 0.14);
      max-width: 730px;
    }
    .sticker-dark .line1 {
      font-size: 34px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.025em;
      font-variant-numeric: tabular-nums;
    }
    .sticker-dark .line2 {
      margin-top: 6px;
      font-size: 29px;
      font-weight: 700;
      line-height: 1.25;
      color: #6EE7B7;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <img src="${PHOTO_CLOSEUP}" alt="Comparaison de deux devis solaires 6 790 € vs 5 340 €" />
    <div class="sticker-dark">
      <div class="line1">Votre devis dépasse 5 500 € pour 5 kWc ?</div>
      <div class="line2">Vérifiez votre juste prix RESCERT en 45 s ↓</div>
    </div>
  </div>
</body>
</html>`,
  },
  {
    file: "V8_1_AD2_STABILO_ACTION_4X5.png",
    html: `<!DOCTYPE html>
<html lang="fr-BE">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: 1080px;
      height: 1350px;
      overflow: hidden;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .canvas {
      position: relative;
      width: 1080px;
      height: 1350px;
      overflow: hidden;
    }
    .canvas img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .sticker-light {
      position: absolute;
      top: 38px;
      left: 38px;
      background: rgba(255, 255, 255, 0.95);
      color: #111827;
      padding: 18px 26px;
      border-radius: 16px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.2);
      max-width: 640px;
    }
    .sticker-light .line1 {
      font-size: 33px;
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.025em;
    }
    .sticker-light .line2 {
      margin-top: 6px;
      font-size: 29px;
      font-weight: 800;
      line-height: 1.24;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
      color: #15803D;
    }
  </style>
</head>
<body>
  <div class="canvas">
    <img src="${PHOTO_STABILO}" alt="Deux devis solaires comparés sur table en bois" />
    <div class="sticker-light">
      <div class="line1">Même toit. Mêmes 12 panneaux.</div>
      <div class="line2">-1 450 € d’écart · Test gratuit en 45 s ↓</div>
    </div>
  </div>
</body>
</html>`,
  },
]

async function main() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1350 },
      deviceScaleFactor: 1,
    })

    for (const spec of SPECS) {
      await page.setContent(spec.html, { waitUntil: "load" })
      const outPath = path.join(V8_DIR, spec.file)
      await page.screenshot({ path: outPath, type: "png" })
      const stat = fs.statSync(outPath)
      console.log(`✓ Généré : ${spec.file} (${(stat.size / 1024).toFixed(0)} Ko)`)
    }
  } finally {
    await browser.close()
  }
}

main().catch((err) => {
  console.error("Erreur génération créas V8.1 :", err)
  process.exit(1)
})
