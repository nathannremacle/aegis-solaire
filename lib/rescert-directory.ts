import rescertInstallersRaw from "@/lib/data/rescert-wallonie-installateurs.json"
import { estimateDistanceBetweenPostcodesKm } from "@/lib/belgium-postcodes-geo"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import type { FaqItem } from "@/components/StructuredData"

export interface RescertDirectoryEntry {
  id: string
  slug: string
  companyName: string
  certifiedPerson: string
  email: string
  phone: string
  postalCode: string
  city: string
  provinceKey: string
  provinceLabel: string
  category: string
  certified: boolean
}

export interface ProvinceSeoMeta {
  key: string
  label: string
  shortLabel: string
  region: "Wallonie" | "Région de Bruxelles-Capitale"
  regulator: "CWaPE" | "BRUGEL"
  grds: string[]
  grdSummary: string
  referenceYieldKwh: number
  title: string
  description: string
  localContext: string
  mainCities: string[]
  faq: FaqItem[]
}

export const PROVINCE_SEO_META: Record<string, ProvinceSeoMeta> = {
  liege: {
    key: "liege",
    label: "Province de Liège",
    shortLabel: "Liège",
    region: "Wallonie",
    regulator: "CWaPE",
    grds: ["RESA", "ORES"],
    grdSummary: "RESA (majoritaire sur le territoire liégeois) et ORES sur certaines communes.",
    referenceYieldKwh: 930,
    title: "Installateurs Photovoltaïques Certifiés RESCert en Province de Liège",
    description:
      "Liste officielle des installateurs solaires agréés RESCert en province de Liège (Liège, Verviers, Huy, Waremme, Eupen, Spa). GRD RESA/ORES, repères prix 2026 et devis comparatifs.",
    localContext:
      "En province de Liège, la majorité des raccordements photovoltaïques relèvent de RESA (et d'ORES dans plusieurs communes). Pour les installations de plus de 10 kW, le régime des Certificats Verts est supervisé par la CWaPE avec réservation préalable auprès du SPW Énergie.",
    mainCities: ["Liège", "Verviers", "Huy", "Waremme", "Seraing", "Eupen"],
    faq: [
      {
        question: "Quel est le gestionnaire de réseau (GRD) en province de Liège pour mes panneaux solaires ?",
        answer:
          "La grande majorité des communes liégeoises dépend de RESA pour le raccordement électrique et la réception du compteur communicant. Certaines communes sont desservies par ORES : vérifiez votre code EAN ou votre facture pour confirmer le GRD exact avant la déclaration d'installation.",
      },
      {
        question: "Quel est le prix moyen constaté pour des panneaux solaires en province de Liège en 2026 ?",
        answer:
          "Pour une installation résidentielle avec matériel Tier-1, les repères belges 2026 se situent entre 1 150 et 1 350 € HTVA/kWc (hors batterie LFP). Mettre en comparaison jusqu'à 3 installateurs certifiés RESCERT sur un même cahier des charges permet d'éviter les écarts de prix excessifs.",
      },
      {
        question: "Comment fonctionnent les Certificats Verts pour une entreprise à Liège (> 10 kW) ?",
        answer:
          "En Wallonie, les centrales photovoltaïques supérieures à 10 kW relèvent des Certificats Verts supervisés par la CWaPE, avec réservation d'enveloppe auprès du SPW Énergie avant commande. Le rendement dépend du profil d'autoconsommation, de la puissance de raccordement et du filet de rachat Elia.",
      },
    ],
  },
  hainaut: {
    key: "hainaut",
    label: "Province de Hainaut",
    shortLabel: "Hainaut",
    region: "Wallonie",
    regulator: "CWaPE",
    grds: ["ORES", "AIESH", "AIEG"],
    grdSummary: "ORES (majoritaire), AIESH dans le sud du Hainaut (Chimay, Beaumont, etc.) et AIEG à Rumes.",
    referenceYieldKwh: 930,
    title: "Installateurs Photovoltaïques Certifiés RESCert en Province de Hainaut",
    description:
      "Liste officielle des installateurs solaires agréés RESCert en province de Hainaut (Charleroi, Mons, Tournai, La Louvière, Mouscron). GRD ORES/AIESH/AIEG et devis vérifiés.",
    localContext:
      "En Hainaut, le raccordement dépend principalement d'ORES, ainsi que de l'AIESH dans le sud de la province (Chimay, Beaumont, Froidchapelle, Momignies, Sivry-Rance) et de l'AIEG sur Rumes. Le parc de toitures industrielles et résidentielles en fait l'un des bassins les plus actifs de Wallonie.",
    mainCities: ["Charleroi", "Mons", "Tournai", "La Louvière", "Mouscron", "Binche"],
    faq: [
      {
        question: "Quel GRD gère le raccordement solaire dans le Hainaut ?",
        answer:
          "ORES couvre la majorité des communes du Hainaut (Charleroi, Mons, Tournai, La Louvière, Mouscron). Dans le sud de la province, l'AIESH gère plusieurs communes dont Chimay et Beaumont, et l'AIEG intervient sur Rumes.",
      },
      {
        question: "Comment choisir un installateur photovoltaïque fiable à Charleroi, Mons ou Tournai ?",
        answer:
          "Vérifiez la certification RESCert Photovoltaïque active, la conformité RGIE et Synergrid C10/11 de l'onduleur, un échéancier d'acompte raisonnable et des composants Tier-1. Vous pouvez aussi faire relire gratuitement un devis déjà reçu sur aegissolaire.com/verifier-mon-devis.",
      },
      {
        question: "Les entreprises du Hainaut peuvent-elles combiner DPI 40 % et Certificats Verts ?",
        answer:
          "En achat propre, une installation B2B en Hainaut peut activer la Déduction pour Investissement (DPI) à 40 % et, au-delà de 10 kW, solliciter les Certificats Verts (CWaPE / SPW Énergie) sous réserve d'un dossier technique conforme et d'une réservation préalable.",
      },
    ],
  },
  namur: {
    key: "namur",
    label: "Province de Namur",
    shortLabel: "Namur",
    region: "Wallonie",
    regulator: "CWaPE",
    grds: ["ORES", "AIEG", "AIESH"],
    grdSummary: "ORES (majoritaire), AIEG (Andenne, Gesves, Ohey, Viroinval) et AIESH (Couvin).",
    referenceYieldKwh: 930,
    title: "Installateurs Photovoltaïques Certifiés RESCert en Province de Namur",
    description:
      "Liste officielle des installateurs solaires agréés RESCert en province de Namur (Namur, Gembloux, Dinant, Ciney, Andenne, Philippeville). GRD ORES/AIEG/AIESH et devis comparatifs.",
    localContext:
      "La province de Namur est majoritairement desservie par ORES, avec des poches historiques gérées par l'AIEG (Andenne, Gesves, Ohey, Viroinval) et l'AIESH (Couvin). Son mix d'habitations 4 façades, exploitations et PME favorise fortement l'autoconsommation directe.",
    mainCities: ["Namur", "Gembloux", "Dinant", "Ciney", "Andenne", "Sambreville"],
    faq: [
      {
        question: "Qui est le gestionnaire de réseau (GRD) en province de Namur ?",
        answer:
          "ORES couvre la majorité de la province de Namur (Namur, Gembloux, Dinant, Ciney, Sambreville). L'AIEG gère Andenne, Gesves, Ohey et Viroinval, tandis que l'AIESH opère notamment sur Couvin.",
      },
      {
        question: "Une batterie domestique LFP est-elle rentable à Namur ?",
        answer:
          "Sur les habitations avec une consommation vespérale importante ou un véhicule électrique, une batterie LFP (350 – 550 € HTVA/kWh constatés en 2026) augmente le taux d'autoconsommation et réduit l'exposition aux coûts de prélèvement réseau. Son dimensionnement dépend du profil horaire réel.",
      },
      {
        question: "Quels contrôles sont indispensables avant de signer un devis à Namur ?",
        answer:
          "Contrôlez l'agrément RESCert, le prix au kWc (repère 1 150 – 1 350 € HTVA/kWc en 2026 hors batterie), les garanties produit/production, la conformité RGIE / Synergrid C10/11 et les conditions d'acompte.",
      },
    ],
  },
  brabant_wallon: {
    key: "brabant_wallon",
    label: "Province du Brabant wallon",
    shortLabel: "Brabant wallon",
    region: "Wallonie",
    regulator: "CWaPE",
    grds: ["ORES", "REW"],
    grdSummary: "ORES sur la quasi-totalité du Brabant wallon et REW (Réseau Électricité Wavre) sur Wavre.",
    referenceYieldKwh: 930,
    title: "Installateurs de panneaux photovoltaïques agréés RESCert en Brabant wallon",
    description:
      "Liste des installateurs de panneaux photovoltaïques agréés RESCert en Brabant wallon (Wavre, Ottignies-Louvain-la-Neuve, Nivelles, Waterloo, Braine-l'Alleud). GRD ORES/REW et devis vérifiés.",
    localContext:
      "Le Brabant wallon est couvert par ORES et, spécifiquement sur la ville de Wavre, par REW (Réseau Électricité Wavre). La forte concentration de parcs tertiaires et de toitures résidentielles orientées plein sud rend le pilotage de l'autoconsommation (batterie LFP et bornes IRVE) particulièrement pertinent.",
    mainCities: ["Wavre", "Nivelles", "Ottignies-LLN", "Waterloo", "Braine-l'Alleud", "Jodoigne"],
    faq: [
      {
        question: "Quelle particularité de GRD existe à Wavre en Brabant wallon ?",
        answer:
          "La majorité du Brabant wallon est raccordée par ORES (Nivelles, Waterloo, Braine-l'Alleud, Ottignies-LLN, Jodoigne), mais la ville de Wavre possède son propre GRD électrique : REW (Réseau Électricité Wavre).",
      },
      {
        question: "Combien coûte une installation solaire résidentielle en Brabant wallon en 2026 ?",
        answer:
          "Le repère belge 2026 constaté pour du matériel Tier-1 est de 1 150 à 1 350 € HTVA/kWc (hors batterie). Sur un même cahier des charges, les écarts entre devis atteignent régulièrement jusqu'à 1 850 € à puissance égale.",
      },
      {
        question: "Comment valoriser un parking d'entreprise en Brabant wallon ?",
        answer:
          "Les ombrières photovoltaïques couplées à des bornes de recharge IRVE répondent aux objectifs du Plan PACE 2030 et à la trajectoire PEB 2026-2030. Elles se financent en achat propre (DPI 40 % et prêt Easy'Green), Corporate PPA ou tiers-investissement.",
      },
    ],
  },
  bruxelles: {
    key: "bruxelles",
    label: "Région de Bruxelles-Capitale",
    shortLabel: "Bruxelles",
    region: "Région de Bruxelles-Capitale",
    regulator: "BRUGEL",
    grds: ["Sibelga"],
    grdSummary: "Sibelga est l'unique gestionnaire de réseau de distribution en Région de Bruxelles-Capitale.",
    referenceYieldKwh: 930,
    title: "Installateurs Photovoltaïques Certifiés RESCert à Bruxelles-Capitale",
    description:
      "Liste officielle des installateurs solaires agréés RESCert à Bruxelles-Capitale (Bruxelles, Uccle, Ixelles, Woluwe, Anderlecht, Schaerbeek). GRD Sibelga, Certificats Verts BRUGEL et devis vérifiés.",
    localContext:
      "À Bruxelles-Capitale, le raccordement est opéré exclusivement par Sibelga et le mécanisme de soutien par Certificats Verts est supervisé par BRUGEL (distinct du régime wallon CWaPE). Les toitures plates urbaines exigent une attention particulière sur le lestage, l'étanchéité et les règles urbanistiques communales.",
    mainCities: ["Bruxelles", "Uccle", "Ixelles", "Woluwe-Saint-Lambert", "Anderlecht", "Schaerbeek"],
    faq: [
      {
        question: "Quel est le régulateur des Certificats Verts à Bruxelles ?",
        answer:
          "En Région de Bruxelles-Capitale, les Certificats Verts photovoltaïques sont supervisés par BRUGEL (et non par la CWaPE, qui est le régulateur wallon). Le gestionnaire de réseau de distribution unique est Sibelga.",
      },
      {
        question: "Quelles précautions prendre pour une toiture plate à Bruxelles ?",
        answer:
          "Vérifiez la capacité portante de la toiture, l'absence de percement de la membrane d'étanchéité (préférer un lestage calculé au vent), les ombrages urbains voisins et le respect des prescriptions urbanistiques de votre commune.",
      },
      {
        question: "Comment comparer objectivement deux devis solaires bruxellois ?",
        answer:
          "Comparez le prix HTVA par kWc (repère belge 2026 : 1 150 – 1 350 € HTVA/kWc), la puissance garantie des panneaux Tier-1, la conformité Synergrid C10/11 de l'onduleur, le contrôle RGIE inclus et l'échéancier de paiement.",
      },
    ],
  },
  luxembourg: {
    key: "luxembourg",
    label: "Province de Luxembourg",
    shortLabel: "Luxembourg",
    region: "Wallonie",
    regulator: "CWaPE",
    grds: ["ORES"],
    grdSummary: "ORES assure la distribution d'électricité dans la province de Luxembourg.",
    referenceYieldKwh: 930,
    title: "Installateurs Photovoltaïques Certifiés RESCert en Province de Luxembourg",
    description:
      "Liste officielle des installateurs solaires agréés RESCert en province de Luxembourg (Arlon, Bastogne, Marche-en-Famenne, Libramont, Virton). GRD ORES, repères prix 2026 et devis comparatifs.",
    localContext:
      "La province de Luxembourg est desservie par ORES. Ses grandes surfaces de toitures résidentielles, agricoles et artisanales offrent un fort potentiel de production solaire, avec un dimensionnement attentif aux capacités d'injection locales du réseau.",
    mainCities: ["Arlon", "Bastogne", "Marche-en-Famenne", "Libramont", "Virton", "Durbuy"],
    faq: [
      {
        question: "Quel gestionnaire de réseau (GRD) intervient en province de Luxembourg ?",
        answer:
          "La province de Luxembourg est couverte par ORES pour le réseau de distribution électrique. En cas de grande installation (agricole ou PME), l'étude de capacité de raccordement ORES est une étape clé avant commande.",
      },
      {
        question: "Le gisement solaire en province de Luxembourg est-il suffisant pour rentabiliser des panneaux ?",
        answer:
          "Oui : sur une référence wallonne prudente autour de 930 kWh/kWc/an (variable selon l'orientation et l'inclinaison locales), une installation bien dimensionnée reste largement rentable, particulièrement lorsque l'autoconsommation est optimisée.",
      },
      {
        question: "Les bâtiments agricoles et PME du Luxembourg ont-ils droit aux Certificats Verts ?",
        answer:
          "Au-delà de 10 kW, les installations en province de Luxembourg relèvent du régime wallon des Certificats Verts (CWaPE) avec réservation d'enveloppe auprès du SPW Énergie et cumul possible avec la DPI 40 % en achat propre.",
      },
    ],
  },
}

export function slugifyRescertText(value: string): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

let cachedDirectory: RescertDirectoryEntry[] | null = null
let cachedBySlug: Map<string, RescertDirectoryEntry> | null = null
let cachedById: Map<string, RescertDirectoryEntry> | null = null

function buildDirectoryCache(): RescertDirectoryEntry[] {
  if (cachedDirectory) return cachedDirectory

  const rawList = Array.isArray(rescertInstallersRaw) ? rescertInstallersRaw : []
  const usedSlugs = new Set<string>()
  const result: RescertDirectoryEntry[] = []

  for (const item of rawList as Array<Record<string, unknown>>) {
    const id = String(item.id || "").trim()
    const companyName = String(item.companyName || "Installateur RESCert").trim()
    const city = String(item.city || "Wallonie").trim()
    const postalCode = String(item.postalCode || "").trim()
    const provinceKey = String(item.provinceKey || "liege").trim()
    const provinceLabel = String(item.provinceLabel || "Wallonie").trim()

    const companyPart = slugifyRescertText(companyName) || "installateur"
    const cityPart = slugifyRescertText(city)
    const cpPart = slugifyRescertText(postalCode)
    const baseSlug = [companyPart, cityPart, cpPart].filter(Boolean).join("-")

    let slug = baseSlug
    if (!slug || usedSlugs.has(slug)) {
      const idSuffix = slugifyRescertText(id.replace(/^rescert-/i, "")) || String(result.length + 1)
      slug = `${baseSlug || "installateur"}-${idSuffix}`
    }
    if (usedSlugs.has(slug)) {
      slug = `${slug}-${result.length + 1}`
    }
    usedSlugs.add(slug)

    result.push({
      id,
      slug,
      companyName,
      certifiedPerson: String(item.certifiedPerson || companyName).trim(),
      email: String(item.email || "").trim().toLowerCase(),
      phone: String(item.phone || "").trim(),
      postalCode,
      city,
      provinceKey,
      provinceLabel,
      category: String(item.category || "Systèmes solaires photovoltaïques").trim(),
      certified: item.certified !== false,
    })
  }

  cachedDirectory = result
  cachedBySlug = new Map(result.map((r) => [r.slug, r]))
  cachedById = new Map(result.map((r) => [r.id, r]))
  return result
}

export function getAllRescertInstallers(): RescertDirectoryEntry[] {
  return buildDirectoryCache()
}

export function getRescertInstallerBySlug(slug: string): RescertDirectoryEntry | null {
  buildDirectoryCache()
  return cachedBySlug?.get(String(slug || "").trim().toLowerCase()) ?? null
}

export function getRescertInstallerById(id: string): RescertDirectoryEntry | null {
  buildDirectoryCache()
  return cachedById?.get(String(id || "").trim()) ?? null
}

export function getRescertInstallersByProvince(provinceKey: string): RescertDirectoryEntry[] {
  const key = String(provinceKey || "").trim().toLowerCase()
  return buildDirectoryCache().filter((entry) => entry.provinceKey === key)
}

export function getProvinceMeta(provinceKey: string): ProvinceSeoMeta | null {
  return PROVINCE_SEO_META[String(provinceKey || "").trim().toLowerCase()] ?? null
}

export function getProvinceCityCounts(
  provinceKey: string,
  limit = 12
): Array<{ city: string; count: number }> {
  const counts = new Map<string, number>()
  for (const entry of getRescertInstallersByProvince(provinceKey)) {
    const cleanCity = entry.city.trim()
    if (!cleanCity) continue
    counts.set(cleanCity, (counts.get(cleanCity) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([city, count]) => ({ city, count }))
    .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, "fr"))
    .slice(0, limit)
}

export function getNearbyRescertInstallersWithDistance(
  installer: RescertDirectoryEntry,
  limit = 6
): Array<{ installer: RescertDirectoryEntry; distanceKm: number | null }> {
  const candidates = buildDirectoryCache().filter((entry) => entry.id !== installer.id)
  const scored = candidates.map((entry) => {
    const sameProvince = entry.provinceKey === installer.provinceKey
    const rawDist = estimateDistanceBetweenPostcodesKm(installer.postalCode, entry.postalCode)
    const fallbackDist = Math.abs(
      (Number.parseInt(entry.postalCode, 10) || 0) - (Number.parseInt(installer.postalCode, 10) || 0)
    )
    return {
      installer: entry,
      distanceKm: rawDist,
      sameProvince,
      sortKey: rawDist !== null ? rawDist : 10000 + fallbackDist,
    }
  })

  scored.sort((a, b) => {
    if (a.sortKey !== b.sortKey) return a.sortKey - b.sortKey
    if (a.sameProvince !== b.sameProvince) return a.sameProvince ? -1 : 1
    return a.installer.companyName.localeCompare(b.installer.companyName, "fr")
  })

  return scored.slice(0, limit).map(({ installer: peer, distanceKm }) => ({
    installer: peer,
    distanceKm,
  }))
}

export function getNearbyRescertInstallers(
  installer: RescertDirectoryEntry,
  limit = 6
): RescertDirectoryEntry[] {
  return getNearbyRescertInstallersWithDistance(installer, limit).map((item) => item.installer)
}

export interface PartnerVerificationStatus {
  isVerifiedPartner: boolean
  partnerId: string | null
  segment: string | null
}

/**
 * Vérifie côté serveur si l'installateur RESCERT dispose d'un compte partenaire actif
 * sur Aegis Solaire (sans jamais exposer d'e-mail privé côté client).
 */
export async function getPartnerVerificationStatusForInstaller(
  installer: Pick<RescertDirectoryEntry, "email" | "companyName">
): Promise<PartnerVerificationStatus> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { isVerifiedPartner: false, partnerId: null, segment: null }
  }

  try {
    const supabase = createServiceRoleClient()
    if (installer.email) {
      const { data } = await supabase
        .from("partners")
        .select("id, segment, is_test")
        .eq("email", installer.email.toLowerCase().trim())
        .maybeSingle()

      if (data && !data.is_test) {
        return {
          isVerifiedPartner: true,
          partnerId: data.id,
          segment: data.segment || null,
        }
      }
    }

    const cleanName = installer.companyName.trim()
    if (cleanName.length >= 3) {
      const { data } = await supabase
        .from("partners")
        .select("id, segment, is_test")
        .ilike("company_name", cleanName)
        .limit(1)
        .maybeSingle()

      if (data && !data.is_test) {
        return {
          isVerifiedPartner: true,
          partnerId: data.id,
          segment: data.segment || null,
        }
      }
    }
  } catch {
    // Tolérant lors du build statique ou si Supabase indisponible
  }

  return { isVerifiedPartner: false, partnerId: null, segment: null }
}
