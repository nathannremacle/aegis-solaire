"use client"

import Link from "next/link"
import Image from "next/image"
import { ArrowDown, Building2, CheckCircle2, FileCheck2, ShieldCheck, TrendingUp, Zap } from "lucide-react"
import { ROISimulator } from "@/components/roi-simulator"

export function B2BDirectLandingClient() {
  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* ── En-tête minimal institutionnel sans distractions ── */}
      <header className="border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/logo.png" alt="Aegis Solaire" width={140} height={36} className="h-8 w-auto object-contain" priority />
          </Link>
          <div className="flex items-center gap-4 text-xs sm:text-sm">
            <Link
              href="/verifier-mon-devis"
              className="hidden sm:inline-flex font-semibold text-foreground underline underline-offset-4 hover:text-accent"
            >
              Contrôle gratuit de devis B2B
            </Link>
            <a
              href="#simulateur"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent-solar px-3.5 py-2 font-bold text-accent-solar-foreground text-xs sm:text-sm hover:bg-accent-solar/90 transition-colors"
            >
              <span>Lancer l&apos;étude TRI</span>
              <ArrowDown className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* ── Hero B2B Direct-Search (Tertiaire & Industrie Belgique) ── */}
      <section className="py-12 md:py-16 border-b border-border bg-card">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-foreground border border-border">
              <Building2 className="h-3.5 w-3.5 text-accent" />
              <span>Entreprises, PME &amp; Entrepôts · Wallonie &amp; Bruxelles</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-mono tabular-nums font-semibold text-foreground border border-border">
              &gt; 10 à 500+ kWc
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-foreground max-w-4xl leading-[1.12]">
            Aegis Solaire défend votre coût par kWc et sécurise le TRI de votre toiture professionnelle
          </h1>

          <p className="text-base sm:text-lg text-muted-foreground max-w-3xl leading-relaxed">
            Nous mettons en concurrence des bureaux d&apos;études et installateurs tertiaires certifiés{" "}
            <strong className="text-foreground">RESCERT</strong> sur un cahier des charges industriel identique (onduleurs Tier-1, conformité Synergrid{" "}
            <span className="font-mono tabular-nums">C10/11</span>, étude cabine HT et raccordement ORES, RESA, AIEG ou Sibelga).
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
            <div className="rounded-xl border border-border bg-background p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <TrendingUp className="h-4 w-4 text-accent shrink-0" />
                <span>Mise en compétition B2B directe</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Les opérateurs savent qu&apos;ils sont comparés sur le prix net au <span className="font-mono tabular-nums">kWc</span> et le TRI réel : vous obtenez des conditions de marché sans négocier seul.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <Zap className="h-4 w-4 text-accent shrink-0" />
                <span>Conformité GRD &amp; Cabine HT</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Dimensionnement selon votre courbe de charge quart-horaire (<span className="font-mono tabular-nums">AMR</span>), étude d&apos;injection et déduction pour investissement (<span className="font-mono tabular-nums">DPI</span>).
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background p-5 flex flex-col gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                <span>Audit gratuit avant acompte</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                Service <span className="font-mono tabular-nums">100 %</span> gratuit pour l&apos;entreprise : aucun surcoût sur le devis, contrôle technique avant signature et arrêt des relances en <span className="font-mono tabular-nums">1</span> clic.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Simulateur B2B intégré (validation BCE & GRD) ── */}
      <ROISimulator />

      {/* ── Section réassurance Contrôle Devis & Éditeur ── */}
      <section className="py-12 md:py-16 border-b border-border bg-background">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-border bg-card p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-base font-bold text-foreground">
              <FileCheck2 className="h-5 w-5 text-accent shrink-0" />
              <span>Vous comparez déjà plusieurs offres commerciales ?</span>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Avant d&apos;engager votre trésorerie ou de verser un acompte, notre Cellule Technique vérifie gratuitement votre devis B2B (ratio €/kWc, garantie de rendement, protection découplage et clauses de révision).
            </p>
            <Link
              href="/verifier-mon-devis"
              className="w-fit inline-flex items-center gap-2 rounded-lg border border-border bg-secondary px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
            >
              <span>Soumettre mon devis pour audit gratuit →</span>
            </Link>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 flex flex-col gap-3">
            <div className="flex items-center gap-2 text-base font-bold text-foreground">
              <CheckCircle2 className="h-5 w-5 text-accent shrink-0" />
              <span>Transparence &amp; protection du maître d&apos;ouvrage</span>
            </div>
            <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
              <li>• Installateurs vérifiés : BCE active, agrément RESCERT et assurance décennale contrôlés.</li>
              <li>• Zéro centre d&apos;appels et zéro revente à des courtiers tiers.</li>
              <li>• Projet résidentiel particulier ?{" "}
                <Link href="/devis-panneaux-solaires" className="font-semibold text-foreground underline underline-offset-4">
                  Accéder au comparateur particuliers →
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-card py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique</span>
          <div className="flex items-center gap-4">
            <Link href="/mentions-legales" className="underline underline-offset-4 hover:text-foreground">
              Mentions légales
            </Link>
            <Link href="/politique-confidentialite" className="underline underline-offset-4 hover:text-foreground">
              Confidentialité
            </Link>
            <a href="mailto:contact@aegissolaire.com" className="underline underline-offset-4 hover:text-foreground">
              contact@aegissolaire.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
