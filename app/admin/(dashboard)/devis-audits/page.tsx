import { Suspense } from "react"
import { DevisAuditsClient } from "./devis-audits-client"

export const dynamic = "force-dynamic"

export default function AdminDevisAuditsPage() {
  return (
    <Suspense fallback={null}>
      <DevisAuditsClient />
    </Suspense>
  )
}
