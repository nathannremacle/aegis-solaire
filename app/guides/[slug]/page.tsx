import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, ArrowRight, CheckCircle2, Clock } from "lucide-react"
import { Footer } from "@/components/footer"
import { PageStructuredData } from "@/components/StructuredData"
import { Button } from "@/components/ui/button"
import {
  getAllSeoGuides,
  getRelatedSeoGuides,
  getSeoGuideBySlug,
} from "@/lib/seo-guides-data"

const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.aegissolaire.com").replace(/\/$/, "")

export function generateStaticParams() {
  return getAllSeoGuides().map((guide) => ({ slug: guide.slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const guide = getSeoGuideBySlug(slug)
  if (!guide) return {}

  const url = `${baseUrl}/guides/${guide.slug}`
  return {
    title: guide.metaTitle,
    description: guide.metaDescription,
    keywords: guide.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: "fr_BE",
      url,
      siteName: "Aegis Solaire",
      title: guide.metaTitle,
      description: guide.metaDescription,
      publishedTime: guide.datePublished,
      modifiedTime: guide.dateModified,
      images: [
        {
          url: "/og/featured_01_comparer_1200x627.png",
          width: 1200,
          height: 627,
          alt: guide.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: guide.metaTitle,
      description: guide.metaDescription,
      images: ["/og/featured_01_comparer_1200x627.png"],
    },
  }
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const guide = getSeoGuideBySlug(slug)
  if (!guide) {
    notFound()
  }

  const related = getRelatedSeoGuides(guide.relatedSlugs)
  const pagePath = `/guides/${guide.slug}`

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground font-sans">
      <main className="flex-1">
        <PageStructuredData
          path={pagePath}
          title={guide.metaTitle}
          description={guide.metaDescription}
          breadcrumbs={[
            { name: "Accueil", path: "/" },
            { name: "Guides", path: "/guides" },
            { name: guide.category, path: pagePath },
          ]}
          article={{
            headline: guide.title,
            description: guide.metaDescription,
            path: pagePath,
            datePublished: guide.datePublished,
            dateModified: guide.dateModified,
            keywords: guide.keywords,
          }}
          faq={guide.faq}
        />

        {/* En-tête éditorial */}
        <section className="border-b border-border bg-card py-12 md:py-16">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 flex flex-col gap-5">
            <Link
              href="/guides"
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-muted-foreground hover:text-foreground w-fit"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Tous les guides</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
              <span className="rounded-full border border-accent/25 bg-accent/10 px-3 py-1 font-semibold text-accent">
                {guide.category}
              </span>
              <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums">
                <Clock className="h-3.5 w-3.5" />
                {guide.readMinutes} min de lecture
              </span>
              <span className="text-muted-foreground tabular-nums">
                Mise à jour : {guide.dateModified}
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground font-heading leading-tight">
              {guide.title}
            </h1>

            <p className="text-base text-muted-foreground leading-relaxed">
              {guide.summary}
            </p>

            {/* Repères chiffrés */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {guide.keyMetrics.map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-border bg-secondary/40 p-4 flex flex-col gap-1"
                >
                  <span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
                    {metric.label}
                  </span>
                  <span className="font-mono tabular-nums text-lg font-bold text-foreground">
                    {metric.value}
                  </span>
                  <span className="text-xs text-muted-foreground">{metric.detail}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Corps du guide */}
        <article className="py-12 md:py-16 border-b border-border bg-background">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 flex flex-col gap-10">
            {guide.sections.map((section) => (
              <section key={section.heading} className="flex flex-col gap-4">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-heading">
                  {section.heading}
                </h2>

                {section.paragraphs.map((p) => (
                  <p key={p} className="text-sm sm:text-base text-foreground/90 leading-relaxed">
                    {p}
                  </p>
                ))}

                {section.bullets && section.bullets.length > 0 && (
                  <ul className="flex flex-col gap-2.5 pt-1">
                    {section.bullets.map((bullet) => (
                      <li
                        key={bullet}
                        className="flex items-start gap-2.5 text-sm sm:text-base text-foreground/90 leading-relaxed"
                      >
                        <CheckCircle2 className="h-4 w-4 text-accent shrink-0 mt-1" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {section.table && (
                  <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs mt-2">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      {section.table.caption && (
                        <caption className="px-4 py-3 text-left font-mono text-[11px] uppercase tracking-wider text-muted-foreground border-b border-border bg-secondary/40">
                          {section.table.caption}
                        </caption>
                      )}
                      <thead>
                        <tr className="border-b border-border bg-secondary/20">
                          {section.table.headers.map((header) => (
                            <th
                              key={header}
                              scope="col"
                              className="px-4 py-3 font-semibold text-foreground whitespace-nowrap"
                            >
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {section.table.rows.map((row) => (
                          <tr key={row.join("|")} className="border-b border-border last:border-b-0">
                            {row.map((cell, cellIdx) => (
                              <td
                                key={`${row[0]}-${cellIdx}`}
                                className={
                                  cellIdx === 0
                                    ? "px-4 py-3 font-semibold text-foreground"
                                    : "px-4 py-3 text-muted-foreground font-mono tabular-nums"
                                }
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            {/* FAQ */}
            <section className="pt-6 border-t border-border flex flex-col gap-5">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground font-heading">
                Questions fréquentes
              </h2>
              <div className="flex flex-col gap-3">
                {guide.faq.map((item) => (
                  <div
                    key={item.question}
                    className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2 shadow-2xs"
                  >
                    <h3 className="text-sm sm:text-base font-bold text-foreground font-heading">
                      {item.question}
                    </h3>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {item.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Double CTA contextuel */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
              <div className="rounded-2xl border border-accent/30 bg-accent/[0.04] p-6 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-accent">
                    Action recommandée
                  </span>
                  <p className="text-sm text-foreground leading-relaxed">
                    {guide.primaryCta.description}
                  </p>
                </div>
                <Button asChild className="rounded-xl text-xs sm:text-sm font-bold gap-2 w-fit">
                  <Link href={guide.primaryCta.href}>
                    <span>{guide.primaryCta.label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>

              <div className="rounded-2xl border border-border bg-card p-6 flex flex-col justify-between gap-4 shadow-2xs">
                <div className="flex flex-col gap-1.5">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Aller plus loin
                  </span>
                  <p className="text-sm text-foreground leading-relaxed">
                    {guide.secondaryCta.description}
                  </p>
                </div>
                <Button asChild variant="outline" className="rounded-xl text-xs sm:text-sm font-semibold gap-2 w-fit">
                  <Link href={guide.secondaryCta.href}>
                    <span>{guide.secondaryCta.label}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </section>

            {/* Guides liés */}
            {related.length > 0 && (
              <section className="pt-6 border-t border-border flex flex-col gap-4">
                <h2 className="text-lg font-bold text-foreground font-heading">
                  Guides complémentaires
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {related.map((item) => (
                    <Link
                      key={item.slug}
                      href={`/guides/${item.slug}`}
                      className="rounded-2xl border border-border bg-card p-4 hover:border-accent/40 transition-colors flex flex-col gap-2"
                    >
                      <span className="font-mono text-[11px] font-semibold text-accent">
                        {item.category}
                      </span>
                      <span className="text-sm font-bold text-foreground leading-snug">
                        {item.title}
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}
          </div>
        </article>
      </main>
      <Footer />
    </div>
  )
}
