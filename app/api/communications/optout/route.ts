import { NextRequest, NextResponse } from "next/server"
import {
  getCommunicationPreferencesState,
  reactivateCommunicationOptout,
  recordCommunicationOptout,
  verifyCommunicationOptoutToken,
  type OptoutChannel,
} from "@/lib/communication-optout"

export const dynamic = "force-dynamic"

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  let token = (searchParams.get("token") || "").trim()
  let channelOverride: OptoutChannel | undefined
  let closeLead = false
  let pauseDays: number | null = null
  let reason: string | null = null
  let isEnableAction = false

  const contentType = request.headers.get("content-type") || ""
  if (contentType.includes("application/json")) {
    try {
      const body = await request.json()
      if (typeof body.token === "string" && !token) token = body.token.trim()
      if (body.action === "enable" || body.enable === true) {
        isEnableAction = true
      }
      if (body.channel === "sms" || body.channel === "email" || body.channel === "all") {
        channelOverride = body.channel
      }
      if (body.closeLead === true) closeLead = true
      if (typeof body.pauseDays === "number" && body.pauseDays > 0) {
        pauseDays = Math.min(90, Math.round(body.pauseDays))
      }
      if (typeof body.reason === "string") reason = body.reason
    } catch {
      return NextResponse.json({ error: "Payload JSON invalide." }, { status: 400 })
    }
  } else if (contentType.includes("application/x-www-form-urlencoded")) {
    // Support RFC 8058 List-Unsubscribe=One-Click
    const raw = await request.text().catch(() => "")
    if (raw.includes("List-Unsubscribe=One-Click")) {
      channelOverride = "email"
      reason = "rfc8058_one_click"
    }
  }

  const decoded = verifyCommunicationOptoutToken(token)
  if (!decoded) {
    return NextResponse.json({ error: "Lien de gestion invalide ou expiré." }, { status: 403 })
  }

  const targetChannel = channelOverride ?? decoded.channel

  if (isEnableAction) {
    const state = await reactivateCommunicationOptout({
      audience: decoded.audience,
      channel: targetChannel,
      email: decoded.email,
      phone: decoded.phoneE164,
      leadId: decoded.leadId,
      partnerId: decoded.partnerId,
      source: "stop_page_user_click",
    })

    return NextResponse.json({
      ok: true,
      action: "enable",
      audience: decoded.audience,
      channel: targetChannel,
      smsEnabled: state.smsEnabled,
      emailEnabled: state.emailEnabled,
    })
  }

  const result = await recordCommunicationOptout({
    audience: decoded.audience,
    channel: targetChannel,
    email: decoded.email,
    phone: decoded.phoneE164,
    leadId: decoded.leadId,
    partnerId: decoded.partnerId,
    pauseDays,
    closeLead,
    reason,
    source: reason === "rfc8058_one_click" ? "rfc8058" : "one_click_link",
  })

  const state = await getCommunicationPreferencesState({
    audience: decoded.audience,
    email: decoded.email,
    phoneE164: decoded.phoneE164,
    leadId: decoded.leadId,
    partnerId: decoded.partnerId,
  })

  return NextResponse.json({
    ok: true,
    action: "disable",
    audience: decoded.audience,
    channel: targetChannel,
    closedLead: result.closedLead,
    pauseDays,
    smsEnabled: state.smsEnabled,
    emailEnabled: state.emailEnabled,
  })
}
