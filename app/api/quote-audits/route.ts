import { randomUUID } from "node:crypto"
import { revalidateTag, revalidatePath } from "next/cache"
import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { getBelgiumProvinceKeyFromPostalCode } from "@/lib/belgium-regions"
import { resolveLeadPhoneE164, getEmailError } from "@/lib/leads-validation"
import { checkRateLimit } from "@/lib/rate-limit"
import { Resend } from "resend"

export const dynamic = "force-dynamic"

const QUOTE_AUDITS_BUCKET = "quote-audits"
const MAX_FILE_BYTES = 12 * 1024 * 1024 // 12 Mo

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
])

export async function POST(request: NextRequest) {
  try {
    if (!(await checkRateLimit(request))) {
      return NextResponse.json(
        { error: "Trop de demandes. Veuillez réessayer plus tard." },
        { status: 429 }
      )
    }

    const formData = await request.formData()
    const honeypot = String(formData.get("fax_number") || "").trim()
    if (honeypot !== "") {
      return NextResponse.json({ success: true, id: randomUUID() })
    }

    const file = formData.get("file") as File | null
    const postalCode = String(formData.get("postalCode") || "").trim()
    const segment = formData.get("segment") === "B2B" ? "B2B" : "B2C"
    const email = String(formData.get("email") || "").trim().toLowerCase()
    const phoneRaw = String(formData.get("phone") || "").trim()
    const contactPreference =
      formData.get("contactPreference") === "direct_call" ? "direct_call" : "written_first"
    const wantsCounterOffer = formData.get("wantsCounterOffer") === "true"

    const readUtm = (key: string): string | null => {
      const v = String(formData.get(key) || "").trim()
      return v ? v.slice(0, 120) : null
    }
    const utmSource = readUtm("utm_source")
    const utmMedium = readUtm("utm_medium")
    const utmCampaign = readUtm("utm_campaign")
    const utmContent = readUtm("utm_content")
    const utmTerm = readUtm("utm_term")
    const fbclid = readUtm("fbclid")
    const hasAttribution = Boolean(
      utmSource || utmMedium || utmCampaign || utmContent || utmTerm || fbclid
    )

    if (!file || typeof file.arrayBuffer !== "function") {
      return NextResponse.json({ error: "Veuillez joindre votre devis (PDF ou photo)." }, { status: 400 })
    }
    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json({ error: "Fichier invalide ou supérieur à 12 Mo." }, { status: 400 })
    }
    if (!ALLOWED_MIMES.has(file.type)) {
      return NextResponse.json(
        { error: "Format accepté : PDF, JPG, PNG ou WEBP uniquement." },
        { status: 400 }
      )
    }
    if (!/^[1-9][0-9]{3}$/.test(postalCode)) {
      return NextResponse.json({ error: "Code postal belge valide requis (4 chiffres)." }, { status: 400 })
    }
    const emailErr = getEmailError(email)
    if (emailErr) {
      return NextResponse.json({ error: emailErr }, { status: 400 })
    }
    const phoneResolved = resolveLeadPhoneE164(phoneRaw, segment)
    if (!phoneResolved.valid || !phoneResolved.e164) {
      return NextResponse.json(
        { error: phoneResolved.error || "Numéro de téléphone belge invalide." },
        { status: 400 }
      )
    }

    const supabase = createServiceRoleClient()
    const province = getBelgiumProvinceKeyFromPostalCode(postalCode) || "liege"
    const cleanName = (file.name || "devis.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80)
    const storagePath = `${new Date().toISOString().slice(0, 10)}/${randomUUID()}-${cleanName}`

    // S'assurer que le bucket privé existe
    try {
      await supabase.storage.createBucket(QUOTE_AUDITS_BUCKET, { public: false })
    } catch {
      // Déjà existant
    }

    const fileBuffer = Buffer.from(await file.arrayBuffer())
    const { error: uploadErr } = await supabase.storage
      .from(QUOTE_AUDITS_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadErr) {
      console.error("[Quote Audit] Storage upload error:", uploadErr)
      return NextResponse.json(
        { error: "Impossible de téléverser votre document de manière sécurisée." },
        { status: 500 }
      )
    }

    // Détecter si ce prospect existe déjà dans `leads` (évite tout doublon / conflit partenaire)
    let matchedLead: { id: string; marketplace_status: string; buyers: string[] } | null = null
    try {
      const leadSelect = "id, marketplace_status, created_at, lead_purchases(partners(company_name, is_test))"
      const [byEmail, byPhone] = await Promise.all([
        supabase.from("leads").select(leadSelect).eq("email", email).order("created_at", { ascending: false }).limit(1),
        supabase.from("leads").select(leadSelect).eq("phone", phoneResolved.e164).order("created_at", { ascending: false }).limit(1),
      ])
      const candidates = [...(byEmail.data || []), ...(byPhone.data || [])]
        .sort((a: any, b: any) => String(b.created_at || "").localeCompare(String(a.created_at || "")))
      const first = candidates[0] as any
      if (first) {
        const buyers = (Array.isArray(first.lead_purchases) ? first.lead_purchases : [])
          .map((lp: any) => {
            const p = Array.isArray(lp.partners) ? lp.partners[0] : lp.partners
            return p && !p.is_test ? String(p.company_name || "") : ""
          })
          .filter(Boolean)
        matchedLead = {
          id: String(first.id),
          marketplace_status: String(first.marketplace_status || ""),
          buyers,
        }
      }
    } catch {
      // non-blocking
    }

    const { data: auditRow, error: insErr } = await supabase
      .from("quote_audits")
      .insert({
        lead_id: matchedLead?.id || null,
        segment,
        postal_code: postalCode,
        province,
        email,
        phone: phoneResolved.e164,
        contact_preference: contactPreference,
        wants_counter_offer: wantsCounterOffer,
        file_path: storagePath,
        file_name: cleanName,
        file_mime: file.type,
        status: "pending_audit",
      })
      .select("id")
      .single()

    if (insErr || !auditRow) {
      console.error("[Quote Audit] DB insert error:", insErr)
      return NextResponse.json({ error: "Erreur lors de l'enregistrement de votre audit." }, { status: 500 })
    }

    // Persistance attribution UTM (non bloquante si la migration colonnes n'est pas encore jouée)
    if (hasAttribution) {
      try {
        const { error: utmErr } = await supabase
          .from("quote_audits")
          .update({
            utm_source: utmSource,
            utm_medium: utmMedium,
            utm_campaign: utmCampaign,
            utm_content: utmContent,
            utm_term: utmTerm,
            fbclid,
          })
          .eq("id", auditRow.id)
        if (utmErr && utmErr.code !== "42703") {
          console.error("[Quote Audit] UTM update error:", utmErr)
        }
      } catch {
        // non-blocking (migration optionnelle)
      }
    }

    // Journal d'audit + invalidation immédiate des badges Cockpit admin
    try {
      await supabase.from("audit_log").insert({
        admin_email: "system@aegissolaire.com",
        action: "QUOTE_AUDIT_SUBMITTED",
        entity_type: "quote_audits",
        entity_id: auditRow.id,
        details: {
          segment,
          postal_code: postalCode,
          province,
          email,
          file_name: cleanName,
          wants_counter_offer: wantsCounterOffer,
          matched_lead_id: matchedLead?.id || null,
          matched_lead_buyers: matchedLead?.buyers || [],
          ...(hasAttribution
            ? {
                utm_source: utmSource,
                utm_medium: utmMedium,
                utm_campaign: utmCampaign,
                utm_content: utmContent,
                utm_term: utmTerm,
                fbclid,
              }
            : {}),
        },
        created_at: new Date().toISOString(),
      })
    } catch {
      // non-blocking
    }

    revalidateTag("admin-kpis", "max")
    revalidateTag("admin-badges", "max")
    revalidatePath("/admin", "layout")

    // Notification interne Cellule Technique
    if (process.env.RESEND_API_KEY) {
      try {
        const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")
        const adminUrl = `${siteBase}/admin/devis-audits?auditId=${encodeURIComponent(auditRow.id)}`
        const matchWarning = matchedLead
          ? `\n\nATTENTION DOUBLON / LEAD EXISTANT :\nLead ID : ${matchedLead.id} (statut marketplace : ${matchedLead.marketplace_status})\nPartenaires ayant déjà acheté ce lead : ${matchedLead.buyers.length > 0 ? matchedLead.buyers.join(", ") : "Aucun"}\nVérifier avant toute republication !`
          : ""
        const attributionLine = hasAttribution
          ? `\nOrigine UTM: ${[utmSource, utmMedium, utmCampaign, utmContent, utmTerm].filter(Boolean).join(" / ")}${fbclid ? ` (fbclid)` : ""}`
          : ""
        const resend = new Resend(process.env.RESEND_API_KEY)
        await resend.emails.send({
          from: process.env.RESEND_FROM_EMAIL || "contact@aegissolaire.com",
          to: "contact@aegissolaire.com",
          subject: `[Contre-Expertise Devis] Nouveau devis ${segment} à contrôler (${postalCode})${matchedLead ? " [Lead existant]" : ""}`,
          text: `Nouveau devis déposé sur /verifier-mon-devis\nID: ${auditRow.id}\nSegment: ${segment}\nCP: ${postalCode} (${province})\nEmail: ${email}\nTel: ${phoneResolved.e164}\nFichier: ${cleanName}\nContre-offre demandée d'emblée: ${wantsCounterOffer ? "Oui" : "Après rapport"}${attributionLine}${matchWarning}\n\nTraiter dans l'admin : ${adminUrl}`,
        })
      } catch {
        // non-blocking
      }
    }

    return NextResponse.json({
      success: true,
      auditId: auditRow.id,
      message: "Votre devis a bien été transmis à la Cellule Technique Aegis Solaire.",
    })
  } catch (err: any) {
    console.error("[Quote Audit] Error:", err)
    return NextResponse.json({ error: "Erreur serveur inattendue." }, { status: 500 })
  }
}
