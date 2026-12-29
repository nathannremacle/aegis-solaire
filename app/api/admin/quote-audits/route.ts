import { NextResponse } from "next/server"
import { getAdminUser } from "@/lib/admin-auth"
import { createServiceRoleClient } from "@/lib/supabase/admin"

export const dynamic = "force-dynamic"

export async function GET() {
  const admin = await getAdminUser()
  if (!admin) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 })
  }

  const supabase = createServiceRoleClient()
  const { data: rows, error } = await supabase
    .from("quote_audits")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const auditList = rows || []
  const leadIds = Array.from(new Set(auditList.map((r: any) => r.lead_id).filter(Boolean)))
  const emails = Array.from(
    new Set(auditList.map((r: any) => String(r.email || "").trim().toLowerCase()).filter(Boolean))
  )
  const phones = Array.from(
    new Set(auditList.map((r: any) => String(r.phone || "").trim()).filter(Boolean))
  )

  const leadMap = new Map<string, any>()
  const leadByEmail = new Map<string, any>()
  const leadByPhone = new Map<string, any>()

  if (leadIds.length > 0 || emails.length > 0 || phones.length > 0) {
    const leadSelect =
      "id, first_name, last_name, email, phone, city, status, marketplace_status, lead_purchases(partners(company_name, is_test))"
    const [byIdRes, byEmailRes, byPhoneRes] = await Promise.all([
      leadIds.length > 0
        ? supabase.from("leads").select(leadSelect).in("id", leadIds)
        : Promise.resolve({ data: [] as any[] }),
      emails.length > 0
        ? supabase.from("leads").select(leadSelect).in("email", emails)
        : Promise.resolve({ data: [] as any[] }),
      phones.length > 0
        ? supabase.from("leads").select(leadSelect).in("phone", phones)
        : Promise.resolve({ data: [] as any[] }),
    ])

    const seenIds = new Set<string>()
    const matchedLeads = [
      ...(byIdRes.data || []),
      ...(byEmailRes.data || []),
      ...(byPhoneRes.data || []),
    ].filter((l: any) => {
      const id = String(l.id)
      if (seenIds.has(id)) return false
      seenIds.add(id)
      return true
    })

    for (const l of matchedLeads as any[]) {
      const buyers = (Array.isArray(l.lead_purchases) ? l.lead_purchases : [])
        .map((lp: any) => {
          const p = Array.isArray(lp.partners) ? lp.partners[0] : lp.partners
          return p && !p.is_test ? String(p.company_name || "") : ""
        })
        .filter(Boolean)

      const summary = {
        id: l.id,
        first_name: l.first_name || "",
        last_name: l.last_name || "",
        city: l.city || null,
        status: l.status || "",
        marketplace_status: l.marketplace_status || "",
        buyers,
      }
      leadMap.set(String(l.id), summary)
      if (l.email) leadByEmail.set(String(l.email).toLowerCase(), summary)
      if (l.phone) leadByPhone.set(String(l.phone), summary)
    }
  }

  const enriched = await Promise.all(
    auditList.map(async (row: any) => {
      let signedFileUrl: string | null = null
      if (row.file_path) {
        try {
          const { data: signed } = await supabase.storage
            .from("quote-audits")
            .createSignedUrl(row.file_path, 3600)
          signedFileUrl = signed?.signedUrl || null
        } catch {
          signedFileUrl = null
        }
      }
      const matchedLead =
        (row.lead_id && leadMap.get(String(row.lead_id))) ||
        (row.email && leadByEmail.get(String(row.email).toLowerCase())) ||
        (row.phone && leadByPhone.get(String(row.phone))) ||
        null

      return {
        ...row,
        signed_file_url: signedFileUrl,
        matched_lead: matchedLead,
      }
    })
  )

  return NextResponse.json({ audits: enriched })
}
