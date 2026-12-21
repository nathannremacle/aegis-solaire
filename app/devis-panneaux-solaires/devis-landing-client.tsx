"use client"

import { useState, useRef, useEffect } from "react"
import Link from "next/link"
import Image from "next/image"
import { motion, AnimatePresence } from "framer-motion"
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Loader2,
  Lock,
  MapPin,
  HelpCircle,
  X,
  Share2,
  Info,
  Users,
  ShieldCheck,
  TrendingDown,
  AlertTriangle,
  Home,
  Building,
  Building2,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
} from "lucide-react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  detectCityPostalContradiction,
  getEmailError,
  getPersonNameError,
  formatAndValidateBelgianPhone,
  getSupportedB2CProvinceKeyFromPostalCode,
  hasBelgianHouseNumber,
} from "@/lib/leads-validation"
import {
  BelgianLocalityField,
  BelgianStreetNumberFields,
} from "@/components/address/belgian-address-fields"
import {
  PhoneOtpVerificationCard,
  useLeadPhoneOtp,
} from "@/components/leads/phone-otp-verification-card"
import { getProvinceDisplayLabel } from "@/lib/belgium-regions"
import { getStoredMediaPartnerRef } from "@/components/media-partner-ref-tracker"
import {
  trackLeadConversion,
  trackInitiateCheckout,
  trackSimulatorStart,
  trackOwnerQualified,
  trackContactInitiated,
} from "@/components/analytics/ad-tracking"
import { calculateB2CSolarROI } from "@/lib/solar-assumptions"
import {
  getBatteryOptionLabel,
  getConsumptionLabel,
  getOwnershipLabel,
  getPropertyTypeLabel,
  getRoofMaterialLabel,
  getRoofSurfaceLabel,
} from "@/lib/lead-display-helpers"
import { CompetitionInterstitial } from "@/components/funnel/competition-interstitial"
import { NetworkPartnersModal } from "@/components/funnel/network-partners-modal"

// ── Options du formulaire B2C (Wallonie) ──
// Étape 1 formulée en facture mensuelle (donnée connue de tous) au lieu des kWh annuels
// (inconnus de la majorité des visiteurs Meta). Les `id`, `billValue` et `kwhValue`
// restent strictement identiques : aucune incidence sur le calcul ROI ni sur les leads stockés.
const CONSUMPTION_OPTIONS = [
  { id: "lt_3000", label: "Moins de 85 € / mois", sublabel: "1–2 pers.", kwhHint: "< 3 000 kWh", billValue: 820, kwhValue: 2400 },
  { id: "3000_4000", label: "85 – 115 € / mois", sublabel: "2–3 pers.", kwhHint: "3 000–4 000 kWh", billValue: 1150, kwhValue: 3500 },
  { id: "4000_5000", label: "115 – 145 € / mois", sublabel: "3–4 pers.", kwhHint: "4 000–5 000 kWh", billValue: 1480, kwhValue: 4500 },
  { id: "5000_6000", label: "145 – 175 € / mois", sublabel: "4–5 pers.", kwhHint: "5 000–6 000 kWh", billValue: 1820, kwhValue: 5500 },
  { id: "gt_6000", label: "Plus de 175 € / mois", sublabel: "PAC, VE", kwhHint: "> 6 000 kWh", billValue: 2300, kwhValue: 7000 },
]

// Continuité du message annonce → landing (message match) selon l'utm_content Meta
const AD_HOOK_LINES: Record<string, string> = {
  V2_AD1_ECART_1850_GPT:
    "Jusqu'à 1 850 € d'écart à matériel équivalent : mettez 3 installateurs RESCERT en concurrence en 45 s.",
  V2_AD2_RENTABILITE_2026_GPT:
    "Estimez votre économie annuelle 2026 en 45 s et mettez jusqu'à 3 installateurs RESCERT en concurrence — 100 % gratuit, sans engagement.",
  V2_AD3_ANTI_DEMARCHAGE_GPT:
    "Sans démarchage : vous êtes contacté par écrit d'abord, et restez libre de tout refuser.",
  V25_ALLIE_CONCURRENCE_4X5:
    "Aegis Solaire est de votre côté : jusqu'à 3 installateurs RESCERT mis en concurrence sur votre toiture pour -18 % en moyenne, sans compromis qualité.",
  V25_FACTURE_2026_4X5:
    "Payez le juste prix pour vos panneaux solaires : 3 artisans RESCERT comparés sur un cahier des charges Tier-1 strict, gratuitement en 45 s.",
  V3_AD1_RENTABILITE_AUTOCONSO_4X5:
    "Estimez votre économie 2026 en 45 s : nous mettons jusqu'à 3 installateurs certifiés RESCERT en concurrence pour vous obtenir le meilleur prix, sans compromis sur la qualité.",
  V3_AD2_CONCURRENCE_1850_MAISON_4X5:
    "Même toiture, jusqu'à 1 850 € d'écart : Aegis Solaire organise la mise en concurrence entre jusqu'à 3 installateurs RESCERT locaux — 100 % gratuit, 1er contact écrit respecté.",
  V4_AD1_DEVIS_5300_4X5:
    "12 panneaux Tier-1 dès ~5 300 € TTC (TVA 6 % & RGIE inclus) : nous mettons jusqu'à 3 installateurs RESCERT en concurrence pour vous — gratuit, zéro compromis qualité.",
  V4_AD2_BATTERIE_7600_4X5:
    "Panneaux + batterie 10 kWh dès ~7 600 € TTC (jusqu'à 1 850 € d'écart) : 3 installateurs RESCERT mis en concurrence sur cahier des charges Tier-1, 100 % gratuit.",
  V5_AD1_PRINTEMPS2027_3DEVIS_4X5:
    "Pose printemps 2027 en Wallonie : comparez jusqu'à 3 devis RESCERT dès décembre pour obtenir jusqu'à -1 850 € à matériel Tier-1 identique — 100 % gratuit, 0 démarchage.",
  V5_AD2_CONCURRENCE_3OFFRES_4X5:
    "3 offres RESCERT comparées sur la même toiture : jusqu'à 1 850 € d'écart sans aucun compromis sur la qualité — 100 % gratuit, 1er contact écrit respecté.",
  V7_AD1_ECART_REEL_5KWC_4X5:
    "12 panneaux Tier-1 (5 kWc) dès ~5 340 € TTC (pose, RGIE & TVA 6 % inclus) : nous mettons jusqu'à 3 installateurs RESCERT en concurrence pour vous obtenir jusqu'à -1 450 € sans compromis qualité.",
  V7_AD2_BRUXELLES_BRUGEL_4X5:
    "Bruxelles 2026 (1000–1299) : l'agrément RESCERT est obligatoire pour toucher vos ~6 800 € de Certificats Verts Brugel. Comparez gratuitement jusqu'à 3 installateurs RESCERT bruxellois vérifiés.",
  V7_AD3_BOUCLIER_ACOMPTE_4X5:
    "Ne signez jamais un acompte sans comparer 3 offres RESCERT : Aegis Solaire défend votre budget et contrôle gratuitement votre devis avant signature — 1er contact écrit, arrêt en 1 clic.",
  V7_AD5_BATTERIE_10KWH_4X5:
    "Panneaux (5,3 kWc) + batterie 10 kWh dès ~7 600 € TTC (jusqu'à 1 850 € d'écart) : 3 installateurs RESCERT mis en concurrence sur matériel Tier-1 — 100 % gratuit, 1er contact écrit.",
  V8_AD1_DEVIS_CLOSEUP_5340_4X5:
    "Mêmes 12 panneaux Tier-1 (5 kWc, TVA 6 % & RGIE inclus) : dès ~5 340 € TTC au lieu de 6 790 € en mettant jusqu'à 3 installateurs RESCERT en concurrence (-1 450 € sans compromis qualité).",
  V8_AD2_NOTE_IPHONE_5340_4X5:
    "Ne signez jamais un acompte avant d'avoir comparé 3 offres RESCERT : Aegis Solaire défend votre budget (-18 % en moyenne) et contrôle gratuitement votre devis — 0 centre d'appels, 1er contact écrit.",
  V8_AD3_FACTURE_BATTERIE_4X5:
    "Facture d'électricité lourde ? Pack 12 panneaux Tier-1 (5,3 kWc) + batterie 10 kWh dès ~7 600 € TTC au lieu de 9 450 € (-1 850 €) via 3 installateurs RESCERT comparés — 100 % gratuit.",
  V8_AD4_CAROUSEL_BXL_BRUGEL_1X1:
    "Bruxelles (1000–1299) : l'agrément RESCERT est obligatoire depuis janv. 2026 pour conserver vos ~6 800 € de Certificats Verts Brugel. Comparez 3 installateurs RESCERT bruxellois vérifiés.",
  V8_1_AD1_CLOSEUP_ACTION_4X5:
    "Devis à 6 790 € pour 5 kWc ? Vérifiez en 45 s votre juste prix RESCERT (dès ~5 340 € TTC, -1 450 € en moyenne) via jusqu'à 3 installateurs mis en concurrence — 0 compromis qualité.",
  V8_1_AD2_STABILO_ACTION_4X5:
    "Même toit, mêmes 12 panneaux : 5 340 € vs 6 790 €. Simulez votre juste prix en 45 s : jusqu'à 3 installateurs RESCERT mis en concurrence sur cahier Tier-1 — gratuit, 0 centre d'appels.",
  V10_UGC_POV_DEVIS_5340_4X5:
    "Mêmes 12 panneaux Tier-1 (5 kWc, TVA 6 % & RGIE inclus) : 5 340 € comparé vs 6 790 € isolé (-1 450 €). Indiquez votre facture mensuelle (45 s) — gratuit, 0 centre d'appels, 1er contact écrit.",
  V10_UGC_FACTURE_BATTERIE_7600_4X5:
    "Solaire 5,3 kWc + batterie 10 kWh dès ~7 600 € TTC vs 9 450 € (-1 850 €) via jusqu'à 3 installateurs RESCERT comparés sur cahier Tier-1 — gratuit, 1er contact écrit.",
  V10_UGC_PIEGE_GRATUIT_4X5:
    "100 % gratuit, zéro commission cachée : les installateurs RESCERT rémunèrent la mise en concurrence (-18 % en moyenne, zéro compromis qualité). Arrêt en 1 clic.",
  V10_UGC_BXL_BRUGEL_6800_4X5:
    "Bruxelles (1000–1299) : agrément RESCERT obligatoire depuis janv. 2026 pour conserver vos ~6 800 € de Certificats Verts BRUGEL. Comparez 3 pros bruxellois vérifiés.",
  ASTUCE_PROPRIETAIRE:
    "L'astuce entre propriétaires : en mettant jusqu'à 3 installateurs RESCERT en concurrence sur un cahier des charges Tier-1 identique, ils réduisent leur marge dès le 1er devis (-18 % en moyenne, jusqu'à 1 850 € d'écart).",
}

const AD_HOOK_SHORT_BY_CONTENT: Record<string, string> = {
  V2_AD1_ECART_1850_GPT:
    "Jusqu'à 1 850 € d'écart : 3 devis RESCERT comparés, 0 démarchage.",
  V3_AD2_CONCURRENCE_1850_MAISON_4X5:
    "Jusqu'à 1 850 € d'écart : 3 devis RESCERT comparés, 0 démarchage.",
  V8_AD1_DEVIS_CLOSEUP_5340_4X5:
    "3 offres RESCERT comparées (-1 450 € en moy.), 0 démarchage.",
  V8_1_AD1_CLOSEUP_ACTION_4X5:
    "3 offres RESCERT comparées (-1 450 € en moy.), 0 démarchage.",
  V8_1_AD2_STABILO_ACTION_4X5:
    "3 offres RESCERT comparées (-1 450 € en moy.), 0 démarchage.",
  V8_AD2_NOTE_IPHONE_5340_4X5:
    "Audit gratuit + 3 devis RESCERT comparés (-18 %), 0 démarchage.",
  V8_AD3_FACTURE_BATTERIE_4X5:
    "3 offres RESCERT Tier-1 (-1 850 € en moy.), 0 démarchage.",
  V8_AD4_CAROUSEL_BXL_BRUGEL_1X1:
    "3 installateurs RESCERT bruxellois vérifiés · ~6 800 € CV Brugel.",
  V10_UGC_POV_DEVIS_5340_4X5:
    "3 devis RESCERT (-1 450 € en moy.), 0 compromis qualité, 0 démarchage.",
  V10_UGC_FACTURE_BATTERIE_7600_4X5:
    "Batterie 10 kWh · 3 offres RESCERT (-1 850 € en moy.), 0 démarchage.",
  V10_UGC_PIEGE_GRATUIT_4X5:
    "Gratuit, sans commission cachée · 3 pros RESCERT (-18 %), 0 démarchage.",
  V10_UGC_BXL_BRUGEL_6800_4X5:
    "3 pros RESCERT bruxellois vérifiés · ~6 800 € CV BRUGEL protégés.",
}

function readCookieValue(name: string): string | undefined {
  if (typeof document === "undefined") return undefined
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`))
  return match ? decodeURIComponent(match[1]) : undefined
}

function readMetaAttributionCookies(fbclid?: string): { fbp?: string; fbc?: string } {
  if (typeof window === "undefined") return {}
  let fbp = readCookieValue("_fbp")
  let fbc = readCookieValue("_fbc")
  try {
    if (fbp) sessionStorage.setItem("aegis_meta_fbp", fbp)
    else fbp = sessionStorage.getItem("aegis_meta_fbp") || undefined

    if (fbc) {
      sessionStorage.setItem("aegis_meta_fbc", fbc)
    } else {
      fbc = sessionStorage.getItem("aegis_meta_fbc") || undefined
      if (!fbc && fbclid) {
        const savedTs = sessionStorage.getItem("aegis_fbc_ts") || String(Date.now())
        sessionStorage.setItem("aegis_fbc_ts", savedTs)
        fbc = `fb.1.${savedTs}.${fbclid}`
        sessionStorage.setItem("aegis_meta_fbc", fbc)
      }
    }
  } catch { }
  return { fbp, fbc }
}

const AD_H1_BY_CONTENT: Record<string, { lead: React.ReactNode; accent: React.ReactNode }> = {
  V2_AD2_RENTABILITE_2026_GPT: {
    lead: (
      <>
        Solaire <span className="font-mono tabular-nums">2026</span> en Wallonie&nbsp;:
      </>
    ),
    accent: (
      <>
        calculez votre gain réel en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V3_AD1_RENTABILITE_AUTOCONSO_4X5: {
    lead: (
      <>
        Solaire <span className="font-mono tabular-nums">2026</span> en Wallonie&nbsp;:
      </>
    ),
    accent: (
      <>
        calculez votre gain réel en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V2_AD1_ECART_1850_GPT: {
    lead: (
      <>
        Jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> d&apos;écart sur la même toiture.
      </>
    ),
    accent: (
      <>
        Comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis RESCERT.
      </>
    ),
  },
  V3_AD2_CONCURRENCE_1850_MAISON_4X5: {
    lead: (
      <>
        Jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> d&apos;écart sur la même toiture.
      </>
    ),
    accent: (
      <>
        Comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis RESCERT.
      </>
    ),
  },
  V4_AD1_DEVIS_5300_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">12</span> panneaux dès <span className="font-mono tabular-nums">~5&nbsp;300&nbsp;€</span> TTC&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis RESCERT.
      </>
    ),
  },
  V4_AD2_BATTERIE_7600_4X5: {
    lead: (
      <>
        Panneaux + batterie <span className="font-mono tabular-nums">10&nbsp;kWh</span> dès <span className="font-mono tabular-nums">~7&nbsp;600&nbsp;€</span>&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> d&apos;écart comparés.
      </>
    ),
  },
  V5_AD1_PRINTEMPS2027_3DEVIS_4X5: {
    lead: (
      <>
        Pose printemps <span className="font-mono tabular-nums">2027</span> en Wallonie&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis RESCERT dès décembre.
      </>
    ),
  },
  V5_AD2_CONCURRENCE_3OFFRES_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">3</span> devis RESCERT sur la même toiture&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> d&apos;écart comparés.
      </>
    ),
  },
  V7_AD1_ECART_REEL_5KWC_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">12</span> panneaux (<span className="font-mono tabular-nums">5&nbsp;kWc</span>) dès <span className="font-mono tabular-nums">~5&nbsp;340&nbsp;€</span> TTC&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;450&nbsp;€</span> d&apos;écart entre <span className="font-mono tabular-nums">3</span> devis RESCERT.
      </>
    ),
  },
  V7_AD2_BRUXELLES_BRUGEL_4X5: {
    lead: (
      <>
        Bruxelles <span className="font-mono tabular-nums">2026</span> · <span className="font-mono tabular-nums">~6&nbsp;800&nbsp;€</span> de Certificats Verts&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> installateurs RESCERT vérifiés.
      </>
    ),
  },
  V7_AD3_BOUCLIER_ACOMPTE_4X5: {
    lead: (
      <>
        Avant de signer un acompte&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez <span className="font-mono tabular-nums">3</span> devis RESCERT + audit gratuit.
      </>
    ),
  },
  V7_AD5_BATTERIE_10KWH_4X5: {
    lead: (
      <>
        Panneaux + batterie <span className="font-mono tabular-nums">10&nbsp;kWh</span> dès <span className="font-mono tabular-nums">~7&nbsp;600&nbsp;€</span>&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> d&apos;écart comparés.
      </>
    ),
  },
  V8_AD1_DEVIS_CLOSEUP_5340_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">5&nbsp;340&nbsp;€</span> au lieu de <span className="font-mono tabular-nums">6&nbsp;790&nbsp;€</span> (<span className="font-mono tabular-nums">5&nbsp;kWc</span>)&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> offres RESCERT en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V8_AD2_NOTE_IPHONE_5340_4X5: {
    lead: (
      <>
        Avant de signer un acompte&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez <span className="font-mono tabular-nums">3</span> devis RESCERT (<span className="font-mono tabular-nums">-1&nbsp;450&nbsp;€</span> en moyenne).
      </>
    ),
  },
  V8_AD3_FACTURE_BATTERIE_4X5: {
    lead: (
      <>
        Solaire + batterie <span className="font-mono tabular-nums">10&nbsp;kWh</span> dès <span className="font-mono tabular-nums">~7&nbsp;600&nbsp;€</span>&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> économisés entre <span className="font-mono tabular-nums">3</span> offres RESCERT.
      </>
    ),
  },
  V8_AD4_CAROUSEL_BXL_BRUGEL_1X1: {
    lead: (
      <>
        Bruxelles (<span className="font-mono tabular-nums">1000–1299</span>) · <span className="font-mono tabular-nums">~6&nbsp;800&nbsp;€</span> de CV&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez <span className="font-mono tabular-nums">3</span> installateurs RESCERT vérifiés.
      </>
    ),
  },
  V8_1_AD1_CLOSEUP_ACTION_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">5&nbsp;340&nbsp;€</span> au lieu de <span className="font-mono tabular-nums">6&nbsp;790&nbsp;€</span> (<span className="font-mono tabular-nums">5&nbsp;kWc</span>)&nbsp;:
      </>
    ),
    accent: (
      <>
        vérifiez votre juste prix RESCERT en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V8_1_AD2_STABILO_ACTION_4X5: {
    lead: (
      <>
        Même toit, <span className="font-mono tabular-nums">-1&nbsp;450&nbsp;€</span> d&apos;écart (<span className="font-mono tabular-nums">5&nbsp;kWc</span>)&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> offres RESCERT en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V10_UGC_POV_DEVIS_5340_4X5: {
    lead: (
      <>
        <span className="font-mono tabular-nums">5&nbsp;340&nbsp;€</span> au lieu de <span className="font-mono tabular-nums">6&nbsp;790&nbsp;€</span> (<span className="font-mono tabular-nums">5&nbsp;kWc</span>)&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> offres RESCERT en <span className="font-mono tabular-nums">45&nbsp;s</span>.
      </>
    ),
  },
  V10_UGC_FACTURE_BATTERIE_7600_4X5: {
    lead: (
      <>
        Solaire + batterie <span className="font-mono tabular-nums">10&nbsp;kWh</span> dès <span className="font-mono tabular-nums">~7&nbsp;600&nbsp;€</span>&nbsp;:
      </>
    ),
    accent: (
      <>
        jusqu&apos;à <span className="font-mono tabular-nums">1&nbsp;850&nbsp;€</span> économisés (<span className="font-mono tabular-nums">3</span> offres RESCERT).
      </>
    ),
  },
  V10_UGC_PIEGE_GRATUIT_4X5: {
    lead: (
      <>
        Pourquoi <span className="font-mono tabular-nums">-18&nbsp;%</span> sans baisse de qualité&nbsp;?
      </>
    ),
    accent: (
      <>
        <span className="font-mono tabular-nums">3</span> installateurs RESCERT comparés gratuitement.
      </>
    ),
  },
  V10_UGC_BXL_BRUGEL_6800_4X5: {
    lead: (
      <>
        Bruxelles (<span className="font-mono tabular-nums">1000–1299</span>) · <span className="font-mono tabular-nums">~6&nbsp;800&nbsp;€</span> de CV&nbsp;:
      </>
    ),
    accent: (
      <>
        comparez <span className="font-mono tabular-nums">3</span> pros RESCERT vérifiés.
      </>
    ),
  },
}

const DEFAULT_AD_H1 = {
  lead: <>Panneaux solaires en Wallonie &amp; à Bruxelles&nbsp;:</>,
  accent: (
    <>
      comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis RESCERT.
    </>
  ),
}

const PROPERTY_TYPES = [
  { id: "maison_4f", label: "Maison individuelle", sublabel: "4 façades (villa, pavillon, plain-pied)" },
  { id: "maison_mitoyenne", label: "Maison mitoyenne", sublabel: "2 ou 3 façades (ville, rangée)" },
  { id: "appartement", label: "Appartement / Copropriété", sublabel: "Toiture partagée ou privative" },
]

const OWNERSHIP_OPTIONS = [
  { id: "proprietaire", label: "Oui, je suis propriétaire", sublabel: "Décision directe d'installation" },
  { id: "locataire", label: "Non, je suis locataire", sublabel: "Accord préalable du propriétaire bailleur requis" },
  { id: "copropriete", label: "Copropriété", sublabel: "Uniquement si mandaté au nom du syndic / ACP" },
]

const ROOF_OPTIONS = [
  { id: "tuiles", label: "Toit incliné en tuiles" },
  { id: "ardoises", label: "Toit incliné en ardoises" },
  { id: "plat", label: "Toit plat (Roofing / EPDM)" },
  { id: "autre", label: "Autre / Pose au sol" },
]

const ROOF_SURFACES = [
  { id: "small", label: "< 30 m²", sublabel: "≈ 2,6–3,5 kWc", m2: 22 },
  { id: "medium", label: "30–60 m²", sublabel: "≈ 4–6 kWc", m2: 42 },
  { id: "large", label: "> 60 m²", sublabel: "≈ 6,5–9 kWc", m2: 65 },
]

const BATTERY_OPTIONS = [
  { id: "non" as const, label: "Panneaux seuls", sublabel: "Budget optimisé" },
  { id: "oui" as const, label: "Avec batterie", sublabel: "Autoconso. ~65 %" },
  { id: "hesite" as const, label: "À étudier", sublabel: "Comparer avec / sans" },
]

const STEP_TITLES = [
  "FACTURE D'ÉLECTRICITÉ",
  "TYPE DE BÂTIMENT",
  "STATUT D'OCCUPATION",
  "SPÉCIFICATIONS TOITURE",
  "LOCALISATION WALLONIE & BRUXELLES",
  "COORDONNÉES DE CONTACT",
]

const STEP_QUESTIONS = [
  "Combien payez-vous d'électricité par mois ?",
  "De quel type de bâtiment s'agit-il ?",
  "Êtes-vous propriétaire du bâtiment ?",
  "Spécifications de votre toiture pour panneaux solaires",
  "Où se situe votre bâtiment (Wallonie ou Bruxelles) ?",
  "Où envoyer vos 3 offres comparatives sous cahier des charges RESCERT ?",
]

const TOOLTIPS = {
  economies: "En autoconsommant votre électricité solaire directe et en comparant les devis d'installateurs qualifiés pour obtenir le meilleur tarif du marché.",
  rescert: "Le label officiel belge (Wallonie & Bruxelles) garantissant la qualification technique des professionnels, la conformité RGIE/Synergrid et la validation du raccordement.",
  sansEngagement: "Recevez jusqu'à 3 devis gratuits et sans aucun engagement. Vous comparez les offres tranquillement chez vous et restez totalement libre de choisir l'installateur de votre choix — ou aucun.",
}

export function DevisLandingClient({ initialHookKey }: { initialHookKey?: string } = {}) {
  const [step, setStep] = useState(1)
  const totalSteps = 6

  // Form values
  const [consumption, setConsumption] = useState("")
  const [propertyType, setPropertyType] = useState("")
  const [ownership, setOwnership] = useState("proprietaire")
  const [roofType, setRoofType] = useState("tuiles")
  const [roofSurface, setRoofSurface] = useState("medium")
  const [batteryInterest, setBatteryInterest] = useState<"non" | "oui" | "hesite">(() =>
    initialHookKey === "V4_AD2_BATTERIE_7600_4X5" ? "oui" : "non"
  )
  const [province, setProvince] = useState("")
  const [postalCode, setPostalCode] = useState("")
  const [city, setCity] = useState("")

  // Contact fields (Step 6)
  const [fullName, setFullName] = useState("")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [email, setEmail] = useState("")
  const [phone, setPhone] = useState("")
  const [address, setAddress] = useState("")
  const [remarks, setRemarks] = useState("")
  const [contactPreference, setContactPreference] = useState<"written_first" | "direct_call">("written_first")
  const [allocationMode, setAllocationMode] = useState<"shared_3" | "single_vetted">("shared_3")
  const [partnerConsent, setPartnerConsent] = useState(false)
  const [newsletterConsent, setNewsletterConsent] = useState(false)
  const [fax_number, setFaxNumber] = useState("") // honeypot

  // UI States
  const [isInterstitialRunning, setIsInterstitialRunning] = useState(false)
  const [isNetworkModalOpen, setIsNetworkModalOpen] = useState(false)
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const phoneOtp = useLeadPhoneOtp()
  const [isHowItWorksOpen, setIsHowItWorksOpen] = useState(false)
  const [showShieldPreferences, setShowShieldPreferences] = useState(false)
  const [createdLeadId, setCreatedLeadId] = useState<string | null>(null)
  const [isStep6BActive, setIsStep6BActive] = useState(false)
  const [isSavingAddressEnrichment, setIsSavingAddressEnrichment] = useState(false)
  const [addressEnriched, setAddressEnriched] = useState(false)
  const [addressSkipped, setAddressSkipped] = useState(false)
  const [addressEnrichError, setAddressEnrichError] = useState<string | null>(null)
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null)
  const [hasCopiedLink, setHasCopiedLink] = useState(false)
  const hasTrackedStep5 = useRef(false)
  const hasCapturedDraft = useRef(false)
  const isSubmittingRef = useRef(false)
  const draftAbortRef = useRef<AbortController | null>(null)
  const hasTrackedStart = useRef(false)
  const hasTrackedOwner = useRef(false)
  const hasTrackedContact = useRef(false)
  const hasFiredInitiateCheckoutCapiRef = useRef(false)
  const trackedTelemetryStepsRef = useRef<Set<number>>(new Set())
  const provinceRef = useRef(province)
  provinceRef.current = province
  const [isUtmReady, setIsUtmReady] = useState(false)

  const formOpenedAt = useRef(new Date().toISOString())
  const leadCardRef = useRef<HTMLDivElement>(null)
  const sessionIdRef = useRef<string>("")

  // Capture des UTM et fbclid + initialisation session anonyme
  const [utmData, setUtmData] = useState<{
    utm_source?: string
    utm_medium?: string
    utm_campaign?: string
    utm_content?: string
    utm_term?: string
    fbclid?: string
  }>(() =>
    initialHookKey === "ASTUCE_PROPRIETAIRE"
      ? {
        utm_source: "parrainage_prospect",
        utm_medium: "lien_astuce",
        utm_campaign: "astuce_devis_signe",
        utm_content: initialHookKey,
      }
      : initialHookKey
        ? { utm_content: initialHookKey }
        : {}
  )

  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      let sid = sessionStorage.getItem("aegis_funnel_sid")
      if (!sid) {
        sid = Math.random().toString(36).slice(2) + Date.now().toString(36)
        sessionStorage.setItem("aegis_funnel_sid", sid)
      }
      sessionIdRef.current = sid

      const searchParams = new URLSearchParams(window.location.search)
      const isAstuceDefault = initialHookKey === "ASTUCE_PROPRIETAIRE"
      const utm = {
        utm_source: searchParams.get("utm_source") || (isAstuceDefault ? "parrainage_prospect" : undefined),
        utm_medium: searchParams.get("utm_medium") || (isAstuceDefault ? "lien_astuce" : undefined),
        utm_campaign: searchParams.get("utm_campaign") || (isAstuceDefault ? "astuce_devis_signe" : undefined),
        utm_content: searchParams.get("utm_content") || initialHookKey || undefined,
        utm_term: searchParams.get("utm_term") || undefined,
        fbclid: searchParams.get("fbclid") || undefined,
      }
      setUtmData(utm)

      const hasFbcCookie = /(?:^|;\s*)_fbc=/.test(document.cookie)
      if (utm.fbclid && !hasFbcCookie) {
        const storedTs = sessionStorage.getItem("aegis_fbc_ts")
        const creationTime = storedTs && /^\d+$/.test(storedTs) ? storedTs : String(Date.now())
        sessionStorage.setItem("aegis_fbc_ts", creationTime)
        const fbcVal = `fb.1.${creationTime}.${utm.fbclid}`
        sessionStorage.setItem("aegis_meta_fbc", fbcVal)
        const hostname = window.location.hostname
        const isProdDomain = hostname === "aegissolaire.com" || hostname.endsWith(".aegissolaire.com")
        const domainAttr = isProdDomain ? "; domain=.aegissolaire.com" : ""
        const secureAttr = window.location.protocol === "https:" ? "; Secure" : ""
        document.cookie = `_fbc=${fbcVal}; path=/${domainAttr}; max-age=${90 * 24 * 3600}; SameSite=Lax${secureAttr}`
      }
      const existingFbp = readCookieValue("_fbp")
      if (existingFbp) {
        sessionStorage.setItem("aegis_meta_fbp", existingFbp)
      }

      // Restauration de l'état sauvegardé en sessionStorage (résistance au refresh WebView Meta)
      const savedState = sessionStorage.getItem("aegis_funnel_saved_state")
      if (savedState) {
        try {
          const p = JSON.parse(savedState)
          if (p.consumption) setConsumption(p.consumption)
          if (p.propertyType) setPropertyType(p.propertyType)
          if (p.ownership) setOwnership(p.ownership)
          if (p.roofType) setRoofType(p.roofType)
          if (p.roofSurface) setRoofSurface(p.roofSurface)
          if (p.batteryInterest === "non" || p.batteryInterest === "oui" || p.batteryInterest === "hesite") {
            setBatteryInterest(p.batteryInterest)
          } else if (
            utm.utm_content === "V4_AD2_BATTERIE_7600_4X5" ||
            utm.utm_content === "V7_AD5_BATTERIE_10KWH_4X5"
          ) {
            setBatteryInterest("oui")
          }
          if (p.postalCode) {
            const cleanRestoredCp = String(p.postalCode).replace(/\D/g, "").slice(0, 4)
            setPostalCode(cleanRestoredCp)
            const derivedKey = cleanRestoredCp.length === 4 ? getSupportedB2CProvinceKeyFromPostalCode(cleanRestoredCp) : null
            setProvince(derivedKey ?? "")
          } else if (p.province) {
            setProvince(p.province)
          }
          if (p.city) setCity(p.city)
          if (p.fullName) {
            setFullName(p.fullName)
            const parts = p.fullName.trim().split(/\s+/)
            setFirstName(parts[0] || "")
            setLastName(parts.slice(1).join(" ") || "")
          } else if (p.firstName || p.lastName) {
            setFirstName(p.firstName || "")
            setLastName(p.lastName || "")
            setFullName(`${p.firstName || ""} ${p.lastName || ""}`.trim())
          }
          if (p.email) setEmail(p.email)
          if (p.phone) setPhone(p.phone)
          if (p.address) setAddress(p.address)
          if (p.contactPreference) setContactPreference(p.contactPreference)
          if (typeof p.step === "number" && p.step >= 1 && p.step <= 6) setStep(p.step)
        } catch { }
      } else if (
        utm.utm_content === "V4_AD2_BATTERIE_7600_4X5" ||
        utm.utm_content === "V7_AD5_BATTERIE_10KWH_4X5"
      ) {
        setBatteryInterest("oui")
      }
    } catch (e) {
      console.warn("Erreur capture UTMs:", e)
    } finally {
      setIsUtmReady(true)
    }
  }, [initialHookKey])

  // Sauvegarde continue de l'état en sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const stateToSave = {
        consumption,
        propertyType,
        ownership,
        roofType,
        roofSurface,
        batteryInterest,
        province,
        postalCode,
        city,
        fullName,
        firstName,
        lastName,
        email,
        phone,
        address,
        contactPreference,
        step,
      }
      sessionStorage.setItem("aegis_funnel_saved_state", JSON.stringify(stateToSave))
    } catch { }
  }, [
    consumption,
    propertyType,
    ownership,
    roofType,
    roofSurface,
    batteryInterest,
    province,
    postalCode,
    city,
    fullName,
    firstName,
    lastName,
    email,
    phone,
    address,
    contactPreference,
    step,
  ])

  // Télémétrie d'entonnoir 100 % anonyme (dédupliquée par étape après hydratation UTM)
  useEffect(() => {
    if (!isUtmReady || typeof window === "undefined" || !sessionIdRef.current) return
    if (trackedTelemetryStepsRef.current.has(step)) return
    trackedTelemetryStepsRef.current.add(step)
    try {
      const metaPvEventId =
        step === 1
          ? (window as unknown as { __aegisMetaPvEventId?: string }).__aegisMetaPvEventId
          : undefined
      const metaCookies = step === 1 ? readMetaAttributionCookies(utmData.fbclid) : {}
      fetch("/api/telemetry/funnel-step", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          sessionId: sessionIdRef.current,
          step,
          stepName: STEP_TITLES[step - 1] ?? `Step ${step}`,
          province: provinceRef.current || undefined,
          utmSource: utmData.utm_source,
          utmCampaign: utmData.utm_campaign,
          utmContent: utmData.utm_content,
          utmTerm: utmData.utm_term,
          ...(metaPvEventId
            ? {
              metaPageViewEventId: metaPvEventId,
              fbclid: utmData.fbclid || undefined,
              fbp: metaCookies.fbp,
              fbc: metaCookies.fbc,
              sourceUrl: window.location.href,
            }
            : {}),
        }),
      }).catch(() => { })
    } catch { }
  }, [isUtmReady, step, utmData.utm_source, utmData.utm_campaign, utmData.utm_content, utmData.utm_term, utmData.fbclid])

  // Validation
  const emailErr = getEmailError(email)
  const phoneValidation = formatAndValidateBelgianPhone(phone)
  const phoneErr = phone.trim().length > 0 && !phoneValidation.isValid ? (phoneValidation.errorMessage || "Numéro de GSM belge invalide.") : null
  const isPhoneValid = phone.trim().length > 0 && phoneValidation.isValid

  const nameParts = fullName.trim() ? fullName.trim().split(/\s+/) : [firstName.trim(), lastName.trim()]
  const resolvedFirstName = nameParts[0] || firstName.trim()
  const resolvedLastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : lastName.trim()
  const fullNameErr =
    resolvedFirstName.length < 2 || resolvedLastName.length < 2
      ? "Indiquez votre prénom et votre nom."
      : getPersonNameError(resolvedFirstName, "prénom") || getPersonNameError(resolvedLastName, "nom")
  const isFullNameValid = !fullNameErr

  const cleanedPostalCode = postalCode.trim()
  const supportedProvinceKey =
    cleanedPostalCode.length === 4 ? getSupportedB2CProvinceKeyFromPostalCode(cleanedPostalCode) : null
  const isPostalCodeValid = supportedProvinceKey !== null
  const isUnsupportedCompleteCp = cleanedPostalCode.length === 4 && supportedProvinceKey === null
  const geoContradictionErr = detectCityPostalContradiction({
    postalCode: cleanedPostalCode,
    city,
    siteAddress: address,
    walloniaOnly: true,
    allowBrussels: true,
  })
  const isAddressValid = hasBelgianHouseNumber(address) && !geoContradictionErr

  const showFullNameError = hasAttemptedSubmit && !isFullNameValid
  const showFirstNameError = hasAttemptedSubmit && !isFullNameValid
  const showLastNameError = hasAttemptedSubmit && !isFullNameValid
  const showEmailError = hasAttemptedSubmit && !!emailErr
  const showPhoneError = hasAttemptedSubmit && (!isPhoneValid || !!phoneErr)
  const showPostalCodeError = isUnsupportedCompleteCp || (hasAttemptedSubmit && !isPostalCodeValid)
  const showAddressError = (hasAttemptedSubmit || Boolean(addressEnrichError)) && !isAddressValid
  const showConsentError = hasAttemptedSubmit && !partnerConsent

  // Détection stricte de la province / région (Wallonie + Bruxelles) via code postal (4 chiffres)
  const handlePostalCodeChange = (raw: string) => {
    const cleaned = raw.replace(/\D/g, "").slice(0, 4)
    setPostalCode(cleaned)
    if (cleaned.length === 4) {
      const derivedKey = getSupportedB2CProvinceKeyFromPostalCode(cleaned)
      setProvince(derivedKey ?? "")
    } else {
      setProvince("")
    }
  }

  const scrollToForm = () => {
    leadCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const isStepValid = () => {
    if (step === 1) return !!consumption
    if (step === 2) return !!propertyType
    if (step === 3) return ownership === "proprietaire" || ownership === "copropriete"
    if (step === 4) return !!roofType && !!roofSurface
    if (step === 5) return isPostalCodeValid
    return true
  }

  const handleNext = () => {
    if (step === 1 && !hasTrackedStart.current && consumption) {
      hasTrackedStart.current = true
      trackSimulatorStart({ consumption })
    }
    if (step === 3 && ownership === "locataire") {
      return // Bloqué pour les locataires
    }
    if (step === 3 && (ownership === "proprietaire" || ownership === "copropriete") && !hasTrackedOwner.current) {
      hasTrackedOwner.current = true
      trackOwnerQualified({ ownership, propertyType })
    }
    if (step === 5) {
      if (!isPostalCodeValid) {
        setHasAttemptedSubmit(true)
        return
      }
      const icEventId = `event_ic_${sessionIdRef.current}`
      const activeProvince = supportedProvinceKey ?? province
      if (!hasTrackedStep5.current) {
        hasTrackedStep5.current = true
        trackInitiateCheckout({
          province: activeProvince,
          postalCode: cleanedPostalCode,
          eventId: icEventId,
        })
      }
      if (!hasFiredInitiateCheckoutCapiRef.current) {
        hasFiredInitiateCheckoutCapiRef.current = true
        const icCookies = readMetaAttributionCookies(utmData.fbclid)
        void fetch("/api/telemetry/funnel-step", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            sessionId: sessionIdRef.current,
            step: 5,
            skipDbLog: true,
            metaEventName: "InitiateCheckout",
            eventId: icEventId,
            postalCode: cleanedPostalCode,
            province: activeProvince,
            fbclid: utmData.fbclid,
            fbp: icCookies.fbp,
            fbc: icCookies.fbc,
            sourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
          }),
        }).catch(() => { })
      }
      // Déclenche l'interstitiel de mise en concurrence de 3000 ms
      setIsInterstitialRunning(true)
      return
    }
    if (step < totalSteps) {
      setStep((s) => s + 1)
    }
  }

  const handleInterstitialComplete = () => {
    setIsInterstitialRunning(false)
    setStep(6)
  }

  const handleBack = () => {
    if (isInterstitialRunning) return
    phoneOtp.resetOtp()
    if (step > 1) {
      setStep((s) => s - 1)
    }
  }

  // Auto-advance de 180 ms sur étapes à choix unique
  const handleOptionSelect = (setter: (val: string) => void, val: string) => {
    setter(val)
    if (step === 1 && !hasTrackedStart.current) {
      hasTrackedStart.current = true
      trackSimulatorStart({ consumption: val })
    }
    if (step === 3 && val === "locataire") {
      return // Ne pas avancer automatiquement pour afficher l'écran d'arrêt bienveillant
    }
    if (step === 3 && (val === "proprietaire" || val === "copropriete") && !hasTrackedOwner.current) {
      hasTrackedOwner.current = true
      trackOwnerQualified({ ownership: val, propertyType })
    }
    if (step < 4) {
      setTimeout(() => {
        setStep((s) => Math.min(totalSteps, s + 1))
      }, 180)
    }
  }

  // Capture silencieuse onBlur du champ e-mail
  const handleEmailBlur = async () => {
    if (!email || hasCapturedDraft.current || isSubmittingRef.current || submitted) return
    const err = getEmailError(email)
    if (err) return

    const contactEventId = `event_contact_${sessionIdRef.current}`
    if (!hasTrackedContact.current) {
      hasTrackedContact.current = true
      trackContactInitiated({
        email: email.trim(),
        postalCode: cleanedPostalCode,
        province,
        eventId: contactEventId,
      })
    }

    try {
      hasCapturedDraft.current = true
      const controller = new AbortController()
      draftAbortRef.current = controller
      const draftCookies = readMetaAttributionCookies(utmData.fbclid)
      void fetch("/api/leads/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          sessionId: sessionIdRef.current,
          fullName: fullName || `${firstName} ${lastName}`.trim(),
          email: email.trim().toLowerCase(),
          postalCode: cleanedPostalCode,
          city,
          province,
          estimatedKwc: b2cCalc.installedPowerKwc,
          eventId: contactEventId,
          fbclid: utmData.fbclid,
          fbp: draftCookies.fbp,
          fbc: draftCookies.fbc,
          sourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
          funnelData: {
            consumption,
            propertyType,
            ownership,
            roofType,
            roofSurface,
          },
          utmSource: utmData.utm_source,
          utmCampaign: utmData.utm_campaign,
          utmContent: utmData.utm_content,
          utmTerm: utmData.utm_term,
        }),
      })
        .catch(() => { })
        .finally(() => {
          if (draftAbortRef.current === controller) {
            draftAbortRef.current = null
          }
        })
    } catch { }
  }

  const selectedOption = CONSUMPTION_OPTIONS.find((c) => c.id === consumption)
  const selectedBill = selectedOption?.billValue ?? 1480
  const selectedKwh = selectedOption?.kwhValue ?? 4500

  const roofMaterialMap: Record<string, "tuiles" | "ardoises" | "plat_epdm" | "zinc_autre"> = {
    tuiles: "tuiles",
    ardoises: "ardoises",
    plat: "plat_epdm",
    autre: "zinc_autre",
  }

  const ownershipMap: Record<string, "owner" | "tenant_unauthorized" | "co_ownership"> = {
    proprietaire: "owner",
    locataire: "tenant_unauthorized",
    copropriete: "co_ownership",
  }

  const calculatedSurface =
    ROOF_SURFACES.find((r) => r.id === roofSurface)?.m2 ??
    (selectedBill >= 1820 ? 55 : selectedBill >= 1480 ? 42 : 28)

  const mappedRoofMaterial = roofMaterialMap[roofType] ?? "tuiles"

  const b2cCalc = calculateB2CSolarROI({
    annualBill: selectedBill,
    consumptionKwh: selectedKwh,
    surfaceAreaM2: calculatedSurface,
    roofMaterial: mappedRoofMaterial,
    propertyType,
    hasBattery: batteryInterest,
    hasEv: false,
    province: supportedProvinceKey || province || undefined,
  })

  const submitFinalLead = async (
    phoneVerificationToken?: string
  ): Promise<{ ok: true; leadId: string } | { ok: false }> => {
    isSubmittingRef.current = true
    hasCapturedDraft.current = true
    draftAbortRef.current?.abort()
    draftAbortRef.current = null
    setIsSubmitting(true)
    setErrorMessage(null)

    const parts = fullName.trim() ? fullName.trim().split(/\s+/) : [firstName.trim(), lastName.trim()]
    const finalFirstName = parts[0] || firstName.trim() || "Particulier"
    const finalLastName =
      parts.slice(1).join(" ") ||
      lastName.trim() ||
      (supportedProvinceKey === "bruxelles" ? "Bruxelles" : "Wallonie")

    const payload = {
      sessionId: sessionIdRef.current,
      segment: "B2C",
      sourceForm: "b2c_devis_landing",
      firstName: finalFirstName,
      lastName: finalLastName,
      email: email.trim().toLowerCase(),
      phone: phoneValidation.normalized,
      phoneVerificationToken,
      contactPreference,
      allocationMode,
      surfaceType: "toiture",
      surfaceArea: calculatedSurface,
      estimatedPowerKwc: b2cCalc.installedPowerKwc,
      estimatedROIYears: b2cCalc.roiYears,
      autoconsumptionRate: b2cCalc.autoconsumptionRate,
      estimatedSavings: b2cCalc.annualSavings,
      province,
      provinceFreeText: `${postalCode.trim()}${city.trim() ? ` ${city.trim()}` : ""}`,
      postalCode: postalCode.trim(),
      city: city.trim() || undefined,
      siteAddress: address.trim() ? address.trim() : undefined,
      roofMaterial: mappedRoofMaterial,
      ownershipStatus: ownershipMap[ownership] ?? "owner",
      annualElectricityBill: selectedBill,
      marketingConsent: partnerConsent,
      newsletterConsent,
      projectDetails: [
        `Consommation annuelle: ${getConsumptionLabel(consumption)}`,
        `Type de bien: ${getPropertyTypeLabel(propertyType)}`,
        `Statut d'occupation: ${getOwnershipLabel(ownership)}`,
        `Couverture toiture: ${getRoofMaterialLabel(roofType)}`,
        `Surface toiture: ${getRoofSurfaceLabel(roofSurface)}`,
        `Batterie: ${getBatteryOptionLabel(batteryInterest)}`,
        `Préférence contact: ${contactPreference === "direct_call" ? "Appel direct autorisé (9h-18h)" : "Écrit d'abord (E-mail/SMS)"}`,
        remarks.trim() ? `Précisions: ${remarks.trim()}` : "",
      ]
        .filter(Boolean)
        .join(" | "),
      qualificationMetadata: {
        consumptionKwh: consumption,
        annualConsumptionKwh: selectedKwh,
        propertyType,
        ownershipChoice: ownership,
        roofType,
        roofSurface,
        b2c_battery_interest: batteryInterest,
        batteryInterest,
        has_battery: batteryInterest === "oui",
        estimatedPanelCount: b2cCalc.estimatedPanelCount,
        annualProductionKwh: b2cCalc.annualProductionKwh,
        contactPreference,
        allocation_mode: allocationMode,
        remarks: remarks.trim() || null,
        ...utmData,
      },
      sourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
      fax_number,
      form_opened_at: formOpenedAt.current,
      mediaPartnerCode: getStoredMediaPartnerRef() ?? undefined,
    }

    try {
      const leadCookies = readMetaAttributionCookies(utmData.fbclid)
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          fbclid: utmData.fbclid,
          fbp: leadCookies.fbp,
          fbc: leadCookies.fbc,
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Une erreur est survenue lors de l'enregistrement.")
      }

      const resData = await res.json().catch(() => ({}))
      if (resData?.leadId) {
        setCreatedLeadId(String(resData.leadId))
      }
      if (
        ownership === "proprietaire" &&
        !resData?.alreadyTracked &&
        resData?.shouldTrackLead !== false
      ) {
        trackLeadConversion({
          segment: "B2C",
          leadId: resData?.leadId,
          value: 64.9,
        })
      }
      try {
        sessionStorage.removeItem("aegis_funnel_saved_state")
      } catch { }
      return { ok: true, leadId: String(resData?.leadId || "") }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Une erreur est survenue")
      return { ok: false }
    } finally {
      isSubmittingRef.current = false
      setIsSubmitting(false)
    }
  }

  const finishSubmissionSuccess = () => {
    setSubmitted(true)
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  const handleEnrichAddress = async () => {
    if (!createdLeadId) return
    if (!isAddressValid) {
      setAddressEnrichError(
        geoContradictionErr || "Indiquez la rue et le numéro exact de la maison pour l'étude satellite."
      )
      return
    }
    setIsSavingAddressEnrichment(true)
    setAddressEnrichError(null)
    try {
      const res = await fetch("/api/leads/complete-address", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: createdLeadId,
          sessionId: sessionIdRef.current,
          postalCode: cleanedPostalCode,
          city: city.trim() || undefined,
          siteAddress: address.trim(),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(json.error || "Impossible d'enregistrer l'adresse exacte.")
      }
      setAddressEnriched(true)
      if (!phoneOtp.challenge.active) {
        finishSubmissionSuccess()
      }
    } catch (err) {
      setAddressEnrichError(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement de l'adresse."
      )
    } finally {
      setIsSavingAddressEnrichment(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setHasAttemptedSubmit(true)

    if (
      !isFullNameValid ||
      !isPostalCodeValid ||
      emailErr ||
      !phoneValidation.isValid ||
      !partnerConsent
    ) {
      let firstErrorId: string | null = null
      if (!isFullNameValid) {
        firstErrorId = "fullName"
      } else if (emailErr) {
        firstErrorId = "email"
      } else if (!isPostalCodeValid) {
        firstErrorId = "postalCode"
      } else if (!phoneValidation.isValid) {
        firstErrorId = "phone"
      } else if (!partnerConsent) {
        firstErrorId = "partnerConsent"
      }
      if (firstErrorId && typeof document !== "undefined") {
        const targetEl = document.getElementById(firstErrorId)
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" })
          targetEl.focus({ preventScroll: true })
        }
      }
      return
    }

    setErrorMessage(null)
    hasCapturedDraft.current = true
    draftAbortRef.current?.abort()
    draftAbortRef.current = null

    const parts = fullName.trim() ? fullName.trim().split(/\s+/) : [firstName.trim(), lastName.trim()]
    const finalFirstName = parts[0] || firstName.trim() || "Particulier"
    const finalLastName =
      parts.slice(1).join(" ") ||
      lastName.trim() ||
      (supportedProvinceKey === "bruxelles" ? "Bruxelles" : "Wallonie")

    await phoneOtp.executeSoftOtpSubmit({
      phone: phoneValidation.normalized,
      segment: "B2C",
      email: email.trim().toLowerCase(),
      firstName: finalFirstName,
      lastName: finalLastName,
      postalCode: postalCode.trim(),
      fax_number,
      form_opened_at: formOpenedAt.current,
      sessionId: sessionIdRef.current,
      saveLead: async (cachedToken) => {
        const saveRes = await submitFinalLead(cachedToken)
        if (saveRes.ok) {
          setIsStep6BActive(true)
        }
        return saveRes
      },
      onComplete: () => {
        setIsStep6BActive(true)
      },
    })
  }

  const progressPercent = Math.round((step / totalSteps) * 100)
  const activeHookKey = utmData.utm_content || initialHookKey || ""
  const activeH1 = AD_H1_BY_CONTENT[activeHookKey] ?? DEFAULT_AD_H1

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col justify-between font-sans selection:bg-accent/15 selection:text-foreground [overflow-anchor:none]">

      {/* ── HEADER MINIMAL : Logo Aegis Solaire en haut à gauche + badge réassurance compact ── */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1.5 pb-0.5 sm:pt-5 sm:pb-2 shrink-0 flex items-center justify-between gap-3">
        <Link href="/" className="flex items-center gap-2 group" aria-label="Aegis Solaire - Accueil">
          <div className="relative h-7 w-28 sm:h-14 sm:w-60 md:h-16 md:w-72">
            <Image
              src="/logo.png"
              alt="Aegis Solaire"
              fill
              className="object-contain object-left"
              priority
              sizes="(max-width: 640px) 180px, 320px"
            />
          </div>
        </Link>
        <div className="inline-flex items-center gap-1 rounded-full bg-secondary border border-border px-2 py-0.5 sm:px-2.5 sm:py-1 text-[11px] sm:text-xs font-semibold text-foreground shrink-0">
          <ShieldCheck className="h-3 w-3 text-accent shrink-0" />
          <span>RESCERT</span>
          <span className="text-muted-foreground font-medium">· BXL &amp; WAL</span>
        </div>
      </header>

      {/* ── CORPS CENTRAL : Structure Mobile-First + Split-Screen Desktop ── */}
      <main className="flex-1 flex items-start justify-center w-full max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-0.5 sm:py-4 lg:py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[auto_1fr] gap-2 sm:gap-6 lg:gap-x-14 lg:gap-y-6 items-start w-full">

          {/* ── BLOC 1 : H1 & Promesse (Compact mobile above-the-fold) ── */}
          <div className="order-1 lg:order-none lg:col-span-6 lg:col-start-1 lg:row-start-1 flex flex-col gap-0.5 sm:gap-2">
            <h1 className="text-[18px] leading-[1.15] sm:text-4xl lg:text-[40px] font-bold tracking-tight text-foreground font-heading lg:leading-[1.14]">
              {activeH1.lead}{" "}
              <span className="text-primary sm:block">
                {activeH1.accent}
              </span>
            </h1>

            <p className={`text-[11.5px] sm:text-base text-muted-foreground leading-snug sm:leading-relaxed mt-0.5 sm:mt-1 ${step > 1 ? "hidden sm:block" : ""}`}>
              <span className="sm:hidden">
                {(activeHookKey && AD_HOOK_SHORT_BY_CONTENT[activeHookKey]) ||
                  "Jusqu'à 3 offres RESCERT mises en concurrence (-18 % en moy.), 0 compromis qualité."}
              </span>
              <span className="hidden sm:inline">
                {(activeHookKey && AD_HOOK_LINES[activeHookKey]) || (
                  <>
                    Nous mettons les installateurs certifiés <strong className="text-foreground font-semibold">RESCERT</strong> de votre région en concurrence pour vous obtenir le meilleur prix, sans aucun compromis sur la qualité.
                  </>
                )}
              </span>
            </p>
          </div>

          {/* ── BLOC 2 (Desktop Colonne Gauche Bas / Mobile sous le formulaire) : Autorité & Preuves ── */}
          <div className="order-3 lg:order-none lg:col-span-6 lg:col-start-1 lg:row-start-2 flex flex-col justify-start gap-5 sm:gap-6 self-start">

            {/* 3 Avantages clés avec pastilles orange circulaires (comme sur la référence) */}
            <ul className="flex flex-col gap-3.5 text-sm sm:text-base text-foreground font-bold list-none p-0 m-0">
              <li className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent-solar text-accent-solar-foreground flex items-center justify-center shrink-0 shadow-2xs">
                  <MapPin className="h-4 w-4" />
                </div>
                <span>Mise en concurrence directe : le meilleur prix négocié pour vous</span>
              </li>

              <li className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent-solar text-accent-solar-foreground flex items-center justify-center shrink-0 shadow-2xs">
                  <Check className="h-4 w-4 stroke-[3]" />
                </div>
                <span>Zéro compromis qualité : installateurs RESCERT &amp; matériel Tier-1 vérifiés</span>
              </li>

              <li className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-full bg-accent-solar text-accent-solar-foreground flex items-center justify-center shrink-0 shadow-2xs">
                  <Users className="h-4 w-4" />
                </div>
                <span>
                  De votre côté : <span className="font-mono tabular-nums">100 %</span> gratuit, sans surcoût et sans engagement
                </span>
              </li>
            </ul>

            {/* Preuve factuelle vérifiable (Belgique 2026) */}
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground font-medium pt-1">
              <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
              <span>Agréments RESCERT &amp; BCE vérifiés · Conformité RGIE / Synergrid <span className="font-mono tabular-nums">C10/11</span></span>
            </div>

            {/* Repères tarifaires réels Belgique 2026 (TVA 6 %, maison > 10 ans) */}
            <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col gap-3 max-w-md">
              <span className="font-mono text-[11px] uppercase tracking-wider text-accent font-semibold">
                Repères constatés · Belgique 2026 (TVA 6 %)
              </span>
              <div className="flex flex-col gap-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
                  <span className="text-foreground font-medium">
                    <span className="font-mono tabular-nums">5 kWc</span> (<span className="font-mono tabular-nums">12</span> panneaux Tier-1)
                  </span>
                  <span className="font-mono tabular-nums shrink-0 flex items-center gap-2">
                    <span className="text-muted-foreground line-through">6 790 €</span>
                    <span className="font-bold text-foreground">5 340 €</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-foreground font-medium">
                    <span className="font-mono tabular-nums">5,3 kWc</span> + batterie <span className="font-mono tabular-nums">10 kWh</span>
                  </span>
                  <span className="font-mono tabular-nums shrink-0 flex items-center gap-2">
                    <span className="text-muted-foreground line-through">9 450 €</span>
                    <span className="font-bold text-foreground">7 600 €</span>
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Écarts constatés entre un <span className="font-mono tabular-nums">1er</span> devis isolé et jusqu&apos;à <span className="font-mono tabular-nums">3</span> offres RESCERT mises en concurrence sur cahier des charges Tier-1 identique (pose &amp; RGIE inclus).
              </p>
            </div>

            {/* Lien interactif modal */}
            <div>
              <button
                type="button"
                onClick={() => setIsHowItWorksOpen(true)}
                className="text-xs font-semibold text-foreground underline underline-offset-4 hover:text-accent cursor-pointer transition-colors"
              >
                Comment ça marche ?
              </button>
            </div>

          </div>

          {/* ── BLOC 3 : CARTE DU QUESTIONNAIRE (Directement au-dessus de la ligne de flottaison mobile) ── */}
          <div ref={leadCardRef} className="order-2 lg:order-none lg:col-span-6 lg:col-start-7 lg:row-start-1 lg:row-span-2 w-full min-w-0">
            <div className="bg-[var(--aegis-surface)] border border-[var(--aegis-border)] rounded-[14px] shadow-2xs p-3 sm:p-8 flex flex-col justify-between max-w-xl mx-auto lg:max-w-none min-w-0">

              {!submitted ? (
                <>
                  {isInterstitialRunning ? (
                    <div className="py-1">
                      <CompetitionInterstitial
                        postalCode={postalCode}
                        city={city}
                        province={province}
                        roofType={roofType}
                        estimatedKwc={b2cCalc.installedPowerKwc}
                        onComplete={handleInterstitialComplete}
                      />
                    </div>
                  ) : (
                    <>
                      {/* En-tête de la carte unifié avec Étape X sur 6 */}
                      <div className="flex flex-col gap-1.5 sm:gap-2.5 pb-2 sm:pb-3 border-b border-[var(--aegis-divider)]">
                        <div className="flex items-center justify-between gap-3">
                          <div className="h-1.5 sm:h-2 flex-1 bg-[var(--aegis-divider)] rounded-full overflow-hidden">
                            <motion.div
                              className="h-full bg-accent-solar rounded-full"
                              initial={{ width: 0 }}
                              animate={{ width: `${progressPercent}%` }}
                              transition={{ duration: 0.25 }}
                            />
                          </div>
                          <span className="text-[12px] sm:text-[13px] font-bold text-[var(--aegis-ink)] shrink-0 font-mono tabular-nums">
                            {step}/{totalSteps}
                            {step === 1 && " · ~45 s"}
                          </span>
                        </div>

                        {step < 6 && (
                          <div className="flex items-center gap-1 sm:gap-2 overflow-x-auto sm:flex-wrap">
                            <span className="px-1.5 py-0.5 text-[10px] sm:text-[11px] sm:px-2.5 rounded-[5px] bg-[var(--aegis-preference-bg)] font-semibold text-[var(--aegis-preference-label)] border border-[var(--aegis-preference-accent)]/40 whitespace-nowrap shrink-0">
                              <span className="sm:hidden">RESCERT</span>
                              <span className="hidden sm:inline">RESCERT Wallonie &amp; Bruxelles</span>
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] sm:text-[11px] sm:px-2.5 rounded-[5px] bg-[var(--aegis-surface-subtle)] font-medium text-[var(--aegis-ink)] border border-[var(--aegis-border)] font-mono tabular-nums whitespace-nowrap shrink-0">
                              100 % gratuit
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] sm:text-[11px] sm:px-2.5 rounded-[5px] bg-[var(--aegis-surface-subtle)] font-medium text-[var(--aegis-ink)] border border-[var(--aegis-border)] whitespace-nowrap shrink-0">
                              0 démarchage
                            </span>
                            <span className="px-1.5 py-0.5 text-[10px] sm:text-[11px] sm:px-2.5 rounded-[5px] bg-[var(--aegis-surface-subtle)] font-medium text-[var(--aegis-ink)] border border-[var(--aegis-border)] whitespace-nowrap shrink-0">
                              Sans engagement
                            </span>
                            {batteryInterest === "oui" && step === 1 && (
                              <span className="px-1.5 py-0.5 text-[10px] sm:text-[11px] sm:px-2.5 rounded-[5px] bg-[var(--aegis-preference-bg)] text-[var(--aegis-preference-label)] border border-[var(--aegis-preference-accent)]/40 font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                                <BatteryCharging className="h-3 w-3 shrink-0" />
                                <span>
                                  Batterie <span className="font-mono tabular-nums">10 kWh</span>
                                </span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Formulaire & Questions */}
                      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-2 sm:gap-4 pt-2.5 sm:pt-4">
                        {/* Honeypot invisible pour bloquer les spambots */}
                        <div className="sr-only" aria-hidden="true">
                          <input
                            type="text"
                            tabIndex={-1}
                            autoComplete="off"
                            value={fax_number}
                            onChange={(e) => setFaxNumber(e.target.value)}
                          />
                        </div>

                        {/* Question en titre (h2 dans la hiérarchie sous le h1 unique de page) */}
                        <h2 className="text-[16px] sm:text-[22px] font-bold text-[var(--aegis-ink)] tracking-[-0.02em] leading-[1.2]">
                          {STEP_QUESTIONS[step - 1]}
                        </h2>

                        <AnimatePresence mode="wait">

                          {/* ── ÉTAPE 1 : Facture mensuelle d'électricité (intention directe) ── */}
                          {step === 1 && (
                            <motion.fieldset
                              key="step1"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-1.5 sm:gap-2 border-none p-0 m-0"
                            >
                              <p className="hidden sm:block text-[12px] text-[var(--aegis-muted)] leading-[1.35] pb-0.5">
                                Nous dimensionnons votre cahier des charges RESCERT pour faire baisser vos devis de{" "}
                                <span className="font-mono tabular-nums font-bold text-[var(--aegis-ink)]">-18 %</span> en moyenne — sans compromis sur la qualité.
                              </p>
                              {CONSUMPTION_OPTIONS.map((item) => {
                                const isChecked = consumption === item.id
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleOptionSelect(setConsumption, item.id)}
                                    className={`w-full text-left min-h-[44px] py-2 px-3 sm:min-h-[48px] sm:py-3 sm:px-5 rounded-[8px] border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-2.5 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                      ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] text-[var(--aegis-ink)] font-bold"
                                      : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50 font-medium"
                                      }`}
                                  >
                                    <span className="text-[14.5px] sm:text-[16px] font-bold text-[var(--aegis-ink)] font-mono tabular-nums whitespace-nowrap">
                                      {item.label}
                                    </span>
                                    <span className="flex items-center gap-2 shrink-0">
                                      <span
                                        className={`text-[11.5px] sm:text-[12px] font-mono tabular-nums text-right ${isChecked ? "text-[var(--aegis-preference-label)] font-semibold" : "text-[var(--aegis-muted)] font-normal"
                                          }`}
                                      >
                                        {item.sublabel}
                                        <span className="hidden sm:inline"> · {item.kwhHint}</span>
                                      </span>
                                      {isChecked ? (
                                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-solar text-accent-solar-foreground shrink-0">
                                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                                        </span>
                                      ) : (
                                        <ArrowRight className="h-4 w-4 text-accent-solar shrink-0" />
                                      )}
                                    </span>
                                  </button>
                                )
                              })}
                              <div className="pt-1 text-center">
                                <Link
                                  href="/etude-solaire-entreprise"
                                  className="text-[12px] font-medium text-[var(--aegis-link)] underline underline-offset-4 hover:text-[var(--aegis-ink)]"
                                >
                                  Projet entreprise / PME (&gt; <span className="font-mono tabular-nums">20 kWc</span>) ? → Étude B2B dédiée
                                </Link>
                              </div>
                            </motion.fieldset>
                          )}

                          {/* ── ÉTAPE 2 : Type de bâtiment résidentiel ── */}
                          {step === 2 && (
                            <motion.fieldset
                              key="step2"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-2 sm:gap-2.5 border-none p-0 m-0"
                            >
                              {PROPERTY_TYPES.map((item) => {
                                const isChecked = propertyType === item.id
                                const IconComponent =
                                  item.id === "maison_4f"
                                    ? Home
                                    : item.id === "maison_mitoyenne"
                                      ? Building
                                      : Building2
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleOptionSelect(setPropertyType, item.id)}
                                    className={`w-full text-left min-h-[48px] py-2.5 sm:py-3.5 px-3.5 sm:px-5 rounded-[8px] border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                      ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] text-[var(--aegis-ink)] font-bold"
                                      : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50 font-medium"
                                      }`}
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className="h-9 w-9 rounded-[8px] bg-secondary text-foreground flex items-center justify-center shrink-0">
                                        <IconComponent className="h-4 w-4" />
                                      </span>
                                      <div className="flex flex-col min-w-0">
                                        <span className="text-[15px] sm:text-[16px] font-bold text-[var(--aegis-ink)]">{item.label}</span>
                                        <span className="text-[12px] sm:text-[13px] text-[var(--aegis-muted)] mt-0.5 font-normal">{item.sublabel}</span>
                                      </div>
                                    </div>
                                    {isChecked ? (
                                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-solar text-accent-solar-foreground shrink-0">
                                        <Check className="h-3.5 w-3.5 stroke-[3]" />
                                      </span>
                                    ) : (
                                      <span className="h-7 w-7 rounded-full bg-secondary text-foreground flex items-center justify-center shrink-0">
                                        <ArrowRight className="h-4 w-4" />
                                      </span>
                                    )}
                                  </button>
                                )
                              })}
                            </motion.fieldset>
                          )}

                          {/* ── ÉTAPE 3 : Statut d'occupation ── */}
                          {step === 3 && (
                            <motion.fieldset
                              key="step3"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-2.5 border-none p-0 m-0"
                            >
                              {OWNERSHIP_OPTIONS.map((item) => {
                                const isChecked = ownership === item.id
                                return (
                                  <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => handleOptionSelect(setOwnership, item.id)}
                                    className={`w-full text-left min-h-[48px] py-3.5 px-4 sm:px-5 rounded-[8px] border transition-colors duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                      ? item.id === "locataire"
                                        ? "border-2 border-[var(--aegis-danger-text)] bg-[var(--aegis-danger-bg)] text-[var(--aegis-danger-text)] font-bold"
                                        : "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] text-[var(--aegis-ink)] font-bold"
                                      : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50 font-medium"
                                      }`}
                                  >
                                    <div className="flex flex-col">
                                      <span
                                        className={`text-[15px] sm:text-[16px] font-bold ${isChecked && item.id === "locataire"
                                          ? "text-[var(--aegis-danger-text)]"
                                          : "text-[var(--aegis-ink)]"
                                          }`}
                                      >
                                        {item.label}
                                      </span>
                                      <span className="text-[13px] text-[var(--aegis-muted)] mt-0.5 font-normal">{item.sublabel}</span>
                                    </div>
                                    {isChecked ? (
                                      item.id === "locataire" ? (
                                        <Check className="h-4 w-4 stroke-[2.75] shrink-0 text-[var(--aegis-danger-text)]" />
                                      ) : (
                                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-solar text-accent-solar-foreground shrink-0">
                                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                                        </span>
                                      )
                                    ) : (
                                      <ArrowRight className="h-4 w-4 text-[var(--aegis-muted)] shrink-0" />
                                    )}
                                  </button>
                                )
                              })}

                              {ownership === "locataire" && (
                                <div className="p-4 rounded-[8px] bg-[var(--aegis-danger-bg)] border border-[var(--aegis-danger-text)]/25 flex flex-col gap-2.5 text-[13px]">
                                  <span className="font-bold text-[var(--aegis-danger-text)]">
                                    Audit réservé aux propriétaires du bien
                                  </span>
                                  <p className="text-[var(--aegis-ink)] leading-[1.5]">
                                    En Wallonie, les démarches d&apos;installation photovoltaïque et de raccordement réseau ORES / RESA exigent d&apos;être le propriétaire légal du bâtiment. Transmettez ce lien à votre bailleur pour initier l&apos;étude.
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (typeof window !== "undefined" && navigator.clipboard) {
                                        navigator.clipboard.writeText(window.location.origin + "/devis-panneaux-solaires")
                                        setHasCopiedLink(true)
                                        setTimeout(() => setHasCopiedLink(false), 3000)
                                      }
                                    }}
                                    className="w-fit min-h-[40px] px-3.5 py-1.5 rounded-[6px] bg-[var(--aegis-surface)] text-[var(--aegis-ink)] border border-[var(--aegis-border)] text-[13px] font-semibold hover:bg-[var(--aegis-surface-subtle)] flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px]"
                                  >
                                    {hasCopiedLink ? (
                                      <>
                                        <Check className="h-3.5 w-3.5 text-[var(--aegis-availability-text)] stroke-[2.75]" />
                                        <span className="text-[var(--aegis-availability-text)]">Lien copié !</span>
                                      </>
                                    ) : (
                                      <>
                                        <Share2 className="h-3.5 w-3.5 text-[var(--aegis-muted)]" />
                                        <span>Copier le lien pour mon propriétaire</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              )}
                            </motion.fieldset>
                          )}

                          {/* ── ÉTAPE 4 : Toiture & Équipements ── */}
                          {step === 4 && (
                            <motion.fieldset
                              key="step4"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-4 border-none p-0 m-0"
                            >
                              <div className="flex flex-col gap-2">
                                <span className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                  Revêtement de toiture
                                </span>
                                <div className="grid grid-cols-2 gap-2.5">
                                  {ROOF_OPTIONS.map((r) => {
                                    const isChecked = roofType === r.id
                                    return (
                                      <button
                                        type="button"
                                        key={r.id}
                                        onClick={() => setRoofType(r.id)}
                                        className={`min-h-[48px] py-3 px-4 rounded-[8px] border text-[14px] text-left transition-colors duration-150 cursor-pointer flex items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                          ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] font-bold text-[var(--aegis-ink)]"
                                          : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] font-semibold hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50"
                                          }`}
                                      >
                                        <span>{r.label}</span>
                                        {isChecked && (
                                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent-solar text-accent-solar-foreground shrink-0">
                                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                                          </span>
                                        )}
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>

                              <div className="flex flex-col gap-2">
                                <span className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                  Surface de toiture disponible
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  {ROOF_SURFACES.map((s) => {
                                    const isChecked = roofSurface === s.id
                                    return (
                                      <button
                                        type="button"
                                        key={s.id}
                                        onClick={() => setRoofSurface(s.id)}
                                        className={`min-h-[56px] py-3 px-3 rounded-[8px] border text-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                          ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] font-bold text-[var(--aegis-ink)]"
                                          : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50 font-medium"
                                          }`}
                                      >
                                        <span className="text-[15px] font-mono tabular-nums font-bold block text-[var(--aegis-ink)]">{s.label}</span>
                                        <span
                                          className={`text-[12px] font-mono tabular-nums block mt-0.5 ${isChecked ? "text-[var(--aegis-preference-label)] font-semibold" : "text-[var(--aegis-muted)] font-normal"
                                            }`}
                                        >
                                          {s.sublabel}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>

                              <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[13px] font-semibold text-[var(--aegis-ink)] inline-flex items-center gap-1.5">
                                    <BatteryCharging className="h-3.5 w-3.5 text-[var(--aegis-focus)] shrink-0" />
                                    <span>Batterie domestique (stockage)</span>
                                  </span>
                                  <span className="text-[11px] font-medium text-[var(--aegis-muted)]">
                                    Optionnel
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  {BATTERY_OPTIONS.map((b) => {
                                    const isChecked = batteryInterest === b.id
                                    return (
                                      <button
                                        type="button"
                                        key={b.id}
                                        onClick={() => setBatteryInterest(b.id)}
                                        className={`min-h-[54px] py-2.5 px-3 rounded-[8px] border text-center transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${isChecked
                                          ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)] font-bold text-[var(--aegis-ink)]"
                                          : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)] text-[var(--aegis-ink)] hover:bg-[var(--aegis-surface-subtle)] hover:border-[var(--aegis-ink)]/50 font-medium"
                                          }`}
                                      >
                                        <span className="text-[14px] font-bold block text-[var(--aegis-ink)]">
                                          {b.label}
                                        </span>
                                        <span
                                          className={`text-[12px] font-mono tabular-nums block mt-0.5 ${isChecked
                                            ? "text-[var(--aegis-preference-label)] font-semibold"
                                            : "text-[var(--aegis-muted)] font-normal"
                                            }`}
                                        >
                                          {b.sublabel}
                                        </span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            </motion.fieldset>
                          )}

                          {/* ── ÉTAPE 5 : Localisation en Wallonie ou à Bruxelles ── */}
                          {step === 5 && (
                            <motion.fieldset
                              key="step5"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-4 border-none p-0 m-0"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div className="flex flex-col gap-1.5">
                                  <Label htmlFor="postalCode" className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                    Code postal (4 chiffres) <span className="text-[var(--aegis-danger-text)]">*</span>
                                  </Label>
                                  <Input
                                    id="postalCode"
                                    type="text"
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    maxLength={4}
                                    placeholder="ex. 4000 ou 1180"
                                    value={postalCode}
                                    onChange={(e) => handlePostalCodeChange(e.target.value)}
                                    className={`h-[46px] rounded-[6px] font-mono tabular-nums text-[16px] sm:text-[15px] bg-[var(--aegis-surface)] text-[var(--aegis-ink)] placeholder:text-[var(--aegis-muted)]/85 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] focus-visible:ring-0 ${showPostalCodeError
                                      ? "border-[var(--aegis-danger-text)] bg-[var(--aegis-danger-bg)]/40 focus-visible:border-[var(--aegis-danger-text)]"
                                      : "border-[var(--aegis-input-border)] focus-visible:border-[var(--aegis-ink)]"
                                      }`}
                                  />
                                  {showPostalCodeError && (
                                    <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                      {isUnsupportedCompleteCp
                                        ? "Zone hors couverture (Bruxelles 1000-1299 et Wallonie 1300-1499, 4000-7999 requis)."
                                        : "Code postal requis (4 chiffres, Wallonie ou Bruxelles)."}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-col gap-1.5">
                                  <Label htmlFor="city" className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                    Commune / Localité
                                  </Label>
                                  <BelgianLocalityField
                                    id="city"
                                    postalCode={cleanedPostalCode}
                                    value={city}
                                    onChange={setCity}
                                    placeholder="ex. Wavre / Uccle / Namur"
                                    editorial
                                  />
                                </div>
                              </div>

                              {supportedProvinceKey && (
                                <div className="px-3.5 py-3 rounded-[8px] bg-[var(--aegis-availability-bg)] border border-[var(--aegis-border)] flex flex-col gap-1.5">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[13px] text-[var(--aegis-availability-text)] font-medium flex items-center gap-2">
                                      <MapPin className="h-4 w-4 shrink-0" />
                                      <span>Secteur détecté</span>
                                    </span>
                                    <span className="font-mono tabular-nums text-[13px] font-semibold text-[var(--aegis-availability-text)]">
                                      {getProvinceDisplayLabel(supportedProvinceKey)} · Artisans RESCERT actifs
                                    </span>
                                  </div>
                                  {supportedProvinceKey === "bruxelles" && (
                                    <p className="text-[12px] text-[var(--aegis-availability-text)]/90 leading-[1.4]">
                                      Région bruxelloise : éligible aux <strong className="font-semibold">Certificats Verts Brugel</strong>
                                      {(b2cCalc.estimatedBrusselsCvPerYearEur ?? 0) > 0 && (
                                        <>
                                          {" "}
                                          (~<span className="font-mono tabular-nums font-bold">{(b2cCalc.estimatedBrusselsCvPerYearEur ?? 0).toLocaleString("fr-BE")} € / an</span> estimés sur <span className="font-mono tabular-nums">10</span> ans).
                                        </>
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}

                              {isUnsupportedCompleteCp && (
                                <div
                                  role="alert"
                                  className="p-3.5 rounded-[8px] bg-[var(--aegis-danger-bg)] border border-[var(--aegis-danger-text)]/25 flex items-start gap-2.5 text-[var(--aegis-danger-text)]"
                                >
                                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                                  <div className="flex flex-col gap-0.5 text-[13px] leading-[1.45]">
                                    <span className="font-bold">Zone non couverte ({cleanedPostalCode})</span>
                                    <span className="text-[var(--aegis-ink)]">
                                      Notre comparateur RESCERT intervient à Bruxelles (<span className="font-mono tabular-nums font-semibold">1000-1299</span>) et en Wallonie (
                                      <span className="font-mono tabular-nums font-semibold">1300-1499</span> et{" "}
                                      <span className="font-mono tabular-nums font-semibold">4000-7999</span>).
                                    </span>
                                  </div>
                                </div>
                              )}
                            </motion.fieldset>
                          )}

                          {/* ── ÉTAPE 6 : Coordonnées 6A -> Enrichissement & OTP 6B ── */}
                          {step === 6 && (
                            <motion.fieldset
                              key="step6"
                              initial={{ opacity: 0, x: 8 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ duration: 0.18 }}
                              className="flex flex-col gap-4 border-none p-0 m-0"
                            >
                              {isStep6BActive || phoneOtp.challenge.active ? (
                                <div className="flex flex-col gap-4">
                                  {createdLeadId && !addressEnriched && !addressSkipped && (
                                    <div className="rounded-[10px] border border-[var(--aegis-border)] bg-[var(--aegis-summary)] p-4 flex flex-col gap-3">
                                      <div className="flex flex-col gap-1">
                                        <span className="inline-flex w-fit items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold bg-[var(--aegis-availability-bg)] text-[var(--aegis-availability-text)] border border-[var(--aegis-border)]">
                                          <Check className="h-3 w-3 shrink-0" />
                                          <span>Dossier enregistré · affinez votre étude satellite (optionnel)</span>
                                        </span>
                                        <h3 className="text-[14px] font-bold text-[var(--aegis-ink)] pt-0.5">
                                          Rue et numéro de l&apos;habitation à équiper
                                        </h3>
                                        <p className="text-[12px] text-[var(--aegis-muted)] leading-[1.4]">
                                          Permet aux installateurs RESCERT de vérifier l&apos;ensoleillement exact via vue satellite avant même de vous appeler.
                                        </p>
                                      </div>

                                      <BelgianStreetNumberFields
                                        streetId="address"
                                        houseId="address-number"
                                        value={address}
                                        onChange={(val) => {
                                          setAddress(val)
                                          if (addressEnrichError) setAddressEnrichError(null)
                                        }}
                                        postalCode={cleanedPostalCode}
                                        city={city}
                                        onSuggestionSelect={(s) => {
                                          if (
                                            s.section &&
                                            (!city.trim() ||
                                              city.trim().toLowerCase() === s.city.toLowerCase())
                                          ) {
                                            setCity(s.section)
                                          }
                                        }}
                                        showError={Boolean(addressEnrichError) && !isAddressValid}
                                        required={false}
                                        requireHouseNumber
                                        inputHeightClass="h-[44px]"
                                        editorial
                                      />
                                      {addressEnrichError && (
                                        <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                          {addressEnrichError}
                                        </p>
                                      )}
                                      <div className="flex flex-wrap items-center gap-2 pt-1">
                                        <button
                                          type="button"
                                          onClick={handleEnrichAddress}
                                          disabled={isSavingAddressEnrichment}
                                          className="min-h-[40px] px-4 py-2 rounded-[6px] bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground border border-[var(--aegis-preference-accent)] font-bold text-[13px] cursor-pointer inline-flex items-center gap-1.5"
                                        >
                                          {isSavingAddressEnrichment ? (
                                            <>
                                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                              <span>Calcul satellite…</span>
                                            </>
                                          ) : (
                                            <>
                                              <Check className="h-3.5 w-3.5" />
                                              <span>Enrichir mon dossier</span>
                                            </>
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setAddressSkipped(true)
                                            if (!phoneOtp.challenge.active) {
                                              finishSubmissionSuccess()
                                            }
                                          }}
                                          className="min-h-[40px] px-3 py-2 rounded-[6px] text-[12px] font-medium text-[var(--aegis-muted)] hover:text-[var(--aegis-ink)] cursor-pointer"
                                        >
                                          Passer cette étape →
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {addressEnriched && (
                                    <div className="rounded-[8px] border border-[var(--aegis-border)] bg-[var(--aegis-availability-bg)] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--aegis-availability-text)] flex items-center gap-2">
                                      <Check className="h-4 w-4 shrink-0" />
                                      <span>Adresse validée et étude satellite attachée à votre dossier.</span>
                                    </div>
                                  )}

                                  {phoneOtp.challenge.active ? (
                                    <PhoneOtpVerificationCard
                                      challenge={phoneOtp.challenge}
                                      cooldown={phoneOtp.cooldown}
                                      onCodeChange={phoneOtp.setCode}
                                      onVerify={async (codeOverride) => {
                                        const check = await phoneOtp.submitCode(
                                          phoneValidation.normalized,
                                          codeOverride,
                                          {
                                            leadId: createdLeadId,
                                            sessionId: sessionIdRef.current,
                                          }
                                        )
                                        if (check.ok) {
                                          finishSubmissionSuccess()
                                        }
                                      }}
                                      onResend={async (channel) => {
                                        const parts = fullName.trim()
                                          ? fullName.trim().split(/\s+/)
                                          : [firstName.trim(), lastName.trim()]
                                        await phoneOtp.sendOtpRequest({
                                          phone: phoneValidation.normalized,
                                          segment: "B2C",
                                          email: email.trim().toLowerCase(),
                                          firstName: parts[0] || firstName.trim(),
                                          lastName: parts.slice(1).join(" ") || lastName.trim(),
                                          postalCode: postalCode.trim(),
                                          channel,
                                          fax_number,
                                          form_opened_at: formOpenedAt.current,
                                          leadId: createdLeadId || undefined,
                                          sessionId: sessionIdRef.current,
                                        })
                                      }}
                                      onEditPhone={() => {
                                        phoneOtp.resetOtp()
                                        setIsStep6BActive(false)
                                      }}
                                      onSkip={() => {
                                        phoneOtp.skipOtp()
                                        finishSubmissionSuccess()
                                      }}
                                      editorial
                                      submitLabel="Confirmer et finaliser en priorité"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={finishSubmissionSuccess}
                                      className="w-full min-h-[46px] py-2.5 px-5 rounded-[6px] bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground border border-[var(--aegis-preference-accent)] font-bold text-[14px] cursor-pointer flex items-center justify-center gap-2"
                                    >
                                      <span>Voir le récapitulatif de ma mise en concurrence</span>
                                      <ArrowRight className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <>
                                  {/* ── RAPPEL VISUEL COMPACT : Estimation personnalisée & Mise en concurrence (-18 %) ── */}
                                  <div className="bg-[var(--aegis-summary)] border border-[var(--aegis-preference-accent)]/50 rounded-[8px] px-3 py-2.5 text-[var(--aegis-ink)] flex flex-col gap-2 min-w-0">
                                    <div className="flex flex-col gap-2 min-w-0">
                                      <div className="flex items-start gap-2 text-[12px] sm:text-[13px] font-bold text-[var(--aegis-ink)] leading-snug">
                                        <span className="mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded-full bg-accent-solar text-accent-solar-foreground shrink-0">
                                          <Check className="h-3 w-3 stroke-[3]" />
                                        </span>
                                        <span>
                                          <span className="font-mono tabular-nums">3</span> installateurs RESCERT sélectionnés (<span className="font-mono tabular-nums">{postalCode}</span>{city ? ` ${city}` : ""})
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                        <span className="px-2 py-0.5 rounded-[5px] bg-[var(--aegis-availability-bg)] border border-[var(--aegis-border)] text-[11px] font-mono tabular-nums text-[var(--aegis-availability-text)] font-bold whitespace-nowrap">
                                          ~{Math.round(b2cCalc.annualSavings).toLocaleString("fr-BE")} € / an
                                        </span>
                                        <span className="px-2 py-0.5 rounded-[5px] bg-[var(--aegis-preference-bg)] border border-[var(--aegis-preference-accent)]/40 text-[11px] font-mono tabular-nums text-[var(--aegis-preference-label)] font-bold whitespace-nowrap">
                                          env. {b2cCalc.installedPowerKwc} kWc
                                        </span>
                                        {supportedProvinceKey === "bruxelles" && (b2cCalc.estimatedBrusselsCvPerYearEur ?? 0) > 0 && (
                                          <span className="px-2 py-0.5 rounded-[5px] bg-[var(--aegis-availability-bg)] border border-[var(--aegis-border)] text-[11px] font-mono tabular-nums text-[var(--aegis-availability-text)] font-bold whitespace-nowrap">
                                            +{(b2cCalc.estimatedBrusselsCvPerYearEur ?? 0).toLocaleString("fr-BE")} € CV/an
                                          </span>
                                        )}
                                        {batteryInterest === "oui" && (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[5px] bg-[var(--aegis-preference-bg)] border border-[var(--aegis-preference-accent)]/50 text-[11px] text-[var(--aegis-preference-label)] font-bold whitespace-nowrap">
                                            <BatteryCharging className="h-3 w-3 shrink-0" />
                                            <span>+ Batterie domestique</span>
                                          </span>
                                        )}
                                        <span className="px-2 py-0.5 rounded-[5px] bg-accent-solar text-accent-solar-foreground text-[11px] font-mono tabular-nums font-bold whitespace-nowrap">
                                          -18 % en concurrence
                                        </span>
                                      </div>
                                    </div>
                                    <p className="text-[11px] text-[var(--aegis-muted)] leading-[1.4]">
                                      Aegis Solaire défend votre budget : ces <span className="font-mono tabular-nums font-semibold text-[var(--aegis-ink)]">3</span> artisans savent qu&apos;ils sont comparés sur un cahier des charges Tier-1 strict.
                                    </p>
                                  </div>

                                  {/* ── 6A : Uniquement 3 champs + Consentement (0 friction adresse bloquante) ── */}
                                  <div className="flex flex-col gap-3">
                                    {/* Champ 1 : fullName */}
                                    <div className="flex flex-col gap-1.5">
                                      <Label htmlFor="fullName" className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                        Prénom et nom <span className="text-[var(--aegis-danger-text)]">*</span>
                                      </Label>
                                      <Input
                                        id="fullName"
                                        name="name"
                                        autoComplete="name"
                                        placeholder="ex. Jean Dupont"
                                        value={fullName}
                                        onChange={(e) => {
                                          setFullName(e.target.value)
                                          const parts = e.target.value.trim().split(/\s+/)
                                          if (parts[0]) setFirstName(parts[0])
                                          if (parts.length > 1) setLastName(parts.slice(1).join(" "))
                                        }}
                                        className={`h-[46px] rounded-[6px] text-[16px] sm:text-[14px] bg-[var(--aegis-surface)] text-[var(--aegis-ink)] placeholder:text-[var(--aegis-muted)]/85 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] focus-visible:ring-0 ${showFullNameError
                                          ? "border-[var(--aegis-danger-text)] bg-[var(--aegis-danger-bg)]/40 focus-visible:border-[var(--aegis-danger-text)]"
                                          : "border-[var(--aegis-input-border)] focus-visible:border-[var(--aegis-ink)]"
                                          }`}
                                      />
                                      {showFullNameError && (
                                        <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                          {fullNameErr || "Indiquez votre prénom et votre nom."}
                                        </p>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                      {/* Champ 2 : GSM belge */}
                                      <div className="flex flex-col gap-1.5">
                                        <Label htmlFor="phone" className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                          Numéro de GSM <span className="text-[var(--aegis-danger-text)]">*</span>
                                        </Label>
                                        <Input
                                          id="phone"
                                          type="tel"
                                          inputMode="tel"
                                          name="tel"
                                          autoComplete="tel"
                                          placeholder="0470 12 34 56"
                                          value={phone}
                                          onChange={(e) => setPhone(e.target.value)}
                                          onFocus={(e) =>
                                            setTimeout(
                                              () => e.target.scrollIntoView({ behavior: "smooth", block: "center" }),
                                              300
                                            )
                                          }
                                          className={`h-[46px] rounded-[6px] font-mono tabular-nums text-[16px] sm:text-[14px] bg-[var(--aegis-surface)] text-[var(--aegis-ink)] placeholder:text-[var(--aegis-muted)]/85 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] focus-visible:ring-0 ${showPhoneError
                                            ? "border-[var(--aegis-danger-text)] bg-[var(--aegis-danger-bg)]/40 focus-visible:border-[var(--aegis-danger-text)]"
                                            : "border-[var(--aegis-input-border)] focus-visible:border-[var(--aegis-ink)]"
                                            }`}
                                        />
                                        {showPhoneError ? (
                                          <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                            {phoneErr || "Numéro belge requis (format 04XX XX XX XX)."}
                                          </p>
                                        ) : (
                                          <span className="text-[11px] text-[var(--aegis-muted)]">
                                            Arrêt des SMS en <span className="font-mono tabular-nums">1</span> clic à tout moment.
                                          </span>
                                        )}
                                      </div>

                                      {/* Champ 3 : email avec capture silencieuse onBlur */}
                                      <div className="flex flex-col gap-1.5">
                                        <Label htmlFor="email" className="text-[13px] font-semibold text-[var(--aegis-ink)]">
                                          Adresse e-mail <span className="text-[var(--aegis-danger-text)]">*</span>
                                        </Label>
                                        <Input
                                          id="email"
                                          type="email"
                                          inputMode="email"
                                          name="email"
                                          autoComplete="email"
                                          placeholder="nom@exemple.be"
                                          value={email}
                                          onChange={(e) => setEmail(e.target.value)}
                                          onBlur={handleEmailBlur}
                                          className={`h-[46px] rounded-[6px] text-[16px] sm:text-[14px] bg-[var(--aegis-surface)] text-[var(--aegis-ink)] placeholder:text-[var(--aegis-muted)]/85 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] focus-visible:ring-0 ${showEmailError
                                            ? "border-[var(--aegis-danger-text)] bg-[var(--aegis-danger-bg)]/40 focus-visible:border-[var(--aegis-danger-text)]"
                                            : "border-[var(--aegis-input-border)] focus-visible:border-[var(--aegis-ink)]"
                                            }`}
                                        />
                                        {showEmailError ? (
                                          <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                            {emailErr}
                                          </p>
                                        ) : (
                                          <span className="text-[11px] text-[var(--aegis-muted)]">
                                            Pour recevoir votre synthèse et vos devis.
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* ── Pilule Bouclier Aegis compacte + Toggle de personnalisation ── */}
                                  <div className="rounded-[8px] border border-[var(--aegis-border)] bg-[var(--aegis-surface-subtle)] p-2.5 flex flex-col gap-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="text-[11.5px] font-semibold text-[var(--aegis-ink)] flex items-center gap-1.5">
                                        <ShieldCheck className="h-3.5 w-3.5 text-[var(--aegis-focus)] shrink-0" />
                                        <span>
                                          Bouclier actif : {contactPreference === "written_first" ? "écrit d'abord" : "appel direct"} ·{" "}
                                          <span className="font-mono tabular-nums">
                                            {allocationMode === "single_vetted" ? "1" : "3"}
                                          </span>{" "}
                                          {allocationMode === "single_vetted" ? "artisan" : "artisans RESCERT"} · arrêt <span className="font-mono tabular-nums">1</span> clic
                                        </span>
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setShowShieldPreferences((prev) => !prev)}
                                        className="text-[11px] font-semibold text-[var(--aegis-link)] hover:text-[var(--aegis-ink)] inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <SlidersHorizontal className="h-3 w-3" />
                                        <span>Personnaliser</span>
                                        {showShieldPreferences ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                      </button>
                                    </div>

                                    {showShieldPreferences && (
                                      <div className="flex flex-col gap-3 pt-2 border-t border-[var(--aegis-divider)]">
                                        {/* Sélecteur 1 : written_first vs direct_call */}
                                        <div className="flex flex-col gap-1.5">
                                          <Label className="text-[12px] font-semibold text-[var(--aegis-ink)]">
                                            Premier contact souhaité
                                          </Label>
                                          <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <button
                                              type="button"
                                              role="radio"
                                              aria-checked={contactPreference === "written_first"}
                                              onClick={() => setContactPreference("written_first")}
                                              className={`p-2.5 rounded-[8px] border text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1 ${contactPreference === "written_first"
                                                ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)]"
                                                : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)]"
                                                }`}
                                            >
                                              <span className="text-[12px] font-bold text-[var(--aegis-ink)]">Écrit d&apos;abord (Recommandé)</span>
                                              <span className="text-[11px] text-[var(--aegis-muted)]">Offres par e-mail/SMS avant appel.</span>
                                            </button>
                                            <button
                                              type="button"
                                              role="radio"
                                              aria-checked={contactPreference === "direct_call"}
                                              onClick={() => setContactPreference("direct_call")}
                                              className={`p-2.5 rounded-[8px] border text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1 ${contactPreference === "direct_call"
                                                ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)]"
                                                : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)]"
                                                }`}
                                            >
                                              <span className="text-[12px] font-bold text-[var(--aegis-ink)]">Appel direct</span>
                                              <span className="text-[11px] text-[var(--aegis-muted)]">Appel pour planifier l&apos;étude.</span>
                                            </button>
                                          </div>
                                        </div>

                                        {/* Sélecteur 2 : shared_3 vs single_vetted */}
                                        <div className="flex flex-col gap-1.5">
                                          <Label className="text-[12px] font-semibold text-[var(--aegis-ink)]">
                                            Mode de mise en concurrence
                                          </Label>
                                          <div role="radiogroup" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                            <button
                                              type="button"
                                              role="radio"
                                              aria-checked={allocationMode === "shared_3"}
                                              onClick={() => setAllocationMode("shared_3")}
                                              className={`p-2.5 rounded-[8px] border text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1 ${allocationMode === "shared_3"
                                                ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)]"
                                                : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)]"
                                                }`}
                                            >
                                              <span className="text-[12px] font-bold text-[var(--aegis-ink)]">3 offres comparées (-18 % moy.)</span>
                                              <span className="text-[11px] text-[var(--aegis-muted)]">Compétition RESCERT sur matériel Tier-1.</span>
                                            </button>
                                            <button
                                              type="button"
                                              role="radio"
                                              aria-checked={allocationMode === "single_vetted"}
                                              onClick={() => setAllocationMode("single_vetted")}
                                              className={`p-2.5 rounded-[8px] border text-left transition-colors duration-150 cursor-pointer flex flex-col gap-1 ${allocationMode === "single_vetted"
                                                ? "border-2 border-[var(--aegis-preference-accent)] bg-[var(--aegis-preference-bg)]"
                                                : "border-[var(--aegis-input-border)]/45 bg-[var(--aegis-surface)]"
                                                }`}
                                            >
                                              <span className="text-[12px] font-bold text-[var(--aegis-ink)]">1 installateur + Barème 2026</span>
                                              <span className="text-[11px] text-[var(--aegis-muted)]">1 interlocuteur unique sélectionné.</span>
                                            </button>
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {/* Consentement RGPD conforme APD & modale réseau */}
                                  <div className="flex flex-col gap-1.5 pt-1 border-t border-[var(--aegis-divider)]">
                                    <label className="flex items-start gap-2.5 cursor-pointer">
                                      <Checkbox
                                        id="partnerConsent"
                                        checked={partnerConsent}
                                        onCheckedChange={(c) => setPartnerConsent(c === true)}
                                        className="mt-0.5 border-[var(--aegis-input-border)] data-[state=checked]:bg-[var(--aegis-ink)] data-[state=checked]:border-[var(--aegis-ink)] focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px]"
                                      />
                                      <span className="text-[12px] text-[var(--aegis-muted)] leading-[1.45]">
                                        J&apos;accepte de recevoir gratuitement{" "}
                                        {allocationMode === "single_vetted" ? (
                                          <>
                                            <span className="font-mono tabular-nums font-semibold text-[var(--aegis-ink)]">1</span>{" "}
                                            étude prioritaire d&apos;un installateur RESCERT
                                          </>
                                        ) : (
                                          <>
                                            jusqu&apos;à{" "}
                                            <span className="font-mono tabular-nums font-semibold text-[var(--aegis-ink)]">3</span>{" "}
                                            devis d&apos;installateurs RESCERT
                                          </>
                                        )}{" "}
                                        {province === "bruxelles" ? (
                                          <span className="font-semibold text-[var(--aegis-ink)]">à Bruxelles-Capitale</span>
                                        ) : (
                                          <>
                                            en province de{" "}
                                            <span className="font-semibold text-[var(--aegis-ink)]">
                                              {getProvinceDisplayLabel(province)}
                                            </span>
                                          </>
                                        )}{" "}
                                        (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.preventDefault()
                                            e.stopPropagation()
                                            setIsNetworkModalOpen(true)
                                          }}
                                          className="underline underline-offset-4 text-[var(--aegis-link)] font-semibold hover:text-[var(--aegis-ink)] inline cursor-pointer"
                                        >
                                          voir le réseau
                                        </button>
                                        ) selon la{" "}
                                        <Link
                                          href="/politique-confidentialite"
                                          target="_blank"
                                          className="underline underline-offset-4 text-[var(--aegis-link)] font-semibold hover:text-[var(--aegis-ink)]"
                                        >
                                          politique RGPD
                                        </Link>
                                        .
                                      </span>
                                    </label>
                                    <p className="text-[11px] text-[var(--aegis-muted)]">
                                      Déjà un devis ailleurs ?{" "}
                                      <Link
                                        href="/verifier-mon-devis"
                                        className="underline underline-offset-4 text-[var(--aegis-link)] font-semibold hover:text-[var(--aegis-ink)]"
                                      >
                                        Contrôle gratuit avant acompte →
                                      </Link>
                                    </p>
                                    {showConsentError && (
                                      <p className="text-[12px] text-[var(--aegis-danger-text)] font-medium" role="alert">
                                        Veuillez accepter ces conditions pour valider votre demande.
                                      </p>
                                    )}
                                  </div>
                                </>
                              )}

                              {errorMessage && (
                                <div
                                  role="alert"
                                  className="p-3 rounded-[8px] bg-[var(--aegis-danger-bg)] border border-[var(--aegis-danger-text)]/25 text-[13px] text-[var(--aegis-danger-text)] font-medium"
                                >
                                  {errorMessage}
                                </div>
                              )}
                            </motion.fieldset>
                          )}

                        </AnimatePresence>

                        {/* ── BARRE DE NAVIGATION INFÉRIEURE ── */}
                        {!(isStep6BActive || phoneOtp.challenge.active) && (
                          <div className="pt-2.5 sm:pt-4 border-t border-[var(--aegis-divider)] flex flex-col gap-2 sm:gap-3 mt-0.5 sm:mt-1">
                            {!(step === 1 && !consumption) && (
                              <div
                                className={
                                  step === totalSteps
                                    ? "flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3"
                                    : "flex items-center justify-between gap-3"
                                }
                              >
                                {step > 1 ? (
                                  <button
                                    type="button"
                                    onClick={handleBack}
                                    disabled={isSubmitting}
                                    className={`min-h-[46px] h-auto py-2.5 px-5 rounded-[6px] border border-[var(--aegis-border)] bg-[var(--aegis-surface)] hover:bg-[var(--aegis-surface-subtle)] text-[var(--aegis-ink)] font-semibold text-[14px] transition-colors duration-150 cursor-pointer flex items-center justify-center gap-2 shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] ${step === totalSteps ? "w-full sm:w-auto" : ""
                                      }`}
                                  >
                                    <ArrowLeft className="h-4 w-4" />
                                    <span>Retour</span>
                                  </button>
                                ) : (
                                  <div />
                                )}

                                {step < totalSteps ? (
                                  <button
                                    type="button"
                                    onClick={handleNext}
                                    disabled={!isStepValid()}
                                    className="min-h-[46px] h-auto py-2.5 px-7 sm:px-8 rounded-[6px] bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground border border-[var(--aegis-preference-accent)] font-bold text-[15px] transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:bg-[var(--aegis-surface-subtle)] disabled:text-[var(--aegis-muted)] disabled:border-[var(--aegis-border)] disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px]"
                                  >
                                    <span>Suivant</span>
                                    <ArrowRight className="h-4 w-4" />
                                  </button>
                                ) : (
                                  <button
                                    type="submit"
                                    disabled={isSubmitting}
                                    className="w-full sm:flex-1 min-h-[48px] h-auto py-3 px-4 sm:px-5 rounded-[6px] bg-accent-solar hover:bg-accent-solar/90 disabled:opacity-65 text-accent-solar-foreground border border-[var(--aegis-preference-accent)] font-bold text-[15px] leading-snug transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer text-center focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px]"
                                  >
                                    {isSubmitting ? (
                                      <>
                                        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                                        <span>Envoi de votre demande…</span>
                                      </>
                                    ) : (
                                      <>
                                        <span>Activer ma mise en concurrence gratuite</span>
                                        <ArrowRight className="h-4 w-4 shrink-0" />
                                      </>
                                    )}
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Mention de réassurance sous les boutons */}
                            {step === totalSteps ? (
                              <p className="text-center text-[12px] text-[var(--aegis-muted)] pt-0.5 leading-[1.45]">
                                <Lock className="inline-block h-3.5 w-3.5 text-accent-solar align-[-2px] mr-1.5" aria-hidden="true" />
                                <span>
                                  Charte Aegis Solaire : dossier transmis exclusivement aux <span className="font-mono tabular-nums">3</span> installateurs RESCERT retenus pour votre secteur. Zéro centre d&apos;appels, arrêt en <span className="font-mono tabular-nums">1</span> clic.
                                </span>
                              </p>
                            ) : (
                              <p className="text-center text-[12px] text-[var(--aegis-muted)] pt-0.5 leading-[1.45]">
                                <Lock className="inline-block h-3.5 w-3.5 text-accent-solar align-[-2px] mr-1.5" aria-hidden="true" />
                                <span>
                                  <span className="font-mono tabular-nums">100 %</span> gratuit &amp; sans engagement · Pas de spam
                                </span>
                              </p>
                            )}
                          </div>
                        )}

                      </form>
                    </>
                  )}
                </>
              ) : (
                /* ── Écran de Succès : Confirmation Institutionnelle ── */
                <div className="p-4 sm:p-6 text-center flex flex-col items-center gap-4">
                  <div className="h-12 w-12 rounded-[14px] bg-[var(--aegis-preference-bg)] text-[var(--aegis-preference-accent)] border border-[var(--aegis-preference-accent)]/40 flex items-center justify-center">
                    <Check className="h-6 w-6 stroke-[2.75]" />
                  </div>
                  <div>
                    <h2 className="text-[22px] sm:text-[24px] font-bold text-[var(--aegis-ink)] tracking-[-0.02em] leading-[1.2]">
                      Votre mise en concurrence est lancée
                    </h2>
                    <p className="text-[14px] text-[var(--aegis-muted)] max-w-md mx-auto leading-[1.5] mt-1.5">
                      Merci <strong className="text-[var(--aegis-ink)]">{firstName}</strong>. Aegis Solaire agit de votre côté{" "}
                      {province === "bruxelles" ? (
                        <strong className="text-[var(--aegis-ink)]">à Bruxelles-Capitale</strong>
                      ) : (
                        <>
                          en province de <strong className="text-[var(--aegis-ink)]">{getProvinceDisplayLabel(province)}</strong>
                        </>
                      )}{" "}
                      : nous mettons jusqu&apos;à{" "}
                      <span className="font-mono tabular-nums font-semibold text-[var(--aegis-ink)]">3</span> installateurs certifiés RESCERT en compétition sur votre dossier pour vous obtenir le meilleur prix, sans aucun compromis sur la qualité.
                    </p>
                  </div>

                  <div className="bg-[var(--aegis-summary)] border border-[var(--aegis-border)] rounded-[8px] p-4 text-left max-w-md w-full flex flex-col gap-2.5 text-[13px]">
                    <p className="font-semibold text-[var(--aegis-ink)] flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5 text-accent-solar shrink-0" />
                      <span>
                        Prochaines étapes (sous{" "}
                        <span className="font-mono tabular-nums font-bold text-[var(--aegis-ink)]">48 h</span>)
                      </span>
                    </p>
                    <ul className="flex flex-col gap-1.5 text-[var(--aegis-muted)] list-disc pl-5 leading-[1.45]">
                      <li>
                        Mise en concurrence de jusqu&apos;à{" "}
                        <span className="font-mono tabular-nums font-bold text-[var(--aegis-ink)]">3</span> installateurs agréés RESCERT de votre région : sachant qu&apos;ils sont comparés, ils réduisent d&apos;eux-mêmes leur marge commerciale dès la première offre.
                      </li>
                      <li>
                        Cahier des charges qualité verrouillé (matériel Tier-1, conformité RGIE et garantie décennale) pour une installation irréprochable.
                      </li>
                      <li>
                        Désinscription en <span className="font-mono tabular-nums font-bold text-[var(--aegis-ink)]">1</span> clic incluse dans chaque SMS et e-mail : vous restez seul décisionnaire.
                      </li>
                    </ul>
                  </div>

                  <div className="rounded-[8px] border border-[var(--aegis-preference-accent)]/50 bg-[var(--aegis-preference-bg)] p-4 text-left max-w-md w-full flex flex-col gap-2 text-[13px]">
                    <p className="font-bold text-[var(--aegis-ink)] flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[var(--aegis-focus)] shrink-0" />
                      <span>Bouclier Avant Acompte — Contrôle gratuit de vos devis</span>
                    </p>
                    <p className="text-[12px] text-[var(--aegis-ink)]/85 leading-[1.45]">
                      Dès que vous recevez vos propositions, transmettez-nous votre devis préféré avant de verser le moindre acompte : nos auditeurs vérifient gratuitement le prix au kWc, les marques Tier-1 et l&apos;absence de clause abusive.
                    </p>
                    <Link
                      href="/verifier-mon-devis"
                      className="inline-flex w-fit items-center gap-1.5 text-[12.5px] font-bold text-[var(--aegis-link)] underline underline-offset-4 hover:text-[var(--aegis-ink)]"
                    >
                      <span>Faire contrôler un devis gratuitement →</span>
                    </Link>
                  </div>

                  <div className="pt-2">
                    <Link
                      href="/"
                      className="inline-flex items-center gap-2 text-[13px] font-semibold text-[var(--aegis-link)] underline underline-offset-4 hover:text-[var(--aegis-ink)] focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px] rounded-[5px]"
                    >
                      Retourner sur la page d&apos;accueil
                    </Link>
                  </div>
                </div>
              )}

            </div>
          </div>

        </div>
      </main>

      {/* ── FOOTER DISCRET PLEIN ÉCRAN : Mentions légales obligatoires ── */}
      <footer className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-muted-foreground border-t border-border/40">
        <p className="font-mono text-[11px] text-center sm:text-left">
          Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique
        </p>

        <div className="flex items-center gap-4 font-medium">
          <Link href="/mentions-legales" className="hover:text-foreground transition-colors">
            Mentions légales
          </Link>
          <Link href="/politique-confidentialite" className="hover:text-foreground transition-colors">
            Politique de confidentialité
          </Link>
          <Link href="/cgv" className="hover:text-foreground transition-colors">
            CGV
          </Link>
        </div>
      </footer>

      {/* ── MODALE "COMMENT ÇA MARCHE ?" ── */}
      {isHowItWorksOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-foreground/60 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div className="relative bg-card border border-border rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-xl flex flex-col gap-4">
            <button
              onClick={() => setIsHowItWorksOpen(false)}
              className="absolute top-4 right-4 h-8 w-8 rounded-xl bg-secondary text-muted-foreground hover:text-foreground hover:bg-secondary/80 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Fermer la boîte de dialogue"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex flex-col gap-1">
              <span className="font-mono text-xs uppercase tracking-wider text-accent font-semibold">
                Méthode Aegis Solaire · De votre côté
              </span>
              <h3 className="text-lg sm:text-xl font-bold text-foreground font-heading">
                Comment fonctionne la mise en concurrence ?
              </h3>
              <p className="text-xs text-muted-foreground">
                Aegis Solaire organise la compétition entre installateurs pour vous obtenir le meilleur prix à qualité maximale (<span className="font-mono tabular-nums">100 %</span> gratuit et sans engagement).
              </p>
            </div>

            <ol className="flex flex-col gap-2.5 list-none p-0 m-0">
              {[
                {
                  step: "01",
                  title: (
                    <>
                      Remplissez votre demande en <span className="font-mono tabular-nums">45 s</span>
                    </>
                  ),
                  desc: "Indiquez votre toiture, commune et consommation approximative. Aucune carte bancaire requise.",
                },
                {
                  step: "02",
                  title: "Mise en concurrence d'installateurs RESCERT locaux",
                  desc: (
                    <>
                      Nos partenaires savent qu&apos;ils sont mis en compétition à armes égales via Aegis Solaire (ce qui fait baisser les tarifs de{" "}
                      <span className="font-mono tabular-nums font-semibold text-foreground">-18 %</span> en moyenne), tandis que notre charte verrouille la qualité RESCERT &amp; Tier-1.
                    </>
                  ),
                },
                {
                  step: "03",
                  title: (
                    <>
                      Comparez jusqu&apos;à <span className="font-mono tabular-nums">3</span> devis et gardez le meilleur prix
                    </>
                  ),
                  desc: "Vous recevez les offres détaillées sans aucun compromis technique et choisissez librement la proposition la plus avantageuse — ou aucune.",
                },
              ].map((item) => (
                <li key={item.step} className="flex items-start gap-3 p-3 rounded-xl bg-secondary/50 border border-border">
                  <span className="font-mono tabular-nums text-xs font-bold text-accent-solar px-2 py-0.5 rounded-md bg-accent-solar/10 shrink-0 mt-0.5">
                    {item.step}
                  </span>
                  <div className="flex flex-col">
                    <strong className="text-xs sm:text-sm font-semibold text-foreground">{item.title}</strong>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="pt-1 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsHowItWorksOpen(false)
                  scrollToForm()
                }}
                className="w-full py-3 px-5 rounded-xl bg-accent-solar text-accent-solar-foreground hover:bg-accent-solar/90 font-bold text-sm transition-colors duration-150 shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Faire ma demande gratuite</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODALE RÉSEAU & CRITÈRES RESCERT (Lot indivisible 3 installateurs) ── */}
      <NetworkPartnersModal
        open={isNetworkModalOpen}
        onOpenChange={setIsNetworkModalOpen}
        province={province}
      />

    </div>
  )
}
