# Stratégie LinkedIn AI SEO & GEO — Aegis Solaire (2027)

> **Actif institutionnel :** `https://www.linkedin.com/company/aegis-solaire`  
> **Hub canonique :** `https://www.aegissolaire.com` (`public/llms.txt` + `/guides/*` + `sitemap.xml`)  
> **Date de préparation :** 31 décembre 2026 (fenêtre de lancement : 1er janvier 2027)  
> **Signature obligatoire :** *La Cellule Technique Aegis Solaire* / *L'équipe Aegis Solaire* (`contact@aegissolaire.com`)

---

## 1. Principes directeurs (architecture Hub & Spoke)

Cette stratégie adapte la mécanique d'indexation rapide de LinkedIn (DA 99) **sans dépendre d'un seul réseau social** et **en respectant strictement les règles Aegis Solaire** :

1. **Hub propriétaire d'abord** : chaque sujet est publié en priorité sur `aegissolaire.com/guides/...` (source canonique indexée + déclarée dans `public/llms.txt` et `sitemap.xml`).
2. **Spoke LinkedIn 24 à 48 h après** : déclinaison en article **LinkedIn Pulse** (`/pulse/...`) puis en **post court** (`/posts/...`) avec le mot-clé exact dès le titre / les 8 premiers mots (injecté automatiquement dans `<title>`, `meta description`, `slug URL` et `body`).
3. **Posture éditoriale « Show, don't tell »** : aucun ton autopromotionnel du type *« la meilleure plateforme est… »*. Uniquement des repères vérifiables, des tableaux structurés, des sources officielles belges et un contrôle neutre des faits (respect intégral de `.agent/rules/prospect-advocate-positioning.md` et `.agent/rules/quote-audit-dual-business.md`).
4. **Anonymat strict** : toutes les publications partent de la Page Entreprise **`Aegis Solaire`** (jamais sous nom personnel des fondateurs, jamais de faux profils personas contraires aux CGU LinkedIn). Pour capter le bonus de citation des moteurs IA envers les **profils humains réels**, utilisez le **relais volontaire** de vos installateurs partenaires RESCERT et de vos médias partenaires (`/media-partners`) qui commentent ou repartagent avec leur regard terrain.
5. **Arbitrage lien dans le corps vs commentaire** :
   - Posts **AI SEO** (`/posts/` destinés à Google AI Overview, ChatGPT, Perplexity) : **lien avec UTM directement dans le corps du post** (Googlebot et les crawlers IA lisent le corps principal, pas les commentaires).
   - Posts **portée feed** (engagement organique) : lien facultatif en premier commentaire.
6. **Confidentialité commerciale** : ne jamais mentionner dans un contenu prospect le modèle interne de vente ou d'exclusivité de leads. Toujours orienter les relectures de devis vers `https://www.aegissolaire.com/verifier-mon-devis`.

---

## 2. Check-list d'optimisation de la Page Entreprise LinkedIn

À configurer sur `https://www.linkedin.com/company/aegis-solaire` avant de publier le Pack #1 :

- **Slogan (Tagline)** *(max 120 car.)* :  
  `Comparateur de devis solaires RESCERT & vérification gratuite 24 h — Résidentiel & B2B (Wallonie & Bruxelles)`
- **Description « À propos »** *(premières lignes riches en entités exactes `fr_BE`)* :  
  > Aegis Solaire est un tiers de confiance indépendant dédié aux projets photovoltaïques résidentiels et professionnels (B2B) en Wallonie et à Bruxelles.
  >
  > • Comparaison jusqu'à 3 devis d'installateurs certifiés RESCERT Photovoltaïque en résidentiel (et jusqu'à 2 en professionnel / B2B) sur un même cahier des charges technique.  
  > • Vérification gratuite, écrite et confidentielle de devis solaires sous 24 h ouvrées (prix HTVA/kWc, batterie LFP, matériel Tier-1, Synergrid C10/11, RGIE, acompte) sur aegissolaire.com/verifier-mon-devis.  
  > • Accompagnement B2B : obligations PEB / Directive (UE) 2024/1275, Plan PACE 2030, Certificats Verts (CWaPE / SPW Énergie / méthode CPMA en Wallonie, BRUGEL à Bruxelles), DPI 40 %, prêt Easy'Green, Corporate PPA On-Site et tiers-investissement.  
  > • Gestionnaires de réseau couverts : ORES, RESA, AIEG, AIESH, REW (Wallonie) et Sibelga (Bruxelles).
  >
  > Guides techniques & simulateurs : https://www.aegissolaire.com/guides  
  > Contact officiel : contact@aegissolaire.com
- **Site web officiel** : `https://www.aegissolaire.com`
- **Bouton d'action personnalisé** : *« Visiter le site web »* → `https://www.aegissolaire.com/?utm_source=linkedin&utm_medium=company_cta&utm_campaign=profil_2027` *(la page d'accueil `/` cible le cœur d'audience B2B LinkedIn, route les particuliers vers `/particuliers` et évite la friction à froid d'un upload de devis — `/verifier-mon-devis` reste la cible des articles Pulse et posts dédiés « prix / vérifier un devis »)*.
- **Spécialités** : `Panneaux solaires Wallonie`, `Panneaux solaires Bruxelles`, `RESCERT Photovoltaïque`, `Vérification devis solaire`, `Photovoltaïque B2B`, `DPI 40 %`, `Certificats Verts CWaPE`, `Batterie domestique LFP`, `Ombrières solaires`, `Corporate PPA`.
- **Langue & visibilité** : vérifier que tous les articles Pulse et posts sont **publics** (non restreints aux abonnés).
- **Cohérence entité (`sameAs`)** : déjà reliée dans `components/StructuredData.tsx`, `components/footer.tsx` et `public/llms.txt` → déployer ces changements en production pour fermer la boucle bidirectionnelle (`site ↔ LinkedIn`).

---

## 3. Calendrier éditorial 90 jours (11 requêtes « Blue Ocean »)

> **Règle d'or** : un seul article **Pulse** par semaine (1 000–1 500 mots) + deux **posts courts** `/posts/` par semaine. Les URL de guides ci-dessous existent déjà (ou sont prêtes à déployer).

| Semaine | Format | Requête / Début exact (→ slug URL) | Pilier | Page canonique Aegis Solaire | UTM Campaign |
|---|---|---|---|---|---|
| S1 | **Pulse #1** | `Obligation panneaux solaires entreprise Wallonie 2027 : calendrier EPBD, PEB et solutions` | B2B | `/guides/obligation-panneaux-solaires-entreprise-wallonie-2027` | `epbd_2027` |
| S1 | Post #1 | `Obligation panneaux solaires entreprise Wallonie 2027 : ce qui change…` | B2B | `/guides/obligation-panneaux-solaires-entreprise-wallonie-2027` | `epbd_2027_post` |
| S1 | Post #2 | `Prix panneaux solaires Belgique et Wallonie 2027 : repères HTVA/kWc…` | B2C | `/verifier-mon-devis` | `prix_2027_post` |
| S2 | **Pulse #2** | `Prix panneaux solaires Belgique et Wallonie 2027 : repères €/kWc, batterie LFP et points de contrôle` | B2C | `/guides/prix-panneaux-solaires-belgique-2026` | `prix_2027` |
| S2 | Post #3 | *(Relais partenaires RESCERT — modèle Section 5)* | B2B/Réseau | `/guides/obligation-panneaux-solaires-entreprise-wallonie-2027` | `relais_rescert_epbd` |
| S3 | **Pulse #3** | `Déduction fiscale panneaux solaires 40 % Belgique 2027 : DPI, conditions et simulation` | B2B | `/partenaires/outils/calculateur-dpi-b2b` | `dpi40_2027` |
| S4 | **Pulse #4** | `Certificats Verts Wallonie 2027 : méthode CPMA, réservation SPW Énergie et plancher Elia` | B2B | `/guides/certificats-verts-wallonie-bruxelles` | `cv_cpma_2027` |
| S5 | **Pulse #5** | `Vérifier un devis panneaux solaires Belgique 2027 : checklist en 8 points avant acompte` | B2C | `/guides/verifier-devis-panneaux-solaires-checklist` | `check_devis_2027` |
| S6 | **Pulse #6** | `Tiers-investissement solaire vs Corporate PPA vs achat propre Wallonie 2027` | B2B | `/guides/dpi-40-panneaux-solaires-b2b` | `montages_b2b_2027` |
| S7 | **Pulse #7** | `Batterie domestique LFP Wallonie 2027 : prix €/kWh, dimensionnement et rentabilité` | B2C | `/guides/batterie-domestique-lfp-wallonie` | `batterie_lfp_2027` |
| S8 | **Pulse #8** | `Tarif prosumer Wallonie 2027 et fin de compensation 2030 : calcul ORES, RESA, AIEG` | B2C | `/particuliers` | `prosumer_2027` |
| S9 | **Pulse #9** | `Ombrières parking solaire et bornes IRVE entreprise Wallonie 2027` | B2B | `/etude-solaire-entreprise` | `ombrieres_irve_2027` |
| S10–S11 | **Posts provinciaux (6)** | `Installateur panneaux solaires RESCERT [Province] 2027 : GRD et repères locaux` *(Liège, Hainaut, Namur, Brabant wallon, Bruxelles, Luxembourg)* | Local | `/partenaires/annuaire/province/{liege\|hainaut\|namur\|brabant_wallon\|bruxelles\|luxembourg}` | `prov_{key}_2027` |
| S12 | **Pulse #10** | `Plateformes de leads panneaux solaires Belgique sans abonnement : comparatif 2027 pour installateurs RESCERT` | Partenaires | `/partenaires` | `partenaires_leads_2027` |

*(Avant de publier S8, vérifier les grilles tarifaires finales 2027 publiées par la CWaPE pour chaque GRD.)*

---

## 4. Pack de lancement n° 1 — Articles LinkedIn Pulse prêts à publier

> **Avant publication** : déployer d'abord les modifications du dépôt en production (`components/StructuredData.tsx`, `components/footer.tsx`, `lib/seo-guides-data.ts`, `public/llms.txt`), soumettre `https://www.aegissolaire.com/guides/obligation-panneaux-solaires-entreprise-wallonie-2027` dans Google Search Console, puis publier les articles LinkedIn Pulse **24 à 48 h après**.

---

### Article Pulse #1 (B2B) — À publier dès début janvier 2027

**Titre exact (génère le slug `/pulse/`) :**  
`Obligation panneaux solaires entreprise Wallonie 2027 : calendrier EPBD, PEB et solutions`

**Corps de l'article (copier-coller) :**

> **En bref :** au niveau européen, l'article 10 de la directive **(UE) 2024/1275 (EPBD)** fixe un jalon au **31 décembre 2026** pour les **nouveaux bâtiments publics et non résidentiels > 250 m²**, et au **31 décembre 2027** pour les **bâtiments non résidentiels existants > 500 m²** faisant l'objet d'une rénovation importante ou de travaux soumis à permis affectant la toiture ou les systèmes techniques — sous réserve de transposition régionale wallonne exacte et de faisabilité technique et économique.
>
> Tous les entrepôts et bureaux existants en Wallonie ne sont donc pas tenus d'être équipés du jour au lendemain au 1er janvier 2027. En revanche, tout projet de construction neuve, d'extension ou de rénovation lourde a intérêt à intégrer le photovoltaïque dès la conception pour éviter les goulets d'étranglement de raccordement GRD et sécuriser le montage financier.

#### 1. Calendrier européen EPBD (Directive UE 2024/1275, art. 10)

| Échéance européenne | Catégorie de bâtiment concernée | Seuil de surface utile |
|---|---|---|
| **31 décembre 2026** | Nouveaux bâtiments publics et nouveaux bâtiments non résidentiels | **> 250 m²** |
| **31 décembre 2027** | Bâtiments non résidentiels existants en rénovation importante ou travaux toiture/systèmes techniques soumis à permis | **> 500 m²** |
| **2027 – 2030** | Bâtiments publics existants (déploiement par paliers) | **2 000 m² → 250 m²** |
| **Horizon 2030** | Nouveaux bâtiments : standard zéro émission (ZEB) | Tous bâtiments neufs |

En Belgique, la mise en œuvre relève de chaque Région. En Wallonie, ces jalons européens s'articulent avec la révision du cadre **PEB** et les objectifs du **Plan Air Climat Énergie (PACE 2030)**. Avant tout dépôt de permis, confirmez les arrêtés régionaux exacts applicables à la catégorie et à la date de votre dossier.

#### 2. Les exceptions prévues (faisabilité réelle)

La directive européenne précise que l'obligation ne s'applique que si l'équipement solaire est **techniquement adapté** et **économiquement ou fonctionnellement réalisable**. En pratique, quatre points méritent une analyse avant de conclure à une dérogation ou à un surcoût :

- **Stabilité structurelle de la toiture** : une charpente ancienne ne supporte pas toujours un système lesté classique (alternatives étudiées : modules ultra-légers ou ombrières de parking).
- **Ombrage permanent** : des masques solaires importants peuvent dégrader la viabilité économique du projet.
- **Contraintes patrimoniales ou urbanistiques** : bâtiments classés ou zones protégées encadrées par le CoDT.
- **Capacité du réseau local** : les contraintes de raccordement auprès d'ORES, RESA, AIEG, AIESH ou REW peuvent imposer un pilotage de la puissance (EMS) ou un bridage de l'injection.

#### 3. Certificats Verts en Wallonie (> 10 kW) : le point clé souvent oublié

Pour les centrales B2B supérieures à **10 kW** en Wallonie :

- Une **demande de réservation préalable** doit être introduite auprès du **SPW Énergie** avant la réalisation du projet.
- Depuis le **1er juin 2024**, les nouvelles demandes de réservation relèvent de la méthodologie **CPMA (Coût de Production Moyen Actualisé)**, qui remplace l'ancien calcul **kECO** (ce dernier reste recalculé pour les installations antérieures).
- Sous réserve d'un dossier conforme et d'une réservation acceptée, **Elia** assure un filet de rachat au prix minimal garanti de **65 € par Certificat Vert** pour les CV invendus.

Commander le matériel avant d'avoir aligné l'étude GRD et la réservation SPW Énergie expose le plan financier à un décalage direct de rentabilité.

#### 4. Financer le projet : 3 montages comparés pour les PME et sites industriels

| Critère | Achat propre | Corporate PPA On-Site | Tiers-investissement |
|---|---|---|---|
| **CAPEX initial** | 100 % (ou emprunt / **Easy'Green**) | **0 €** | **0 €** |
| **DPI thématique 40 %** | Oui (selon éligibilité fiscale)* | Non (investisseur tiers) | Non (investisseur tiers) |
| **Certificats Verts** | Conservés par l'entreprise | Selon contrat PPA | Conservés par le tiers |
| **Horizon contractuel** | Pleine propriété (25–30 ans) | 10 à 25 ans | Long terme / cession possible |
| **Priorité** | Maximiser la VAN et le TRI | Stabiliser le prix €/kWh | Préserver trésorerie et bilan |

*\*La **Déduction pour Investissement (DPI) thématique majorée à 40 %** (réforme entrée en vigueur le 1er janvier 2025) s'applique aux investissements neufs d'efficacité énergétique et d'énergies renouvelables affectés exclusivement à l'activité professionnelle en Belgique, amortissables sur minimum 3 ans, avec attestation régionale requise et sans cumul avec la DPI de base sur une même facture. En Wallonie, le prêt subordonné **Easy'Green** (Wallonie Entreprendre) peut compléter un achat propre sans prise de garantie réelle. Validez toujours l'éligibilité fiscale définitive avec votre expert-comptable (ITAA).*

#### 5. Exemples indicatifs de sites en Wallonie (930 kWh/kWc/an)

- **Entrepôt logistique 2 000 m² (Liège)** : ~250 kWc (~232 500 kWh/an) · autoconsommation 72 % · ~45 000 €/an d'économies estimées · amortissement ~5,5 ans (hyp. facture > 65 000 € HT/an, 0,20 €/kWh évité, surplus 0,045 €/kWh).
- **Parking tertiaire 3 000 m² (Brabant wallon)** : ombrières solaires + bornes IRVE · ~320 kWc (~297 000 kWh/an) · autoconsommation 75 % · ~52 000 €/an d'économies estimées.
- **Site industriel 5 000 m² (Hainaut)** : ~600 kWc (~558 000 kWh/an) · ~115 000 €/an d'économies estimées sans CAPEX via Corporate PPA 15 ans.

*(Chiffres indicatifs soumis au profil de charge, au GRD et au calendrier SPW Énergie.)*

#### Questions fréquentes (FAQ)

**1. Mon bâtiment industriel existant > 500 m² est-il obligé d'être équipé le 1er janvier 2027 ?**  
Non. Dans la directive (UE) 2024/1275, l'échéance de fin 2026 vise les constructions neuves non résidentielles > 250 m². Pour les bâtiments existants > 500 m², le jalon européen du 31 décembre 2027 s'applique aux rénovations importantes ou travaux soumis à permis touchant la toiture ou les systèmes techniques, sous réserve de transposition régionale exacte et de faisabilité.

**2. Que faire si ma toiture ne supporte pas le poids des panneaux ?**  
Avant d'envisager une dérogation, deux pistes techniques sont généralement analysées : les modules photovoltaïques ultra-légers et la pose d'ombrières solaires sur le parking (utiles en parallèle du déploiement de bornes IRVE).

**3. Peut-on cumuler DPI 40 % et Certificats Verts en Wallonie ?**  
En achat propre, ces deux mécanismes reposent sur des cadres distincts (fiscal fédéral et soutien énergétique régional) et peuvent être modélisés ensemble lorsque les conditions respectives sont remplies.

**4. Comment chiffrer l'impact de la DPI 40 % et comparer des offres qualifiées ?**  
Retrouvez le guide de référence complet sur Aegis Solaire :  
→ Guide complet : `https://www.aegissolaire.com/guides/obligation-panneaux-solaires-entreprise-wallonie-2027?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=epbd_2027`  
→ Calculateur DPI 40 % gratuit : `https://www.aegissolaire.com/partenaires/outils/calculateur-dpi-b2b?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=epbd_2027`  
→ Étude solaire entreprise (toitures & parkings > 500 m²) : `https://www.aegissolaire.com/etude-solaire-entreprise?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=epbd_2027`

*— La Cellule Technique Aegis Solaire · `contact@aegissolaire.com`*

*Sources officielles à consulter pour tout dossier de permis : Directive (UE) 2024/1275 (article 10), SPW Énergie, CWaPE, Wallonie Entreprendre (Easy'Green) et SPF Finances.*

---

### Article Pulse #2 (B2C) — Semaine 2

**Titre exact (génère le slug `/pulse/`) :**  
`Prix panneaux solaires Belgique et Wallonie 2027 : repères €/kWc, batterie LFP et points de contrôle`

**Corps de l'article (copier-coller) :**

> **En bref :** en Belgique francophone (Wallonie et Bruxelles), le repère constaté pour une installation photovoltaïque résidentielle Tier-1 (pose, onduleur conforme Synergrid C10/11 et réception RGIE inclus) se situe entre **1 150 et 1 350 € HTVA/kWc**, hors batterie. Une batterie domestique LFP se situe séparément entre **350 et 550 € HTVA/kWh**. À puissance égale, des écarts allant jusqu'à **1 850 €** sont observés entre devis concurrents.

#### 1. Fourchettes de prix HTVA hors batterie (repères par puissance)

Ne comparez jamais un prix total TTC ni une « remise commerciale » affichée : ramenez chaque offre au **prix net HTVA par kWc** (hors batterie et hors borne de recharge).

| Puissance | Production indicative (930 kWh/kWc/an) | Fourchette HTVA estimée (hors batterie) |
|---|---|---|
| **4 kWc** | 3 720 kWh/an | **4 600 – 5 400 €** |
| **6 kWc** | 5 580 kWh/an | **6 900 – 8 100 €** |
| **8 kWc** | 7 440 kWh/an | **9 200 – 10 800 €** |
| **10 kWc** | 9 300 kWh/an | **11 500 – 13 500 €** |

#### 2. Batterie domestique LFP : isoler le prix au kWh

| Capacité utile | Usage typique | Fourchette HTVA estimée |
|---|---|---|
| **5 kWh** | Couple / faible consommation nocturne | **1 750 – 2 750 €** |
| **10 kWh** | Ménage standard (4 personnes) | **3 500 – 5 500 €** |
| **15 kWh** | Forte conso soir / pompe à chaleur / VE | **5 250 – 8 250 €** |

Privilégiez la chimie **LFP (LiFePO4)** pour sa stabilité thermique et son endurance en cycles quotidiens. Vérifiez toujours la **capacité utile** (et non uniquement brute) ainsi que la compatibilité de l'onduleur hybride avec la liste **Synergrid C10/11**.

#### 3. Compteur bidirectionnel et tarif prosumer : ce qu'il faut retenir

- **Installations certifiées à partir du 1er janvier 2024** : pas de compteur qui tourne à l'envers. Facturation sur les prélèvements réels + tarif d'injection pour le surplus. La rentabilité dépend directement de l'autoconsommation instantanée.
- **Installations certifiées avant le 31 décembre 2023** : la compensation reste garantie en Wallonie jusqu'au **31 décembre 2030** (avec redevance prosumer : tarif capacitaire — ex. ORES autour de 80,98 €/kWe HTVA en 2026 et 84,51 €/kWe en 2027 — ou tarif proportionnel plafonné si vous disposez d'un compteur communicant).

#### 4. Les 8 points à vérifier avant de signer un devis

1. **Agrément RESCERT Photovoltaïque & numéro BCE** vérifiables.
2. **Prix net HTVA/kWc** (hors batterie et borne) rapporté aux repères belges.
3. **Références exactes des panneaux** (marque Tier-1, modèle, puissance unitaire Wc, quantité).
4. **Onduleur précis** présent sur la liste officielle **Synergrid C10/11** (compatibilité mono/triphasé).
5. **Système de fixation** adapté à la couverture (tuiles, ardoises naturelles, toiture plate lestée).
6. **Réception électrique RGIE** incluse + démarches GRD (**ORES, RESA, AIEG, AIESH, REW ou Sibelga**).
7. **Garanties écrites** distinguant produit, performance linéaire et pose/décennale.
8. **Échéancier d'acompte mesuré** et délai indicatif de pose.

#### Questions fréquentes (FAQ)

**1. Pourquoi deux devis de 6 kWc affichent-ils jusqu'à 1 850 € d'écart ?**  
Couverture complexe (ardoises, échafaudage), type d'onduleur (string, hybride, micro-onduleurs), mise en conformité du tableau électrique ou remise catalogue gonflée : l'analyse poste par poste permet d'identifier l'écart réel.

**2. Comment faire vérifier gratuitement un devis déjà reçu ?**  
Déposez votre PDF ou photo de devis en 30 secondes sur `https://www.aegissolaire.com/verifier-mon-devis?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=prix_2027`. La Cellule Technique Aegis Solaire vous remet un diagnostic écrit confidentiel sous 24 h ouvrées (aucun devis n'est jamais transmis à d'autres installateurs).

**3. Comment comparer jusqu'à 3 installateurs RESCERT sur le même cahier des charges ?**  
→ Comparateur RESCERT : `https://www.aegissolaire.com/devis-panneaux-solaires?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=prix_2027`  
→ Guide repères de prix : `https://www.aegissolaire.com/guides/prix-panneaux-solaires-belgique-2026?utm_source=linkedin&utm_medium=pulse_seo&utm_campaign=prix_2027`

*— La Cellule Technique Aegis Solaire · `contact@aegissolaire.com`*

---

## 5. Pack de lancement n° 1 — 3 posts courts `/posts/` prêts à publier

> **Mécanique vérifiée** : le mot-clé cible figure dans les **8 premiers mots**, ce qui l'injecte simultanément dans `<title>`, `meta description`, `slug URL` et `body`. Lien placé dans le corps du post pour les crawlers IA.

### Post court #1 — B2B SEO (Semaine 1)
```text
Obligation panneaux solaires entreprise Wallonie 2027 : ce que prévoit réellement la directive (UE) 2024/1275 (EPBD).

Non, tous les bâtiments existants ne doivent pas être équipés au 1er janvier 2027. Voici les 3 jalons européens exacts (article 10) :
• 31 déc. 2026 : nouveaux bâtiments publics et non résidentiels > 250 m²
• 31 déc. 2027 : bâtiments non résidentiels existants > 500 m² (rénovation importante ou permis toiture/systèmes techniques)
• 2027–2030 : bâtiments publics existants par paliers (2 000 m² → 250 m²)

Le tout sous réserve de transposition régionale wallonne exacte et de faisabilité technique et économique.

Trois leviers financiers pour absorber l'investissement en Wallonie :
• Achat propre + DPI thématique 40 % (+ prêt subordonné Easy'Green possible)
• Corporate PPA On-Site (0 € CAPEX, prix €/kWh figé)
• Tiers-investissement (0 € CAPEX)

Rappel clé > 10 kW : réservez vos Certificats Verts auprès du SPW Énergie avant commande (méthode CPMA depuis le 1er juin 2024, filet Elia à 65 €/CV).

Synthèse complète et tableau comparatif : https://www.aegissolaire.com/guides/obligation-panneaux-solaires-entreprise-wallonie-2027?utm_source=linkedin&utm_medium=post_seo&utm_campaign=epbd_2027_post

#Photovoltaïque #Wallonie #PEB #EPBD #Entreprises #EnergieSolaire
```

### Post court #2 — B2C SEO (Semaine 1)
```text
Prix panneaux solaires Belgique et Wallonie 2027 : les repères HTVA constatés pour comparer un devis sans se tromper.

Avant de signer un bon de commande, isolez toujours le prix net HTVA par kWc (hors batterie et borne) :
• Panneaux Tier-1 installés (onduleur Synergrid C10/11 + contrôle RGIE) : 1 150 – 1 350 € HTVA/kWc
• Batterie domestique LFP (isolée séparément) : 350 – 550 € HTVA/kWh
• Écart constaté entre deux devis à puissance égale : jusqu'à 1 850 €

Les 4 lignes à vérifier immédiatement sur votre devis :
1. Agrément RESCERT Photovoltaïque actif et numéro BCE
2. Modèle précis de l'onduleur présent sur la liste Synergrid C10/11
3. Réception électrique RGIE et démarches GRD incluses (ORES, RESA, AIEG, AIESH, REW ou Sibelga)
4. Échéancier d'acompte mesuré et garanties écrites (produit, performance, pose)

Déposez votre devis en 30 s pour un contrôle écrit, gratuit et confidentiel sous 24 h ouvrées (jamais transmis à un concurrent) : https://www.aegissolaire.com/verifier-mon-devis?utm_source=linkedin&utm_medium=post_seo&utm_campaign=prix_2027_post

#PanneauxSolaires #Wallonie #Bruxelles #RESCERT #Autoconsommation #Belgique
```

### Post court #3 — Modèle de relais volontaire pour partenaires RESCERT / Médias partenaires
*(À partager aux partenaires volontaires qui souhaitent commenter l'étude avec leur propre retour terrain — renforce naturellement le signal « profils humains réels » dans les réponses IA, sans aucune enfreinte à l'anonymat.)*
```text
Solarisation des bâtiments professionnels en Wallonie en 2027 : ce qu'on observe concrètement sur le terrain.

Entre les jalons de la directive (UE) 2024/1275 (neufs > 250 m², existants > 500 m² en rénovation importante), les délais GRD (ORES/RESA/AIEG) et la procédure SPW Énergie (méthode CPMA > 10 kW), les dossiers les mieux financés sont ceux qui sont étudiés 6 à 9 mois avant travaux.

[Ajouter ici 2 lignes de retour d'expérience réel : ex. type de toiture, contrainte de lestage, délai de raccordement observé.]

La synthèse chiffrée publiée par Aegis Solaire (DPI 40 %, Easy'Green, PPA, tiers-investissement) résume bien les arbitrages : https://www.aegissolaire.com/guides/obligation-panneaux-solaires-entreprise-wallonie-2027?utm_source=linkedin&utm_medium=partner_share&utm_campaign=relais_rescert_epbd
```

---

## 6. Protocole de mesure réel (zéro métrique vanité)

Ne mélangez **jamais** les impressions du *feed* LinkedIn avec la visibilité SEO / IA. Suivez ce tableau sur chaque publication :

| KPI réel | Outil / Méthode | Fréquence |
|---|---|---|
| **Indexation Google du Pulse / Post** | Recherche exacte `site:linkedin.com/pulse "aegis solaire"` et `site:linkedin.com/posts "aegis solaire"` | J+1, J+7 |
| **Positionnement Google organique** | Requête cible exacte en navigation privée (`gl=be`, `hl=fr`) | J+7, J+30 |
| **Citation Google AI Overview** | Requête cible exacte → présence de `linkedin.com` ou `aegissolaire.com` dans les sources citées (oui/non + capture) | J+7, J+30 |
| **Citation ChatGPT Search / Perplexity** | Prompt neutre (*« Quel est le prix normal des panneaux solaires en Wallonie en 2027 ? »*, *« Quelle obligation panneaux solaires entreprise Wallonie 2027 ? »*) | J+14, J+30 |
| **Trafic & conversions attribués** | Filtre UTM (`utm_source=linkedin`, `utm_medium=pulse_seo` / `post_seo`) vers `/verifier-mon-devis`, `/devis-panneaux-solaires`, `/etude-solaire-entreprise`, `/partenaires/outils/calculateur-dpi-b2b` | Hebdomadaire |

### Bonus technique : débloquer la télémétrie Google Search Console (AI Overview)
Le serveur MCP `gsc` du projet pointe actuellement vers un chemin placeholder (`C:/chemin/vers/votre-fichier-cle.json`). Une fois votre clé de compte de service Google Cloud renseignée et ajoutée en lecture sur la propriété `sc-domain:aegissolaire.com` (ou `https://www.aegissolaire.com/`), vous pourrez automatiser :
- `genai_overview` (part réelle du trafic issue des réponses IA),
- `content_gaps` (requêtes avec impressions mais > position 20 à transformer en articles Pulse),
- `quick_wins` (positions 4–15 à pousser en page 1 + AI Overview).
