import type { Metadata, Viewport } from 'next'
import { Inter, DM_Sans } from 'next/font/google'
import { Suspense } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { StructuredData } from '@/components/StructuredData'
import { Toaster } from '@/components/ui/sonner'
import { MediaPartnerRefTracker } from '@/components/media-partner-ref-tracker'
import { SiteHeader } from '@/components/site-header'
import { AdTrackingScripts } from '@/components/analytics/ad-tracking'
import './globals.css'

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.aegissolaire.com'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default:
      'Aegis Solaire | Comparateur de devis solaires résidentiels & B2B — Wallonie & Bruxelles',
    template: '%s | Aegis Solaire',
  },
  description:
    'Comparez gratuitement jusqu’à 3 devis d’installateurs certifiés RESCERT en Wallonie et à Bruxelles (particuliers et entreprises). Vérification de devis en 24h, simulation de rentabilité, Certificats Verts (CWaPE / BRUGEL), PEB et PACE 2030.',
  keywords: [
    'panneaux solaires Wallonie',
    'panneaux solaires Bruxelles',
    'comparateur devis solaire RESCERT',
    'vérifier devis solaire Belgique',
    'panneaux solaires résidentiels Wallonie',
    'panneaux solaires B2B Wallonie',
    'batterie domestique LFP Belgique',
    'Certificats Verts CWaPE',
    'Certificats Verts BRUGEL',
    'obligations PEB',
    'PACE 2030',
    'Corporate PPA',
    'tiers-investissement',
    'ORES RESA AIEG Sibelga',
  ],
  authors: [{ name: 'Aegis Solaire', url: siteUrl }],
  creator: 'Aegis Solaire',
  publisher: 'Aegis Solaire',
  formatDetection: { email: false, telephone: false },
  openGraph: {
    type: 'website',
    locale: 'fr_BE',
    url: siteUrl,
    siteName: 'Aegis Solaire',
    title: 'Aegis Solaire | Comparez jusqu’à 3 devis solaires RESCERT (Résidentiel & B2B)',
    description:
      'Particuliers et entreprises en Wallonie et à Bruxelles : comparez jusqu’à 3 devis d’installateurs certifiés RESCERT sur un même cahier des charges, faites vérifier votre devis gratuitement sous 24h et simulez votre rentabilité (CWaPE, BRUGEL, PEB, PACE 2030).',
    images: [
      {
        url: '/og/featured_01_comparer_1200x627.png',
        width: 1200,
        height: 627,
        alt: 'Aegis Solaire — Comparez jusqu’à 3 devis d’installateurs certifiés RESCERT en Wallonie et à Bruxelles',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Aegis Solaire | Comparez jusqu’à 3 devis solaires RESCERT (Résidentiel & B2B)',
    description:
      'Particuliers et entreprises en Wallonie & Bruxelles : comparez jusqu’à 3 devis RESCERT, vérifiez votre devis en 24h et simulez votre rentabilité solaire.',
    images: ['/og/featured_01_comparer_1200x627.png'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  alternates: { canonical: siteUrl },
  category: 'technology',
  icons: {
    icon: '/logo-square.png',
    apple: '/logo-square.png',
  },
  other: {
    'darkreader-lock': 'darkreader-lock',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0F172A',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="fr-BE" suppressHydrationWarning>
      <head>
        <meta name="darkreader-lock" />
        <link rel="preconnect" href="https://connect.facebook.net" />
        <link rel="dns-prefetch" href="https://connect.facebook.net" />
        <link rel="preconnect" href="https://www.facebook.com" />
        <link rel="dns-prefetch" href="https://www.facebook.com" />
        <link rel="preload" as="script" href="https://connect.facebook.net/en_US/fbevents.js" />
        {/* Ignore browser extension errors & hydration warnings (e.g. Dark Reader, Bitdefender bis_skin_checked) from triggering Next.js dev overlay */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                if (typeof window === 'undefined') return;

                // 1. Intercept console.error to filter out extension-injected hydration mismatches
                try {
                  var origError = console.error;
                  var filterExtHydration = function(fn) {
                    return function() {
                      for (var i = 0; i < arguments.length; i++) {
                        var arg = arguments[i];
                        var str = typeof arg === 'string' ? arg : (arg && arg.message ? arg.message : '');
                        if (str && (
                          str.indexOf('bis_skin_checked') !== -1 ||
                          str.indexOf('darkreader') !== -1 ||
                          str.indexOf('--darkreader') !== -1 ||
                          str.indexOf('data-darkreader') !== -1
                        )) {
                          return;
                        }
                        if (typeof arg === 'object' && arg !== null) {
                          try {
                            var json = JSON.stringify(arg);
                            if (
                              json.indexOf('bis_skin_checked') !== -1 ||
                              json.indexOf('darkreader') !== -1 ||
                              json.indexOf('--darkreader') !== -1 ||
                              json.indexOf('data-darkreader') !== -1
                            ) return;
                          } catch(err) {}
                        }
                      }
                      return fn.apply(console, arguments);
                    };
                  };

                  var customError = filterExtHydration(origError);

                  Object.defineProperty(console, 'error', {
                    configurable: true,
                    enumerable: true,
                    get: function() { return customError; },
                    set: function(newHandler) {
                      origError = newHandler;
                      customError = filterExtHydration(newHandler);
                    }
                  });
                } catch(e) {}

                // 2. Strip bis_skin_checked & darkreader attributes injected by extensions before hydration
                try {
                  var cleanExtAttrs = function() {
                    var elms = document.querySelectorAll('[bis_skin_checked], [data-darkreader-inline-color], [data-darkreader-inline-stroke]');
                    for (var i = 0; i < elms.length; i++) {
                      elms[i].removeAttribute('bis_skin_checked');
                      elms[i].removeAttribute('data-darkreader-inline-color');
                      elms[i].removeAttribute('data-darkreader-inline-stroke');
                    }
                  };

                  var observer = new MutationObserver(function(mutations) {
                    for (var i = 0; i < mutations.length; i++) {
                      var m = mutations[i];
                      if (m.type === 'attributes' && (
                        m.attributeName === 'bis_skin_checked' ||
                        m.attributeName === 'data-darkreader-inline-color' ||
                        m.attributeName === 'data-darkreader-inline-stroke'
                      )) {
                        if (m.target && m.target.removeAttribute) {
                          m.target.removeAttribute(m.attributeName);
                        }
                      }
                    }
                  });

                  if (document.documentElement) {
                    observer.observe(document.documentElement, {
                      attributes: true,
                      subtree: true,
                      attributeFilter: ['bis_skin_checked', 'data-darkreader-inline-color', 'data-darkreader-inline-stroke']
                    });
                  }

                  if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', cleanExtAttrs, { once: true });
                  } else {
                    cleanExtAttrs();
                  }
                } catch(e) {}

                // 3. Catch uncaught extension exceptions
                window.addEventListener('error', function(e) {
                  if (e.filename && e.filename.startsWith('chrome-extension://')) {
                    e.stopImmediatePropagation();
                  }
                }, true);
                window.addEventListener('unhandledrejection', function(e) {
                  var reason = e.reason;
                  if (reason && ((reason.stack && reason.stack.indexOf('chrome-extension://') !== -1) || (reason.message && reason.message.indexOf('chrome-extension://') !== -1))) {
                    e.stopImmediatePropagation();
                  }
                }, true);
              })();
            `,
          }}
        />
        {/* Meta Pixel Code */}
        <script
          id="meta-pixel"
          dangerouslySetInnerHTML={{
            __html: `!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
window.__aegisMetaPvEventId='pv_'+(window.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,10));
fbq('init', '1672474437601117');
fbq('track', 'PageView', {}, { eventID: window.__aegisMetaPvEventId });`,
          }}
        />
        <noscript>
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            src="https://www.facebook.com/tr?id=1672474437601117&ev=PageView&noscript=1"
            alt=""
          />
        </noscript>
        {/* End Meta Pixel Code */}
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${dmSans.variable} font-sans antialiased overflow-x-hidden min-w-0`}
      >
        <StructuredData />
        <Suspense fallback={null}>
          <MediaPartnerRefTracker />
        </Suspense>
        <SiteHeader />
        {children}
        <Toaster richColors position="top-right" />
        <Analytics />
        <AdTrackingScripts />
      </body>
    </html>
  )
}
