---
name: init42-accounting
description: Use when the user asks to do accounting, audit finances, prepare Belgian Intervat VAT returns (T1-T4) or IPP taxes, or reconcile Odoo, Mollie, and bank transactions for INIT42 / Aegis Solaire (e.g. "Fais ma compta", "Boucle le T4").
---

# Comptabilité & Fiscalité Belge — INIT42 (Aegis Solaire)

## Entité & Accès API

- **Entité légale :** `INIT42 (Nathan Remacle)` · Entreprise individuelle (PP / Étudiant-Indépendant) · BCE `1039.899.980` · TVA `BE 1039.899.980` · ID Peppol `0208:1039899980` · Siège `Thier Martin 113 boîte C, 4651 Herve, Belgique`
- **Banque pro :** Hello bank! / BNP Paribas Fortis `BE84 0020 3534 7259` (`GEBABEBB`)
- **Odoo Facturation (One App Free, `0 €/mois`) :** `https://init42.odoo.com`
  - **API live gratuite :** `POST https://init42.odoo.com/json/2/<model>/<method>` avec `Authorization: bearer ${ODOO_MCP_KEY}` (clé dans `.env.local`).
  - **Modèles clés :** `account.move` (`out_invoice`/`out_refund` Peppol + `in_invoice`/`in_refund` factures fournisseurs reçues sur `contact@init42.be`), `account.bank.statement.line`, `account.payment`.
  - ⚠️ **Règle d'or Odoo :** Ne jamais installer une 2e app dans Odoo ni activer l'OCR IA payant.
- **Autres sources dans `.env.local` & flux entrants :**
  - `NEXT_PUBLIC_SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` (`invoices`, `accounting_expenses`, `accounting_expense_drafts`, `media_partners`), `MOLLIE_API_KEY`, `MOLLIE_ORG_ACCESS_TOKEN`, `CBE_API_KEY`, **`TWILIO_ACCOUNT_SID` + `TWILIO_AUTH_TOKEN`** (solde & conso live).
  - Boîte de dépôt factures entrantes (Resend Inbound → `accounting_expense_drafts`) : `factures@inbound.aegissolaire.com`.

---

## Procédure d'exécution (« Fais ma compta »)

### 1. Lancer l'audit live en lecture seule
Exécute d'abord le script consolidé (remplace `--year` et `--quarter` selon la période visée, `0` = année complète) :

```powershell
node .agent/skills/init42-accounting/scripts/audit-compta.mjs --year 2026 --quarter 4
```

Le script croise en une passe **Odoo + Supabase + Mollie (paginé) + Twilio** et détecte automatiquement :
- Paiements Mollie sans facture Supabase (`missingInSupabaseFromMollie`) et remboursements Mollie sans note de crédit (`mollieRefundsMissingCreditNote`)
- Factures Supabase absentes d'Odoo (`missingInOdooFromSupabase`) ou non envoyées sur Peppol (`peppolUnsentInOdoo`)
- Paiements orphelins en double dans Odoo (`orphanOdooPayments`, `state !== 'reconciled'`)
- Débits bancaires Hello bank! (`unbookedBankDebits`), encaissements non-Mollie / virements directs clients (`unmatchedBankCredits`), factures fournisseurs Odoo `in_invoice` non reportées (`unbookedOdooVendorBills`), factures Mollie (`missingMollieInvoices`), brouillons IA en attente (`pendingExpenseDrafts`), et **dépenses/soldes Twilio non comptabilisés (`twilioUnbookedSpend`)**
- Grilles Intervat (`[03]`, `[49]`, `[82]`, `[83]`, `[87]`, `[88]`, `[54]`, `[55]`, `[56]`, `[59]`, `[64]`, `[71]`, `[72]`) + IPP annuel + **seuils Étudiant-Indépendant 2026** + Listing clients TVA (`> 250 € HTVA`).

### 2. Vérifier les éléments hors banque pro & fournisseurs actifs
Demande à l'utilisateur s'il y a de nouveaux frais ou justificatifs depuis le dernier arrêté sur :
- **Moyens de paiement hors compte pro :** cartes personnelles **Revolut** (`BE66 6509 6512 2543`) et **Paribas Fortis** (`BE13 0018 5893 1339`), **PayPal** (vérifié le `04/11/2026`), et **Trade Republic** (`BE94 9194 7868 6314`).
- **Fournisseurs SaaS / Infra / Pub à contrôler (PDF mensuels & facturation `BE1039899980`) :**
  - *Actifs payants :* **Meta Ads** (`IE9692928F`), **Mollie** (`NL815839091B01`), **Vercel** (Pro + AI Gateway + Domains, USA), **Resend** (Pro, USA), **Twilio** (Verify/Lookup — solde prépayé USD, vérifier sur le PDF l'entité exacte : **Twilio Ireland Ltd `IE3212425EH`** UE vs **Twilio Inc.** USA), **Infomaniak** (Suisse = **Hors-UE**), **Google One / Google Workspace** (`IE6388047V`), **Cursor** / outils IA.
  - *À l'usage / en veille (gratuit sous quota, payant dès dépassement ou upgrade) :* **Google Cloud Platform** (**Google Solar API** + **Google Maps API** — `Google Cloud EMEA`, Irlande UE), **Supabase**, **Upstash Redis**, **cbeapi.be**, **Google Ads**.
- **Autres postes belges déductibles :**
  - **Cotisations sociales trimestrielles Xerius** (`100 %` déductibles IPP, `category: 'social_contributions'`, hors TVA).
  - **Frais mixtes & matériel :** Internet/GSM (`75 %` TVA/IPP), quote-part bureau domicile (`15 %`), matériel IT/vidéo (`< 1 000 €` HTVA en `[82]` vs `>= 1 000 €` en `[83]` amorti 3 ans).
  - **Commissions Media Partners** (`media_partners` externes) sur facture reçue (B2B BE `21 %` TVA ou autoliquidation).

### 3. Régulariser proprement (avec accord utilisateur)
Avant toute écriture en production :
- Présenter les anomalies détectées et les grilles Intervat/IPP provisoires.
- Après accord, insérer de manière **idempotente** (dédoublonnage strict par `payment_reference` sur `invoices` et `invoice_ref` / `document_sha256` sur `accounting_expenses`), enrichir les adresses BCE via `cbeapi.be` si besoin, et mettre à jour `docs/COMPTABILITE-YYYY-INIT42.md` (ex. `docs/COMPTABILITE-2026-INIT42.md`) ainsi que `docs/COMPTABILITE-ABONNEMENTS.md`.

---

## Règles fiscales belges critiques (zéro erreur)

- **Ventes B2B BE (21 %) & Notes de crédit :** `[03]` (HTVA) + `[54]` (TVA due) ; notes de crédit (`NC-YYYY-XXXX`) en `[49]` (HTVA) + `[64]` (TVA à récupérer) + envoi Peppol. Régularisation sous `AR n°1 art. 4` (au plus tard le 15 du mois suivant).
- **Autoliquidation UE (`Meta IE9692928F`, `Mollie NL815839091B01`, `Google Cloud EMEA / Workspace IE6388047V`, `Twilio Ireland IE3212425EH`) :** `[82]` + `[88]` (base HT) · `[55]` (`+21 %`) · `[59]` (`-21 %`) → impact net TVA = `0 €`.
- **Autoliquidation Hors-UE (`Resend USA`, `Vercel USA`, `Twilio Inc. USA`, `Cursor USA`, et **Suisse `Infomaniak CH` = Hors-UE strict**) si `0 %` TVA avec `BE1039899980` :** `[82]` + `[87]` + `[56]` (`+21 %`) + `[59]` (`-21 %`). *(Toujours vérifier sur le PDF Twilio s'il est facturé par Twilio Ireland UE ou Twilio Inc. USA).*
- **Crédit TVA `[72]` :** si `[59] + [64] > [54] + [55] + [56]`, le solde récupérable bascule en `[72]` (`[71] = 0`).
- **Factures étrangères émises en B2C avec TVA étrangère déjà incluse (ex. ancien Vercel / Google One sans `BE1039899980`) :** `is_reverse_charge: false`, `vat_deductible_pct: 0`, `tax_deductible_pct: 100` → passent uniquement en charge IPP (jamais en `[87]`/`[88]` pour éviter la double TVA).
- **TVA BE non récupérable :** sur restaurant (`0 %` TVA, `69 %` IPP), frais auto (`35 %` TVA, `75 %` IPP) ou mixtes (`75 %`), la fraction de TVA belge non déductible s'ajoute à la base de charge IPP.
- **Exclus TVA & IPP :** apports/remboursements perso (`Nathan Remacle`), micro-virements `±0,01 €`, dépenses privées (ex. `ULG 4000 LIEGE -4,00 €`).
- **Seuils Étudiant-Indépendant 2026 (bénéfice net annuel) :** `8 687,03 €` (0 € cotisations sociales + allocs 100 %) · `11 180,00 €` (0 € IPP) · `12 300,00 €` (à charge parents) · `17 374,08 €` (bascule indépendant principal).
- **Échéances officielles SPF Finances (règle du 25 — Nouvelle Chaîne TVA) :**
  - T1 : `25/04` · T2 : `25/07` · T3 : `25/10` · T4 : `25/01` (année `N+1`). **Si le 25 tombe un week-end, aucun report :** dépôt Intervat **et** paiement au plus tard le **vendredi précédent**.
  - Listing annuel clients assujettis TVA (`> 250 € HTVA`) : `31/03` (année `N+1`).
