const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

function resolveTsFile(basePath) {
  if (fs.existsSync(basePath + ".ts")) return basePath + ".ts"
  if (fs.existsSync(basePath + ".tsx")) return basePath + ".tsx"
  if (fs.existsSync(path.join(basePath, "index.ts"))) return path.join(basePath, "index.ts")
  return basePath
}

function loadTs(relPath, cache = new Map()) {
  const fullPath = path.join(__dirname, "..", relPath)
  if (cache.has(fullPath)) return cache.get(fullPath).exports

  const source = fs.readFileSync(fullPath, "utf8")
  const mod = { exports: {} }
  cache.set(fullPath, mod)

  const context = {
    exports: mod.exports,
    module: mod,
    console,
    process,
    Buffer,
    URL,
    URLSearchParams,
    Response,
    AbortSignal,
    setTimeout,
    clearTimeout,
    fetch: (...args) => globalThis.fetch(...args),
    require: (name) => {
      if (name === "next/server") {
        return {
          NextRequest: class {},
          NextResponse: {
            json: (body, init) => ({ body, init }),
          },
        }
      }
      if (name === "next/cache") {
        return {
          revalidateTag: () => {},
          revalidatePath: () => {},
        }
      }
      if (name.startsWith("@/")) {
        const resolved = resolveTsFile(path.join(__dirname, "..", name.slice(2)))
        return loadTs(path.relative(path.join(__dirname, ".."), resolved), cache)
      }
      if (name.startsWith("./") || name.startsWith("../")) {
        const baseDir = path.dirname(fullPath)
        const resolved = resolveTsFile(path.resolve(baseDir, name))
        return loadTs(path.relative(path.join(__dirname, ".."), resolved), cache)
      }
      return require(name)
    },
  }

  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText

  vm.runInNewContext(transpiled, context)
  return mod.exports
}

const disputesPolicy = loadTs("lib/disputes-policy.ts")
const verification = loadTs("lib/dispute-prospect-verification.ts")
const twilioInbound = loadTs("app/api/webhooks/twilio-inbound/route.ts")

test("validateUnreachableAttempts : rejette moins de 3 tentatives", () => {
  const res = disputesPolicy.validateUnreachableAttempts({
    attempts: [
      { at: "2026-12-10T09:00:00Z", channel: "phone" },
      { at: "2026-12-10T15:00:00Z", channel: "sms" },
    ],
    purchasedAt: "2026-12-09T10:00:00Z",
    nowMs: new Date("2026-12-12T10:00:00Z").getTime(),
  })
  assert.equal(res.valid, false)
  assert.equal(res.code, "ATTEMPTS_REQUIRED")
})

test("validateUnreachableAttempts : rejette espacement < 4 h", () => {
  const res = disputesPolicy.validateUnreachableAttempts({
    attempts: [
      { at: "2026-12-10T09:00:00Z", channel: "phone" },
      { at: "2026-12-10T11:30:00Z", channel: "sms" },
      { at: "2026-12-11T10:00:00Z", channel: "phone" },
    ],
    purchasedAt: "2026-12-09T10:00:00Z",
    nowMs: new Date("2026-12-12T10:00:00Z").getTime(),
  })
  assert.equal(res.valid, false)
  assert.equal(res.code, "ATTEMPTS_SPACING_TOO_SHORT")
})

test("validateUnreachableAttempts : rejette tentative antérieure à l'achat", () => {
  const res = disputesPolicy.validateUnreachableAttempts({
    attempts: [
      { at: "2026-12-09T08:00:00Z", channel: "phone" },
      { at: "2026-12-10T10:00:00Z", channel: "sms" },
      { at: "2026-12-11T10:00:00Z", channel: "phone" },
    ],
    purchasedAt: "2026-12-09T10:00:00Z",
    nowMs: new Date("2026-12-12T10:00:00Z").getTime(),
  })
  assert.equal(res.valid, false)
  assert.equal(res.code, "ATTEMPTS_INVALID_DATE")
})

test("validateUnreachableAttempts : exige 1 canal écrit si written_first", () => {
  const res = disputesPolicy.validateUnreachableAttempts({
    attempts: [
      { at: "2026-12-10T09:00:00Z", channel: "phone" },
      { at: "2026-12-10T14:00:00Z", channel: "phone" },
      { at: "2026-12-11T10:00:00Z", channel: "phone" },
    ],
    purchasedAt: "2026-12-09T10:00:00Z",
    nowMs: new Date("2026-12-12T10:00:00Z").getTime(),
    contactPreference: "written_first",
  })
  assert.equal(res.valid, false)
  assert.equal(res.code, "ATTEMPTS_WRITTEN_REQUIRED")
})

test("validateUnreachableAttempts : accepte 3 tentatives espacées ≥ 4 h avec 1 SMS", () => {
  const res = disputesPolicy.validateUnreachableAttempts({
    attempts: [
      { at: "2026-12-11T10:00:00Z", channel: "phone" },
      { at: "2026-12-10T09:00:00Z", channel: "sms" },
      { at: "2026-12-10T14:00:00Z", channel: "phone" },
    ],
    purchasedAt: "2026-12-09T10:00:00Z",
    nowMs: new Date("2026-12-12T10:00:00Z").getTime(),
    contactPreference: "written_first",
  })
  assert.equal(res.valid, true)
  assert.equal(res.normalized?.length, 3)
  assert.equal(res.normalized?.[0].channel, "sms")
})

test("classifyProspectDisputeReply : classe correctement SMS et réponses e-mail", () => {
  assert.equal(verification.classifyProspectDisputeReply("1").verdict, "contacted")
  assert.equal(verification.classifyProspectDisputeReply("2").verdict, "no_contact")
  assert.equal(verification.classifyProspectDisputeReply("3").verdict, "withdrawn")
  assert.equal(verification.classifyProspectDisputeReply("OUI").verdict, "contacted")
  assert.equal(verification.classifyProspectDisputeReply("NON").verdict, "no_contact")
  assert.equal(
    verification.classifyProspectDisputeReply("Non personne ne m'a appelé ni écrit").verdict,
    "no_contact"
  )
  assert.equal(
    verification.classifyProspectDisputeReply(
      "Oui ils m'ont envoyé un devis mais c'est trop cher"
    ).verdict,
    "contacted"
  )
  assert.equal(
    verification.classifyProspectDisputeReply("J'ai abandonné le projet solaire").verdict,
    "withdrawn"
  )
  assert.equal(verification.classifyProspectDisputeReply("Bonjour merci").verdict, "unclear")

  const quotedReply =
    "2 - Non, je n'ai reçu aucun appel ni SMS.\n\nLe 17 déc. 2026 à 11:00, Aegis Solaire <suivi+123@inbound.aegissolaire.com> a écrit :\n> Oui, j'ai bien été contacté"
  const parsedQuoted = verification.classifyProspectDisputeReply(quotedReply)
  assert.equal(parsedQuoted.verdict, "no_contact")
  assert.equal(parsedQuoted.cleanedText, "2 - Non, je n'ai reçu aucun appel ni SMS.")
})

test("createDisputeVerifyToken & verifyDisputeVerifyToken : HMAC et expiration", () => {
  const token = verification.createDisputeVerifyToken({
    disputeId: "c694a9ff-fa93-448a-8cea-42010221ce23",
    leadId: "b1939f6e-bae1-4d43-bfaa-37a86c19dcb4",
    ttlDays: 14,
  })
  const ok = verification.verifyDisputeVerifyToken(token)
  assert.equal(ok?.disputeId, "c694a9ff-fa93-448a-8cea-42010221ce23")
  assert.equal(ok?.leadId, "b1939f6e-bae1-4d43-bfaa-37a86c19dcb4")

  const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a")
  assert.equal(verification.verifyDisputeVerifyToken(tampered), null)

  const expiredToken = verification.createDisputeVerifyToken({
    disputeId: "c694a9ff-fa93-448a-8cea-42010221ce23",
    leadId: "b1939f6e-bae1-4d43-bfaa-37a86c19dcb4",
    ttlDays: -1,
  })
  assert.equal(verification.verifyDisputeVerifyToken(expiredToken), null)
})

test("extractDisputeIdFromInboundRecipients : extrait l'UUID de suivi+<id>@inbound.aegissolaire.com", () => {
  assert.equal(
    verification.extractDisputeIdFromInboundRecipients([
      "Aegis Solaire <suivi+c694a9ff-fa93-448a-8cea-42010221ce23@inbound.aegissolaire.com>",
    ]),
    "c694a9ff-fa93-448a-8cea-42010221ce23"
  )
  assert.equal(
    verification.extractDisputeIdFromInboundRecipients("factures@inbound.aegissolaire.com"),
    null
  )
})

test("isStrictStopKeyword vs isInboundSmsStopKeyword : NON n'est pas traité comme STOP pendant un contrôle litige", () => {
  assert.equal(twilioInbound.isInboundSmsStopKeyword("NON"), true)
  assert.equal(twilioInbound.isStrictStopKeyword("NON"), false)
  assert.equal(twilioInbound.isStrictStopKeyword("STOP"), true)
  assert.equal(twilioInbound.isStrictStopKeyword("ARRET"), true)
})

test("resolveAutoDisputeVerificationChannels : applique les garde-fous par motif, test, doublon et validité canal", () => {
  const plain = (v) => JSON.parse(JSON.stringify(v))

  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "wrong_number",
        lead: { phone: "+32470123456", email: "test@example.com" },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "not_unreachable" }
  )

  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        partnerIsTest: true,
        lead: { phone: "+32470123456", email: "test@example.com" },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "test_partner" }
  )

  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        lead: {
          phone: "+32470123456",
          email: "test@example.com",
          qualification_metadata: { is_showcase: true },
        },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "showcase_lead" }
  )

  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        hasActiveProspectCheck: true,
        lead: { phone: "+32470123456", email: "test@example.com" },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "already_active" }
  )

  // Mobile valide (même non OTP) + e-mail valide → SMS + E-mail
  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        lead: {
          phone: "+32491029244",
          phone_verified: false,
          phone_line_type: "mobile",
          email: "dominican.caraibes@hotmail.com",
          email_verified: true,
          qualification_metadata: {
            verifications: {
              twilioLookup: { valid: true, lineType: "mobile" },
              emailMx: { valid: true, isDisposable: false },
            },
          },
        },
      })
    ),
    { shouldSend: true, channels: ["sms", "email"] }
  )

  // Ligne fixe + e-mail rebond → aucun canal
  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        lead: {
          phone: "+3221234567",
          phone_line_type: "landline",
          email: "bounce@example.com",
          email_bounced_at: "2026-12-10T10:00:00Z",
        },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "no_reachable_channel" }
  )

  // Ligne fixe + e-mail valide → E-mail uniquement
  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        lead: {
          phone: "+3221234567",
          phone_line_type: "landline",
          email: "ok@example.com",
          qualification_metadata: {
            verifications: { emailMx: { valid: true, isDisposable: false } },
          },
        },
      })
    ),
    { shouldSend: true, channels: ["email"] }
  )

  // Mobile invalide + e-mail jetable → aucun canal
  assert.deepEqual(
    plain(
      verification.resolveAutoDisputeVerificationChannels({
        reason: "unreachable",
        lead: {
          phone: "+32470000000",
          email: "tmp@mailinator.com",
          qualification_metadata: {
            verifications: {
              twilioLookup: { valid: false, lineType: "mobile" },
              emailMx: { valid: true, isDisposable: true },
            },
          },
        },
      })
    ),
    { shouldSend: false, channels: [], skipReason: "no_reachable_channel" }
  )
})
