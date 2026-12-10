# Comptabilité — Abonnements & Frais d'Infrastructure (INIT42)

Ce document recense les abonnements récurrents et les coordonnées de facturation électronique liés à l'exploitation d'**Aegis Solaire** (édité par **INIT42** — BCE/TVA `BE 1039.899.980`).

> **Livre comptable complet 2026 (ventes, dépenses, avances perso, Intervat T4 & IPP) :** voir [COMPTABILITE-2026-INIT42.md](./COMPTABILITE-2026-INIT42.md).

## Facturation électronique & Peppol (INIT42)

- **ID Peppol :** `0208:1039899980`
- **Point d'accès Peppol :** Odoo Facturation (`One App Free`, 0 €/mois) — base `init42.odoo.com`
- **E-mail contact Peppol :** `contact@init42.be` (rôle : `Envoi et réception`, journal entrant `Achats`)
- **Entité légale BCE :** `INIT42 (Nathan Remacle)` · BCE/TVA `BE 1039.899.980` · Unité d'établissement `2.391.304.376`
- **Adresse officielle BCE :** `Thier Martin 113 boîte C, 4651 Herve, Belgique`
- **Compte bancaire professionnel :** `BE84 0020 3534 7259` (BIC `GEBABEBB`)

## Abonnements & services API actifs ou à l'usage

| Service | Offre | Moyen de paiement | Statut | Notes comptables (Belgique) |
| :--- | :--- | :--- | :--- | :--- |
| **Odoo Facturation** | **One App Free** (`0 €/mois` — Gratuit à vie) | — | Actif | Point d'accès Peppol gratuit & illimité (`0208:1039899980`). **Ne jamais installer de 2e app ni activer l'OCR IA** pour conserver la gratuité. |
| **Vercel** | **Vercel Pro** (+ AI Gateway & Domains) | Carte pro Hello bank! (`****8453`) | Actif | Hébergement web, fonctions serverless, AI Gateway & domaines. `BE1039899980` encodé le `07/12/2026` *(facture nov. `I2606266535` à 24,20 $ en charge IPP ; passage à 0 % autoliquidation Hors-UE dès décembre)*. |
| **Resend** | **Resend Pro** (envoi + Inbound `factures@inbound.aegissolaire.com`) | **Carte personnelle Revolut** *(à basculer sur `****8453`)* | Actif | Routeur e-mail transactionnel (`18,18 €` / `20,00 $` le `12/11/2026`, autoliquidation Hors-UE `[82]`/`[87]`/`[56]`/`[59]`). Basculer sur carte pro Hello bank! + encoder `BE1039899980`. |
| **Twilio** | **Verify OTP & Lookup v2** (prépayé `USD`) | **Hors banque pro** *(à vérifier : Revolut / Fortis / PayPal)* | **Actif (Full)** | Compte créé le `18/11/2026` avec **`20,00 USD`** de solde prépayé (`0,00 USD` consommés à ce jour). **Non encore comptabilisé dans Supabase** : récupérer le reçu/facture PDF dans Twilio Console, vérifier si l'entité facturante est **Twilio Ireland Ltd (`IE3212425EH`, UE)** ou **Twilio Inc. (USA, Hors-UE)**, et encoder `BE1039899980`. |
| **Meta Ads** | **Publicités Meta** (Facturation au seuil / mensuelle) | Carte pro Hello bank! (`****8453`) | Actif | `Meta Platforms Ireland Ltd` (`IE9692928F`) — autoliquidation UE (`[82]`/`[88]`/`[55]`/`[59]`). Archiver le relevé PDF mensuel consolidé. |
| **Mollie B.V.** | **Passerelle de paiement** (Bancontact / Payconiq / Cartes) | Retenu sur règlements (`mollie_balance`) | Actif | `Mollie B.V.` (`NL815839091B01`) — autoliquidation UE (`[82]`/`[88]`/`[55]`/`[59]`). Synchronisable en 1 clic via `MOLLIE_ORG_ACCESS_TOKEN`. |
| **Infomaniak** | **Hébergement / Mail** (Suisse) | Carte personnelle Revolut | Actif | `Infomaniak Network SA` (Suisse = **Hors-UE strict** → grilles `[82]`/`[87]`/`[56]`/`[59]`, jamais `[88]`). |
| **Google Workspace / Google One** | **Stockage & Messagerie** | Carte personnelle Revolut | Actif | `Google Ireland Ltd` (`IE6388047V`). Sans `BE1039899980` (B2C) → charge IPP uniquement (pas d'autoliquidation). Basculer en profil Pro B2B avec TVA pour passer à 0 % autoliquidation UE. |
| **Cursor** | **IDE IA** | Carte personnelle Revolut | Actif | `Anysphere Inc.` (USA, Hors-UE). Vérifier présence de `BE1039899980` sur les factures mensuelles. |
| **Google Cloud Platform** | **Google Solar API & Google Maps API** | Carte associée GCP | À l'usage *(sous crédit gratuit)* | `Google Cloud EMEA Ltd` (Irlande, UE). Surveiller la facturation mensuelle dès dépassement du crédit gratuit (`[82]`/`[88]`/`[55]`/`[59]` si `BE1039899980` configuré). |
| **Supabase** | **Base Postgres, Auth & Storage** | — | Free / À l'usage | Passer en mode Pro (USA, Hors-UE) uniquement si besoin ; encoder `BE1039899980` le cas échéant. |
| **Upstash Redis** | **Rate-limiting OTP & anti-spam** | — | Free / À l'usage | Facturation USA (Hors-UE) si passage en Pay-As-You-Go / Pro. |
| **cbeapi.be** | **Vérification BCE/KBO temps réel** | — | Gratuit / À l'usage | Prestataire belge (21 % TVA BE récupérable en `[59]`) si passage sur un plan payant. |

---

*Dernière mise à jour : 10/12/2026*
