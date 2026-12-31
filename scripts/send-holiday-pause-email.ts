import fs from "node:fs"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"
import { Resend } from "resend"
import { buildInstallerHolidayPauseEmail } from "../lib/email-templates/installer-holiday-pause"
import {
  getPartnerNotificationMode,
  OPTOUT_ALL_MARKER,
} from "../lib/partner-notification-prefs"
import { buildPartnerNotificationUrls } from "../lib/partner-notification-tokens"
import { isDevTestPartner, isUnreachableMockEmail } from "../lib/lead-relance-engine"
import rescertOptoutEmails from "../lib/data/optout-emails.json"
import b2cOptoutEmails from "../lib/data/b2c-optout-emails.json"

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local")
  if (!fs.existsSync(envPath)) return
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const idx = trimmed.indexOf("=")
    if (idx === -1) continue
    const key = trimmed.slice(0, idx).trim()
    let val = trimmed.slice(idx + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!process.env[key]) {
      process.env[key] = val
    }
  }
}

loadEnvLocal()

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function normalizeEmail(email: unknown): string {
  return String(email ?? "").toLowerCase().trim()
}

function assertEmailQuality(
  label: string,
  payload: { subject: string; text: string; html: string }
) {
  const { subject, text, html } = payload
  const combined = `${subject}\n${text}\n${html}`

  if (/[🔒🛡️⚡🎯👉✅🎄🎅🎁]/.test(combined)) {
    throw new Error(`[${label}] Emoji non conforme détecté dans le rendu.`)
  }
  if (/<code\b/i.test(html)) {
    throw new Error(`[${label}] Balise <code> brute interdite détectée dans le HTML.`)
  }
  if (/fabrice\s+remacle/i.test(combined)) {
    throw new Error(`[${label}] Mention personnelle interdite détectée (Fabrice Remacle).`)
  }
  const strippedLegal = combined.replace(
    /Plateforme éditée par INIT42 \(Nathan Remacle\)/g,
    ""
  )
  if (/nathan\s+remacle/i.test(strippedLegal)) {
    throw new Error(`[${label}] Mention personnelle interdite détectée hors footer légal.`)
  }
  if (/\b(undefined|NaN)\b/.test(text)) {
    throw new Error(`[${label}] Valeur indéfinie ou NaN détectée dans la version texte.`)
  }
  for (const required of ["21 décembre 2026", "3 janvier 2027", "4 janvier 2027", "contact@aegissolaire.com"]) {
    if (!html.includes(required) || !text.includes(required)) {
      throw new Error(`[${label}] Mention obligatoire manquante : "${required}"`)
    }
  }
}

async function fetchEligiblePartnersWithBlacklist() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!supabaseUrl || !serviceKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY requis.")
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const [partnersRes, auditOptoutRes, commOptoutsRes] = await Promise.all([
    supabase
      .from("partners")
      .select(
        "id, company_name, email, credits, target_surfaces, is_test, email_notifications_enabled"
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_log")
      .select("entity_id")
      .in("action", ["RESCERT_OUTREACH_OPTOUT", "EMAIL_BLACKLISTED", "PARTNER_OPTOUT_ALL"]),
    supabase
      .from("communication_optouts")
      .select("email_normalized, channel, pause_until")
      .in("channel", ["email", "all"])
      .not("email_normalized", "is", null),
  ])

  if (partnersRes.error) {
    throw new Error(`Erreur lecture partners : ${partnersRes.error.message}`)
  }
  if (auditOptoutRes.error) {
    throw new Error(`Erreur lecture audit_log opt-outs : ${auditOptoutRes.error.message}`)
  }
  if (
    commOptoutsRes.error &&
    commOptoutsRes.error.code !== "42P01" &&
    !/does not exist/i.test(commOptoutsRes.error.message || "")
  ) {
    throw new Error(`Erreur lecture communication_optouts : ${commOptoutsRes.error.message}`)
  }

  const blacklist = new Set<string>()
  for (const raw of Array.isArray(rescertOptoutEmails) ? rescertOptoutEmails : []) {
    const em = normalizeEmail(raw)
    if (em) blacklist.add(em)
  }
  for (const raw of Array.isArray(b2cOptoutEmails) ? b2cOptoutEmails : []) {
    const em = normalizeEmail(raw)
    if (em) blacklist.add(em)
  }
  for (const row of auditOptoutRes.data || []) {
    const em = normalizeEmail((row as any).entity_id)
    if (em && em.includes("@")) blacklist.add(em)
  }
  for (const row of (commOptoutsRes.data || []) as Array<{
    email_normalized?: string | null
    pause_until?: string | null
  }>) {
    const em = normalizeEmail(row.email_normalized)
    if (!em || !em.includes("@")) continue
    if (!row.pause_until || new Date(row.pause_until).getTime() > Date.now()) {
      blacklist.add(em)
    }
  }

  const eligible: Array<{
    id: string
    company_name: string | null
    email: string
    credits: number
  }> = []
  const excluded: Array<{ company_name: string | null; email: string; reason: string }> = []

  for (const p of (partnersRes.data || []) as any[]) {
    const em = normalizeEmail(p.email)
    const surfaces = Array.isArray(p.target_surfaces) ? p.target_surfaces : []
    if (!em || isUnreachableMockEmail(em)) {
      excluded.push({ company_name: p.company_name ?? null, email: String(p.email || ""), reason: "unreachable_email" })
      continue
    }
    if (isDevTestPartner(p)) {
      excluded.push({ company_name: p.company_name ?? null, email: em, reason: "is_test" })
      continue
    }
    if (
      p.email_notifications_enabled === false ||
      surfaces.includes(OPTOUT_ALL_MARKER) ||
      getPartnerNotificationMode(p) === "none"
    ) {
      excluded.push({ company_name: p.company_name ?? null, email: em, reason: "partner_optout_all" })
      continue
    }
    if (blacklist.has(em)) {
      excluded.push({ company_name: p.company_name ?? null, email: em, reason: "global_blacklist" })
      continue
    }
    eligible.push({
      id: String(p.id),
      company_name: (p.company_name as string | null) ?? null,
      email: String(p.email).trim(),
      credits: Number.isFinite(Number(p.credits)) ? Number(p.credits) : 0,
    })
  }

  return { supabase, eligible, excluded }
}

async function main() {
  const args = process.argv.slice(2)
  const testArg = args.find((a) => a.startsWith("--test="))
  const isBroadcast = args.includes("--broadcast")
  const isConfirmed = args.includes("--confirm")
  const isDryRun = !testArg && !isBroadcast

  const siteBaseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.aegissolaire.com"
  ).replace(/\/$/, "")

  const sample = buildInstallerHolidayPauseEmail({
    partnerId: "00000000-0000-4000-8000-000000000001",
    companyName: "Partenaire Test Aegis Solaire",
    credits: 7,
    baseUrl: siteBaseUrl,
  })
  assertEmailQuality("holiday-pause-preview", sample)

  const previewDir = path.resolve(process.cwd(), "scratch", "previews")
  fs.mkdirSync(previewDir, { recursive: true })
  const previewPath = path.join(previewDir, "email-preview-installer-holiday-pause.html")
  fs.writeFileSync(previewPath, sample.html, "utf8")

  console.log("✓ Assertions qualité passées.")
  console.log(`✓ Aperçu HTML généré : ${previewPath}`)
  console.log(`✓ Objet : ${sample.subject}`)

  if (isDryRun) {
    console.log("\nMode --dry-run actif : aucun e-mail ne sera envoyé.")
    const { eligible, excluded } = await fetchEligiblePartnersWithBlacklist()
    console.log(`Éligibles : ${eligible.length} | Exclus : ${excluded.length}`)
    for (const p of eligible) {
      console.log(`  [SEND] ${p.company_name || "Partenaire"} <${p.email}> · ${p.credits} cr.`)
    }
    for (const e of excluded) {
      console.log(`  [SKIP:${e.reason}] ${e.company_name || "Partenaire"} <${e.email}>`)
    }
    return
  }

  const resendApiKey = process.env.RESEND_API_KEY
  if (!resendApiKey) {
    throw new Error("RESEND_API_KEY manquante dans .env.local / environnement.")
  }
  const fromEmail = process.env.RESEND_FROM_EMAIL ?? "contact@aegissolaire.com"
  const replyToEmail = process.env.RESEND_REPLY_TO ?? "contact@aegissolaire.com"
  const resend = new Resend(resendApiKey)

  if (testArg) {
    const targetEmail = testArg.slice("--test=".length).trim()
    if (!targetEmail || !targetEmail.includes("@")) {
      throw new Error(`Adresse e-mail de test invalide : "${targetEmail}"`)
    }
    const { data, error } = await resend.emails.send({
      from: `Aegis Solaire — Équipe Partenaires <${fromEmail}>`,
      to: targetEmail,
      replyTo: replyToEmail,
      subject: `[TEST] ${sample.subject}`,
      html: sample.html,
      text: sample.text,
      tags: [{ name: "category", value: "partner-holiday-pause-test" }],
    })
    if (error) {
      throw new Error(`Échec envoi test Resend : ${error.message}`)
    }
    console.log(`✓ E-mail de test envoyé à ${targetEmail} (Resend ID : ${data?.id})`)
    return
  }

  if (isBroadcast) {
    if (!isConfirmed) {
      throw new Error(
        "Sécurité : l'option --broadcast exige explicitement --confirm pour envoyer aux vrais partenaires."
      )
    }

    const { supabase, eligible, excluded } = await fetchEligiblePartnersWithBlacklist()
    console.log(
      `Démarrage diffusion pause des fêtes : ${eligible.length} partenaire(s) éligible(s), ${excluded.length} exclu(s).`
    )

    let sentCount = 0
    let failedCount = 0
    const results: Array<{ email: string; company: string | null; status: "sent" | "failed"; id?: string; error?: string }> = []

    for (let i = 0; i < eligible.length; i++) {
      const partner = eligible[i]
      const rendered = buildInstallerHolidayPauseEmail({
        partnerId: partner.id,
        companyName: partner.company_name,
        credits: partner.credits,
        baseUrl: siteBaseUrl,
      })
      assertEmailQuality(`broadcast:${partner.email}`, rendered)

      const notifUrls = buildPartnerNotificationUrls(siteBaseUrl, partner.id, partner.email)

      try {
        const { data, error } = await resend.emails.send({
          from: `Aegis Solaire — Équipe Partenaires <${fromEmail}>`,
          to: partner.email,
          replyTo: replyToEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          headers: {
            "List-Unsubscribe": `<${notifUrls.muteAllUrl}>, <mailto:contact@aegissolaire.com?subject=Desabonnement>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
          tags: [{ name: "category", value: "partner-holiday-pause-2026" }],
        })

        if (error) {
          failedCount++
          results.push({ email: partner.email, company: partner.company_name, status: "failed", error: error.message })
          console.error(`  ✗ ${partner.email} : ${error.message}`)
        } else {
          sentCount++
          results.push({ email: partner.email, company: partner.company_name, status: "sent", id: data?.id })
          console.log(`  ✓ [${i + 1}/${eligible.length}] ${partner.email} (${partner.credits} cr., id=${data?.id})`)
        }
      } catch (err: any) {
        failedCount++
        results.push({ email: partner.email, company: partner.company_name, status: "failed", error: err?.message || String(err) })
        console.error(`  ✗ ${partner.email} : ${err?.message || err}`)
      }

      if (i < eligible.length - 1) {
        await sleep(300)
      }
    }

    try {
      await supabase.from("audit_log").insert({
        admin_email: process.env.ADMIN_ALERT_EMAIL || "contact@aegissolaire.com",
        action: "PARTNER_HOLIDAY_PAUSE_EMAIL_SENT",
        entity_type: "partners",
        details: {
          pause_start: "2026-12-21",
          pause_end: "2027-01-03",
          resume_date: "2027-01-04",
          sentCount,
          failedCount,
          totalEligible: eligible.length,
          excludedCount: excluded.length,
          results,
        },
        created_at: new Date().toISOString(),
      })
    } catch {
      // Non bloquant
    }

    console.log(`\nBilan diffusion pause des fêtes : ${sentCount} envoyé(s), ${failedCount} échec(s).`)
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
