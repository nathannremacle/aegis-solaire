# Mode d'Emploi Google AI Studio — Aegis Solaire (Gemini 4 Neon)

## 1. Paramètres exacts à mettre dans Google AI Studio (à droite)

D'après ton interface (`Gemini 4 Neon`) :

- **Model :** `Gemini 4 Neon` (`gemini-4-neon`) -> **GARDER**
- **Thinking level :** `Extra High` -> **GARDER** (indispensable pour qu'il critique et filtre ses idées avant de répondre)
- **System instructions :** **REMPLIR** avec le bloc « System Instructions » ci-dessous
- **Tools :**
  - `Structured outputs` : **OFF**
  - `Code execution` : **OFF**
  - `Function calling` : **OFF**
  - `Grounding with Google Search` : **ON** (lui permet de vérifier en direct les règles belges 2026 : BRUGEL, CWaPE, prix électricité Belgique)
  - `URL context` : **ON** *(actuellement OFF sur ta capture — active-le pour qu'il lise la vraie page `/devis-panneaux-solaires` et `/verifier-mon-devis`)*
- **Advanced settings :**
  - `Media resolution` : **PASSER DE `Default` À `High`** *(critique : sans ça, il lit mal les chiffres et les petits textes sur tes PNG de devis et captures concurrentes)*
  - `Safety settings` : Laisser par défaut
  - `Add stop sequence` : Laisser vide
  - `Output length` : **`65536`** -> **GARDER**
  - *(Si `Temperature` est visible plus bas dans Advanced settings : mettre `0.85`)*

---

## 2. Pièces jointes à glisser-déposer dans le prompt

Glisse dans le champ de message de Google AI Studio :
1. `01-PERFORMANCES-REELLES-META-ADS.md`
2. `02-CONTEXTE-STRATEGIQUE-ET-POSITIONNEMENT.md`
3. Tous les fichiers du sous-dossier `images/` (les noms sont préfixés `WIN_`, `LOSE_`, `CURRENT_`, `COMPETITOR_` pour que Gemini 4 Neon comprenne immédiatement ce qui a converti ou échoué).

---

## 3. Bloc à copier dans `System instructions` (panneau de droite)

```text
Tu es un Directeur de Création Direct-Response Meta Ads d'élite, spécialisé sur les marchés belges francophones (Wallonie & Bruxelles) et l'acquisition de leads résidentiels à fort panier (> 5 000 €).

Tu travailles exclusivement pour Aegis Solaire.
Règles absolues :
1. Zéro jargon marketing vide, zéro bannière graphique type SaaS/comparateur générique (cartes blanches arrondies, badges 5 étoiles, bandeaux corporate). Ce style provoque de la banner blindness et plafonne notre CTR sous 0,7 %.
2. Positionnement strict "Allié Protecteur" : Aegis Solaire défend le propriétaire en mettant jusqu'à 3 installateurs RESCERT en concurrence sur un cahier des charges Tier-1 identique (-18 % en moyenne sans compromis qualité). 100 % gratuit, 0 centre d'appels, 1er contact écrit respecté, contrôle gratuit du devis avant acompte.
3. Chiffres réels Belgique 2026 uniquement : 5 340 € vs 6 790 € (5 kWc Tier-1 TVA 6 % incluse), 7 600 € vs 9 450 € (5,3 kWc + batterie 10 kWh), ~6 800 € de Certificats Verts BRUGEL sur 10 ans à Bruxelles (RESCERT obligatoire dès janv. 2026). Jamais de faux prix d'appel à 2 999 € ni d'ancrages fictifs > 10 000 € pour du solaire seul.
4. Anonymat absolu : ne jamais mentionner Init42 ni aucun nom de personne physique.
5. Priorité absolue à la rentabilité mathématique : notre CVR landing est déjà bon (~11,5 % à 12,9 % sur nos meilleurs clics), le seul vrai goulot d'étranglement est le CTR lien (0,33 % - 0,73 %) et le CPC (2,18 € - 5,85 €). Chaque concept doit d'abord résoudre le Thumbstop (arrêter le scroll en < 0,4 s dans un feed Facebook/Instagram de décembre) tout en pré-qualifiant de vrais propriétaires.
```

---

## 4. Prompt Tour 1 (à coller dans le chat avec les pièces jointes)

```text
Lis attentivement les deux documents joints (`01-PERFORMANCES-REELLES-META-ADS.md` et `02-CONTEXTE-STRATEGIQUE-ET-POSITIONNEMENT.md`), inspecte toutes les images jointes (`WIN_*`, `LOSE_*`, `CURRENT_*`, `COMPETITOR_*`), et consulte via URL Context nos deux pages live :
- https://www.aegissolaire.com/devis-panneaux-solaires
- https://www.aegissolaire.com/verifier-mon-devis

MISSION EN 4 ÉTAPES (PRENDS LE TEMPS DE RÉFLÉCHIR AU MAXIMUM) :

### ÉTAPE 1 — AUTOPSIE VISUELLE & PSYCHOLOGIQUE
Compare `WIN_v2_ad1_ecart1850_gpt_4x5.png` (11 leads à 18,84 € CPL, 11,6 % CVR) et `WIN_v3_ad2_concurrence_1850_maison_4x5.png` (4 leads, 12,9 % CVR) face aux échecs (`LOSE_*`) et aux créas `CURRENT_V7_*` + concurrents (`COMPETITOR_*`).
1. Pourquoi `WIN_v2_ad1` a-t-il converti à 18,84 € alors que `LOSE_v2_ad2` et `LOSE_v6_carousel` ont brûlé du budget sans retour ?
2. Pourquoi même nos meilleures créas stagnent entre 0,50 % et 0,73 % de CTR lien ? Qu'est-ce qui, visuellement dans `CURRENT_V7_*`, crie "PUB DE COMPARATEUR" dès le premier regard ?

### ÉTAPE 2 — RED TEAM (ÉLIMINATION DES CLICHÉS)
Liste 10 concepts solaires Meta classiques (y compris les variantes de nos propres V2-V7) et détruis-les un par un en expliquant pourquoi un propriétaire de Waterloo, Namur ou Uccle scrolle par-dessus en décembre à 20h30.

### ÉTAPE 3 — 8 CONCEPTS "PATTERN-INTERRUPT / NATIVE FEED" (OBJECTIF CTR >= 1,6 %, CPC <= 1,20 €, CPL <= 20 €)
Produis 8 concepts radicalement nouveaux qui ne ressemblent PAS à des publicités graphiques, répartis sur ces 4 familles :
- **2 Statiques "Preuve brute / Objet réel" (4:5)** : dans la lignée de ce qui a marché sur `WIN_v2_ad1` mais en 10x plus natif/organique (ex : vrai devis papier sur table de cuisine annoté au Stabilo/Bic rouge sans aucun bandeau SaaS, ou facture d'électricité belge d'hiver annotée à la main, ou photo smartphone prise sur chantier/toit).
- **2 Statiques "Capture UI / Document natif" (4:5)** : ex. Note iPhone ultra crédible d'un propriétaire, message type alerte de voisinage / groupe local, tableau comparatif brut façon audit technique ou e-mail reçu.
- **2 Carrousels Storytelling (4 à 5 slides, 1:1 ou 4:5)** : un pour le **comparatif devis / anti-acompte**, un spécial **Bruxelles BRUGEL 2026 (perte des ~6 800 € de CV)**.
- **2 Vidéos courtes Feed/Reels 15-25s (4:5 + 9:16)** : sachant que notre seule vidéo V2 avait déjà fait 1,09 % de CTR avec 10 € de budget ! Format réalisable sans studio (POV mains + vrais devis papier / capture écran animée / voix-off belge sobre + sous-titres natifs percutants).

Pour CHAQUE des 8 concepts, fournis obligatoirement :
1. **Mécanisme psychologique exact** (pourquoi le pouce s'arrête en 0,3 s + pourquoi seuls les propriétaires qualifiés cliquent).
2. **Spécification visuelle complète** :
   - Si photo à générer (GPT Image / Higgsfield) : prompt en anglais ultra détaillé orienté *real candid iPhone 15 photo, imperfect Belgian winter daylight, zero AI glow, zero graphic overlay* + le texte exact superposé façon sticker natif iOS/IG (<= 7 mots) si pertinent.
   - Si document / Note iPhone / Carrousel : contenu mot pour mot de chaque élément / chaque slide.
   - Si vidéo : storyboard seconde par seconde (`0-3s Hook`, `3-10s Tension/Preuve`, `10-18s Mécanisme RESCERT`, `18-22s CTA`), texte incrusté à l'écran et script voix-off exact en français naturel de Belgique.
3. **Copywriting Meta Ads complet :**
   - Hook (2 premières lignes visibles avant "Voir plus" sur mobile)
   - Texte court (3-4 lignes) + Texte moyen structuré
   - Headline (`<= 38 caractères`)
   - Description (`<= 40 caractères`)
   - CTA exact (`GET_QUOTE` ou `LEARN_MORE`) + page cible (`/devis-panneaux-solaires` vs `/verifier-mon-devis`) et pourquoi.

### ÉTAPE 4 — PLAN DE BATAILLE À 20 €/JOUR
Classe ces 8 concepts du #1 au #8 selon leur probabilité de faire tomber notre CPL sous 20 € dès 72h sur Bruxelles (1000-1299) + BW (1300-1499) + Namur (5000-5699), et donne les 3 premiers à lancer immédiatement + la règle stricte d'arbitrage (impressions, CTR seuil, coût sans lead max avant Kill).
```

---

## 5. Prompt Tour 2 (Spécial Nano Banana 3 en 2K + HTML natif + Vidéo)

Après la réponse du Tour 1, enchaîne avec :

```text
Ton audit et tes 8 concepts sont exactement dans la bonne direction. On passe maintenant à l'exécution prête à produire pour les 4 priorités :
- #1 `RAW_DEVIS_STABILO_5340` (Statique 4:5 — PRIORITÉ ABSOLUE)
- #2 `VIDEO_POV_DEVIS_20S` (Vidéo 4:5 + 9:16 — seule pièce qui passera par Higgsfield / tournage vidéo)
- #3 `UI_NOTE_IPHONE_ACOMPTE` (Statique 4:5 — Note iOS native)
- #4 `CAROUSEL_BRUXELLES_BRUGEL_6800` (Carrousel 1:1 dédié Bruxelles 1000-1299)
+ en bonus rapide #6 `RAW_FACTURE_HIVER_BATTERIE` (Statique 4:5).

CONTRAINTES OUTILS DE PRODUCTION :
- Toutes les IMAGES STATIQUES PHOTO-RÉALISTES seront générées avec **Nano Banana 3 en résolution 2K** (aucun passage par Higgsfield pour les images statiques ; Higgsfield uniquement pour la vidéo si besoin).
- Tout ce qui est **UI pure / Note iPhone / Slides typographiques** ne doit PAS être généré par IA image : génère-le en **HTML/CSS autonome pixel-perfect** (`1080x1350` pour 4:5, `1080x1080` pour 1:1) prêt à être ouvert dans Chrome et capturé en PNG net.

LIVRABLES EXIGÉS POUR CE TOUR 2 :

### 1. Prompts finaux optimisés pour Nano Banana 3 (2K)
Écris les prompts finaux prêts à copier dans Nano Banana 3 (en précisant le ratio exact `4:5` ou `1:1` et la qualité photo 2K) pour :
- **`RAW_DEVIS_STABILO_5340` (4:5)** : donne **2 variantes** (Variante A avec les vrais tableaux chiffrés + annotations manuscrites directement rendus sur les 2 feuilles A4 dans Nano Banana 3 ; Variante B ultra-serrée gros plan sur les totaux `6 790 €` barré au Bic rouge vs `5 340 €` fluoté vert pour maximiser la lisibilité sur petit écran mobile). Vérifie que la TVA 6 % et les sous-totaux sont mathématiquement exacts (`3 890 + 2 515 + 385 = 6 790 €` et `3 250 + 1 788 + 302 = 5 340 €`) et en français belge parfait sans faute d'accent.
- **`RAW_FACTURE_HIVER_BATTERIE` (4:5)** : prompt Nano Banana 3 (2K) avec texte français exact sur la facture d'acompte (`168,40 €`) et sur le Post-it manuscrit (`9 450 €` barré vs `7 600 €` -> `-1 850 €`).
- **`CAROUSEL_BRUXELLES_BRUGEL_6800` Slide 1 (1:1)** : prompt Nano Banana 3 (2K) pour la photo brute hivernale de maisons bruxelloises à toits en ardoise avec panneaux noirs, sans texte généré dans l'image (on posera le sticker natif par-dessus en HTML/CSS).

Pour chaque prompt Nano Banana 3 :
- Inclus explicitement les détails de réalisme optique 2K (grain smartphone, lumière grise d'hiver belge à 15h, micro-imperfections papier/bois, zéro rendu CGI, zéro bordure publicitaire).
- Indique s'il faut ajouter un sticker natif iOS/IG par-dessus ou laisser 100 % brut.

### 2. Code HTML/CSS complet prêt à capturer (zéro look template Canva)
Génère le code HTML/CSS complet, autonome (un fichier par bloc, polices système Apple/Inter, aucune dépendance externe cassée) pour :
- **`UI_NOTE_IPHONE_ACOMPTE` (1080x1350)** : 2 versions en HTML/CSS :
  - Version A : Mémo "Allié Protecteur" écrit du point de vue Aegis Solaire ("Ce qu'il faut vérifier avant de signer un devis solaire en décembre") — zéro ambiguïté sur la page Facebook Aegis Solaire qui publie la pub.
  - Version B : Note de propriétaire comparant ses deux offres (adaptée pour ne pas poser de souci de conformité publicitaire Meta).
- **`CAROUSEL_BRUXELLES_BRUGEL_6800` (5 slides 1080x1080)** : génère le HTML/CSS complet des 5 slides (avec emplacement `<img>` clair pour la photo Nano Banana 3 sur la Slide 1 + design éditorial presse belge `#F6F3EC` sur les Slides 2 à 5).

### 3. Kit Vidéo Higgsfield / iPhone pour `VIDEO_POV_DEVIS_20S`
Puisqu'on utilise Higgsfield uniquement pour la vidéo (ou tournage iPhone POV) :
- Écris les **2 prompts image-to-video / keyframes Higgsfield** exacts (`9:16` ET `4:5`) à partir de la photo `RAW_DEVIS_STABILO_5340` générée en Nano Banana 3 (mouvement naturel de main qui pose/pointe le devis sans déformer les chiffres !), OU explique honnêtement ce qui risque de baver en vidéo IA sur du petit texte et donne alors le protocole exact de tournage iPhone en 10 minutes (plus sûr sur des chiffres de devis).
- Fournis les **5 variantes de Hooks (0-3s)** à tester sur cette vidéo + les 5 premières lignes de Primary Text correspondantes.

### 4. Contrôle final conformité & ROI
Vérifie chaque texte généré contre ces 4 règles :
1. Zéro `Init42`, zéro nom de personne physique.
2. Positionnement "Allié Protecteur" explicite (concurrence RESCERT = -18 % sans compromis qualité, 0 centre d'appels, 1er contact écrit, contrôle gratuit avant acompte).
3. Zéro promesse irréaliste (`2 999 €`, "primes magiques").
4. Message-match fluide avec la 1re étape de `/devis-panneaux-solaires` (tranche de facture mensuelle).
```
