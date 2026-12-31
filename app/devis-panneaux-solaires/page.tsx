import { Metadata } from "next"
import { PageStructuredData } from "@/components/StructuredData"
import { DevisLandingClient } from "./devis-landing-client"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

export const metadata: Metadata = {
  title: "Devis Panneaux Solaires Wallonie & Bruxelles | Comparez jusqu'à 3 Devis RESCERT",
  description:
    "Recevez jusqu'à 3 devis gratuits et sans engagement d'installateurs photovoltaïques agréés RESCERT en Wallonie et à Bruxelles (éligible Certificats Verts Brugel). Comparez et économisez.",
  alternates: {
    canonical: `${baseUrl}/devis-panneaux-solaires`,
  },
  robots: {
    index: true,
    follow: true,
  },
}

export default function DevisPanneauxSolairesPage() {
  return (
    <>
      <PageStructuredData
        path="/devis-panneaux-solaires"
        title="Devis Panneaux Solaires Wallonie & Bruxelles | Comparez jusqu'à 3 Devis RESCERT"
        description="Comparez gratuitement jusqu'à 3 devis d'installateurs certifiés RESCERT sur un cahier des charges identique en Wallonie et à Bruxelles."
        breadcrumbs={[
          { name: "Accueil", path: "/" },
          { name: "Devis panneaux solaires", path: "/devis-panneaux-solaires" },
        ]}
        service={{
          name: "Comparateur de devis photovoltaïques RESCERT",
          description:
            "Jusqu'à 3 devis comparatifs gratuits et sans engagement d'installateurs certifiés RESCERT Photovoltaïque en Wallonie et à Bruxelles.",
          serviceType: "Mise en relation et comparaison de devis photovoltaïques",
          path: "/devis-panneaux-solaires",
          isFree: true,
        }}
        faq={[
          {
            question: "Combien d'installateurs reçoivent ma demande ?",
            answer:
              "Votre projet est transmis à un nombre strictement limité de professionnels certifiés RESCERT (jusqu'à 3 en résidentiel, 2 maximum en B2B), sur un même cahier des charges technique.",
          },
          {
            question: "Le service de comparaison est-il gratuit et sans engagement ?",
            answer:
              "Oui, la demande de devis et la vérification éventuelle de vos devis reçus sur /verifier-mon-devis sont 100 % gratuites et sans engagement pour les particuliers et les entreprises.",
          },
        ]}
      />
      <DevisLandingClient />
    </>
  )
}
