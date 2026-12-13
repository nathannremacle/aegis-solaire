const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

function loadTs(relPath) {
  const fullPath = path.join(__dirname, "..", relPath)
  const source = fs.readFileSync(fullPath, "utf8")
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  })
  const mod = { exports: {} }
  const context = {
    exports: mod.exports,
    module: mod,
    console,
    process,
    require,
  }
  vm.runInNewContext(compiled.outputText, context, { filename: fullPath })
  return mod.exports
}

const mp = loadTs("lib/media-partner-commission.ts")
const regSchema = loadTs("lib/media-partner-registration-schema.ts")

test("Tarifs par défaut : 30 € B2B et 10 € B2C", () => {
  assert.equal(mp.DEFAULT_MP_COMMISSION_B2B, 30)
  assert.equal(mp.DEFAULT_MP_COMMISSION_B2C, 10)
  assert.equal(mp.getLeadCommissionAmount("B2B", {}), 30)
  assert.equal(mp.getLeadCommissionAmount("B2C", {}), 10)
  assert.equal(mp.getLeadCommissionAmount("B2B", { commission_b2b: 45, commission_b2c: 12 }), 45)
})

test("Qualification commission : HOT_LEAD non publié ne déclenche PAS de commission", () => {
  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-1",
      segment: "B2B",
      status: "HOT_LEAD",
      marketplace_status: "pending_review",
      media_payout_id: null,
      qualification_metadata: null,
    }),
    "pending"
  )
})

test("Qualification commission : publié available/sold_out ouvre droit à commission", () => {
  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-2",
      segment: "B2B",
      status: "qualified",
      marketplace_status: "available",
      media_payout_id: null,
      qualification_metadata: { withdrawn_from_marketplace: false },
    }),
    "qualified"
  )

  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-3",
      segment: "B2C",
      status: "qualified",
      marketplace_status: "sold_out",
      media_payout_id: null,
      qualification_metadata: null,
    }),
    "qualified"
  )
})

test("Retrait marketplace, rejet ou litige approuvé annule la commission", () => {
  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-4",
      status: "qualified",
      marketplace_status: "available",
      qualification_metadata: { withdrawn_from_marketplace: true },
    }),
    "pending"
  )

  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-5",
      status: "lost",
      marketplace_status: "rejected",
    }),
    "rejected"
  )

  const disputedIds = new Set(["lead-6"])
  assert.equal(
    mp.evaluateMediaPartnerLeadState(
      {
        id: "lead-6",
        status: "qualified",
        marketplace_status: "sold_out",
      },
      disputedIds
    ),
    "rejected"
  )
})

test("Lead rattaché à un payout passe en statut paid", () => {
  assert.equal(
    mp.evaluateMediaPartnerLeadState({
      id: "lead-7",
      status: "qualified",
      marketplace_status: "sold_out",
      media_payout_id: "payout-uuid-1",
    }),
    "paid"
  )
})

test("Régime fiscal BE 21% vs Espagne autoliquidation UE 0% vs sans TVA", () => {
  const beVat = mp.resolveMediaPartnerTaxRegime({ country: "BE", vatNumber: "BE0123456789" })
  assert.equal(beVat.taxRegime, "be_21")
  assert.equal(beVat.vatRate, 21)

  const esVat = mp.resolveMediaPartnerTaxRegime({ country: "ES", vatNumber: "ESB12345678" })
  assert.equal(esVat.taxRegime, "eu_reverse_charge")
  assert.equal(esVat.vatRate, 0)

  const esNoVat = mp.resolveMediaPartnerTaxRegime({ country: "ES", vatNumber: "" })
  assert.equal(esNoVat.taxRegime, "non_vat")
  assert.equal(esNoVat.vatRate, 0)
})

test("Validation IBAN SEPA et assainissement tracking code", () => {
  assert.equal(mp.isValidIban("BE68 5390 0754 7034"), true)
  assert.equal(mp.isValidIban("ES91 2100 0418 4502 0005 1332"), true)
  assert.equal(mp.isValidIban("ES00 2100 0418 4502 0005 1332"), false)
  assert.equal(mp.isValidIban("INVALID"), false)

  assert.equal(mp.sanitizeMediaPartnerCode("MP-ACME-1234ABCD"), "MP-ACME-1234ABCD")
  assert.equal(mp.sanitizeMediaPartnerCode("<script>alert(1)</script>"), null)
  assert.equal(mp.sanitizeMediaPartnerCode("ab"), null)
})

test("Schéma candidature Media Partner : bloque si TVA manquante ou cases CGV/RGPD non cochées", () => {
  const validPayload = {
    name: "Alfonso Lopez",
    email: "alfonso@fonsi.es",
    companyName: "FONSI SL",
    country: "es",
    vatNumber: "es b12345678",
    websiteUrl: "https://fonsi.es",
    acquisitionChannel: "b2b_direct_optin",
    experienceDescription: "Génération de leads B2B solaire avec consentement écrit préalable des dirigeants.",
    expectedLeadsPerMonth: 15,
    b2bStatusCertified: true,
    rgpdOptinCertified: true,
    termsAccepted: true,
  }

  const ok = regSchema.mediaPartnerRegistrationSchema.safeParse(validPayload)
  assert.equal(ok.success, true)
  if (ok.success) {
    assert.equal(ok.data.country, "ES")
    assert.equal(ok.data.vatNumber, "ESB12345678")
  }

  const missingTerms = regSchema.mediaPartnerRegistrationSchema.safeParse({
    ...validPayload,
    termsAccepted: false,
  })
  assert.equal(missingTerms.success, false)

  const missingRgpd = regSchema.mediaPartnerRegistrationSchema.safeParse({
    ...validPayload,
    rgpdOptinCertified: false,
  })
  assert.equal(missingRgpd.success, false)

  const missingVat = regSchema.mediaPartnerRegistrationSchema.safeParse({
    ...validPayload,
    vatNumber: "",
  })
  assert.equal(missingVat.success, false)
})
