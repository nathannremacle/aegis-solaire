import { MetadataRoute } from 'next'

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.aegissolaire.com').replace(/\/$/, '')

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/stop/',
          '/completer-adresse',
          '/partenaires/dashboard/',
          '/partenaires/express/',
          '/partenaires/leads/',
          '/partenaires/login',
          '/partenaires/definir-mot-de-passe',
          '/partenaires/invitation',
          '/partenaires/notifications',
          '/partenaires/verification',
          '/partenaires/verification-requise',
          '/media-partners/dashboard/',
          '/media-partners/login',
          '/media-partners/definir-mot-de-passe',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  }
}
