# Livre Comptable & Fiscal 2026 — INIT42 (Aegis Solaire)

> **Arrêté provisoire au 16/12/2026** — Ce document consolide l'ensemble des ventes, dépenses, avances personnelles et déclarations TVA / IPP d'**INIT42** sur base du croisement exact entre :
> - L'export bancaire **Odoo / Hello bank!** (`BE84 0020 3534 7259`)
> - La base de données **Supabase** (`invoices`, `accounting_expenses`, `credit_orders`, `lead_purchases`)
> - L'**API Mollie** (paiements + facture mensuelle de frais)
> - Les **11 relevés Revolut** (`BE66 6509 6512 2543`) et **1 relevé Paribas Fortis** (`BE13 0018 5893 1339`)

---

## Identité légale & fiscale

| Champ | Valeur officielle |
| :--- | :--- |
| **Exploitant / Personne physique** | Nathan Remacle (`INIT42`) |
| **Numéro d'entreprise (BCE) & TVA** | `1039.899.980` · `BE 1039.899.980` |
| **Unité d'établissement** | `2.391.304.376` (`INIT42`) |
| **Adresse légale BCE** | `Thier Martin 113 boîte C, 4651 Herve, Belgique` |
| **Début d'activité BCE** | `05/07/2026` (statut actif au `14/07/2026`) |
| **Identifiant Peppol (e-facturation)** | `0208:1039899980` (Odoo Facturation *One App Free* — `init42.odoo.com`) |
| **Compte bancaire professionnel** | Hello bank! / BNP Paribas Fortis `BE84 0020 3534 7259` (BIC `GEBABEBB`) |

---

## 1. Calendrier fiscal officiel (T4 2026 & 2027)

| Échéance | Date exacte | Détail / Action |
| :--- | :--- | :--- |
| **Fin de la période T4 2026** | **Jeudi 31 décembre 2026** | Couvre du `01/10/2026` au `31/12/2026` |
| **Clôture & bouclage comptable T4** | **Entre le 2 et le 10 janvier 2027** | Export bancaire Odoo jusqu'au `31/12/2026` + relevés mensuels Meta/Mollie/Vercel/Resend de décembre |
| **Date limite dépôt + paiement TVA T4 (Intervat)** | **Lundi 25 janvier 2027** | Dépôt Intervat **ET** paiement du solde grille `[71]` au SPF Finances au plus tard ce jour-là |
| **Listing annuel clients assujettis TVA 2026** | **Mercredi 31 mars 2027** | Liste des clients B2B belges dépassant `250,00 € HTVA` sur l'année 2026 |

---

## 2. Journal des ventes B2B 2026 (TVA 21 % Belgique)

### 2.1. Factures déjà numérotées dans Supabase (`FA-2026-0001` → `FA-2026-0013`)

| N° Facture | Date | Client B2B | TVA Client | Prestation | HTVA (€) | TVA 21 % (€) | TTC (€) | Réf. Mollie | Statut Peppol |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| `FA-2026-0001` | `2026-11-17` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#76C42AD7` (Cerfontaine) | 29,50 | 6,20 | 35,70 | `tr_pJNekzUvDWSBCDendHhZJ` | `ready_ubl` |
| `FA-2026-0002` | `2026-11-18` | Rudy Boudin | `BE 0826.126.333` | Déblocage direct B2C `#76C42AD7` (Cerfontaine) | 29,50 | 6,20 | 35,70 | `tr_sPu6XQ8FCA7dNHsJgGiZJ` | `ready_ubl` |
| `FA-2026-0003` | `2026-11-18` | Horizon-Energie | `BE 0544.930.261` | Déblocage direct B2C `#76C42AD7` (Cerfontaine) | 29,50 | 6,20 | 35,70 | `tr_ZVfqrbJrtX8UL6K8skiZJ` | `ready_ubl` |
| `FA-2026-0004` | `2026-11-18` | Horizon-Energie | `BE 0544.930.261` | Déblocage direct B2C `#413E8EAE` (Roly) | 29,50 | 6,20 | 35,70 | `tr_utWZQ8mqMkBovNuH8qiZJ` | `ready_ubl` |
| `FA-2026-0005` | `2026-11-18` | Horizon-Energie | `BE 0544.930.261` | Déblocage direct B2C `#BD3D6C78` (Gerpinnes) | 29,50 | 6,20 | 35,70 | `tr_3dQeX8qd77viSBk3AsiZJ` | `ready_ubl` |
| `FA-2026-0006` | `2026-11-18` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#A63DD867` (Namêche) | 29,50 | 6,20 | 35,70 | `tr_9sDQYTXKDuATk9sUpHjZJ` | `ready_ubl` |
| `FA-2026-0007` | `2026-11-23` | Marullo | `BE 1018.692.812` | Complément B2C `#867F78CD` (Lambermont) | 9,83 | 2,06 | 11,89 | `tr_jRU3wf7jTjyGf5fnKzwZJ` | `ready_ubl` |
| `FA-2026-0008` | `2026-11-24` | Marullo | `BE 1018.692.812` | Pack Accélération (+24 crédits) | 198,00 | 41,58 | 239,58 | `tr_bcXk9PeCgpE2iUhgEQzZJ` | `ready_ubl` |
| `FA-2026-0009` | `2026-11-25` | SAVenergie | `BE 1009.930.742` | Déblocage direct B2C `#32AD8835` (Morialme) | 29,50 | 6,20 | 35,70 | `tr_qpLXctVkcYWDkRrrKn3aJ` | `ready_ubl` |
| `FA-2026-0010` | `2026-11-25` | LightsElec - Complis SRL | `BE 0899.782.787` | Pack Accélération Tremplin (+21 crédits) | 168,50 | 35,39 | 203,89 | `tr_E7vTFM7omUGnn6EYtD4aJ` | `ready_ubl` |
| `FA-2026-0011` | `2026-11-25` | Horizon-Energie | `BE 0544.930.261` | Pack Accélération (+24 crédits) | 198,00 | 41,58 | 239,58 | `tr_dwb385knqse2QyDynG4aJ` | `ready_ubl` |
| `FA-2026-0012` | `2026-11-27` | SAVenergie | `BE 1009.930.742` | Déblocage direct B2C `#5EF4F814` (Wavre) | 29,50 | 6,20 | 35,70 | `tr_wTCY9k7XAYL3dcTj729aJ` | `ready_ubl` |
| `FA-2026-0013` | `2026-11-27` | JH SOLAR | `BE 1004.958.008` | Pack Accélération (+24 crédits) | 198,00 | 41,58 | 239,58 | `tr_FBQe3e2yFD4QhJp8p49aJ` | `ready_ubl` |
| **Sous-total (13 factures)** | | | | | **1 008,33** | **211,79** | **1 220,12** | | |

### 2.2. Factures de régularisation émises le `07/12/2026` (`FA-2026-0014` → `FA-2026-0020` — délai légal AR n°1 art. 4)

> *Synchronisé dans Supabase (`invoices` + `lead_purchases.purchase_channel = 'mollie_direct'`) :* les 7 ventes Mollie du 13 au 17/11/2026 disposent désormais de factures numérotées en `ready_ubl` prêtes pour l'export `.zip` Peppol vers Odoo.

| N° Facture | Date émission | Paiement Mollie | Client B2B | TVA Client | Prestation | HTVA (€) | TVA 21 % (€) | TTC (€) | Réf. Mollie |
| :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | :--- |
| `FA-2026-0014` | `2026-12-07` | `2026-11-13` | Rudy Boudin | `BE 0826.126.333` | Déblocage direct B2C `#413E8EAE` (Roly) | 29,50 | 6,20 | 35,70 | `tr_9GkAMKucbmMwhkyzgRWZJ` |
| `FA-2026-0015` | `2026-12-07` | `2026-11-13` | LightsElec - Complis SRL | `BE 0899.782.787` | Recharge Découverte (+10 crédits) | 98,33 | 20,65 | 118,98 | `tr_eM6JMJf5vp8fiRaG2BXZJ` |
| `FA-2026-0016` | `2026-12-07` | `2026-11-16` | Rudy Boudin | `BE 0826.126.333` | Déblocage direct B2C `#BD3D6C78` (Gerpinnes) | 29,50 | 6,20 | 35,70 | `tr_sT7XTvM8ReJmvXhSU5dZJ` |
| `FA-2026-0017` | `2026-12-07` | `2026-11-16` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#BD3D6C78` (Gerpinnes) | 29,50 | 6,20 | 35,70 | `tr_KVMbjjn8FoiU3tgW2YdZJ` |
| `FA-2026-0018` | `2026-12-07` | `2026-11-16` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#E597CC47` (Wemmel) | 29,50 | 6,20 | 35,70 | `tr_w7NsmfwLo5z2PFEmkYdZJ` |
| `FA-2026-0019` | `2026-12-07` | `2026-11-16` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#413E8EAE` (Roly) | 29,50 | 6,20 | 35,70 | `tr_MSxKoYUmBWF968995adZJ` |
| `FA-2026-0020` | `2026-12-07` | `2026-11-17` | Marullo | `BE 1018.692.812` | Déblocage direct B2C `#0B167B89` (Lodelinsart) | 29,50 | 6,20 | 35,70 | `tr_aX5VbuVQLp7pYrznbUgZJ` |
| **Sous-total (7 factures)** | | | | | | **275,33** | **57,85** | **333,18** | |

### 2.3. Nouvelles factures émises du `07/12` au `16/12/2026` (`FA-2026-0021` → `FA-2026-0023`)

> *Synchronisé dans Supabase & Odoo (`posted` / `paid` / `Peppol envoyé`) :*

| N° Facture | Date | Client B2B | TVA Client | Prestation | HTVA (€) | TVA 21 % (€) | TTC (€) | Réf. Mollie | Statut Peppol |
| :--- | :--- | :--- | :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| `FA-2026-0021` | `2026-12-07` | SOLARITY SRL | `BE 0475.524.286` | Déblocage direct B2C `#BE29EDFC` (Braine-le-Comte) | 39,00 | 8,19 | 47,19 | `tr_Wtp2Yjac7Wihs4MGJTbaJ` | `sent` |
| `FA-2026-0022` | `2026-12-09` | SOLARITY SRL | `BE 0475.524.286` | Déblocage direct B2C `#205CDD24` (Boëlhe) | 29,50 | 6,20 | 35,70 | `tr_jMNbgvvRax5e39MC22haJ` | `sent` |
| `FA-2026-0023` | `2026-12-16` | Horizon-Energie | `BE 0544.930.261` | Pack Accélération (+24 crédits) | 198,00 | 41,58 | 239,58 | `tr_CafsyNVevHmpaT3wBFzaJ` | `sent` |
| **Sous-total (3 factures)** | | | | | **266,50** | **55,97** | **322,47** | | |

- **Opération test exclue :** `2026-11-02` · `tr_BuUdRQ2yTzvLdjtTWozYJ` (`1,00 €` test remboursé intégralement = `0,00 €` net).
- **TOTAL VENTES B2B T4 2026 (au 16/12/2026 — 23 ventes réelles) :** **`1 550,16 € HTVA`** + **`325,61 € TVA`** = **`1 875,77 € TTC`**.

---

## 3. Journal complet des frais professionnels 2026 (`1 039,52 € HTVA` — 48 écritures synchronisées dans Supabase)

### 3.1. Compte professionnel Hello bank! (`BE84 0020 3534 7259`) — T4 2026 (`779,50 € HTVA`)

#### A. Meta Platforms Ireland Limited (`IE9692928F`, UE — Autoliquidation `[88]` / `[55]` / `[59]`) : **`712,00 €`**
- **16 débits initiaux dans Supabase** (`10/11` → `20/11/2026`) : **`259,00 €`**  
  *(1 × `52,00 €` le 10/11 · 9 × `11,00 €` du 11/11 au 15/11 · 6 × `18,00 €` du 15/11 au 20/11)*
- **16 débits bancaires rapprochés** (`21/11` → `10/12/2026`) : **`453,00 €`**  
  *(9 × `18,00 €` les 21, 22, 23×2, 24, 25, 26, 28, 29/11 · 3 × `34,00 €` les 30/11, 01/12, 02/12 · 1 × `35,00 €` le 04/12 `FACEBK-HJ2UNEWSA4` · 1 × `8,00 €` le 07/12 `FACEBK-JFUH7GNSA4` · 1 × `73,00 €` le 07/12 `FACEBK-Q3U9CKATA4` · 1 × `73,00 €` le 10/12 `FACEBK-QEEPBHESA4`)*

#### B. Mollie B.V. (`NL815839091B01`, UE — Autoliquidation `[88]` / `[55]` / `[59]`) : **`25,13 €`**
- `2026-11-30` · Facture `MOL-NL-R2026.0001798234` (commissions de paiement novembre 2026, retenues sur règlements) : **`25,13 €`** HTVA (0 % TVA autoliquidation).

#### C. Vercel Inc. (USA — Hors UE) : **`23,10 €`**
- `2026-11-18` · Prélèvement carte `****8453` (`BNK1/2026/00020`) — Facture `I2606266535` : `USD 24,20` (`20,00 $` + 21 % TVA B2C facturée à tort avant encodage TVA) = `22,07 €` + `0,61 €` frais de traitement + `0,42 €` frais de change = **`23,10 €`**.
- *Traitement fiscal :* passé en **charge pro IPP (`23,10 €`)**, sans double autoliquidation TVA (la TVA `BE 1039.899.980` a été ajoutée sur Vercel le `07/12/2026` pour les prochaines factures à 0 % TVA).

#### D. Resend Inc. (USA — Hors UE · Autoliquidation `[82]` / `[87]` / `[56]` / `[59]`) : **`18,48 €`**
- `2026-12-12` · Facture fiscale `8PPHC0MB-0002` (`Invoice-8PPHC0MB-0002.pdf`, `BE1039899980` présent) : `20,00 USD` (0 % TVA) = **`18,48 €`** au taux BCE du `11/12/2026` (`0,92421`) *(à ajuster au centime près si besoin dès synchro bancaire post-`10/12` ; doublon reçu `Receipt-2576-2909.pdf` rejeté)*.

#### E. BNP Paribas Fortis (`BE0403199702`, Belgique — TVA 21 % récupérable `[82]` / `[59]`) : **`0,79 € HTVA`**
- `2026-12-13` · Facture Peppol `I2606390280` (validée dans Odoo) : `0,29 €` frais de change + `0,50 €` frais de traitement Mastercard debit = **`0,79 € HTVA`** + **`0,17 € TVA (21 %)`** = **`0,96 € TTC`**.

### 3.2. Avances personnelles Revolut (`BE66 6509 6512 2543`) — 11 opérations (`148,52 €`)

| Période | Date | Fournisseur | Pays / Régime | Montant (€) | Traitement TVA T4 | Traitement IPP 2026 |
| :--- | :--- | :--- | :--- | ---: | :--- | :--- |
| **T4 2026** | `2026-11-12` | **Resend** (`20,00 $`) | USA (0 % TVA) | **18,18** | Autoliquidation Hors UE (`[82]`/`[87]`/`[56]`/`[59]`) | 100 % déductible |
| **T4 2026** | `2026-10-08` | **Google** (`g1ai101m`) | Irlande (B2C) | **5,49** | Hors TVA (pas de `BE1039899980`) | Déductible (prorata pro) |
| **T4 2026** | `2026-11-08` | **Google One** | Irlande (B2C) | **5,49** | Hors TVA (pas de `BE1039899980`) | Déductible (prorata pro) |
| **T3 2026** | `2026-07-06` | **Infomaniak** | Suisse (T3) | **15,20** | Hors T4 (période T3) | 100 % déductible |
| **Pré-BCE** | `2026-02-23` | **Cursor** (`20,00 $`) | USA (< 05/07) | **17,03** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-03-15` | **Vercel Domains** (`7,99 $`) | USA (< 05/07) | **7,11** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-03-23` | **Cursor** (`20,00 $`) | USA (< 05/07) | **17,31** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-04-23` | **Cursor** (`20,00 $`) | USA (< 05/07) | **17,16** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-05-01` | **Google Workspace (`aegissol`)** | Irlande (< 05/07) | **7,59** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-06-01` | **Google Workspace (`aegissol`)** | Irlande (< 05/07) | **18,98** | Hors T4 (préparatoire) | 100 % déductible |
| **Pré-BCE** | `2026-07-01` | **Google Workspace (`aegissol`)** | Irlande (< 05/07) | **18,98** | Hors T4 (préparatoire) | 100 % déductible |
| **Sous-total Revolut** | | | | **148,52** | *(dont `29,16 €` en T4)* | *(100 % IPP 2026)* |

### 3.3. Avance personnelle Paribas Fortis (`BE13 0018 5893 1339`) — 1 opération (`111,50 €`)

| Période | Date | Fournisseur | Montant (€) | Traitement TVA | Traitement IPP 2026 |
| :--- | :--- | :--- | ---: | :--- | :--- |
| **T3 2026** | `2026-07-05` | **Xerius** (Droit légal d'inscription BCE) | **111,50** | Exonéré 0 % (hors T4) | 100 % déductible (frais 1er établissement) |

- **Total avances personnelles remboursables par le compte pro :** `148,52 €` + `111,50 €` = **`260,02 €`** *(virement neutre fiscalement si tu te rembourses)*.

---

## 4. Réconciliation bancaire exacte (Hello bank! & Mollie)

- **Apports personnels exploitant (hors TVA, hors CA) :** `+100,00 €` (`2026-07-22`) et `+400,01 €` (`2026-11-03`)
- **Micro-virements techniques de vérification :** `-0,01 €` (`2026-10-27` Mollie) et `+0,01 €` (`2026-11-04` PayPal) → solde `0,00 €`
- **Dépenses privées exclues (non déductibles TVA/IPP) :**
  - `-4,00 €` (`2026-11-06`, `ULG 4000 LIEGE` — prélèvement privé)
  - `27,28 € TTC` (`2026-12-10`, facture Peppol `Sligro-MFS Belgium NV` `2608960071594` — achat privé alimentation/réception annulé dans Odoo et exclu TVA/IPP)
- **Virements Mollie encaissés sur le compte pro :**
  - `2026-11-18` : `+211,15 €` (`T19688405.2611.01`)
  - `2026-11-25` : `+562,60 €` (`T19688405.2611.02`)
  - `2026-12-02` : `+720,01 €` (`T19688405.2612.01`)
  - `2026-12-09` : `+34,41 €` (`T19688405.2612.02`)
  - **Total reçu en banque :** **`1 528,17 €`** (correspond exactement aux ventes encaissées jusqu’au `09/12` diminuées des `25,13 €` de frais Mollie novembre ; la vente `FA-2026-0023` du `16/12` est en transit Mollie).
- **Contrôle du solde Hello bank! synchronisé dans Odoo au `10/12/2026` (`42` mouvements) :**  
  Entrées relevé (`2 028,19 €`) − Sorties relevé (`739,11 €`) = **`1 289,08 €`** ✅

---

## 5. Grilles Intervat T4 2026 *(provisoires au 16/12/2026)*

| Grille Intervat | Libellé officiel | Montant (€) |
| :--- | :--- | ---: |
| **`[03]`** | Opérations à la sortie soumises au taux de 21 % (HTVA) | **1 550,16** |
| **`[82]`** | Services et biens divers (`Meta 712,00` + `Mollie 25,13` + `Resend 36,66` + `BNP 0,79`) | **774,58** |
| **`[87]`** | Autres opérations à l'entrée avec TVA due par le déclarant (Hors UE : `Resend` nov. + déc.) | **36,66** |
| **`[88]`** | Services intracommunautaires UE reçus (`Meta 712,00` + `Mollie 25,13`) | **737,13** |
| **`[54]`** | TVA due sur opérations grille `[03]` (`21 %`) | **325,61** |
| **`[55]`** | TVA due sur services UE `[88]` (`21 %`) | **154,80** |
| **`[56]`** | TVA due sur services hors UE `[87]` (`21 %`) | **7,70** |
| **`[59]`** | TVA déductible (`[55] + [56] + TVA BE 0,17 €`) | **162,67** |
| **`[71]`** | **TAXE DUE À L'ÉTAT (À PAYER AVANT LE 25/01/2027)** | **325,44** |

---

## 6. Synthèse fiscale IPP 2026 *(provisoire au 16/12/2026)*

| Poste | Montant (€) |
| :--- | ---: |
| **Chiffre d'affaires HTVA 2026** | **1 550,16** |
| Frais professionnels — Compte pro Hello bank! (T4) | − 779,50 |
| Frais professionnels — Avances perso Revolut (11 opérations 2026) | − 148,52 |
| Frais professionnels — Avance perso Paribas Fortis (Xerius BCE `05/07/2026`) | − 111,50 |
| **Total charges professionnelles déductibles 2026** | **− 1 039,52** |
| **Bénéfice net imposable provisoire 2026** *(avant cotisations sociales & IPP)* | **+ 510,64** |

---

## 7. Checklist de clôture (d'ici début janvier 2027)

- [x] **Régularisation & synchronisation Supabase + Odoo (`16/12/2026`) :** 23 factures (`FA-2026-0001` → `FA-2026-0023`) 100 % envoyées sur Peppol, 48 dépenses (`1 039,52 € HTVA`) dont 3 débits Meta Ads (`154,00 €`), Resend `8PPHC0MB-0002` (`18,48 €`), BNP Paribas Fortis `I2606390280` (`0,79 €` + `0,17 €` TVA), et exclusion privée Sligro `2608960071594`.
- [x] **Resend Billing :** basculé sur carte pro `****8453` + `BE1039899980` encodé (`Invoice-8PPHC0MB-0002.pdf` du `12/12/2026` à `0 %` TVA).
- [ ] **Twilio (`18,60 USD` restants / `1,40 USD` conso déc.) :** vérifier dans Twilio Console → *Bills & payments → Payment history* l'origine des `20,00 USD` initiaux (crédit promo gratuit vs paiement sur `Visa **** 6319` ou `Mastercard **** 8453`) et télécharger le PDF dès émission de la facture décembre.
- [ ] **Synchro bancaire Hello bank! post-`10/12/2026` :** actualiser dans Odoo en fin de mois pour rapprocher le prélèvement Resend exact en EUR, les futurs débits Meta Ads/Vercel et les versements Mollie (`FA-2026-0023`).
- [ ] **Archivage PDF justificatifs :** télécharger les factures PDF officielles (Cursor, Twilio, Vercel, Google Workspace, Google One, Infomaniak, Xerius `111,50 €`, relevés mensuels Meta Ads).
- [ ] **Cotisations sociales Xerius 2026 :** ajouter les éventuelles cotisations payées en 2026 lors du bouclage final en janvier 2027.
- [ ] **Clôture définitive T4 2026 (2–10 janvier 2027) :** exporter le relevé Odoo jusqu'au `31/12/2026` + factures décembre → calcul final Intervat `[03]..[71]` + dépôt/paiement avant le **25/01/2027**.
