"use client"

import { useEffect } from "react"
import { useSearchParams } from "next/navigation"
import {
  MEDIA_PARTNER_REF_COOKIE,
  MEDIA_PARTNER_REF_MAX_AGE_SECONDS,
  sanitizeMediaPartnerCode,
} from "@/lib/media-partner-commission"

const SESSION_KEY = "mp_ref"
const LOCAL_KEY = "aegis_mp_ref"

interface StoredRefPayload {
  code: string
  expiresAt: number
}

function writeRefCookie(code: string) {
  try {
    const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : ""
    document.cookie = `${MEDIA_PARTNER_REF_COOKIE}=${encodeURIComponent(code)}; Max-Age=${MEDIA_PARTNER_REF_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`
  } catch {
    // cookie unavailable
  }
}

function readRefCookie(): string | null {
  try {
    if (typeof document === "undefined") return null
    const prefix = `${MEDIA_PARTNER_REF_COOKIE}=`
    const parts = document.cookie.split(";")
    for (const part of parts) {
      const trimmed = part.trim()
      if (trimmed.startsWith(prefix)) {
        return sanitizeMediaPartnerCode(decodeURIComponent(trimmed.slice(prefix.length)))
      }
    }
    return null
  } catch {
    return null
  }
}

export function MediaPartnerRefTracker() {
  const searchParams = useSearchParams()

  useEffect(() => {
    const ref = sanitizeMediaPartnerCode(searchParams.get("ref"))
    if (!ref) return

    writeRefCookie(ref)

    try {
      const payload: StoredRefPayload = {
        code: ref,
        expiresAt: Date.now() + MEDIA_PARTNER_REF_MAX_AGE_SECONDS * 1000,
      }
      localStorage.setItem(LOCAL_KEY, JSON.stringify(payload))
    } catch {
      // localStorage unavailable
    }

    try {
      sessionStorage.setItem(SESSION_KEY, ref)
    } catch {
      // sessionStorage unavailable
    }
  }, [searchParams])

  return null
}

export function getStoredMediaPartnerRef(): string | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<StoredRefPayload>
        if (parsed.code && typeof parsed.expiresAt === "number") {
          if (parsed.expiresAt > Date.now()) {
            const safe = sanitizeMediaPartnerCode(parsed.code)
            if (safe) return safe
          } else {
            localStorage.removeItem(LOCAL_KEY)
          }
        }
      } catch {
        const legacy = sanitizeMediaPartnerCode(raw)
        if (legacy) return legacy
      }
    }
  } catch {
    // localStorage unavailable
  }

  const fromCookie = readRefCookie()
  if (fromCookie) return fromCookie

  try {
    return sanitizeMediaPartnerCode(sessionStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}
