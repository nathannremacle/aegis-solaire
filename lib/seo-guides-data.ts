import type { FaqItem } from "@/components/StructuredData"

export interface GuideTable {
  caption?: string
  headers: string[]
  rows: string[][]
}

export interface GuideSection {
  heading: string
  paragraphs: string[]
  bullets?: string[]
  table?: GuideTable
}

export interface GuideCta {
  label: string
  href: string
  description: string
}

export interface SeoGuide {
  slug: string
  category: "Résidentiel & B2B" | "Résidentiel" | "B2B & Fiscalité" | "Vérification de devis"
  title: string
  metaTitle: string
  metaDescription: string
  summary: string
  readMinutes: number
  datePublished: string
  dateModified: string
  keywords: string[]
  keyMetrics: Array<{ label: string; value: string; detail: string }>
  sections: GuideSection[]
  faq: FaqItem[]
  primaryCta: GuideCta
  secondaryCta: GuideCta
  relatedSlugs: string[]
}

export const SEO_GUIDES: SeoGuide[] = [
  {
    slug: "prix-panneaux-solaires-belgique-2026",
    category: "Résidentiel & B2B",
    title: "Prix des panneaux solaires en Belgique (2026) : repères HTVA/kWc et écarts de devis",
    metaTitle: "Prix panneaux solaires Belgique 2026 (€/kWc, batterie, écarts)",
    metaDescription:
      "Repères de prix constatés en Wallonie et à Bruxelles en 2026 : 1 150 à 1 350 € HTVA/kWc pour du matériel Tier-1, 350 à 550 € HTVA/kWh pour une batterie LFP et points de contrôle avant signature.",
    summary:
      "Repères tarifaires observés en Wallonie et à Bruxelles en 2026 pour comparer deux devis photovoltaïques sur une base identique : coût HTVA au kWc, prix d'une batterie domestique LFP, poste onduleur et causes réelles des écarts constatés jusqu'à 1 850 €.",
    readMinutes: 5,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "prix panneaux solaires Belgique 2026",
      "prix kWc Wallonie",
      "prix panneaux solaires Bruxelles",
      "comparateur devis solaire RESCERT",
    ],
    keyMetrics: [
      {
        label: "Résidentiel Tier-1",
        value: "1 150 – 1 350 €",
        detail: "HTVA / kWc constaté (hors batterie)",
      },
      {
        label: "Batterie LFP",
        value: "350 – 550 €",
        detail: "HTVA / kWh installée",
      },
      {
        label: "Écart observé",
        value: "Jusqu'à 1 850 €",
        detail: "Entre deux devis à puissance égale",
      },
    ],
    sections: [
      {
        heading: "Repères de prix par puissance résidentielle en 2026",
        paragraphs: [
          "En Wallonie et à Bruxelles, la bonne métrique pour comparer deux offres n'est jamais le montant global ni une « remise commerciale », mais le prix HTVA rapporté au kilowatt-crête (€/kWc) pour un matériel et un périmètre comparables.",
          "Sur une installation résidentielle complète avec panneaux Tier-1, structure de montage, câblage, onduleur conforme Synergrid C10/11 et réception électrique RGIE incluse, le repère constaté en 2026 se situe entre 1 150 et 1 350 € HTVA/kWc (hors batterie de stockage).",
        ],
        table: {
          caption: "Fourchettes indicatives HTVA hors batterie (repères Belgique 2026)",
          headers: ["Puissance", "Production indicative (930 kWh/kWc/an)", "Fourchette HTVA estimée"],
          rows: [
            ["4 kWc", "3 720 kWh/an", "4 600 – 5 400 €"],
            ["6 kWc", "5 580 kWh/an", "6 900 – 8 100 €"],
            ["8 kWc", "7 440 kWh/an", "9 200 – 10 800 €"],
            ["10 kWc", "9 300 kWh/an", "11 500 – 13 500 €"],
          ],
        },
      },
      {
        heading: "Pourquoi deux devis à puissance égale varient autant ?",
        paragraphs: [
          "À puissance identique, des écarts allant jusqu'à 1 850 € s'expliquent rarement par une simple différence de panneau. Quatre facteurs pèsent directement sur la facture finale :",
        ],
        bullets: [
          "Complexité de toiture : ardoises naturelles, tuiles plates, toiture plate lestée, hauteur de façade ou présence d'un échafaudage.",
          "Architecture électrique : onduleur central string, onduleur hybride prêt pour batterie, optimiseurs ou micro-onduleurs.",
          "Mise en conformité : mise à niveau éventuelle du tableau électrique, parafoudre, différentiels et frais de contrôle RGIE.",
          "Structuration commerciale : certains devis gonflent le prix catalogue pour afficher une remise immédiate artificielle, d'où l'importance de vérifier le prix net au kWc.",
        ],
      },
      {
        heading: "Comment comparer objectivement avant de signer",
        paragraphs: [
          "Exigez que chaque installateur certifié RESCERT détaille les références exactes (marque et puissance unitaire des panneaux, modèle d'onduleur, type de fixation), les garanties produit et production, le délai de pose et l'échéancier d'acompte.",
          "Si vous avez déjà un devis entre les mains, vous pouvez le faire relire gratuitement sous 24 h ouvrées afin de situer chaque poste face aux repères belges 2026 — votre document reste confidentiel et n'est jamais transmis à d'autres installateurs.",
        ],
      },
    ],
    faq: [
      {
        question: "Quel est le prix au kWc normal en Wallonie en 2026 ?",
        answer:
          "Pour du matériel Tier-1 avec pose, onduleur conforme Synergrid C10/11 et contrôle RGIE inclus, le repère constaté en 2026 est de 1 150 à 1 350 € HTVA/kWc (hors batterie domestique LFP).",
      },
      {
        question: "Faut-il intégrer une batterie LFP dans le calcul du €/kWc ?",
        answer:
          "Non : isolez toujours le prix des panneaux et de la pose (€/kWc) puis comparez séparément le poste batterie en €/kWh (repère 2026 : 350 – 550 € HTVA/kWh) afin d'éviter les comparaisons faussées.",
      },
      {
        question: "Quel taux de TVA s'applique à une installation photovoltaïque en Belgique ?",
        answer:
          "En résidentiel, le taux applicable dépend notamment de l'âge du logement et des conditions légales en vigueur au moment de la facturation (taux réduit pour les rénovations éligibles de logements privés, taux normal dans les autres cas). Confirmez toujours le taux exact sur le devis écrit de votre installateur.",
      },
    ],
    primaryCta: {
      label: "Comparer jusqu'à 3 devis RESCERT",
      href: "/devis-panneaux-solaires",
      description: "Un cahier des charges unique envoyé à des installateurs agréés RESCERT de votre secteur.",
    },
    secondaryCta: {
      label: "Vérifier mon devis gratuitement (24 h)",
      href: "/verifier-mon-devis",
      description: "Contrôle écrit et confidentiel du prix €/kWc, du matériel et de la conformité RGIE.",
    },
    relatedSlugs: [
      "verifier-devis-panneaux-solaires-checklist",
      "batterie-domestique-lfp-wallonie",
      "certificats-verts-wallonie-bruxelles",
    ],
  },
  {
    slug: "certificats-verts-wallonie-bruxelles",
    category: "B2B & Fiscalité",
    title: "Certificats Verts en Wallonie (CWaPE) et à Bruxelles (BRUGEL) : guide 2026",
    metaTitle: "Certificats Verts Wallonie (CWaPE) & Bruxelles (BRUGEL) — 2026",
    metaDescription:
      "Comprendre les Certificats Verts en Belgique : régime wallon > 10 kW (CWaPE, réservation SPW Énergie, méthode CPMA, filet Elia) et régime bruxellois (BRUGEL, Sibelga).",
    summary:
      "Point complet sur les deux régimes de Certificats Verts en Belgique francophone : fonctionnement CWaPE / SPW Énergie pour les centrales > 10 kW en Wallonie et cadre BRUGEL en Région de Bruxelles-Capitale.",
    readMinutes: 6,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "Certificats Verts Wallonie CWaPE",
      "Certificats Verts Bruxelles BRUGEL",
      "SPW Énergie réservation enveloppe",
      "photovoltaïque > 10 kW Belgique",
    ],
    keyMetrics: [
      {
        label: "Seuil Wallonie",
        value: "> 10 kW",
        detail: "Régime CV supervisé par la CWaPE",
      },
      {
        label: "Réservation Wallonie",
        value: "SPW Énergie",
        detail: "Dépôt préalable avant commande",
      },
      {
        label: "Régulateur Bruxelles",
        value: "BRUGEL",
        detail: "GRD unique : Sibelga",
      },
    ],
    sections: [
      {
        heading: "Wallonie : le cadre CWaPE & SPW Énergie (> 10 kW)",
        paragraphs: [
          "En Wallonie, le soutien par Certificats Verts (CV) vise les installations photovoltaïques d'une puissance supérieure à 10 kW (principalement PME, industrie, agriculture et tertiaire). Le dispositif est supervisé par la CWaPE, tandis que le SPW Énergie gère les enveloppes budgétaires et les réservations.",
          "Pour les nouvelles réservations introduites depuis le 1er juin 2024, la Wallonie applique la méthodologie CPMA (Coût de Production Moyen Actualisé), qui remplace l'ancien calcul basé sur les coefficients kECO (lesquels demeurent recalculés pour les installations antérieures). Pour sécuriser la bancabilité, Elia assure un filet de rachat à prix minimal garanti (65 € par CV) pour les certificats invendus, sous réserve d'un dossier conforme et d'une réservation validée.",
        ],
        table: {
          caption: "Comparaison synthétique des régimes Wallonie vs Bruxelles",
          headers: ["Critère", "Wallonie", "Bruxelles-Capitale"],
          rows: [
            ["Régulateur", "CWaPE", "BRUGEL"],
            ["Gestion enveloppes / octroi", "SPW Énergie (réservation préalable)", "Procédure BRUGEL / Sibelga"],
            ["GRD principaux", "ORES, RESA, AIEG, AIESH, REW", "Sibelga"],
            ["Contrôle conformité", "RGIE + installateur RESCERT", "RGIE + installateur RESCERT"],
          ],
        },
      },
      {
        heading: "Pourquoi la réservation préalable change la rentabilité B2B",
        paragraphs: [
          "Les droits aux Certificats Verts en Wallonie étant encadrés par enveloppes, engager une commande de matériel avant d'avoir sécurisé la validation technique GRD et la réservation auprès du SPW Énergie expose l'entreprise à un décalage de trésorerie ou à une modification de ses hypothèses de TRI.",
          "Avant tout bon de commande, vérifiez que le bureau d'études ou l'installateur RESCERT aligne trois étapes : étude de capacité de raccordement auprès du GRD, dépôt du dossier de réservation SPW Énergie, puis lancement du chantier et réception RGIE.",
        ],
      },
      {
        heading: "Bruxelles-Capitale : le rôle de BRUGEL et Sibelga",
        paragraphs: [
          "En Région de Bruxelles-Capitale, les Certificats Verts sont encadrés par BRUGEL et le raccordement est exclusivement opéré par Sibelga. Les critères d'octroi et les paramètres de valorisation diffèrent du cadre wallon : ne transposez jamais une simulation wallonne sur une toiture bruxelloise.",
          "Les toitures plates bruxelloises requièrent en parallèle une validation de la charge admissible, un système de lestage respectant l'étanchéité et le contrôle des prescriptions urbanistiques communales.",
        ],
      },
    ],
    faq: [
      {
        question: "Une installation résidentielle <= 10 kW en Wallonie reçoit-elle des Certificats Verts ?",
        answer:
          "En Wallonie, le régime actuel des Certificats Verts photovoltaïques s'applique aux installations de plus de 10 kW. Pour le résidentiel <= 10 kW, la rentabilité repose principalement sur l'autoconsommation directe, la maîtrise des frais de réseau et le dimensionnement précis (avec ou sans batterie LFP).",
      },
      {
        question: "Quelle est la différence entre la CWaPE et BRUGEL ?",
        answer:
          "La CWaPE est le régulateur de l'énergie en Région wallonne (avec gestion des enveloppes par le SPW Énergie). BRUGEL est le régulateur de l'énergie en Région de Bruxelles-Capitale (avec Sibelga comme GRD unique).",
      },
      {
        question: "Peut-on cumuler Certificats Verts et DPI 40 % en B2B ?",
        answer:
          "Oui, en achat propre, une entreprise peut intégrer dans son plan financier la Déduction pour Investissement (DPI) à 40 % ainsi que les Certificats Verts éligibles, sous réserve de conformité fiscale et énergétique du dossier. Utilisez le calculateur DPI 40 % pour modéliser le CAPEX net.",
      },
    ],
    primaryCta: {
      label: "Lancer une étude solaire B2B",
      href: "/etude-solaire-entreprise",
      description: "Mise en concurrence de bureaux d'études et installateurs RESCERT tertiaires sur votre site.",
    },
    secondaryCta: {
      label: "Calculer ma DPI 40 % B2B",
      href: "/partenaires/outils/calculateur-dpi-b2b",
      description: "Simulation gratuite du bouclier ISoc et du temps de retour net après DPI.",
    },
    relatedSlugs: [
      "dpi-40-panneaux-solaires-b2b",
      "prix-panneaux-solaires-belgique-2026",
      "verifier-devis-panneaux-solaires-checklist",
    ],
  },
  {
    slug: "batterie-domestique-lfp-wallonie",
    category: "Résidentiel",
    title: "Batterie domestique LFP en Wallonie : prix 2026, dimensionnement et rentabilité",
    metaTitle: "Batterie domestique LFP Wallonie : prix 2026 & rentabilité",
    metaDescription:
      "Faut-il installer une batterie LFP avec des panneaux solaires en Wallonie ? Repère prix 350–550 € HTVA/kWh, dimensionnement kWh/kWc, compteur bidirectionnel et critères techniques.",
    summary:
      "Guide factuel pour évaluer une batterie domestique au lithium-fer-phosphate (LFP) en Wallonie : repères de prix 2026, règle de dimensionnement par rapport à votre production et conditions où le stockage améliore réellement votre facture.",
    readMinutes: 5,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "batterie domestique Wallonie",
      "batterie LFP prix Belgique 2026",
      "autoconsommation solaire Wallonie",
      "onduleur hybride Synergrid C10/11",
    ],
    keyMetrics: [
      {
        label: "Prix constaté LFP",
        value: "350 – 550 €",
        detail: "HTVA / kWh en Belgique (2026)",
      },
      {
        label: "Chimie recommandée",
        value: "LFP (LiFePO4)",
        detail: "Stabilité thermique & cycles élevés",
      },
      {
        label: "Norme onduleur",
        value: "C10/11",
        detail: "Liste officielle Synergrid",
      },
    ],
    sections: [
      {
        heading: "Combien coûte une batterie domestique LFP en 2026 ?",
        paragraphs: [
          "Les repères constatés en Belgique en 2026 situent une batterie domestique LFP entre 350 et 550 € HTVA par kWh de capacité utile installée. Exigez toujours la séparation claire du poste batterie et du poste panneaux dans le devis.",
        ],
        table: {
          caption: "Ordres de grandeur HTVA pour le stockage LFP (repères 2026)",
          headers: ["Capacité utile", "Usage typique", "Fourchette HTVA estimée"],
          rows: [
            ["5 kWh", "Couple / faible consommation nocturne", "1 750 – 2 750 €"],
            ["10 kWh", "Ménage standard (4 personnes)", "3 500 – 5 500 €"],
            ["15 kWh", "Forte consommation soir / pompe à chaleur / VE", "5 250 – 8 250 €"],
          ],
        },
      },
      {
        heading: "Comment dimensionner sans surinvestir ?",
        paragraphs: [
          "Une batterie surdimensionnée reste partiellement inutilisée en hiver et met plus longtemps à s'amortir. En pratique, le bon dimensionnement part de votre consommation réelle entre le coucher et le lever du soleil (hors pics exceptionnels) et du profil de votre foyer.",
        ],
        bullets: [
          "Si vous consommez déjà beaucoup en journée (télétravail, chauffage régulé, piscine), une batterie modeste suffit souvent.",
          "Si la maison est vide en journée et sollicitée le soir et la nuit, le stockage absorbe le surplus estival et augmente l'autoconsommation.",
          "Vérifiez que l'onduleur hybride figure sur la liste Synergrid C10/11 et qu'il dispose d'une interface claire de suivi horaire.",
          "Évaluez la pertinence d'une batterie évolutive (modules empilables) plutôt que d'acheter une capacité excessive dès le premier jour.",
        ],
      },
      {
        heading: "Points de contrôle techniques avant signature",
        paragraphs: [
          "Avant de valider un devis avec batterie, contrôlez la technologie (privilégier LFP pour la sécurité et la durabilité), le nombre de cycles garantis à 80 % de capacité résiduelle, la capacité utile réelle (et non seulement brute), l'emplacement ventilé conforme au RGIE et la présence de la réception électrique dans le prix.",
        ],
      },
    ],
    faq: [
      {
        question: "Pourquoi choisir une batterie LFP plutôt que NMC pour une maison ?",
        answer:
          "La chimie LFP (Lithium-Fer-Phosphate) offre une stabilité thermique nettement supérieure et une longévité en cycles adaptée au cyclage quotidien solaire, ce qui en fait aujourd'hui la référence résidentielle en Belgique.",
      },
      {
        question: "Faut-il installer une batterie dès le début ou plus tard ?",
        answer:
          "Si vous hésitez, choisir dès maintenant un onduleur hybride compatible Synergrid C10/11 permet de poser les panneaux au meilleur prix aujourd'hui et d'ajouter la batterie LFP ultérieurement sans remplacer l'onduleur.",
      },
      {
        question: "La batterie est-elle incluse dans le contrôle gratuit de devis Aegis Solaire ?",
        answer:
          "Oui : déposez votre devis sur aegissolaire.com/verifier-mon-devis pour vérifier séparément le prix au kWc des panneaux et le prix au kWh de la batterie LFP face aux repères belges 2026.",
      },
    ],
    primaryCta: {
      label: "Simuler mon projet résidentiel",
      href: "/particuliers",
      description: "Estimez votre autoconsommation et comparez des offres certifiées RESCERT en Wallonie.",
    },
    secondaryCta: {
      label: "Vérifier mon devis batterie + panneaux",
      href: "/verifier-mon-devis",
      description: "Diagnostic écrit sous 24 h ouvrées, gratuit et confidentiel.",
    },
    relatedSlugs: [
      "prix-panneaux-solaires-belgique-2026",
      "verifier-devis-panneaux-solaires-checklist",
      "certificats-verts-wallonie-bruxelles",
    ],
  },
  {
    slug: "verifier-devis-panneaux-solaires-checklist",
    category: "Vérification de devis",
    title: "Vérifier un devis panneaux solaires en Belgique : checklist en 8 points avant signature",
    metaTitle: "Vérifier un devis panneaux solaires (checklist 8 points Belgique)",
    metaDescription:
      "Les 8 vérifications indispensables avant de signer un devis photovoltaïque en Wallonie ou à Bruxelles : RESCERT, €/kWc, Tier-1, Synergrid C10/11, RGIE, garanties et acomptes.",
    summary:
      "Avant de verser un acompte ou de signer un bon de commande solaire en Wallonie ou à Bruxelles, passez votre devis au crible de ces 8 contrôles techniques, tarifaires et contractuels.",
    readMinutes: 4,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "vérifier devis panneaux solaires",
      "checklist devis solaire Belgique",
      "pièges devis photovoltaïque",
      "acompte panneaux solaires Belgique",
    ],
    keyMetrics: [
      {
        label: "Contrôles clés",
        value: "8 points",
        detail: "Prix, matériel, conformité & contrat",
      },
      {
        label: "Délai audit gratuit",
        value: "24 h ouvrées",
        detail: "Diagnostic écrit confidentiel",
      },
      {
        label: "Confidentialité",
        value: "100 %",
        detail: "Jamais transmis à un concurrent",
      },
    ],
    sections: [
      {
        heading: "Les 8 points à contrôler sur tout devis photovoltaïque",
        paragraphs: [
          "Un devis clair ne laisse aucune zone floue sur les modèles exacts ni sur les frais annexes. Utilisez cette grille pour comparer vos offres ligne par ligne :",
        ],
        table: {
          caption: "Grille de contrôle avant signature (Belgique 2026)",
          headers: ["#", "Point de contrôle", "Ce qui doit figurer sur le devis"],
          rows: [
            ["01", "Agrément RESCERT & BCE", "Numéro d'entreprise vérifiable et installateur certifié RESCERT Photovoltaïque."],
            ["02", "Prix net HTVA/kWc", "Repère 2026 : 1 150 – 1 350 € HTVA/kWc hors batterie (batterie LFP isolée en €/kWh)."],
            ["03", "Références exactes panneaux", "Marque Tier-1, gamme, puissance unitaire en Wc et nombre total de modules."],
            ["04", "Onduleur Synergrid C10/11", "Marque, modèle précis, puissance AC/DC et présence sur la liste Synergrid C10/11."],
            ["05", "Structure & étanchéité", "Type de crochets / rails / lestage adapté à la couverture (tuiles, ardoises, plateforme)."],
            ["06", "Réception RGIE & GRD", "Contrôle électrique RGIE par organisme agréé et démarches GRD (ORES, RESA, AIEG, Sibelga)."],
            ["07", "Garanties écrites", "Distinction claire entre garantie produit, garantie de performance linéaire et pose/décennale."],
            ["08", "Acompte & délais", "Échéancier d'acompte mesuré et délai indicatif de pose et de mise en service."],
          ],
        },
      },
      {
        heading: "Signaux d'alerte fréquents à repérer immédiatement",
        paragraphs: [
          "Soyez particulièrement vigilant si le devis impose une signature « le jour même » contre une remise importante, omet le modèle précis de l'onduleur, facture un acompte majoritaire avant livraison du matériel sur place, ou présente un rendement annuel excessif par rapport au gisement belge réaliste (~930 kWh/kWc/an en référence prudente).",
        ],
      },
      {
        heading: "Faire relire son devis avant acompte",
        paragraphs: [
          "Vous pouvez déposer votre PDF ou photo de devis sur notre outil de vérification gratuite : la Cellule Technique Aegis Solaire vous envoie un diagnostic écrit sous 24 h ouvrées pointant les postes alignés, les surcoûts éventuels et les mentions à clarifier avant de signer. Aucun devis n'est jamais transmis à d'autres installateurs.",
        ],
      },
    ],
    faq: [
      {
        question: "Mon devis est-il transmis à d'autres installateurs quand je le fais vérifier ?",
        answer:
          "Non, jamais. La vérification gratuite sur aegissolaire.com/verifier-mon-devis est strictement confidentielle et sert uniquement à vous remettre un avis écrit indépendant avant signature.",
      },
      {
        question: "Combien de temps prend la vérification gratuite d'un devis ?",
        answer:
          "Le diagnostic écrit est envoyé sous 24 h ouvrées après dépôt de votre PDF ou photo lisible de devis.",
      },
      {
        question: "Que faire si un devis dépasse 1 350 € HTVA/kWc ?",
        answer:
          "Vérifiez d'abord s'il intègre un surcoût technique légitime (toiture en ardoises, échafaudage, mise en conformité tableau, micro-onduleurs, petite puissance). À défaut, demandez une clarification ou comparez avec d'autres offres RESCERT sur le même cahier des charges.",
      },
    ],
    primaryCta: {
      label: "Déposer mon devis pour relecture (30 s)",
      href: "/verifier-mon-devis",
      description: "Gratuit, indépendant et confidentiel — retour écrit sous 24 h ouvrées.",
    },
    secondaryCta: {
      label: "Comparer jusqu'à 3 devis RESCERT",
      href: "/devis-panneaux-solaires",
      description: "Recevez des offres comparables basées sur le même cahier des charges.",
    },
    relatedSlugs: [
      "prix-panneaux-solaires-belgique-2026",
      "batterie-domestique-lfp-wallonie",
      "certificats-verts-wallonie-bruxelles",
    ],
  },
  {
    slug: "dpi-40-panneaux-solaires-b2b",
    category: "B2B & Fiscalité",
    title: "Panneaux solaires B2B en Belgique : DPI 40 %, Easy'Green, Corporate PPA ou tiers-investissement",
    metaTitle: "DPI 40 % panneaux solaires B2B Belgique : financement & TRI",
    metaDescription:
      "Arbitrez le financement solaire d'une PME ou d'un site industriel en Wallonie : achat propre (DPI 40 % + prêt Easy'Green), Corporate PPA On-Site et tiers-investissement 0 € CAPEX.",
    summary:
      "Comparatif destiné aux dirigeants et DAF belges pour arbitrer entre achat propre avec Déduction pour Investissement (DPI) à 40 %, Corporate PPA sur site et tiers-investissement sans mobilisation de trésorerie.",
    readMinutes: 6,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "DPI 40% panneaux solaires Belgique",
      "Easy'Green Wallonie Entreprendre",
      "Corporate PPA On-Site Belgique",
      "tiers-investissement photovoltaïque Wallonie",
    ],
    keyMetrics: [
      {
        label: "DPI majorée B2B",
        value: "40 %",
        detail: "Régime en vigueur depuis 2025",
      },
      {
        label: "Prêt subordonné",
        value: "Easy'Green",
        detail: "Wallonie Entreprendre",
      },
      {
        label: "Option sans CAPEX",
        value: "0 €",
        detail: "PPA (10–25 ans) ou tiers-investissement",
      },
    ],
    sections: [
      {
        heading: "Achat propre, Corporate PPA ou tiers-investissement : tableau d'arbitrage",
        paragraphs: [
          "Le bon montage dépend de votre trésorerie disponible, de votre taux d'imposition effectif ISoc, de votre horizon d'occupation du site et de la taille de la centrale. Le tableau ci-dessous résume les trois options retenues par les entreprises wallonnes et bruxelloises.",
        ],
        table: {
          caption: "Comparatif synthétique des montages B2B (Wallonie & Bruxelles)",
          headers: ["Critère", "Achat propre", "Corporate PPA On-Site", "Tiers-investissement"],
          rows: [
            ["CAPEX initial", "100 % (ou emprunt / Easy'Green)", "0 €", "0 €"],
            ["Bénéfice DPI 40 %", "Oui (selon éligibilité fiscale)", "Non (investisseur tiers)", "Non (investisseur tiers)"],
            ["Certificats Verts", "Conservés par l'entreprise", "Selon contrat PPA", "Conservés par le tiers"],
            ["Horizon contractuel", "Propriété pleine (25–30 ans)", "10 à 25 ans", "Long terme / cession possible"],
            ["Objectif principal", "Maximiser le TRI & la VAN", "Sécuriser un prix €/kWh bas", "Préserver le bilan & 0 risque"],
          ],
        },
      },
      {
        heading: "Exemples de modélisations indicatives B2B en Wallonie",
        paragraphs: [
          "Sur un gisement wallon de référence de 930 kWh/kWc/an (chiffres indicatifs soumis au profil de charge, au GRD et au calendrier SPW Énergie), trois typologies de sites illustrent les ordres de grandeur observés :",
        ],
        bullets: [
          "Entrepôt logistique 2 000 m² (Liège) : ~250 kWc (~232 500 kWh/an), autoconsommation 72 %, ~45 000 €/an d'économies estimées, amortissement ~5,5 ans (hyp. 0,20 €/kWh évité, surplus 0,045 €/kWh).",
          "Parking tertiaire 3 000 m² (Brabant wallon) : ombrières solaires + bornes IRVE, ~320 kWc (~297 000 kWh/an), autoconsommation 75 %, ~52 000 €/an d'économies estimées.",
          "Site industriel 5 000 m² (Hainaut) : ~600 kWc (~558 000 kWh/an), ~115 000 €/an d'économies estimées sans CAPEX via Corporate PPA 15 ans.",
        ],
      },
      {
        heading: "Articulation avec PEB 2026-2030 et Plan PACE 2030",
        paragraphs: [
          "Au-delà de la réduction de facture, la solarisation des toitures et parkings d'entreprise sécurise la trajectoire PEB 2026-2030 et les objectifs du Plan PACE 2030 (performance énergétique, électrification de flotte IRVE et valorisation ESG du patrimoine).",
        ],
      },
    ],
    faq: [
      {
        question: "Comment estimer l'impact de la DPI 40 % sur mon devis photovoltaïque B2B ?",
        answer:
          "Notre calculateur gratuit DPI 40 % (aegissolaire.com/partenaires/outils/calculateur-dpi-b2b) chiffre l'économie fiscale ISoc indicative, le CAPEX net et le temps de retour actualisé en 30 secondes. Validez toujours l'éligibilité définitive avec votre expert-comptable.",
      },
      {
        question: "Le prêt Easy'Green est-il compatible avec un achat propre solaire ?",
        answer:
          "Oui, en Wallonie, le prêt subordonné Easy'Green (Wallonie Entreprendre) peut se combiner à un achat propre pour préserver les garanties bancaires de l'entreprise, sous réserve d'acceptation du dossier.",
      },
      {
        question: "À partir de quelle surface une étude Corporate PPA ou tiers-investissement est-elle pertinente ?",
        answer:
          "Ces montages sans CAPEX prennent tout leur sens sur les toitures et parkings professionnels importants (> 500 m² à plusieurs milliers de m²) présentant une consommation diurne stable et un bail ou une propriété long terme.",
      },
    ],
    primaryCta: {
      label: "Simuler la DPI 40 % (outil gratuit)",
      href: "/partenaires/outils/calculateur-dpi-b2b",
      description: "Générez une note financière CFO prête à joindre à votre dossier B2B.",
    },
    secondaryCta: {
      label: "Demander une étude solaire entreprise",
      href: "/etude-solaire-entreprise",
      description: "Comparez des bureaux d'études et installateurs RESCERT tertiaires sur votre site.",
    },
    relatedSlugs: [
      "obligation-panneaux-solaires-entreprise-wallonie-2027",
      "certificats-verts-wallonie-bruxelles",
      "prix-panneaux-solaires-belgique-2026",
    ],
  },
  {
    slug: "obligation-panneaux-solaires-entreprise-wallonie-2027",
    category: "B2B & Fiscalité",
    title: "Obligation panneaux solaires entreprise en Wallonie (2027) : calendrier EPBD, PEB et solutions",
    metaTitle: "Obligation panneaux solaires entreprise Wallonie 2027 (EPBD & PEB)",
    metaDescription:
      "Directive (UE) 2024/1275 (EPBD) et cadre PEB wallon en 2027 : jalons > 250 m² neufs et > 500 m² en rénovation importante, exceptions techniques et montages B2B (DPI 40 %, PPA, tiers-investissement).",
    summary:
      "Synthèse claire pour dirigeants, DAF et gestionnaires de patrimoine en Wallonie : calendrier européen de solarisation 2026-2030 (Directive UE 2024/1275), transposition régionale PEB, exceptions prévues et options de financement sans immobiliser de trésorerie.",
    readMinutes: 6,
    datePublished: "2026-12-31",
    dateModified: "2026-12-31",
    keywords: [
      "obligation panneaux solaires entreprise Wallonie 2027",
      "directive UE 2024/1275 EPBD Belgique",
      "PEB bâtiments non résidentiels 2027",
      "solarisation toiture > 250 m2 Wallonie",
    ],
    keyMetrics: [
      {
        label: "Neuf non résidentiel",
        value: "> 250 m²",
        detail: "Jalon UE : 31 déc. 2026 (EPBD art. 10)",
      },
      {
        label: "Existant rénové",
        value: "> 500 m²",
        detail: "Jalon UE : 31 déc. 2027 (rénov. lourde)",
      },
      {
        label: "Levier fiscal B2B",
        value: "DPI 40 %",
        detail: "Ou montage 0 € CAPEX (PPA / tiers)",
      },
    ],
    sections: [
      {
        heading: "Ce que fixe la Directive (UE) 2024/1275 (EPBD) en 2026-2030",
        paragraphs: [
          "L'article 10 de la directive européenne (UE) 2024/1275 sur la performance énergétique des bâtiments (EPBD) établit un déploiement progressif de l'énergie solaire sur les toitures des bâtiments publics et non résidentiels, sous réserve de faisabilité technique, économique et fonctionnelle.",
          "En Belgique, la mise en œuvre concrète relève des Régions : en Wallonie, ces jalons européens s'articulent avec la révision du cadre PEB et le Plan Air Climat Énergie (PACE 2030). Vérifiez systématiquement les arrêtés régionaux applicables au permis exact de votre bâtiment.",
        ],
        table: {
          caption: "Calendrier européen de solarisation (Directive UE 2024/1275, art. 10)",
          headers: ["Échéance UE", "Catégorie de bâtiment", "Seuil surface utile"],
          rows: [
            ["31 déc. 2026", "Nouveaux bâtiments publics & non résidentiels", "> 250 m²"],
            ["31 déc. 2027", "Bâtiments non résidentiels existants (rénovation importante / travaux toiture soumis à permis)", "> 500 m²"],
            ["2027 – 2030", "Bâtiments publics existants (déploiement par paliers)", "2 000 m² → 250 m²"],
            ["Horizon 2030", "Nouveaux bâtiments : trajectoire zéro émission (ZEB)", "Tous bâtiments neufs"],
          ],
        },
      },
      {
        heading: "Exceptions prévues : l'obligation n'est pas aveugle",
        paragraphs: [
          "La directive européenne précise que l'installation d'équipements solaires ne s'impose que lorsqu'elle est techniquement adaptée et économiquement ou fonctionnellement réalisable. En pratique, quatre cas justifient un examen approfondi :",
        ],
        bullets: [
          "Stabilité structurelle insuffisante de la toiture existante face à un système lesté ou surimposé (alternative possible : modules légers ou ombrières de parking).",
          "Ombrage permanent sévère dégradant la rentabilité économique sur la durée de vie de la centrale.",
          "Contraintes patrimoniales, architecturales ou urbanistiques (bâtiment classé, zone protégée au CoDT).",
          "Limitations de capacité du réseau de distribution local (ORES, RESA, AIEG, AIESH, REW) nécessitant un pilotage EMS ou un bridage de l'injection.",
        ],
      },
      {
        heading: "Transformer une contrainte PEB en actif rentable (3 montages)",
        paragraphs: [
          "Pour une PME ou un site industriel en Wallonie, attendre la dernière échéance réduit les marges de manœuvre sur les délais GRD et la réservation préalable des Certificats Verts (> 10 kW auprès du SPW Énergie, méthode CPMA depuis le 1er juin 2024). Trois montages permettent d'exécuter le projet selon votre stratégie de bilan :",
        ],
        bullets: [
          "Achat propre (avec ou sans prêt subordonné Easy'Green de Wallonie Entreprendre) : maximise la VAN grâce aux économies sur facture, à la DPI thématique à 40 % et aux Certificats Verts éligibles.",
          "Corporate PPA On-Site (10 à 25 ans) : 0 € CAPEX, tarif du kWh figé derrière le compteur inférieur au marché pour stabiliser le budget énergie.",
          "Tiers-investissement (0 € CAPEX) : financement, pose et maintenance portés par l'investisseur tiers, avec économies immédiates et transfert possible au terme du contrat.",
        ],
      },
    ],
    faq: [
      {
        question: "Tous les entrepôts et bureaux existants en Wallonie doivent-ils installer des panneaux solaires dès le 1er janvier 2027 ?",
        answer:
          "Non. Dans la Directive (UE) 2024/1275, l'échéance de fin 2026 vise les nouveaux bâtiments publics et non résidentiels > 250 m². Pour les bâtiments non résidentiels existants > 500 m², l'échéance européenne du 31 décembre 2027 concerne les cas de rénovation importante ou de travaux soumis à permis affectant la toiture ou les systèmes techniques, sous réserve de transposition régionale exacte et de faisabilité technique/économique.",
      },
      {
        question: "Comment financer la mise en conformité solaire 2027 sans peser sur la trésorerie ?",
        answer:
          "Trois leviers existent en Wallonie : le prêt subordonné Easy'Green (sans prise de garantie réelle), le Corporate PPA On-Site (0 € CAPEX) et le tiers-investissement (0 € CAPEX). En achat propre, la DPI thématique à 40 % renforce fortement le rendement net après impôt.",
      },
      {
        question: "Que faire si la toiture ne supporte pas le poids des panneaux ?",
        answer:
          "Deux pistes techniques sont étudiées avant toute dérogation : les modules photovoltaïques ultra-légers collés et l'installation d'ombrières photovoltaïques sur le parking (particulièrement pertinentes avec l'ajout de bornes de recharge IRVE).",
      },
      {
        question: "Les Certificats Verts wallons suivent-ils toujours les coefficients kECO en 2027 ?",
        answer:
          "Pour les nouvelles demandes de réservation introduites depuis le 1er juin 2024 (> 10 kW), la Wallonie applique la méthode CPMA (Coût de Production Moyen Actualisé), qui remplace le calcul kECO pour les nouveaux dossiers. Le dossier de réservation doit toujours être déposé auprès du SPW Énergie avant la réalisation.",
      },
    ],
    primaryCta: {
      label: "Lancer une étude solaire entreprise",
      href: "/etude-solaire-entreprise",
      description: "Évaluez votre toiture ou parking (> 500 m²) et comparez des offres B2B qualifiées en Wallonie.",
    },
    secondaryCta: {
      label: "Simuler la DPI 40 % sur mon projet",
      href: "/partenaires/outils/calculateur-dpi-b2b",
      description: "Calcul gratuit du bouclier fiscal ISoc et de la Note Financière CFO.",
    },
    relatedSlugs: [
      "dpi-40-panneaux-solaires-b2b",
      "certificats-verts-wallonie-bruxelles",
      "prix-panneaux-solaires-belgique-2026",
    ],
  },
]

export function getAllSeoGuides(): SeoGuide[] {
  return SEO_GUIDES
}

export function getSeoGuideBySlug(slug: string): SeoGuide | null {
  return SEO_GUIDES.find((g) => g.slug === slug) ?? null
}

export function getRelatedSeoGuides(slugs: string[]): SeoGuide[] {
  return slugs
    .map((slug) => getSeoGuideBySlug(slug))
    .filter((g): g is SeoGuide => g !== null)
}
