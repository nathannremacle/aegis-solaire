import { createServiceRoleClient } from "@/lib/supabase/admin"
import type { UnifiedInvoiceRecord } from "@/lib/accounting/belgian-tax-rules"

interface OdooStaticIds {
  beCountryId: number
  salesJournalId: number
  bankJournalId: number
  saleTax21Id: number
}

let cachedIds: OdooStaticIds | null = null

export function isOdooSyncConfigured(): boolean {
  return Boolean((process.env.ODOO_MCP_KEY || process.env.ODOO_API_KEY || "").trim())
}

function getOdooConfig(): { url: string; key: string } | null {
  const key = (process.env.ODOO_MCP_KEY || process.env.ODOO_API_KEY || "").trim()
  if (!key) return null
  const url = (process.env.ODOO_URL || "https://init42.odoo.com").trim().replace(/\/$/, "")
  return { url, key }
}

async function odooCall<T = unknown>(
  model: string,
  method: string,
  body: Record<string, unknown>,
  attempt = 1
): Promise<T> {
  const cfg = getOdooConfig()
  if (!cfg) {
    throw new Error("ODOO_MCP_KEY non configurée.")
  }

  const res = await fetch(`${cfg.url}/json/2/${model}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `bearer ${cfg.key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  })

  if (res.status === 429 && attempt <= 3) {
    await new Promise((resolve) => setTimeout(resolve, attempt * 1500))
    return odooCall<T>(model, method, body, attempt + 1)
  }

  if (!res.ok) {
    const txt = await res.text()
    throw new Error(`Odoo ${model}.${method} HTTP ${res.status}: ${txt.slice(0, 300)}`)
  }

  return (await res.json()) as T
}

async function resolveOdooStaticIds(): Promise<OdooStaticIds> {
  if (cachedIds) return cachedIds

  const [countries, saleJournals, bankJournals, taxes] = await Promise.all([
    odooCall<Array<{ id: number }>>("res.country", "search_read", {
      domain: [["code", "=", "BE"]],
      fields: ["id"],
      limit: 1,
    }),
    odooCall<Array<{ id: number }>>("account.journal", "search_read", {
      domain: [["type", "=", "sale"]],
      fields: ["id"],
      limit: 1,
    }),
    odooCall<Array<{ id: number }>>("account.journal", "search_read", {
      domain: [["type", "=", "bank"]],
      fields: ["id"],
      limit: 1,
    }),
    odooCall<Array<{ id: number; amount: number }>>("account.tax", "search_read", {
      domain: [
        ["type_tax_use", "=", "sale"],
        ["amount", "=", 21],
      ],
      fields: ["id", "amount"],
      limit: 5,
    }),
  ])

  cachedIds = {
    beCountryId: countries[0]?.id ?? 20,
    salesJournalId: saleJournals[0]?.id ?? 9,
    bankJournalId: bankJournals[0]?.id ?? 14,
    saleTax21Id: taxes[0]?.id ?? 5,
  }
  return cachedIds
}

function normalizeCompactVat(raw?: string | null): string | null {
  if (!raw) return null
  const digits = raw.replace(/\D/g, "")
  if (digits.length === 9 || digits.length === 10) {
    return `BE${digits.padStart(10, "0")}`
  }
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "")
  return cleaned || null
}

async function resolveOrCreateOdooPartner(
  invoice: UnifiedInvoiceRecord,
  beCountryId: number
): Promise<{
  partnerId: number
  peppolValid: boolean
}> {
  const compactVat = normalizeCompactVat(invoice.client_vat_number || invoice.client_bce_number)
  let partners: Array<{
    id: number
    name: string
    vat: string | false
    street: string | false
    zip: string | false
    city: string | false
    peppol_verification_state?: string | false
  }> = []

  if (compactVat) {
    partners = await odooCall("res.partner", "search_read", {
      domain: [["vat", "=", compactVat]],
      fields: ["id", "name", "vat", "street", "zip", "city", "peppol_verification_state"],
      limit: 1,
    })
  }

  if (partners.length === 0 && invoice.client_company_name) {
    partners = await odooCall("res.partner", "search_read", {
      domain: [["name", "ilike", invoice.client_company_name]],
      fields: ["id", "name", "vat", "street", "zip", "city", "peppol_verification_state"],
      limit: 1,
    })
  }

  if (partners.length > 0) {
    const existing = partners[0]
    const updates: Record<string, unknown> = {}
    if (!existing.street && invoice.client_street) updates.street = invoice.client_street
    if (!existing.zip && invoice.client_postal_code) updates.zip = invoice.client_postal_code
    if (!existing.city && invoice.client_city) updates.city = invoice.client_city
    if (!existing.vat && compactVat) updates.vat = compactVat

    if (Object.keys(updates).length > 0) {
      await odooCall("res.partner", "write", {
        ids: [existing.id],
        vals: updates,
      })
    }

    return {
      partnerId: existing.id,
      peppolValid: existing.peppol_verification_state === "valid",
    }
  }

  const createdIds = await odooCall<number[]>("res.partner", "create", {
    vals_list: [
      {
        name: invoice.client_company_name,
        is_company: true,
        vat: compactVat || false,
        street: invoice.client_street || false,
        zip: invoice.client_postal_code || false,
        city: invoice.client_city || false,
        country_id: invoice.client_country === "BE" ? beCountryId : false,
        email: invoice.client_email || false,
      },
    ],
  })

  const partnerId = Array.isArray(createdIds) ? createdIds[0] : (createdIds as unknown as number)
  const [createdPartner] = await odooCall<Array<{ peppol_verification_state?: string | false }>>(
    "res.partner",
    "search_read",
    {
      domain: [["id", "=", partnerId]],
      fields: ["peppol_verification_state"],
      limit: 1,
    }
  )

  return {
    partnerId,
    peppolValid: createdPartner?.peppol_verification_state === "valid",
  }
}

export interface OdooSyncResult {
  synced: boolean
  skipped?: boolean
  odooMoveId?: number
  peppolSent?: boolean
  peppolState?: string | null
  error?: string
}

/**
 * Synchronise une facture ou note de crédit vers Odoo 20 (création idempotente, validation, paiement rapproché et envoi Peppol).
 */
export async function syncInvoiceToOdoo(
  invoice: UnifiedInvoiceRecord,
  options?: { sendPeppol?: boolean }
): Promise<OdooSyncResult> {
  if (!isOdooSyncConfigured()) {
    return { synced: false, skipped: true }
  }
  if (invoice.status === "cancelled") {
    return { synced: false, skipped: true }
  }

  try {
    const ids = await resolveOdooStaticIds()
    const moveType = invoice.invoice_type === "credit_note" ? "out_refund" : "out_invoice"
    const { partnerId, peppolValid } = await resolveOrCreateOdooPartner(invoice, ids.beCountryId)

    let existingMoves = await odooCall<
      Array<{
        id: number
        name: string
        state: string
        payment_state: string
        peppol_is_sent: boolean
        peppol_move_state: string | false
      }>
    >("account.move", "search_read", {
      domain: [
        ["name", "=", invoice.invoice_number],
        ["move_type", "=", moveType],
      ],
      fields: ["id", "name", "state", "payment_state", "peppol_is_sent", "peppol_move_state"],
      limit: 1,
    })

    let moveId: number
    if (existingMoves.length === 0) {
      const issuedDate = String(invoice.issued_at || new Date().toISOString()).slice(0, 10)
      const createdIds = await odooCall<number[]>("account.move", "create", {
        vals_list: [
          {
            name: invoice.invoice_number,
            move_type: moveType,
            partner_id: partnerId,
            journal_id: ids.salesJournalId,
            invoice_date: issuedDate,
            invoice_date_due: issuedDate,
            ref: invoice.invoice_number,
            payment_reference: invoice.payment_reference || invoice.invoice_number,
            invoice_line_ids: [
              [
                0,
                0,
                {
                  name: invoice.line_description,
                  quantity: 1,
                  price_unit: Math.abs(Number(invoice.amount_htva || 0)),
                  tax_ids: [[6, 0, [ids.saleTax21Id]]],
                },
              ],
            ],
          },
        ],
      })
      moveId = Array.isArray(createdIds) ? createdIds[0] : (createdIds as unknown as number)
      existingMoves = await odooCall("account.move", "search_read", {
        domain: [["id", "=", moveId]],
        fields: ["id", "name", "state", "payment_state", "peppol_is_sent", "peppol_move_state"],
        limit: 1,
      })
    } else {
      moveId = existingMoves[0].id
    }

    let move = existingMoves[0]

    // Validation (passage draft -> posted)
    if (move && move.state === "draft") {
      await odooCall("account.move", "action_post", { ids: [moveId] })
      const [refreshed] = await odooCall<typeof existingMoves>("account.move", "search_read", {
        domain: [["id", "=", moveId]],
        fields: ["id", "name", "state", "payment_state", "peppol_is_sent", "peppol_move_state"],
        limit: 1,
      })
      if (refreshed) move = refreshed
    }

    // Enregistrement du paiement + lettrage automatique (zéro paiement orphelin)
    if (invoice.status === "paid" && move && move.payment_state === "not_paid") {
      const paidDate = String(invoice.paid_at || invoice.issued_at || new Date().toISOString()).slice(
        0,
        10
      )
      const regIds = await odooCall<number[]>("account.payment.register", "create", {
        vals_list: [
          {
            journal_id: ids.bankJournalId,
            payment_date: paidDate,
            communication: invoice.payment_reference || invoice.invoice_number,
          },
        ],
        context: {
          active_model: "account.move",
          active_ids: [moveId],
        },
      })
      const regId = Array.isArray(regIds) ? regIds[0] : (regIds as unknown as number)
      await odooCall("account.payment.register", "action_create_payments", {
        ids: [regId],
        context: {
          active_model: "account.move",
          active_ids: [moveId],
        },
      })
    }

    // Envoi Peppol via account.move.send.wizard (la création du wizard déclenche la vérification Peppol Odoo)
    let peppolSent = Boolean(move?.peppol_is_sent)
    let peppolState: string | null = move?.peppol_move_state ? String(move.peppol_move_state) : null

    const shouldAttemptPeppol =
      options?.sendPeppol !== false &&
      !peppolSent &&
      peppolState !== "done" &&
      Boolean(invoice.client_bce_number || invoice.client_vat_number)

    if (shouldAttemptPeppol) {
      try {
        const wizIds = await odooCall<number[]>("account.move.send.wizard", "create", {
          vals_list: [{}],
          context: {
            active_model: "account.move",
            active_ids: [moveId],
          },
        })
        const wizId = Array.isArray(wizIds) ? wizIds[0] : (wizIds as unknown as number)
        const [wizInfo] = await odooCall<
          Array<{ sending_methods?: string[] | false }>
        >("account.move.send.wizard", "search_read", {
          domain: [["id", "=", wizId]],
          fields: ["sending_methods"],
          limit: 1,
        })
        const methods = Array.isArray(wizInfo?.sending_methods) ? wizInfo.sending_methods : []
        if (peppolValid || methods.includes("peppol")) {
          await odooCall("account.move.send.wizard", "action_send_and_print", {
            ids: [wizId],
            context: {
              active_model: "account.move",
              active_ids: [moveId],
            },
          })

          const [afterPeppol] = await odooCall<typeof existingMoves>("account.move", "search_read", {
            domain: [["id", "=", moveId]],
            fields: ["id", "name", "state", "payment_state", "peppol_is_sent", "peppol_move_state"],
            limit: 1,
          })
          if (afterPeppol) {
            peppolSent = Boolean(afterPeppol.peppol_is_sent)
            peppolState = afterPeppol.peppol_move_state ? String(afterPeppol.peppol_move_state) : null
          }
        }
      } catch (peppolErr: any) {
        console.warn("[Odoo Sync] Peppol send warning:", invoice.invoice_number, peppolErr?.message)
      }
    }

    if (
      invoice.id &&
      !invoice.is_synthesized &&
      (peppolSent || (peppolState && ["done", "processing", "AB"].includes(peppolState)))
    ) {
      const supabase = createServiceRoleClient()
      await supabase
        .from("invoices")
        .update({ peppol_status: "sent" })
        .eq("id", invoice.id)
    }

    return {
      synced: true,
      odooMoveId: moveId,
      peppolSent,
      peppolState,
    }
  } catch (err: any) {
    console.warn("[Odoo Sync] syncInvoiceToOdoo error:", invoice.invoice_number, err?.message || err)
    return {
      synced: false,
      error: err?.message || "Erreur synchronisation Odoo",
    }
  }
}

export interface OdooBatchSyncSummary {
  configured: boolean
  checked: number
  synced: number
  peppolSent: number
  errors: Array<{ invoiceNumber: string; error: string }>
}

/**
 * Rattrape toutes les factures Supabase manquantes dans Odoo, non lettrées ou non encore envoyées sur Peppol.
 */
export async function syncMissingInvoicesToOdoo(): Promise<OdooBatchSyncSummary> {
  if (!isOdooSyncConfigured()) {
    return { configured: false, checked: 0, synced: 0, peppolSent: 0, errors: [] }
  }

  const supabase = createServiceRoleClient()
  const { data: sbInvoices, error } = await supabase
    .from("invoices")
    .select("*")
    .neq("status", "cancelled")
    .order("sequence_number", { ascending: true })
    .limit(500)

  if (error || !sbInvoices) {
    return {
      configured: true,
      checked: 0,
      synced: 0,
      peppolSent: 0,
      errors: [{ invoiceNumber: "ALL", error: error?.message || "Lecture Supabase impossible" }],
    }
  }

  const existingOdoo = await odooCall<
    Array<{
      id: number
      name: string
      state: string
      payment_state: string
      peppol_is_sent: boolean
      peppol_move_state: string | false
    }>
  >("account.move", "search_read", {
    domain: [["move_type", "in", ["out_invoice", "out_refund"]]],
    fields: ["id", "name", "state", "payment_state", "peppol_is_sent", "peppol_move_state"],
    limit: 500,
  })
  const odooByName = new Map(existingOdoo.map((m) => [m.name, m]))

  let synced = 0
  let peppolSent = 0
  const errors: Array<{ invoiceNumber: string; error: string }> = []

  for (const raw of sbInvoices) {
    const inv: UnifiedInvoiceRecord = {
      ...raw,
      amount_htva: Number(raw.amount_htva || 0),
      vat_rate: Number(raw.vat_rate || 21),
      amount_vat: Number(raw.amount_vat || 0),
      amount_ttc: Number(raw.amount_ttc || 0),
      processor_fee_eur: Number(raw.processor_fee_eur || 0),
      credits_amount: Number(raw.credits_amount || 0),
      source_kind: raw.credit_order_id
        ? "credit_order"
        : raw.lead_purchase_id
          ? "lead_direct"
          : "manual",
    }

    const om = odooByName.get(inv.invoice_number)
    const needsSync =
      !om ||
      om.state === "draft" ||
      (inv.status === "paid" && om.payment_state === "not_paid") ||
      (!om.peppol_is_sent && om.peppol_move_state !== "done" && raw.peppol_status !== "sent")

    if (!needsSync) continue

    const res = await syncInvoiceToOdoo(inv)
    if (res.synced) {
      synced += 1
      if (res.peppolSent) peppolSent += 1
    } else if (res.error) {
      errors.push({ invoiceNumber: inv.invoice_number, error: res.error })
    }
  }

  return {
    configured: true,
    checked: sbInvoices.length,
    synced,
    peppolSent,
    errors,
  }
}
