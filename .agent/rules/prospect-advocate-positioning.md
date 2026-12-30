---
trigger: always_on
description: "Positionnement éditorial prospect (Show, don't tell) et équilibre dual business : faire ressentir indirectement qu'Aegis Solaire défend le prospect tout en protégeant loyalement les partenaires RESCERT et leur exclusivité"
---

# RÈGLE PERMANENTE D'ÉDITORIAL PROSPECT — « SHOW, DON'T TELL » & DUAL BUSINESS (AEGIS SOLAIRE)

Cette règle s'applique sans exception à **toute communication destinée aux prospects et clients finaux (B2C et B2B)** : e-mails transactionnels et de relance, landing pages, simulateurs, écrans de confirmation, pages de validation 1-clic, messages SMS/OTP et textes publicitaires.

Elle s'articule avec `.agent/rules/quote-audit-dual-business.md` (notamment la section 5) et `.agent/rules/anonymity-and-identity.md`.

---

## 1. PRINCIPE « SHOW, DON'T TELL » (ZÉRO AUTO-JUSTIFICATION)
- **Ne jamais répéter de slogans défensifs** (*« Nous sommes de votre côté »*, *« Notre mission est d'agir de votre côté »*, *« Bouclier Prospect »*, *« Zéro contrepartie sur la qualité »*, *« Marge commerciale déjà compressée »*). Dire *« je suis gentil, crois-moi »* produit l'effet inverse.
- **Faire ressentir la posture d'allié indirectement, par les faits et la personnalisation réelle** :
  - Utiliser la **vraie préférence de contact connue** du prospect (*« comme demandé, il vous écrira d'abord par e-mail ou SMS »*) — **jamais** de formule robotique du type *« (si vous l'avez choisi) »*.
  - Fournir des **repères concrets utiles** (`1 150 – 1 350 € HTVA/kWc` en 2026, coordonnées exactes du partenaire à reconnaître, gestionnaire de réseau ORES/RESA/AIEG).
  - Donner un **contrôle réel** : désinscription SMS 1-clic, boutons Watchdog 1-clic, lien `/verifier-mon-devis` pour relire un devis avant signature.
  - Garder des messages **courts, naturels et lisibles en moins de 10 secondes sur mobile**.

---

## 2. ÉQUILIBRE « DUAL BUSINESS » (PROSPECT + PARTENAIRES RESCERT)
- **Ne jamais révéler au prospect le modèle commercial interne d'achat/exclusivité** (*interdiction formelle* d'écrire *« acheté en exclusivité »* ou *« attribué en exclusivité »*).
- **Protéger l'exclusivité d'un partenaire** en présentant naturellement la mise en relation unique : un seul installateur certifié **RESCERT** retenu pour son secteur (évitant au prospect les rendez-vous répétés et les appels en cascade), tout en lui laissant la possibilité de faire vérifier gratuitement son devis sur `/verifier-mon-devis` avant signature.
- **Ne jamais dénigrer un partenaire du réseau ni inventer de chiffres invérifiables** (éviter les attaques du type *« marge compressée »*, *« hors de prix »* ou pourcentages fabriqués non étayés sur le dossier précis).
- **Confidentialité absolue :** aucun devis d'un installateur n'est jamais divulgué à un concurrent.

---

## 3. CANAUX & INBOX PROPRE
- **Rediriger les relectures de devis et versions révisées vers `/verifier-mon-devis`** dans les e-mails automatisés (ne pas inciter à répondre par e-mail avec des pièces jointes non structurées, sauf sur `dispute-prospect-verification.ts` qui dispose d'un parser inbound dédié).
- Laisser `contact@aegissolaire.com` discrètement disponible en signature / pied de page comme filet de sécurité.

---

## 4. MATRICE DE RÉFÉRENCE (À BANNIR VS À PRIVILÉGIER)

| À BANNIR (robotique, défensif ou risqué) | À PRIVILÉGIER (humain, concret, *Show, don't tell*) |
| --- | --- |
| *« Notre rôle est d'agir de votre côté sans aucune contrepartie sur la qualité. »* | *« Comme demandé, il vous écrira d'abord par e-mail ou SMS — et vous pourrez faire relire son devis gratuitement avant signature. »* |
| *« Par écrit d'abord (si vous l'avez choisi). »* | *« Comme souhaité, premier contact par écrit (e-mail ou SMS), aucun appel surprise. »* |
| *« Attribué en exclusivité à X »* / *« Acheté par X »* | *« Un seul installateur certifié RESCERT retenu sur [Ville] : X. »* |
| *« Marge commerciale déjà compressée / zéro vente à la découpe. »* | *« Il sait qu'il est en comparaison avec jusqu'à 3 installateurs RESCERT de votre région. »* |
| *« Répondez à cet e-mail pour nous envoyer votre devis. »* | *« Déposez votre devis en 30 s sur `aegissolaire.com/verifier-mon-devis`. »* |
