const { test } = require("node:test")
const assert = require("node:assert/strict")
const crypto = require("node:crypto")
const fs = require("node:fs")
const vm = require("node:vm")
const path = require("node:path")
const ts = require("typescript")

const ROOT = path.resolve(__dirname, "..")

function createLoader(mocks = {}, env = {}, globals = {}) {
  const cache = new Map()
  function load(relFile) {
    const norm = relFile.replace(/\\/g, "/")
    if (cache.has(norm)) return cache.get(norm)
    const mod = { exports: {} }
    cache.set(norm, mod.exports)
    const context = {
      module: mod,
      exports: mod.exports,
      Buffer,
      URL,
      URLSearchParams,
      Response,
      AbortSignal,
      console: { ...console, warn() {}, error() {} },
      process: { env },
      ...globals,
      require: (name) => {
        if (Object.hasOwn(mocks, name)) return mocks[name]
        if (name.startsWith("@/")) {
          const target = name.slice(2)
          if (target.endsWith(".json")) {
            return JSON.parse(fs.readFileSync(path.join(ROOT, target), "utf8"))
          }
          return load(`${target}.ts`)
        }
        if (name.startsWith("./") || name.startsWith("../")) {
          const joined = path.posix.join(path.posix.dirname(norm), name)
          if (joined.endsWith(".json")) {
            return JSON.parse(fs.readFileSync(path.join(ROOT, joined), "utf8"))
          }
          return load(`${joined}.ts`)
        }
        return require(name)
      },
    }
    const source = fs.readFileSync(path.join(ROOT, norm), "utf8")
    const transpiled = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    }).outputText
    vm.runInNewContext(transpiled, context)
    cache.set(norm, mod.exports)
    return mod.exports
  }
  return load
}

function makeTwilioSig(url, params, authToken) {
  const dataToSign =
    url +
    Object.keys(params)
      .sort()
      .map((k) => k + params[k])
      .join("")
  return crypto.createHmac("sha1", authToken).update(dataToSign, "utf8").digest("base64")
}

function makeMockRequest(url, params, sig) {
  const headers = new Map()
  headers.set("x-forwarded-proto", "https")
  headers.set("x-forwarded-host", "www.aegissolaire.com")
  if (sig) headers.set("x-twilio-signature", sig)
  return {
    url,
    headers: {
      get: (k) => headers.get(k.toLowerCase()) ?? null,
    },
    text: async () => new URLSearchParams(params).toString(),
  }
}

test("safeSendTransactionalSms envoie via +32460238109, ajoute l'instruction STOP et bloque les opt-outs", async () => {
  const sentCalls = []
  const auditInserts = []
  let optoutRows = []

  const supabaseMock = {
    from: (table) => {
      if (table === "partners") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: { sms_alerts_opt_in: true } }),
            }),
          }),
        }
      }
      if (table === "communication_optouts") {
        return {
          select: () => ({
            in: () => ({
              or: () => ({
                limit: async () => ({ data: optoutRows, error: null }),
              }),
            }),
          }),
        }
      }
      if (table === "audit_log") {
        return {
          select: () => ({
            eq: () => ({
              contains: () => ({
                limit: async () => ({ data: [], error: null }),
              }),
            }),
          }),
          insert: async (row) => {
            auditInserts.push(row)
            return { error: null }
          },
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }

  const load = createLoader(
    {
      "@/lib/supabase/admin": { createServiceRoleClient: () => supabaseMock },
    },
    {
      NODE_ENV: "production",
      NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com",
      PARTNER_NOTIFY_SECRET: "secret-sms-test",
      TWILIO_ACCOUNT_SID: "AC_TEST",
      TWILIO_AUTH_TOKEN: "TOK_TEST",
      TWILIO_FROM_NUMBER: "+32460238109",
    },
    {
      fetch: async (url, init) => {
        sentCalls.push({ url, body: new URLSearchParams(init.body) })
        return {
          ok: true,
          status: 201,
          json: async () => ({ sid: "SM_TEST_123" }),
        }
      },
    }
  )

  const smsMod = load("lib/twilio-sms.ts")
  const resOk = await smsMod.safeSendTransactionalSms({
    toPhone: "0475 11 22 33",
    body: "Aegis Solaire : test notification",
    audience: "prospect",
    leadId: "lead-abc",
    context: "warm_handshake_shared",
    supabase: supabaseMock,
  })

  assert.equal(resOk.sent, true)
  assert.equal(resOk.sid, "SM_TEST_123")
  assert.equal(sentCalls.length, 1)
  assert.equal(sentCalls[0].body.get("From"), "+32460238109")
  assert.equal(sentCalls[0].body.get("To"), "+32475112233")
  assert.match(sentCalls[0].body.get("Body"), /Repondez STOP pour arreter les SMS\./)
  assert.doesNotMatch(sentCalls[0].body.get("Body"), /\/stop\//)
  assert.equal(auditInserts.length, 1)
  assert.equal(auditInserts[0].action, "TRANSACTIONAL_SMS_SENT")

  // Opt-out actif -> fail-closed
  optoutRows = [{ id: "opt-1", channel: "sms", pause_until: null }]
  const resBlocked = await smsMod.safeSendTransactionalSms({
    toPhone: "0475 11 22 33",
    body: "Ne doit pas partir",
    audience: "prospect",
    leadId: "lead-abc",
    context: "warm_handshake_shared",
    supabase: supabaseMock,
  })
  assert.equal(resBlocked.sent, false)
  assert.equal(resBlocked.blocked, true)
  assert.equal(resBlocked.skippedReason, "OPTOUT_ACTIVE")
  assert.equal(sentCalls.length, 1)
})

test("recordCommunicationOptout synchronise partners.sms_alerts_opt_in=false même par téléphone seul", async () => {
  const updatedPartnerIds = []
  const supabaseMock = {
    from: (table) => {
      if (table === "communication_optouts") {
        return { insert: async () => ({ error: null }) }
      }
      if (table === "audit_log") {
        return { insert: async () => ({ error: null }) }
      }
      if (table === "partners") {
        return {
          select: () => ({
            not: async () => ({
              data: [
                { id: "p-match", phone: "0476 55 66 77" },
                { id: "p-other", phone: "0475 00 00 00" },
              ],
            }),
          }),
          update: (payload) => ({
            in: async (_col, ids) => {
              updatedPartnerIds.push({ payload, ids })
              return { error: null }
            },
          }),
        }
      }
      throw new Error(`Unexpected table ${table}`)
    },
  }

  const load = createLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => supabaseMock } },
    { PARTNER_NOTIFY_SECRET: "secret-sms-test" }
  )
  const optoutMod = load("lib/communication-optout.ts")
  await optoutMod.recordCommunicationOptout({
    audience: "installer",
    channel: "sms",
    phone: "+32476556677",
    source: "twilio_inbound_stop",
    supabase: supabaseMock,
  })

  assert.equal(updatedPartnerIds.length, 1)
  assert.equal(updatedPartnerIds[0].payload.sms_alerts_opt_in, false)
  assert.deepEqual(updatedPartnerIds[0].ids, ["p-match"])
})

test("webhooks twilio-inbound et twilio-voice valident HMAC-SHA1 et répondent en TwiML FR", async () => {
  const recordedOptouts = []
  const auditLogs = []
  const sentAdminEmails = []

  const supabaseMock = {
    from: (table) => {
      if (table === "audit_log") {
        return {
          insert: async (row) => {
            auditLogs.push(row)
            return { error: null }
          },
        }
      }
      return { insert: async () => ({ error: null }) }
    },
  }

  const load = createLoader(
    {
      "next/server": {
        NextResponse: {
          json: (body, init) =>
            new Response(JSON.stringify(body), {
              status: init?.status ?? 200,
              headers: { "Content-Type": "application/json" },
            }),
        },
      },
      resend: {
        Resend: class {
          constructor() {
            this.emails = {
              send: async (payload) => {
                sentAdminEmails.push(payload)
                return { data: { id: "em-1" }, error: null }
              },
            }
          }
        },
      },
      "@/lib/supabase/admin": { createServiceRoleClient: () => supabaseMock },
      "@/lib/notify-admin-lead": { getAdminAlertRecipients: () => ["ops@aegissolaire.com"] },
      "@/lib/communication-optout": {
        normalizeOptoutPhone: (p) => (p === "+32476123456" ? "+32476123456" : null),
        recordCommunicationOptout: async (arg) => {
          recordedOptouts.push(arg)
          return { ok: true, closedLead: false }
        },
      },
    },
    {
      TWILIO_AUTH_TOKEN: "AUTH_SECRET_123",
      RESEND_API_KEY: "re_test_123",
    }
  )

  const inbound = load("app/api/webhooks/twilio-inbound/route.ts")
  const voice = load("app/api/webhooks/twilio-voice/route.ts")

  // 1. Signature invalide rejetée (403)
  const badReq = makeMockRequest(
    "https://www.aegissolaire.com/api/webhooks/twilio-inbound",
    { From: "+32476123456", Body: "STOP" },
    "bad-sig"
  )
  const badRes = await inbound.POST(badReq)
  assert.equal(badRes.status, 403)

  // 2. STOP valide -> opt-out prospect + installer + TwiML confirmation
  const stopParams = { From: "+32476123456", To: "+32460238109", Body: "STOP" }
  const stopSig = makeTwilioSig(
    "https://www.aegissolaire.com/api/webhooks/twilio-inbound",
    stopParams,
    "AUTH_SECRET_123"
  )
  const stopRes = await inbound.POST(
    makeMockRequest("https://www.aegissolaire.com/api/webhooks/twilio-inbound", stopParams, stopSig)
  )
  assert.equal(stopRes.status, 200)
  const stopXml = await stopRes.text()
  assert.match(stopXml, /vos notifications par SMS sont desactivees immediatement/)
  assert.equal(recordedOptouts.length, 2)

  // 3. Message non-STOP -> journalisé + email admin
  const msgParams = {
    From: "+32476123456",
    To: "+32460238109",
    Body: "Bonjour, puis-je recevoir le devis par email ?",
    MessageSid: "SM_IN_1",
  }
  const msgSig = makeTwilioSig(
    "https://www.aegissolaire.com/api/webhooks/twilio-inbound",
    msgParams,
    "AUTH_SECRET_123"
  )
  const msgRes = await inbound.POST(
    makeMockRequest("https://www.aegissolaire.com/api/webhooks/twilio-inbound", msgParams, msgSig)
  )
  assert.equal(msgRes.status, 200)
  assert.equal(auditLogs.length, 1)
  assert.equal(auditLogs[0].action, "TWILIO_INBOUND_SMS")
  assert.equal(sentAdminEmails.length, 1)

  // 4. Voice webhook -> TwiML français + Hangup
  const voiceParams = { From: "+32476123456", To: "+32460238109", CallSid: "CA_1" }
  const voiceSig = makeTwilioSig(
    "https://www.aegissolaire.com/api/webhooks/twilio-voice",
    voiceParams,
    "AUTH_SECRET_123"
  )
  const voiceRes = await voice.POST(
    makeMockRequest("https://www.aegissolaire.com/api/webhooks/twilio-voice", voiceParams, voiceSig)
  )
  assert.equal(voiceRes.status, 200)
  const voiceXml = await voiceRes.text()
  assert.match(voiceXml, /<Say language="fr-FR">/)
  assert.match(voiceXml, /contact@aegissolaire\.com/)
  assert.match(voiceXml, /<Hangup\/>/)
})
