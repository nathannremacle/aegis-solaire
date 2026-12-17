import { NextRequest, NextResponse } from "next/server"
import { createServiceRoleClient } from "@/lib/supabase/admin"
import { isSupportedB2CPostalCode } from "@/lib/leads-validation"
import { sanitizeMetaCookieId, sendMetaConversionApiEvent } from "@/lib/meta-capi"

function getMetaRequestContext(
  request: NextRequest,
  sourceUrl: unknown,
  bodyFbp?: unknown,
  bodyFbc?: unknown
) {
  return {
    clientIp:
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip")?.trim() ||
      undefined,
    userAgent: request.headers.get("user-agent") || undefined,
    fbp: sanitizeMetaCookieId(request.cookies.get("_fbp")?.value) || sanitizeMetaCookieId(bodyFbp),
    fbc: sanitizeMetaCookieId(request.cookies.get("_fbc")?.value) || sanitizeMetaCookieId(bodyFbc),
    sourceUrl:
      (typeof sourceUrl === "string" && sourceUrl.startsWith("http") ? sourceUrl : undefined) ||
      request.headers.get("referer") ||
      "https://www.aegissolaire.com/devis-panneaux-solaires",
  }
}

/**
 * Route télémétrie anonyme d'entonnoir (100 % conforme APD / sans cookie tiers / sans PII)
 * + Relais serveur CAPI optionnel (PageView étape 1 dédupliqué et InitiateCheckout étape 5 Wallonie).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const {
      sessionId,
      step,
      stepName,
      province,
      utmSource,
      utmCampaign,
      utmContent,
      utmTerm,
      metaEventName,
      metaPageViewEventId,
      eventId,
      postalCode,
      fbclid,
      fbp,
      fbc,
      sourceUrl,
      skipDbLog,
    } = body

    if (typeof step !== "number" || step < 1 || step > 6) {
      return NextResponse.json({ ok: false }, { status: 400 })
    }

    // Logger de performance anonyme avec attribution de l'annonce publicitaire
    if (process.env.NODE_ENV !== "production" && !skipDbLog) {
      console.log(
        `[Funnel Telemetry] Session: ${sessionId?.slice(0, 8)} | Step ${step}: ${stepName} | Ad: ${utmContent || "organic"} | Province: ${province || "N/A"}`
      )
    }

    // Enregistrement dans Supabase pour analyse des cohortes et règles KILL / SCALE
    if (!skipDbLog) {
      try {
        const supabase = createServiceRoleClient()
        await supabase
          .from("funnel_step_events")
          .insert({
            session_id: typeof sessionId === "string" ? sessionId.slice(0, 64) : "anonymous",
            step_number: step,
            step_name: typeof stepName === "string" ? stepName.slice(0, 100) : `Step ${step}`,
            province: typeof province === "string" ? province.slice(0, 50) : null,
            utm_source: typeof utmSource === "string" ? utmSource.slice(0, 50) : null,
            utm_campaign: typeof utmCampaign === "string" ? utmCampaign.slice(0, 100) : null,
            utm_content: typeof utmContent === "string" ? utmContent.slice(0, 100) : null,
            utm_term: typeof utmTerm === "string" ? utmTerm.slice(0, 100) : null,
            created_at: new Date().toISOString(),
          })
          .select("id")
          .maybeSingle()
      } catch {
        // Si la table n'est pas encore migrée ou en cas de coupure réseau, on n'interrompt pas le visiteur
      }
    }

    const resolvedFbclid = typeof fbclid === "string" && fbclid.trim() !== "" ? fbclid.trim() : undefined

    // Relais CAPI Meta PageView à l'étape 1 (dédupliqué avec le Pixel navigateur via le même event_id)
    if (step === 1 && typeof metaPageViewEventId === "string" && metaPageViewEventId.trim() !== "") {
      try {
        await sendMetaConversionApiEvent({
          eventName: "PageView",
          eventId: metaPageViewEventId.trim(),
          countryCode: "be",
          fbclid: resolvedFbclid,
          ...getMetaRequestContext(request, sourceUrl, fbp, fbc),
        })
      } catch {
        // Relais non bloquant côté visiteur
      }
    }

    // Relais CAPI Meta InitiateCheckout si le CP Wallonie/Bruxelles est valide (filtre le hors-zone)
    if (
      metaEventName === "InitiateCheckout" &&
      typeof eventId === "string" &&
      eventId.trim() !== "" &&
      typeof postalCode === "string" &&
      isSupportedB2CPostalCode(postalCode.trim())
    ) {
      try {
        await sendMetaConversionApiEvent({
          eventName: "InitiateCheckout",
          eventId: eventId.trim(),
          postalCode: postalCode.trim(),
          countryCode: "be",
          fbclid: resolvedFbclid,
          ...getMetaRequestContext(request, sourceUrl, fbp, fbc),
          segment: "B2C",
          value: 15,
          contentName: "Audit Solaire Wallonie",
        })
      } catch {
        // Relais non bloquant côté visiteur
      }
    }

    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ ok: true })
  }
}
