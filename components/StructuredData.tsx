type FaqItem = {
  question: string
  answer: string
}

type BreadcrumbItem = {
  name: string
  path: string
}

type OrganizationInput = {
  name: string
  url: string
  logoUrl: string
  description: string
  sameAs?: string[]
  contact: {
    email: string
    availableLanguage: string
    areaServed: string[]
  }
}

type ServiceInput = {
  name: string
  description: string
  serviceType: string
  path: string
  areaServed?: string[]
  isFree?: boolean
}

type SoftwareAppInput = {
  name: string
  description: string
  path: string
  applicationCategory?: string
  operatingSystem?: string
}

type ArticleInput = {
  headline: string
  description: string
  path: string
  datePublished: string
  dateModified: string
  keywords?: string[]
}

const DEFAULT_BASE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(
  /\/$/,
  ""
)

function absoluteUrl(pathOrUrl: string, baseUrl = DEFAULT_BASE_URL): string {
  if (!pathOrUrl) return baseUrl
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl
  return `${baseUrl}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`
}

/** Sérialise un objet JSON-LD de façon sûre (évite toute rupture de balise </script>). */
export function safeJsonLdStringify(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c")
}

export function JsonLdScript({ json }: { json: unknown }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(json) }}
    />
  )
}

function getDefaultOrganization(): OrganizationInput {
  return {
    name: "Aegis Solaire",
    url: DEFAULT_BASE_URL,
    logoUrl: `${DEFAULT_BASE_URL}/logo-square.png`,
    description:
      "Tiers de confiance indépendant pour le photovoltaïque résidentiel et B2B en Wallonie et à Bruxelles : comparaison jusqu'à 3 devis d'installateurs certifiés RESCERT, vérification gratuite de devis sous 24 h ouvrées, simulation de rentabilité, Certificats Verts (CWaPE / BRUGEL), PEB et PACE 2030.",
    sameAs: ["https://www.linkedin.com/company/aegis-solaire"],
    contact: {
      email: "contact@aegissolaire.com",
      availableLanguage: "fr-BE",
      areaServed: ["Wallonie", "Bruxelles-Capitale", "BE"],
    },
  }
}

/**
 * Graphe JSON-LD global (Organization + WebSite liés par @id).
 * Émis une seule fois dans app/layout.tsx.
 */
export function StructuredData({
  includeOrganization = true,
  includeWebSite = true,
  organization,
  faq,
}: {
  includeOrganization?: boolean
  includeWebSite?: boolean
  organization?: OrganizationInput
  faq?: FaqItem[]
}) {
  const org = organization ?? getDefaultOrganization()
  const baseUrl = org.url.replace(/\/$/, "")
  const orgId = `${baseUrl}#organization`
  const websiteId = `${baseUrl}#website`
  const graph: Record<string, unknown>[] = []

  if (includeOrganization) {
    const organizationNode: Record<string, unknown> = {
      "@type": "Organization",
      "@id": orgId,
      name: org.name,
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: org.logoUrl,
      },
      description: org.description,
      areaServed: [
        { "@type": "AdministrativeArea", name: "Wallonie" },
        { "@type": "AdministrativeArea", name: "Région de Bruxelles-Capitale" },
        { "@type": "Country", name: "Belgique" },
      ],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        email: org.contact.email,
        availableLanguage: [org.contact.availableLanguage, "French"],
        areaServed: "BE",
      },
    }
    if (org.sameAs && org.sameAs.length > 0) {
      organizationNode.sameAs = org.sameAs
    }
    graph.push(organizationNode)
  }

  if (includeWebSite && includeOrganization) {
    graph.push({
      "@type": "WebSite",
      "@id": websiteId,
      name: org.name,
      url: baseUrl,
      description:
        "Comparateur de devis solaires RESCERT, vérification gratuite de devis sous 24 h et simulation ROI photovoltaïque (résidentiel & B2B) en Wallonie et à Bruxelles.",
      inLanguage: "fr-BE",
      publisher: { "@id": orgId },
    })
  }

  if (faq && faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      inLanguage: "fr-BE",
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    })
  }

  if (graph.length === 0) return null

  return (
    <JsonLdScript
      json={{
        "@context": "https://schema.org",
        "@graph": graph,
      }}
    />
  )
}

/**
 * Graphe JSON-LD de niveau page (@graph unifié) : WebPage, BreadcrumbList,
 * Service, SoftwareApplication, Article et FAQPage reliés à l'entité globale.
 */
export function PageStructuredData({
  path,
  title,
  description,
  breadcrumbs,
  service,
  softwareApp,
  article,
  faq,
  extraNodes,
}: {
  path: string
  title: string
  description: string
  breadcrumbs?: BreadcrumbItem[]
  service?: ServiceInput
  softwareApp?: SoftwareAppInput
  article?: ArticleInput
  faq?: FaqItem[]
  extraNodes?: Record<string, unknown>[]
}) {
  const baseUrl = DEFAULT_BASE_URL
  const pageUrl = absoluteUrl(path, baseUrl)
  const orgId = `${baseUrl}#organization`
  const websiteId = `${baseUrl}#website`
  const breadcrumbId = `${pageUrl}#breadcrumb`

  const webPageNode: Record<string, unknown> = {
    "@type": "WebPage",
    "@id": `${pageUrl}#webpage`,
    url: pageUrl,
    name: title,
    description,
    inLanguage: "fr-BE",
    isPartOf: { "@id": websiteId },
    about: { "@id": orgId },
  }

  if (breadcrumbs && breadcrumbs.length > 0) {
    webPageNode.breadcrumb = { "@id": breadcrumbId }
  }

  const graph: Record<string, unknown>[] = [webPageNode]

  if (breadcrumbs && breadcrumbs.length > 0) {
    graph.push({
      "@type": "BreadcrumbList",
      "@id": breadcrumbId,
      itemListElement: breadcrumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: absoluteUrl(crumb.path, baseUrl),
      })),
    })
  }

  if (service) {
    const serviceUrl = absoluteUrl(service.path, baseUrl)
    const node: Record<string, unknown> = {
      "@type": "Service",
      "@id": `${serviceUrl}#service`,
      name: service.name,
      description: service.description,
      serviceType: service.serviceType,
      url: serviceUrl,
      provider: { "@id": orgId },
      areaServed: (service.areaServed ?? ["Wallonie", "Région de Bruxelles-Capitale"]).map(
        (area) => ({ "@type": "AdministrativeArea", name: area })
      ),
    }
    if (service.isFree) {
      node.offers = {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
        availability: "https://schema.org/InStock",
      }
    }
    graph.push(node)
  }

  if (softwareApp) {
    const appUrl = absoluteUrl(softwareApp.path, baseUrl)
    graph.push({
      "@type": "SoftwareApplication",
      "@id": `${appUrl}#app`,
      name: softwareApp.name,
      description: softwareApp.description,
      url: appUrl,
      applicationCategory: softwareApp.applicationCategory ?? "FinanceApplication",
      operatingSystem: softwareApp.operatingSystem ?? "Web",
      inLanguage: "fr-BE",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "EUR",
      },
      publisher: { "@id": orgId },
    })
  }

  if (article) {
    const articleUrl = absoluteUrl(article.path, baseUrl)
    const node: Record<string, unknown> = {
      "@type": "Article",
      "@id": `${articleUrl}#article`,
      headline: article.headline,
      description: article.description,
      url: articleUrl,
      mainEntityOfPage: { "@id": `${pageUrl}#webpage` },
      inLanguage: "fr-BE",
      datePublished: article.datePublished,
      dateModified: article.dateModified,
      author: { "@id": orgId },
      publisher: { "@id": orgId },
    }
    if (article.keywords && article.keywords.length > 0) {
      node.keywords = article.keywords.join(", ")
    }
    graph.push(node)
  }

  if (faq && faq.length > 0) {
    graph.push({
      "@type": "FAQPage",
      "@id": `${pageUrl}#faq`,
      inLanguage: "fr-BE",
      isPartOf: { "@id": `${pageUrl}#webpage` },
      mainEntity: faq.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    })
  }

  if (extraNodes && extraNodes.length > 0) {
    graph.push(...extraNodes)
  }

  return (
    <JsonLdScript
      json={{
        "@context": "https://schema.org",
        "@graph": graph,
      }}
    />
  )
}

export type { FaqItem, BreadcrumbItem, OrganizationInput, ServiceInput, SoftwareAppInput, ArticleInput }
