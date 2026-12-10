"use client"

import { useEffect, useState } from "react"
import { motion } from "framer-motion"
import { Check, Loader2, ShieldCheck, ArrowRight } from "lucide-react"

export interface CompetitionInterstitialProps {
  postalCode: string
  city: string
  province: string
  roofType: string
  estimatedKwc: number
  onComplete: () => void
}

const ROOF_TYPE_LABELS: Record<string, string> = {
  tuiles: "Toiture en tuiles",
  ardoises: "Toiture en ardoises",
  plat_epdm: "Toit plat (EPDM)",
  plat: "Toit plat (EPDM)",
  bac_acier: "Toiture bac acier",
  zinc_autre: "Toiture zinc / autre",
  fibrociment_amiante: "Toiture fibrociment",
  autre: "Autre toiture / pose au sol",
}

/**
 * Interstitiel compact « Labor Illusion » ultra-rapide (1 350 ms) :
 * - Prouve visuellement le travail de sélection et de mise en concurrence Aegis Solaire
 * - Tient 100 % above-the-fold sur mobile 375x667
 * - Bouton CTA immédiatement actif dès 0 ms (jamais bloqué)
 */
export function CompetitionInterstitial({
  postalCode,
  city,
  province,
  roofType,
  estimatedKwc,
  onComplete,
}: CompetitionInterstitialProps) {
  const [stage, setStage] = useState<1 | 2 | 3>(1)

  const roofLabel = ROOF_TYPE_LABELS[roofType] || "Toiture en tuiles"
  const isBrussels = province === "bruxelles"
  const locationLabel =
    [postalCode, city].filter(Boolean).join(" ") || (isBrussels ? "Bruxelles" : "Wallonie")

  useEffect(() => {
    const t1 = setTimeout(() => setStage(2), 450)
    const t2 = setTimeout(() => setStage(3), 900)
    const t3 = setTimeout(() => onComplete(), 1350)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [onComplete])

  const progressPct = stage === 1 ? 35 : stage === 2 ? 72 : 100

  const steps = [
    {
      id: 1,
      done: stage >= 2,
      active: stage === 1,
      label: `Recherche des installateurs certifiés RESCERT sur ${locationLabel}`,
    },
    {
      id: 2,
      done: stage >= 3,
      active: stage === 2,
      label: "Exclusion des offres surcotées & verrouillage cahier des charges Tier-1 (-18 % moy.)",
    },
    {
      id: 3,
      done: stage >= 3,
      active: stage === 3,
      label: isBrussels
        ? "3 installateurs RESCERT prêts (éligibles Certificats Verts Brugel 2026)"
        : "3 installateurs RESCERT prêts à être mis en concurrence dans votre intérêt",
    },
  ]

  return (
    <div className="w-full flex flex-col gap-4 py-1">
      {/* Barre de progression fluide */}
      <div className="flex items-center justify-between gap-4">
        <div className="h-2 flex-1 bg-[var(--aegis-divider)] rounded-full overflow-hidden">
          <motion.div
            initial={{ width: "20%" }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="h-full bg-accent-solar rounded-full"
          />
        </div>
        <span className="text-[12px] font-bold text-[var(--aegis-ink)] shrink-0 font-mono tabular-nums">
          Étape 5 sur 6
        </span>
      </div>

      {/* En-tête compact */}
      <div className="flex flex-col items-start gap-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-[5px] border border-[var(--aegis-preference-accent)]/45 bg-[var(--aegis-preference-bg)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--aegis-preference-label)]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          <span>Protocole de mise en concurrence actif</span>
        </span>

        <h2 className="text-[19px] sm:text-[22px] font-bold leading-[1.25] tracking-[-0.02em] text-[var(--aegis-ink)]">
          Sélection RESCERT sur {locationLabel}
        </h2>

        <p className="text-[12.5px] sm:text-[13.5px] text-[var(--aegis-muted)]">
          {roofLabel} ·{" "}
          <span className="font-mono tabular-nums font-bold text-[var(--aegis-ink)]">
            env. {estimatedKwc.toFixed(1).replace(".", ",")} kWc
          </span>{" "}
          · {isBrussels ? "Régime Brugel 2026" : "Régime CWaPE 2026"}
        </p>
      </div>

      {/* Liste des 3 étapes de calcul & tri */}
      <div className="rounded-[10px] border border-[var(--aegis-border)] bg-[var(--aegis-summary)] p-3.5 sm:p-4 flex flex-col gap-3">
        {steps.map((item) => (
          <div key={item.id} className="flex items-start gap-2.5">
            {item.done ? (
              <span className="mt-0.5 h-5 w-5 rounded-full bg-accent-solar text-accent-solar-foreground flex items-center justify-center shrink-0">
                <Check className="h-3 w-3 stroke-[3]" />
              </span>
            ) : item.active ? (
              <span className="mt-0.5 h-5 w-5 rounded-full bg-[var(--aegis-preference-bg)] border border-[var(--aegis-preference-accent)] text-[var(--aegis-preference-label)] flex items-center justify-center shrink-0">
                <Loader2 className="h-3 w-3 animate-spin stroke-[2.5]" />
              </span>
            ) : (
              <span className="mt-0.5 h-5 w-5 rounded-full border border-[var(--aegis-border)] bg-[var(--aegis-surface)] shrink-0" />
            )}
            <span
              className={`text-[13px] leading-[1.4] ${
                item.done
                  ? "font-bold text-[var(--aegis-ink)]"
                  : item.active
                    ? "font-semibold text-[var(--aegis-ink)]"
                    : "font-normal text-[var(--aegis-muted)]"
              }`}
            >
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Bouton toujours cliquable dès 0 ms */}
      <button
        type="button"
        onClick={onComplete}
        className="w-full min-h-[48px] rounded-[6px] bg-accent-solar hover:bg-accent-solar/90 text-accent-solar-foreground border border-[var(--aegis-preference-accent)] font-bold text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--aegis-focus)] focus-visible:outline-offset-[3px]"
      >
        <span>Voir mon estimation et mes 3 offres</span>
        <ArrowRight className="h-4 w-4 shrink-0" />
      </button>
    </div>
  )
}
