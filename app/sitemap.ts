import { MetadataRoute } from 'next'
import { getAllRescertInstallers, PROVINCE_SEO_META } from '@/lib/rescert-directory'
import { getAllSeoGuides } from '@/lib/seo-guides-data'

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.aegissolaire.com').replace(/\/$/, '')

// Dates réelles de mise à jour (éviter new Date() dynamique qui pousse Google à ignorer lastmod)
const DIRECTORY_LAST_MODIFIED = new Date('2026-12-31')

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date('2026-12-31'),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${baseUrl}/verifier-mon-devis`,
      lastModified: new Date('2026-12-21'),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/devis-panneaux-solaires`,
      lastModified: new Date('2026-12-10'),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/etude-solaire-entreprise`,
      lastModified: new Date('2026-12-10'),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/particuliers`,
      lastModified: new Date('2026-10-27'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/guides`,
      lastModified: new Date('2026-12-31'),
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/partenaires`,
      lastModified: new Date('2026-11-26'),
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/partenaires/annuaire`,
      lastModified: DIRECTORY_LAST_MODIFIED,
      changeFrequency: 'weekly',
      priority: 0.85,
    },
    {
      url: `${baseUrl}/partenaires/outils/calculateur-dpi-b2b`,
      lastModified: new Date('2026-11-26'),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/partenaires/distributeurs`,
      lastModified: new Date('2026-11-26'),
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/webinaire`,
      lastModified: new Date('2026-11-02'),
      changeFrequency: 'monthly',
      priority: 0.75,
    },
    {
      url: `${baseUrl}/faq-technique`,
      lastModified: new Date('2026-12-31'),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/media-partners`,
      lastModified: new Date('2026-11-02'),
      changeFrequency: 'monthly',
      priority: 0.65,
    },
    {
      url: `${baseUrl}/mentions-legales`,
      lastModified: new Date('2026-12-07'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/politique-confidentialite`,
      lastModified: new Date('2026-11-26'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/cgv`,
      lastModified: new Date('2026-12-13'),
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ]

  const guideRoutes: MetadataRoute.Sitemap = getAllSeoGuides().map((guide) => ({
    url: `${baseUrl}/guides/${guide.slug}`,
    lastModified: new Date(guide.dateModified),
    changeFrequency: 'monthly',
    priority: 0.8,
  }))

  const provinceRoutes: MetadataRoute.Sitemap = Object.keys(PROVINCE_SEO_META).map((prov) => ({
    url: `${baseUrl}/partenaires/annuaire/province/${prov}`,
    lastModified: DIRECTORY_LAST_MODIFIED,
    changeFrequency: 'weekly',
    priority: 0.75,
  }))

  const installerRoutes: MetadataRoute.Sitemap = getAllRescertInstallers().map((inst) => ({
    url: `${baseUrl}/partenaires/annuaire/${inst.slug}`,
    lastModified: new Date('2026-11-24'),
    changeFrequency: 'monthly',
    priority: 0.55,
  }))

  return [...staticRoutes, ...guideRoutes, ...provinceRoutes, ...installerRoutes]
}
