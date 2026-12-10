#!/usr/bin/env node
/**
 * Audit comptable & fiscal automatisé INIT42 (Aegis Solaire)
 * Croise en lecture seule : Odoo (/json/2/), Supabase, et API Mollie.
 * Usage: node .agent/skills/init42-accounting/scripts/audit-compta.mjs [--year 2026] [--quarter 4]
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function parseArgs(argv) {
  const now = new Date();
  let year = now.getFullYear();
  let quarter = Math.floor(now.getMonth() / 3) + 1;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--year" && argv[i + 1]) year = Number(argv[++i]);
    if (argv[i] === "--quarter" && argv[i + 1]) quarter = Number(argv[++i]);
  }
  return { year, quarter };
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env.local introuvable dans le répertoire courant.");
  }
  const env = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function inPeriod(isoOrDate, year, quarter) {
  if (!isoOrDate) return false;
  const d = String(isoOrDate).slice(0, 10);
  if (!d.startsWith(`${year}-`)) return false;
  if (quarter === 0) return true;
  const month = Number(d.slice(5, 7));
  const q = Math.ceil(month / 3);
  return q === quarter;
}

function getPeriodBounds(year, quarter) {
  if (quarter === 1) return { start: `${year}-01-01`, end: `${year}-03-31` };
  if (quarter === 2) return { start: `${year}-04-01`, end: `${year}-06-30` };
  if (quarter === 3) return { start: `${year}-07-01`, end: `${year}-09-30` };
  if (quarter === 4) return { start: `${year}-10-01`, end: `${year}-12-31` };
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

function formatDeadlineWithWeekendRule(dYear, dMonth, monthLabel) {
  const iso = `${dYear}-${String(dMonth).padStart(2, "0")}-25`;
  const dt = new Date(Date.UTC(dYear, dMonth - 1, 25, 12, 0, 0));
  const dow = dt.getUTCDay();
  if (dow === 0 || dow === 6) {
    const fridayDay = dow === 6 ? 24 : 23;
    return `${iso} (⚠️ week-end → déposer & payer au plus tard le vendredi ${fridayDay} ${monthLabel})`;
  }
  return iso;
}

function getDeadline(year, quarter) {
  if (quarter === 1) return formatDeadlineWithWeekendRule(year, 4, "avril");
  if (quarter === 2) return formatDeadlineWithWeekendRule(year, 7, "juillet");
  if (quarter === 3) return formatDeadlineWithWeekendRule(year, 10, "octobre");
  if (quarter === 4) return formatDeadlineWithWeekendRule(year + 1, 1, "janvier");
  return `${year + 1}-03-31 (Listing clients TVA)`;
}

async function odooJson2(baseUrl, key, model, method, body, attempt = 1) {
  const r = await fetch(`${baseUrl}/json/2/${model}/${method}`, {
    method: "POST",
    headers: {
      Authorization: `bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (r.status === 429 && attempt <= 3) {
    await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
    return odooJson2(baseUrl, key, model, method, body, attempt + 1);
  }
  if (!r.ok) {
    const txt = await r.text();
    throw new Error(`Odoo ${model}.${method} HTTP ${r.status}: ${txt.slice(0, 200)}`);
  }
  return r.json();
}

async function mollieGet(endpointOrUrl, token) {
  const url = endpointOrUrl.startsWith("http")
    ? endpointOrUrl
    : `https://api.mollie.com/v2${endpointOrUrl}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: r.status, data: await r.json() };
}

async function mollieGetAll(initialPath, token, embeddedKey) {
  const items = [];
  let nextUrl = initialPath;
  while (nextUrl) {
    const res = await mollieGet(nextUrl, token);
    if (res.status !== 200) {
      return { status: res.status, items };
    }
    const batch = res.data?._embedded?.[embeddedKey] || [];
    items.push(...batch);
    nextUrl = res.data?._links?.next?.href || null;
  }
  return { status: 200, items };
}

function sumTwilioUsageUsd(records) {
  if (!Array.isArray(records) || records.length === 0) return 0;
  const totalRow = records.find((u) => u.category === "totalprice");
  if (totalRow) return r2(Math.abs(Number(totalRow.price || 0)));
  return r2(records.reduce((acc, u) => acc + Math.abs(Number(u.price || 0)), 0));
}

async function fetchTwilioAudit(env, year, quarter) {
  const sid = (env.TWILIO_ACCOUNT_SID || "").trim();
  const token = (env.TWILIO_AUTH_TOKEN || "").trim();
  if (!sid || !token) {
    return { configured: false };
  }

  const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`;
  const { start, end } = getPeriodBounds(year, quarter);
  const base = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}`;

  try {
    const [accRes, balRes, allTimeRes, periodRes] = await Promise.all([
      fetch(`${base}.json`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(8000) }),
      fetch(`${base}/Balance.json`, { headers: { Authorization: auth }, signal: AbortSignal.timeout(8000) }),
      fetch(`${base}/Usage/Records/AllTime.json`, {
        headers: { Authorization: auth },
        signal: AbortSignal.timeout(8000),
      }),
      fetch(
        `${base}/Usage/Records.json?StartDate=${encodeURIComponent(start)}&EndDate=${encodeURIComponent(end)}`,
        { headers: { Authorization: auth }, signal: AbortSignal.timeout(8000) }
      ),
    ]);

    if (!accRes.ok || !balRes.ok) {
      return {
        configured: true,
        error: `Twilio HTTP ${accRes.status}/${balRes.status}`,
      };
    }

    const [acc, bal, allTime, periodUsage] = await Promise.all([
      accRes.json(),
      balRes.json(),
      allTimeRes.ok ? allTimeRes.json() : Promise.resolve({ usage_records: [] }),
      periodRes.ok ? periodRes.json() : Promise.resolve({ usage_records: [] }),
    ]);

    return {
      configured: true,
      status: acc.status || null,
      type: acc.type || null,
      dateCreated: acc.date_created || null,
      balance: Number(bal.balance || 0),
      currency: bal.currency || "USD",
      periodUsageUsd: sumTwilioUsageUsd(periodUsage.usage_records || []),
      allTimeUsageUsd: sumTwilioUsageUsd(allTime.usage_records || []),
    };
  } catch (err) {
    return {
      configured: true,
      error: err?.message || "Erreur réseau Twilio",
    };
  }
}

async function main() {
  const { year, quarter } = parseArgs(process.argv.slice(2));
  const env = loadEnvLocal();

  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const odooUrl = (env.ODOO_URL || "https://init42.odoo.com").replace(/\/$/, "");
  const odooKey = env.ODOO_MCP_KEY || env.ODOO_API_KEY;

  if (!odooKey) {
    throw new Error("ODOO_MCP_KEY manquante dans .env.local");
  }

  // 1. Fetch Odoo data (3 sequential queries to respect Odoo Online burst rate limits)
  const allOdooAccountMoves = await odooJson2(odooUrl, odooKey, "account.move", "search_read", {
    domain: [["move_type", "in", ["out_invoice", "out_refund", "in_invoice", "in_refund"]]],
    fields: [
      "name",
      "move_type",
      "partner_id",
      "invoice_date",
      "invoice_date_due",
      "amount_untaxed",
      "amount_tax",
      "amount_total",
      "payment_state",
      "state",
      "peppol_is_sent",
      "peppol_move_state",
      "ref",
    ],
    order: "name asc",
    limit: 500,
  });
  const odooMoves = (allOdooAccountMoves || []).filter(
    (m) => m.move_type === "out_invoice" || m.move_type === "out_refund"
  );
  const odooVendorBills = (allOdooAccountMoves || []).filter(
    (m) => m.move_type === "in_invoice" || m.move_type === "in_refund"
  );
  const odooBankLines = await odooJson2(odooUrl, odooKey, "account.bank.statement.line", "search_read", {
    domain: [],
    fields: ["date", "payment_ref", "amount", "partner_name", "is_reconciled"],
    order: "date asc",
    limit: 1000,
  });
  const odooPayments = await odooJson2(odooUrl, odooKey, "account.payment", "search_read", {
    domain: [],
    fields: ["name", "date", "amount", "state", "partner_id"],
    order: "name asc",
    limit: 500,
  });

  // 2. Fetch Supabase data (invoices, expenses, pending AI drafts)
  const [
    { data: sbInvoices, error: invErr },
    { data: sbExpenses, error: expErr },
    { data: sbPendingDrafts, error: draftErr },
  ] = await Promise.all([
    sb.from("invoices").select("*").order("sequence_number", { ascending: true }),
    sb.from("accounting_expenses").select("*").order("expense_date", { ascending: true }),
    sb
      .from("accounting_expense_drafts")
      .select("id, expense_date, supplier_name, amount_htva, source, document_filename, status")
      .eq("status", "pending_review")
      .order("created_at", { ascending: false }),
  ]);
  if (invErr) throw invErr;
  if (expErr) throw expErr;

  // 3. Fetch Mollie (paginated) & Twilio live data
  const [molliePayRes, mollieInvRes, twilioAudit] = await Promise.all([
    mollieGetAll("/payments?limit=250", env.MOLLIE_API_KEY, "payments"),
    env.MOLLIE_ORG_ACCESS_TOKEN
      ? mollieGetAll("/invoices?limit=50", env.MOLLIE_ORG_ACCESS_TOKEN, "invoices")
      : Promise.resolve({ status: 200, items: [] }),
    fetchTwilioAudit(env, year, quarter),
  ]);

  const molliePayments = (molliePayRes.items || []).filter((p) => p.status === "paid");
  const mollieInvoices = mollieInvRes.status === 200 ? mollieInvRes.items : [];

  // 4. Cross-checks: Mollie paid vs Supabase invoices vs Odoo moves
  const sbByRef = new Map((sbInvoices || []).map((i) => [i.payment_reference, i]));
  const odooByNum = new Map((odooMoves || []).map((m) => [m.name, m]));
  const sbCreditNotes = (sbInvoices || []).filter(
    (i) => i.status !== "cancelled" && i.invoice_type === "credit_note"
  );

  const missingInSupabase = [];
  const mollieRefundsMissingCreditNote = [];
  for (const p of molliePayments) {
    const gross = Number(p.amount?.value || 0);
    const refunded = Number(p.amountRefunded?.value || 0);
    if (r2(gross - refunded) <= 0) {
      // Fully refunded payment: if an invoice was issued in Supabase, check credit note
      const issuedInv = sbByRef.get(p.id);
      if (issuedInv && issuedInv.status !== "cancelled") {
        const hasCn = sbCreditNotes.some(
          (cn) =>
            cn.payment_reference === p.id ||
            (cn.notes && (cn.notes.includes(p.id) || cn.notes.includes(issuedInv.invoice_number)))
        );
        if (!hasCn) {
          mollieRefundsMissingCreditNote.push({
            paymentId: p.id,
            invoiceNumber: issuedInv.invoice_number,
            refundedEur: refunded,
            date: (p.paidAt || p.createdAt).slice(0, 10),
          });
        }
      }
      continue;
    }
    if (!sbByRef.has(p.id)) {
      missingInSupabase.push({
        id: p.id,
        date: (p.paidAt || p.createdAt).slice(0, 10),
        amount: gross,
        partner: p.metadata?.partnerCompany || "-",
        description: p.description,
      });
    } else if (refunded > 0) {
      const issuedInv = sbByRef.get(p.id);
      const hasCn = sbCreditNotes.some(
        (cn) =>
          cn.payment_reference === p.id ||
          (cn.notes && (cn.notes.includes(p.id) || cn.notes.includes(issuedInv.invoice_number)))
      );
      if (!hasCn) {
        mollieRefundsMissingCreditNote.push({
          paymentId: p.id,
          invoiceNumber: issuedInv.invoice_number,
          refundedEur: refunded,
          date: (p.paidAt || p.createdAt).slice(0, 10),
        });
      }
    }
  }

  const missingInOdoo = [];
  const peppolUnsentInOdoo = [];
  for (const inv of sbInvoices || []) {
    if (inv.status === "cancelled") continue;
    const om = odooByNum.get(inv.invoice_number);
    if (!om) {
      missingInOdoo.push(inv.invoice_number);
    } else if (!om.peppol_is_sent && om.peppol_move_state !== "done") {
      peppolUnsentInOdoo.push({
        name: om.name,
        peppol_move_state: om.peppol_move_state,
      });
    }
  }

  const orphanOdooPayments = (odooPayments || []).filter(
    (p) => p.state !== "reconciled" && p.state !== "canceled"
  );

  // 5. Cross-check Odoo bank lines & vendor bills (period) vs Supabase expenses & Mollie
  const periodBankLines = (odooBankLines || []).filter((l) => inPeriod(l.date, year, quarter));
  const periodSbExpenses = (sbExpenses || []).filter((e) => inPeriod(e.expense_date, year, quarter));
  const sbExpenseRefs = new Set((sbExpenses || []).map((e) => e.invoice_ref).filter(Boolean));

  const unbookedBankDebits = [];
  const unmatchedBankCredits = [];
  const molliePayoutsInBank = [];
  const personalTransfers = [];

  for (const l of periodBankLines) {
    const refText = l.payment_ref || "";
    if (l.amount > 0) {
      if (/MOLLIE/i.test(refText)) {
        molliePayoutsInBank.push({ date: l.date, amount: l.amount });
      } else if (/REMACLE/i.test(refText) || Math.abs(l.amount) <= 0.05) {
        personalTransfers.push({ date: l.date, amount: l.amount, partner: l.partner_name });
      } else {
        unmatchedBankCredits.push({
          date: l.date,
          amount: l.amount,
          partner: l.partner_name || "-",
          ref: refText.slice(0, 80),
        });
      }
      continue;
    }

    // Debit line
    if (Math.abs(l.amount) <= 0.05) {
      personalTransfers.push({ date: l.date, amount: l.amount, partner: l.partner_name });
      continue;
    }

    const fbMatch = refText.match(/FACEBK\s*\*([A-Z0-9]+)/i);
    const invMatch = refText.match(/NUMERO DE FACTURE\s*:\s*([A-Z0-9-]+)/i);

    if (fbMatch) {
      const fbRef = `FACEBK-${fbMatch[1].toUpperCase()}`;
      // Also match older FBADS-* entries by checking date + amount on Meta in Supabase
      const matched =
        sbExpenseRefs.has(fbRef) ||
        (sbExpenses || []).some(
          (e) =>
            /Meta/i.test(e.supplier_name) &&
            r2(e.amount_htva) === r2(Math.abs(l.amount)) &&
            Math.abs(new Date(e.expense_date) - new Date(l.date)) <= 3 * 86400000
        );
      if (!matched) {
        unbookedBankDebits.push({ date: l.date, amount: Math.abs(l.amount), type: "Meta Ads", ref: fbRef });
      }
    } else if (invMatch) {
      if (!sbExpenseRefs.has(invMatch[1])) {
        unbookedBankDebits.push({
          date: l.date,
          amount: Math.abs(l.amount),
          type: l.partner_name || "Facture carte",
          ref: invMatch[1],
        });
      }
    } else {
      const debitAbs = r2(Math.abs(l.amount));
      const matchedGenericPro = (sbExpenses || []).some((e) => {
        if (e.payment_source && e.payment_source !== "pro_account") return false;
        const daysDiff = Math.abs(new Date(e.expense_date) - new Date(l.date)) / 86400000;
        if (daysDiff > 4) return false;
        const htva = Number(e.amount_htva || 0);
        const ttc = htva + Number(e.vat_paid_be || 0);
        return Math.abs(ttc - debitAbs) <= 0.05 || Math.abs(htva - debitAbs) <= 0.05;
      });
      if (!matchedGenericPro) {
        unbookedBankDebits.push({
          date: l.date,
          amount: debitAbs,
          type: "Autre débit bancaire (vérifier si privé ou pro)",
          ref: refText.slice(0, 80),
        });
      }
    }
  }

  // Check Odoo incoming vendor bills not in Supabase
  const unbookedOdooVendorBills = [];
  for (const bill of odooVendorBills || []) {
    if (bill.state === "cancel") continue;
    if (!inPeriod(bill.invoice_date, year, quarter)) continue;
    const billRef = (bill.ref || "").trim();
    const partnerName = bill.partner_id?.[1] || "";
    const matched =
      sbExpenseRefs.has(bill.name) ||
      (billRef && sbExpenseRefs.has(billRef)) ||
      (sbExpenses || []).some((e) => {
        const daysDiff = Math.abs(new Date(e.expense_date) - new Date(bill.invoice_date)) / 86400000;
        const sameAmt = Math.abs(Number(e.amount_htva || 0) - Number(bill.amount_untaxed || 0)) <= 0.05;
        const sameSupplier =
          partnerName &&
          e.supplier_name &&
          (e.supplier_name.toLowerCase().includes(partnerName.toLowerCase().split(" ")[0]) ||
            partnerName.toLowerCase().includes(e.supplier_name.toLowerCase().split(" ")[0]));
        return daysDiff <= 3 && sameAmt && sameSupplier;
      });
    if (!matched) {
      unbookedOdooVendorBills.push({
        name: bill.name,
        ref: bill.ref || null,
        date: bill.invoice_date,
        supplier: partnerName,
        amountUntaxed: bill.amount_untaxed,
        amountTax: bill.amount_tax,
        state: bill.state,
      });
    }
  }

  // Check Mollie invoices not in Supabase
  const missingMollieInvoices = (mollieInvoices || []).filter(
    (mi) => inPeriod(mi.issuedAt, year, quarter) && !sbExpenseRefs.has(mi.reference)
  );

  // Check Twilio spend/balance not booked in Supabase
  const twilioExpensesAll = (sbExpenses || []).filter((e) => /twilio/i.test(e.supplier_name || ""));
  const twilioExpensesPeriod = periodSbExpenses.filter((e) => /twilio/i.test(e.supplier_name || ""));
  const twilioUnbookedSpend = [];
  if (twilioAudit.configured && !twilioAudit.error && twilioAudit.type === "Full") {
    if ((twilioAudit.balance > 0 || twilioAudit.allTimeUsageUsd > 0) && twilioExpensesAll.length === 0) {
      twilioUnbookedSpend.push({
        reason: "Compte Twilio Full actif avec solde/conso mais aucune dépense Twilio dans Supabase",
        balance: twilioAudit.balance,
        currency: twilioAudit.currency,
        allTimeUsageUsd: twilioAudit.allTimeUsageUsd,
        dateCreated: twilioAudit.dateCreated,
      });
    } else if (twilioAudit.periodUsageUsd > 0 && twilioExpensesPeriod.length === 0) {
      twilioUnbookedSpend.push({
        reason: "Consommation Twilio sur la période sans écriture dans Supabase",
        periodUsageUsd: twilioAudit.periodUsageUsd,
        currency: twilioAudit.currency,
      });
    }
  }

  // 6. Compute Intervat grids for period
  const periodInvoices = (sbInvoices || []).filter(
    (i) => i.status !== "cancelled" && inPeriod(i.issued_at, year, quarter)
  );

  let g03 = 0,
    g49 = 0,
    vatSales = 0,
    vatCn = 0;
  for (const inv of periodInvoices) {
    if (inv.invoice_type === "credit_note") {
      g49 += Math.abs(Number(inv.amount_htva));
      vatCn += Math.abs(Number(inv.amount_vat));
    } else {
      g03 += Number(inv.amount_htva);
      vatSales += Number(inv.amount_vat);
    }
  }

  let g82 = 0,
    g83 = 0,
    g87 = 0,
    g88 = 0,
    g55 = 0,
    g56 = 0,
    g59 = 0;

  for (const exp of periodSbExpenses) {
    if (exp.category === "social_contributions") continue;
    const ht = Number(exp.amount_htva || 0);
    const vatBe = Number(exp.vat_paid_be || 0);
    const vatDed = Math.max(0, Math.min(100, Number(exp.vat_deductible_pct ?? 100))) / 100;

    // Exclude non-VAT-invoice B2C foreign charges from VAT grids [82]/[87]/[88]
    const hasBelgianOrRcVat = exp.is_reverse_charge || vatBe > 0;
    if (!hasBelgianOrRcVat) continue;

    if (exp.is_investment) g83 += ht;
    else g82 += ht;

    if (exp.is_reverse_charge) {
      const rc = r2(ht * 0.21);
      if (exp.supplier_country === "EU") {
        g88 += ht;
        g55 += rc;
      } else if (exp.supplier_country === "NON_EU") {
        g87 += ht;
        g56 += rc;
      }
      g59 += r2(rc * vatDed);
    } else if (vatBe > 0) {
      g59 += r2(vatBe * vatDed);
    }
  }

  const g54 = r2(vatSales);
  const g64 = r2(vatCn);
  const vatBalance = r2(g54 + g55 + g56 - g59 - g64);
  const g71 = vatBalance > 0 ? vatBalance : 0;
  const g72 = vatBalance < 0 ? r2(Math.abs(vatBalance)) : 0;

  // 7. Annual IPP & Client Listing (> 250 EUR HTVA)
  const yearInvoices = (sbInvoices || []).filter(
    (i) => i.status !== "cancelled" && String(i.issued_at).startsWith(`${year}-`)
  );
  const yearExpenses = (sbExpenses || []).filter((e) =>
    String(e.expense_date).startsWith(`${year}-`)
  );

  const caYearHt = r2(
    yearInvoices.reduce(
      (acc, i) => acc + (i.invoice_type === "credit_note" ? -1 : 1) * Number(i.amount_htva),
      0
    )
  );
  const chargesYearTotal = r2(
    yearExpenses.reduce((acc, e) => {
      const vatBe = Number(e.vat_paid_be || 0);
      const vatDed = Math.max(0, Math.min(100, Number(e.vat_deductible_pct ?? 100))) / 100;
      const nonDedBeVat = e.is_reverse_charge ? 0 : Math.max(0, vatBe - r2(vatBe * vatDed));
      return (
        acc +
        (Number(e.amount_htva) + nonDedBeVat) * (Number(e.tax_deductible_pct ?? 100) / 100)
      );
    }, 0)
  );
  const personalAdvancesYear = r2(
    yearExpenses
      .filter((e) => e.payment_source === "personal_card")
      .reduce((acc, e) => acc + Number(e.amount_htva), 0)
  );
  const beneficeNetProvisoire = r2(caYearHt - chargesYearTotal);

  const byVatClient = new Map();
  for (const inv of yearInvoices) {
    if (!inv.client_vat_number) continue;
    const key = inv.client_vat_number;
    const cur = byVatClient.get(key) || {
      company: inv.client_company_name,
      vat: key,
      htva: 0,
      tva: 0,
    };
    const sign = inv.invoice_type === "credit_note" ? -1 : 1;
    cur.htva = r2(cur.htva + sign * Number(inv.amount_htva));
    cur.tva = r2(cur.tva + sign * Number(inv.amount_vat));
    byVatClient.set(key, cur);
  }
  const listingClientsOver250 = [...byVatClient.values()].filter((c) => c.htva > 250);

  const report = {
    period: {
      year,
      quarter: quarter === 0 ? "FULL_YEAR" : `T${quarter}`,
      deadline: getDeadline(year, quarter),
    },
    sources: {
      odooInvoices: odooMoves.length,
      odooVendorBills: odooVendorBills.length,
      odooBankLines: odooBankLines.length,
      odooPayments: odooPayments.length,
      supabaseInvoices: (sbInvoices || []).length,
      supabaseExpenses: (sbExpenses || []).length,
      supabasePendingDrafts: draftErr ? `ERR:${draftErr.message}` : (sbPendingDrafts || []).length,
      molliePaidPayments: molliePayments.length,
      twilio: twilioAudit,
    },
    anomalies: {
      missingInSupabaseFromMollie: missingInSupabase,
      mollieRefundsMissingCreditNote,
      missingInOdooFromSupabase: missingInOdoo,
      peppolUnsentInOdoo,
      orphanOdooPayments: orphanOdooPayments.map((p) => ({
        name: p.name,
        amount: p.amount,
        state: p.state,
        partner: p.partner_id?.[1],
      })),
      unbookedBankDebits,
      unmatchedBankCredits,
      unbookedOdooVendorBills,
      missingMollieInvoices: missingMollieInvoices.map((m) => ({
        reference: m.reference,
        issuedAt: m.issuedAt,
        amount: m.netAmount?.value,
      })),
      twilioUnbookedSpend,
      pendingExpenseDrafts: draftErr ? [] : sbPendingDrafts || [],
    },
    intervat: {
      "[03] Ventes 21% HTVA": r2(g03),
      "[49] Notes de crédit HTVA": r2(g49),
      "[82] Services & biens divers": r2(g82),
      "[83] Investissements": r2(g83),
      "[87] Autres opérations TVA due (Hors UE)": r2(g87),
      "[88] Services UE autoliquidation": r2(g88),
      "[54] TVA due ventes": g54,
      "[55] TVA due UE": r2(g55),
      "[56] TVA due Hors UE": r2(g56),
      "[59] TVA déductible": r2(g59),
      "[64] TVA à récupérer NC": g64,
      "[71] SOLDE TVA À PAYER": g71,
      "[72] CRÉDIT TVA À RÉCUPÉRER": g72,
    },
    annualIpp: {
      year,
      caHtva: caYearHt,
      chargesDeductibles: chargesYearTotal,
      beneficeNetProvisoire,
      avancesPersoRemboursables: personalAdvancesYear,
      studentThresholds2026: {
        socialExemptMax: 8687.03,
        remainingBeforeSocial: r2(Math.max(0, 8687.03 - Math.max(0, beneficeNetProvisoire))),
        ippExemptMax: 11180.0,
        remainingBeforeIpp: r2(Math.max(0, 11180.0 - Math.max(0, beneficeNetProvisoire))),
        parentChargeMax: 12300.0,
        remainingBeforeParentChargeLoss: r2(Math.max(0, 12300.0 - Math.max(0, beneficeNetProvisoire))),
        principalSwitchMin: 17374.08,
        remainingBeforePrincipalSwitch: r2(Math.max(0, 17374.08 - 0.01 - Math.max(0, beneficeNetProvisoire))),
      },
    },
    clientListingOver250: listingClientsOver250,
    bankControlPeriod: {
      molliePayoutsReceivedEur: r2(molliePayoutsInBank.reduce((a, b) => a + b.amount, 0)),
      personalOrMicroTransfersCount: personalTransfers.length,
    },
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error("AUDIT_ERROR:", err.message || err);
  process.exit(1);
});
