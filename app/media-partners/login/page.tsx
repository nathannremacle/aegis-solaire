"use client"

import { Suspense, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import Image from "next/image"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Megaphone } from "lucide-react"
import { motion } from "framer-motion"

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.12, delayChildren: 0.1 },
  },
}

const itemVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, stiffness: 300, damping: 24 },
  },
}

export default function MediaPartnerLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      }
    >
      <MediaPartnerLoginForm />
    </Suspense>
  )
}

function MediaPartnerLoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [email, setEmail] = useState(() => searchParams.get("email") || "")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [resetMode, setResetMode] = useState(() => searchParams.get("mode") === "reset")
  const [resetSuccess, setResetSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleResetRequest(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setResetSuccess(null)
    setLoading(true)
    try {
      const res = await fetch("/api/media-partners/auth/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })
      const payload = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(payload.error || "Impossible d'envoyer le lien pour le moment.")
      } else {
        setResetSuccess(
          payload.message ||
            "Si un compte actif correspond à cet e-mail, un lien sécurisé vient d'être envoyé."
        )
      }
    } catch {
      setError("Une erreur réseau est survenue.")
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const supabase = createClient()
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })
      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "E-mail ou mot de passe incorrect."
            : authError.message
        )
        setLoading(false)
        return
      }
      router.push("/media-partners/dashboard")
      router.refresh()
    } catch {
      setError("Une erreur est survenue.")
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 [padding-bottom:env(safe-area-inset-bottom)]">
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="w-full max-w-sm flex flex-col gap-8"
      >
        <motion.div variants={itemVariants} className="text-center">
          <Link href="/" className="mx-auto mb-6 block">
            <div className="relative mx-auto h-12 w-48">
              <Image src="/logo.png" alt="Aegis Solaire" fill className="object-contain" priority />
            </div>
          </Link>
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-secondary px-4 py-1.5 shadow-xs">
            <Megaphone className="h-3.5 w-3.5 text-accent" />
            <span className="text-xs font-bold uppercase tracking-widest text-foreground">
              Partenaires média
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {resetMode ? "Accès & mot de passe" : "Espace affilié"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Suivi des leads et commissions · Aegis Solaire
          </p>
        </motion.div>

        <motion.form
          variants={itemVariants}
          onSubmit={resetMode ? handleResetRequest : handleSubmit}
          className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs"
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="text-sm font-medium text-foreground">
              E-mail professionnel
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="partenaire@email.com"
              required
              autoComplete="email"
              className="h-11 rounded-xl"
            />
          </div>

          {!resetMode && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="password" className="text-sm font-medium text-foreground">
                  Mot de passe
                </Label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setResetSuccess(null)
                    setResetMode(true)
                  }}
                  className="text-xs font-medium text-primary hover:underline cursor-pointer"
                >
                  Mot de passe oublié / 1er accès ?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                  className="h-11 pr-11 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-r-xl cursor-pointer"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  title={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}

          {resetSuccess && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>{resetSuccess}</span>
            </div>
          )}

          {error && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-lg border border-destructive/25 bg-destructive/10 px-3 py-2 text-sm text-destructive font-mono"
              role="alert"
            >
              {error}
            </motion.p>
          )}

          <Button
            type="submit"
            className="h-12 w-full bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-bold shadow-xs transition-colors cursor-pointer justify-center"
            disabled={loading}
          >
            {loading ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                {resetMode ? "Envoi…" : "Connexion…"}
              </span>
            ) : resetMode ? (
              "Recevoir mon lien d'accès"
            ) : (
              "Se connecter"
            )}
          </Button>

          {resetMode && (
            <button
              type="button"
              onClick={() => {
                setError(null)
                setResetSuccess(null)
                setResetMode(false)
              }}
              className="text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Retour à la connexion par mot de passe
            </button>
          )}
        </motion.form>

        <motion.p variants={itemVariants} className="text-center">
          <Link
            href="/media-partners"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour au programme partenaires média
          </Link>
        </motion.p>
      </motion.div>
    </div>
  )
}
