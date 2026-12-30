# RÈGLE PERMANENTE — AUDITS DE DEVIS & ÉQUILIBRE DUAL BUSINESS (AEGIS SOLAIRE)

Cette règle s'applique sans exception à **tout traitement d'audit de devis** (`/verifier-mon-devis`, `/admin/devis-audits`, scripts et e-mails de contre-expertise).

Elle complète strictement `.agent/rules/prospect-advocate-positioning.md`, `.agent/rules/anonymity-and-identity.md` et `docs/DESIGN-PORTAIL-EMAILS.md`.

---

## 1. REGLE D'UNIFICATION (MÊME PROSPECT = 1 SEUL E-MAIL)
- **Toujours vérifier avant de rédiger** si plusieurs audits `pending_audit` proviennent du même prospect (`email`, `phone` ou `lead_id`) et si ce prospect correspond déjà à un lead existant dans `leads` (avec ses `lead_purchases` et partenaires acheteurs).
- Si **2 devis ou plus** proviennent du même prospect :
  - **Envoyer UN SEUL e-mail comparatif côte-à-côte**, jamais plusieurs e-mails automatisés séparés.
  - Ouvrir l'e-mail en le reconnaissant explicitement (*« Comme nous avons remarqué que vos deux devis concernent le même projet, nous les avons analysés ensemble et côte à côte plutôt que de vous envoyer deux réponses séparées »*) — c'est infiniment plus humain et utile qu'une rafale d'e-mails génériques.
- **Mettre à jour toutes les lignes `quote_audits` concernées** avec les données extraites vérifiées, `benchmark_min_tvac`, `benchmark_max_tvac`, `estimated_overcharge_eur`, `audit_summary`, `status`, et le même `report_sent_at` + tracer chaque ligne dans `audit_log` avec le `resend_email_id` commun.
- **Ne jamais republier en Contre-Offre (`49 €`)** un prospect déjà rattaché à un lead actif/vendu (`sold_out` ou déjà acheté par des partenaires du réseau). **Ne jamais divulguer** le devis d'un installateur à un autre.

---

## 2. ÉQUILIBRE « DUAL BUSINESS » (PROSPECT PROTÉGÉ + PARTENAIRES RESPECTÉS)
Aegis Solaire porte deux engagements simultanés : être **l'allié de confiance indépendant du prospect** ET préserver une relation **loyale, professionnelle et constructive avec ses installateurs partenaires RESCERT**.

### Interdictions absolues
- **Ne jamais dénigrer, « saquer » ou attaquer un partenaire** (a fortiori lorsque les deux offres proviennent de partenaires du réseau).
- **Ne jamais inventer** de défaut, de qualité fictive ou de chiffre non vérifié dans les PDFs / fiches techniques officielles (vérifier les datasheets constructeurs et le GRD réel — RESA / ORES / AIEG — avant d'écrire).
- **Ne jamais trancher aveuglément** (*« prenez X et oubliez Y »*) lorsque les offres répondent à des philosophies, matériels ou budgets différents.

### Posture obligatoire
- **Rassurer d'abord** quand les offres sont sérieuses : dire clairement que le prospect a entre les mains des devis cohérents avec le marché wallon/bruxellois (sans surcoût abusif).
- **Expliquer objectivement l'écart de prix** avant tout jugement (ex. : pose de borne incluse ou non, gamme européenne vs entrée/milieu de gamme, capacité batterie, puissance PV, remise).
- **Trancher intelligemment par profil** pour réellement aider la décision sans nuire à personne :
  - *« Choisissez [Option A] si votre priorité est… »*
  - *« Choisissez [Option B] si votre priorité est… »*
- **Utiliser un vocabulaire constructif et professionnel :**

| À BANNIR (ton accusateur / destructeur) | À UTILISER (ton constructif, pro et protecteur) |
| --- | --- |
| *« Oubli suspect / piège caché »* | *« Simple point à faire préciser par écrit avant signature »* |
| *« Contradiction choquante / pratique douteuse »* | *« Petit alignement administratif à confirmer »* |
| *« Surdimensionnement dangereux / bricolage »* | *« Vérification de répartition et de maintien de garantie constructeur »* |
| *« Devis bâclé / gabarit copié-collé »* | *« Mention type à confirmer pour la Wallonie (RESA / ORES / AIEG) »* |
| *« Évitez X / Prenez absolument Y »* | *« Choisissez X si votre priorité est… / Choisissez Y si votre priorité est… »* |

---

## 3. STRUCTURE STANDARD DE L'E-MAIL COMPARATIF
1. **Introduction humaine & confidentialité** : reconnaissance des `N` devis liés au même projet, rassurance immédiate, confidentialité garantie (aucun devis montré au concurrent).
2. **Tableau / synthèse comparative en un coup d'œil** : puissance kWc, matériel clé, batterie, borne (pose incluse ou non !), prix HTVA/TVAC, échéancier, validité, benchmark Wallonie/Bruxelles, explication chiffrée de l'écart.
3. **Avis clair par profil** : guider concrètement la décision selon les priorités du client (ex. : budget/capacité maximale vs tranquillité d'un écosystème européen clé en main).
4. **Précisions écrites à demander avant signature** (listes courtes, factuelles et bienveillantes pour chaque installateur — max 3 à 5 points concrets vérifiés dans les PDFs).
5. **Blocs « Prêts à copier-coller »** : un message court, courtois et constructif par installateur, permettant au client de sécuriser sa décision en 2 minutes sans créer de friction inutile avec les professionnels.
6. **Conclusion institutionnelle** : service 100 % gratuit, 100 % liberté de décision, proposition de relire les versions révisées sur simple réponse à l'e-mail. Signé exclusivement *« La Cellule Technique Aegis Solaire »* · `contact@aegissolaire.com`.

---

## 4. CONTRÔLE AVANT ENVOI (GATE OBLIGATOIRE)
- **Toujours présenter l'analyse et le projet d'e-mail à l'utilisateur** avant d'envoyer quoi que ce soit ou de modifier la base, sauf instruction explicite contraire.
- **Vérifier chaque calcul arithmétique** (lignes HTVA, TVA `6 %` / `21 %`, remises, benchmarks PV+batterie **hors borne**, écart TVAC) via script.
- **Conformité technique** : vérifier `Max. PV Input Power` / ratio `DC/AC`, compatibilité mono/triphasé, RGIE / C10/11 / C10/26, BEBAT, GRD réel de la commune, échéancier et cohérence CGV vs page récapitulative.
- **Zéro nom personnel** (conforme à `.agent/rules/anonymity-and-identity.md`).

---

## 5. STYLE RÉDACTIONNEL « SHOW, DON'T TELL » (ZÉRO AUTO-JUSTIFICATION)
- **Ne jamais se vanter ni se justifier de ses propres qualités** dans un e-mail prospect (surtout lors d'une demande d'avis) : éviter les formulations frontales du type *« notre mission était d'être entièrement de votre côté »* ou les tableaux listant tout ce qu'on a fait de bien.
- **Faire ressentir la posture d'allié indirectement**, par les faits concrets et un ton simple, humain et chaleureux (ex. : mentionner naturellement *« la comparaison entre installateurs RESCERT et la relecture de vos devis, sans appels incessants »*).
- **Lors d'une invitation d'avis** : ne jamais dire que les avis « nous financent » (factuellement faux et dévalorisant) ; préférer la vérité beaucoup plus crédible : *« comme notre accompagnement reste gratuit pour les particuliers, nous comptons sur le bouche-à-oreille pour exister autrement que par la pub, et vos retours (positifs ou nuancés) nous aident à nous améliorer »*.
- **Zéro review gating** : invitation strictement neutre, identique pour tous.
