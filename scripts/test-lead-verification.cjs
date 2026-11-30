const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const vm = require("node:vm")
const ts = require("typescript")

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
    AbortSignal,
    setTimeout,
    clearTimeout,
    fetch: (...args) => globalThis.fetch(...args),
    require: (name) => {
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

function resolveTsFile(basePath) {
  if (fs.existsSync(basePath + ".ts")) return basePath + ".ts"
  if (fs.existsSync(basePath + ".tsx")) return basePath + ".tsx"
  if (fs.existsSync(path.join(basePath, "index.ts"))) return path.join(basePath, "index.ts")
  return basePath
}

const validation = loadTs("lib/leads-validation.ts")
const schema = loadTs("lib/leads-schema.ts")
const quality = loadTs("lib/lead-quality.ts")
const risk = loadTs("lib/admin/lead-risk.ts")
const engine = loadTs("lib/lead-verification-engine.ts")
const twilioVerify = loadTs("lib/twilio-verify.ts")
const display = loadTs("lib/lead-verification-display.ts")
const confirmEmail = loadTs("lib/prospect-confirmation-email.ts")
const disputesPolicy = loadTs("lib/disputes-policy.ts")
const notifyAdmin = loadTs("lib/notify-admin-lead.ts")
const installerTeaser = loadTs("lib/email-templates/installer-lead-teaser.ts")
const pricing = loadTs("lib/marketplace-pricing.ts")
const addressSpw = loadTs("lib/address-spw.ts")
const googleSolar = loadTs("lib/google-solar.ts")
const googleSolarLayers = loadTs("lib/google-solar-layers.ts")
const solar3dTypes = loadTs("lib/solar-3d-types.ts")
const leadImages = loadTs("lib/lead-images.ts")
const googleSolarAnnouncement = loadTs("lib/email-templates/installer-google-solar-announcement.ts")

test("Téléphone BE/FR : rejette +32470102030 et toutes les suites/répétitions factices", () => {
  const fakeNumbers = [
    "+32470102030",
    "0470 10 20 30",
    "0470 20 30 40",
    "0475 12 34 56",
    "0475 65 43 21",
    "0475 11 22 33",
    "0475 45 45 45",
    "0475 45 64 56",
    "0475 11 44 77",
    "0475 00 00 00",
    "0475 55 55 55",
    "070 22 21 20",
    "0800 12 345",
    "0900 10 200",
    "+33 6 12 34 56 78",
  ]

  for (const num of fakeNumbers) {
    assert.equal(validation.isValidFrBePhone(num), false, `isValidFrBePhone aurait dû rejeter ${num}`)
    assert.equal(
      validation.formatAndValidateBelgianPhone(num).isValid,
      false,
      `formatAndValidateBelgianPhone aurait dû rejeter ${num}`
    )
  }
})

test("Téléphone BE/FR : préserve 100% des numéros réels (GSM, fixes Liège/Charleroi/Namur, +32(0), +33)", () => {
  const realNumbers = [
    { input: "+32495256301", expectedE164: "+32495256301" },
    { input: "+32472612237", expectedE164: "+32472612237" },
    { input: "+32456540472", expectedE164: "+32456540472" },
    { input: "+32471267503", expectedE164: "+32471267503" },
    { input: "+32475524637", expectedE164: "+32475524637" },
    { input: "+32498863785", expectedE164: "+32498863785" },
    { input: "+32 (0)475 82 91 43", expectedE164: "+32475829143" },
    { input: "04 366 91 11", expectedE164: "+3243669111" },
    { input: "071 32 45 67", expectedE164: "+3271324567" },
    { input: "081 24 68 10", expectedE164: "+3281246810" },
    { input: "+33 6 82 41 73 59", expectedE164: "+33682417359" },
  ]

  for (const { input, expectedE164 } of realNumbers) {
    assert.equal(validation.isValidFrBePhone(input), true, `Numéro réel rejeté par isValidFrBePhone : ${input}`)
    assert.equal(
      validation.normalizeFrBePhone(input),
      expectedE164,
      `Normalisation E.164 incorrecte pour ${input}`
    )
  }
})

test("E-mail & Identité : bloque fautes de frappe, jetables, placeholders et faux noms tout en acceptant les vrais prospects", () => {
  assert.match(validation.getEmailError("jean@gmail.be") || "", /gmail\.com/i)
  assert.match(validation.getEmailError("jean@gmal.com") || "", /gmail\.com/i)
  assert.match(validation.getEmailError("jean@skynet.com") || "", /skynet\.be/i)
  assert.ok(validation.getEmailError("prospect@yopmail.com"))
  assert.ok(validation.getEmailError("prospect@mohmal.com"))
  assert.ok(validation.getEmailError("test@gmail.com"))
  assert.ok(validation.getEmailError("azerty@skynet.be"))
  assert.ok(validation.getEmailError("john@example.com"))
  assert.equal(validation.getEmailError("serge.vermeulen@hotmail.com"), null)
  assert.equal(validation.getEmailError("contact@entreprise-wallonne.be"), null)

  assert.equal(validation.isSuspiciousPersonName("test"), true)
  assert.equal(validation.isSuspiciousPersonName("azerty"), true)
  assert.equal(validation.isSuspiciousPersonName("Jean123"), true)
  assert.equal(validation.isSuspiciousPersonName("http://spam.be"), true)
  assert.equal(validation.isSuspiciousPersonName("Jean Dupont"), false)
  assert.equal(validation.isSuspiciousPersonName("Maadaoui"), false)
  assert.equal(validation.isSuspiciousPersonName("Jean-François"), false)
})

test("Géographie & Adresses : bloque 1780 Wemmel / contradictions sans faux positifs sur Chaussée de Bruxelles ou Saint-Nicolas", () => {
  assert.ok(
    validation.detectCityPostalContradiction({
      postalCode: "4000",
      city: "Wemmel Bruxelles",
      siteAddress: "Avenue Roi Albert 1. 18",
      walloniaOnly: true,
    })
  )
  assert.ok(
    validation.detectCityPostalContradiction({
      postalCode: "4000",
      city: "Liège",
      siteAddress: "Avenue Roi Albert 1. 18, 1780 Wemmel",
      walloniaOnly: true,
    })
  )
  assert.equal(
    validation.detectCityPostalContradiction({
      postalCode: "1410",
      city: "Waterloo",
      siteAddress: "Chaussée de Bruxelles 45",
      walloniaOnly: true,
    }),
    null
  )
  assert.equal(
    validation.detectCityPostalContradiction({
      postalCode: "4420",
      city: "Saint-Nicolas",
      siteAddress: "Rue du Centre 12",
      walloniaOnly: true,
    }),
    null
  )
  assert.equal(
    validation.detectCityPostalContradiction({
      postalCode: "1348",
      city: "Louvain-la-Neuve",
      siteAddress: "Grand-Place 1",
      walloniaOnly: true,
    }),
    null
  )
  assert.equal(
    validation.detectCityPostalContradiction({
      postalCode: "7910",
      city: "Forest",
      siteAddress: "Rue de Merbes 5",
      walloniaOnly: true,
    }),
    null
  )
})

test("Schéma Zod leadSubmitSchema : bloque cas Maadaoui/Carlos tout en acceptant B2C Wallonie et B2B Belgique", () => {
  const baseValidB2C = {
    segment: "B2C",
    sourceForm: "b2c_simulator",
    firstName: "Serge",
    lastName: "Vermeulen",
    email: "serge.vermeulen@hotmail.com",
    phone: "+32471267503",
    province: "namur",
    postalCode: "5600",
    city: "Roly",
    siteAddress: "Rue de Senzeilles 14",
    surfaceType: "toiture",
    surfaceArea: 65,
    annualElectricityBill: 2800,
    marketingConsent: true,
  }

  assert.equal(schema.leadSubmitSchema.safeParse(baseValidB2C).success, true)

  assert.equal(
    schema.leadSubmitSchema.safeParse({ ...baseValidB2C, phone: "+32470102030" }).success,
    false
  )
  assert.equal(
    schema.leadSubmitSchema.safeParse({ ...baseValidB2C, postalCode: "1780", city: "Wemmel" }).success,
    false
  )
  assert.equal(
    schema.leadSubmitSchema.safeParse({
      ...baseValidB2C,
      siteAddress: "Avenue Roi Albert 1. 18, 1780 Wemmel Bruxelles",
    }).success,
    false
  )
  assert.equal(
    schema.leadSubmitSchema.safeParse({ ...baseValidB2C, email: "serge@gmail.be" }).success,
    false
  )

  const validB2BBrussels = {
    segment: "B2B",
    sourceForm: "b2b_simulator",
    firstName: "Marc",
    lastName: "Lemaire",
    email: "marc.lemaire@entreprise.be",
    phone: "+32495256301",
    province: "bruxelles",
    postalCode: "1000",
    city: "Bruxelles",
    siteAddress: "Rue Royale 120",
    surfaceType: "toiture",
    surfaceArea: 450,
    annualElectricityBill: 25000,
    company: "Entreprise Solaire SA",
    companyVat: "BE0403170701",
    jobTitle: "Dirigeant",
    marketingConsent: true,
  }
  assert.equal(schema.leadSubmitSchema.safeParse(validB2BBrussels).success, true)
})

test("Gate Publication & Risk Flags : bloque publication des leads invalides et signale les anomalies", () => {
  const fakePhonePublish = quality.evaluateLeadPublishability({
    segment: "B2C",
    province: "hainaut",
    postal_code: "6280",
    city: "Gerpinnes",
    site_address: "Rue Neuve 8",
    surface_area: 42,
    surface_type: "toiture",
    annual_electricity_bill: 2200,
    email: "vdmeiren@gmail.com",
    phone: "+32470102030",
  })
  assert.equal(fakePhonePublish.isPublishable, false)
  assert.ok(fakePhonePublish.missingFields.some((m) => /téléphone/i.test(m)))

  const wemmelPublish = quality.evaluateLeadPublishability({
    segment: "B2C",
    province: "liege",
    postal_code: "1780",
    city: "Wemmel Bruxelles",
    site_address: "Avenue Roi Albert 1. 18",
    surface_area: 50,
    surface_type: "toiture",
    annual_electricity_bill: 2400,
    email: "carlos@gmail.com",
    phone: "+32475524637",
  })
  assert.equal(wemmelPublish.isPublishable, false)
  assert.ok(wemmelPublish.missingFields.length >= 2)

  const validMarketplaceProjection = quality.evaluateLeadPublishability({
    segment: "B2C",
    province: "namur",
    postal_code: "5600",
    city: "Roly",
    surface_area: 65,
    surface_type: "toiture",
    annual_electricity_bill: 2800,
    qualification_metadata: {
      verifications: {
        emailMx: { valid: true, isDisposable: false },
        walloniaAddress: { validInWallonia: true, postalMismatch: false },
      },
    },
  })
  assert.equal(validMarketplaceProjection.isPublishable, true)

  const flags = risk.detectLeadRiskFlags({
    firstName: "Carlos",
    lastName: "Carlos",
    email: "fake@yopmail.com",
    phone: "+32470102030",
    postalCode: "1780",
    city: "Wemmel Bruxelles",
    siteAddress: "Avenue Roi Albert 1. 18",
    province: "liege",
    segment: "B2C",
    qualificationMetadata: {
      verifications: {
        emailMx: { valid: false, isDisposable: true },
        duplicateCheck: { hasDuplicatePhone: true, hasDuplicateEmail: false },
      },
    },
  })
  const codes = new Set(flags.map((f) => f.code))
  assert.ok(codes.has("INVALID_PHONE"))
  assert.ok(codes.has("DISPOSABLE_EMAIL"))
  assert.ok(codes.has("OUT_OF_WALLONIA"))
  assert.ok(codes.has("GEO_CONTRADICTION"))
  assert.ok(codes.has("IDENTICAL_FIRST_LAST_NAME"))
  assert.ok(codes.has("DUPLICATE_CONTACT"))
})

test("Moteur d'enrichissement : DNS MX réel, typo, domaine inexistant, phoneAnalysis et identityAnalysis", async () => {
  const typoMx = await engine.verifyEmailDomainMx("jean@gmail.be")
  assert.equal(typoMx.valid, false)
  assert.equal(typoMx.typoSuggestion, "gmail.com")

  const disposableMx = await engine.verifyEmailDomainMx("spam@tempmailo.com")
  assert.equal(disposableMx.valid, false)
  assert.equal(disposableMx.isDisposable, true)

  const fakeDomainMx = await engine.verifyEmailDomainMx("contact@domaine-inexistant-aegis-999999.be")
  assert.equal(fakeDomainMx.valid, false)
  assert.equal(Boolean(fakeDomainMx.transientError), false)

  const realGmailMx = await engine.verifyEmailDomainMx("contact@gmail.com")
  assert.equal(realGmailMx.valid, true)
  assert.ok(realGmailMx.mxServers.length > 0)

  const fakePhoneRes = engine.verifyPhoneIntegrity("0470 10 20 30")
  assert.equal(fakePhoneRes.valid, false)
  assert.equal(fakePhoneRes.fakePattern, true)

  const validMobileRes = engine.verifyPhoneIntegrity("0495 25 63 01")
  assert.equal(validMobileRes.valid, true)
  assert.equal(validMobileRes.lineType, "mobile")
  assert.equal(validMobileRes.e164, "+32495256301")

  const identRes = engine.verifyIdentityIntegrity({ firstName: "azerty", lastName: "Dupont" })
  assert.equal(identRes.suspiciousName, true)
})

test("Preuve HMAC Twilio Verify & résolution téléphone par segment : anti-spoofing", () => {
  const token = twilioVerify.createPhoneVerificationProof({
    phoneE164: "+32495256301",
    channel: "sms",
    lineType: "mobile",
    carrierName: "Orange Belgium",
  })

  const ok = twilioVerify.verifyPhoneVerificationProof(token, "+32495256301")
  assert.ok(ok)
  assert.equal(ok.channel, "sms")
  assert.equal(ok.carrierName, "Orange Belgium")

  // Rejet si le client change le numéro après avoir validé l'OTP
  assert.equal(twilioVerify.verifyPhoneVerificationProof(token, "+32472612237"), null)

  // Rejet si le jeton est altéré ou expiré
  assert.equal(twilioVerify.verifyPhoneVerificationProof(token + "x", "+32495256301"), null)
  const expired = twilioVerify.createPhoneVerificationProof({
    phoneE164: "+32495256301",
    channel: "sms",
    ttlSeconds: -10,
  })
  assert.equal(twilioVerify.verifyPhoneVerificationProof(expired, "+32495256301"), null)

  // Masquage propre
  assert.equal(twilioVerify.maskPhoneForDisplay("+32495256301"), "+32495 •• •• 01")

  // Résolution par segment (B2C strict belge vs B2B BE/FR)
  assert.equal(validation.resolveLeadPhoneE164("+33 6 82 41 73 59", "B2C").valid, false)
  assert.equal(validation.resolveLeadPhoneE164("+33 6 82 41 73 59", "B2B").e164, "+33682417359")
  assert.equal(validation.resolveLeadPhoneE164("0495 25 63 01", "B2C").e164, "+32495256301")
})

test("Transparence Vérifié vs Plausible vs Aucun badge + Token e-mail 1-clic", () => {
  // 1. Dossier totalement certifié (OTP SMS + clic e-mail + SPW bâtiment + BCE active)
  const verifiedLead = display.getLeadVerificationSummary({
    segment: "B2B",
    phone: "+32495256301",
    email: "marc@entreprise.be",
    postal_code: "4000",
    company_vat: "BE0403170701",
    phone_verified: true,
    email_verified: true,
    qualification_metadata: {
      verifications: {
        phoneOtp: { verified: true, channel: "sms" },
        emailProof: { verified: true, method: "confirmation_link" },
        emailMx: { valid: true },
        walloniaAddress: { validInWallonia: true, houseVerified: true, streetVerified: true },
        cbeCompany: { verified: true, active: true, officialName: "ENTREPRISE SOLAIRE SA" },
      },
    },
  })
  assert.equal(verifiedLead.phone.tier, "verified")
  assert.equal(verifiedLead.email.tier, "verified")
  assert.equal(verifiedLead.address.tier, "verified")
  assert.equal(verifiedLead.company.tier, "verified")
  assert.equal(verifiedLead.verifiedCount, 4)

  // 2. Dossier uniquement plausible (MX + Lookup opérateur sans OTP ni clic)
  const plausibleLead = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    email: "jean@gmail.com",
    postal_code: "5300",
    qualification_metadata: {
      verifications: {
        emailMx: { valid: true },
        twilioLookup: { valid: true, carrierName: "TELENET n.v." },
        walloniaAddress: { validInWallonia: true, streetVerified: true, houseVerified: false },
      },
    },
  })
  assert.equal(plausibleLead.phone.tier, "plausible")
  assert.match(plausibleLead.phone.shortLabel, /sans SMS/i)
  assert.equal(/vérifié/i.test(plausibleLead.phone.shortLabel), false)
  assert.equal(plausibleLead.email.tier, "plausible")
  assert.match(plausibleLead.email.shortLabel, /non confirmé/i)
  assert.equal(/vérifié/i.test(plausibleLead.email.shortLabel), false)
  assert.equal(plausibleLead.address.tier, "plausible")

  // Vérification stricte : zéro jargon développeur dans les libellés installateurs
  const b2bFormatDeliveredLead = display.getLeadVerificationSummary({
    segment: "B2B",
    phone: "+32495256301",
    email: "contact@pme.be",
    postal_code: "4000",
    company_vat: "BE0403170701",
    email_delivery_status: "delivered",
    qualification_metadata: {
      verifications: {
        emailDelivery: { status: "delivered" },
      },
    },
  })
  const b2bEmailFormatOnlyLead = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    email: "client@skynet.be",
    postal_code: "5000",
  })
  const devJargonRegex = /\b(otp|lookup|mx|mod\s?97|modulo|icar|syntax|rebond)\b/i
  for (const s of [verifiedLead, plausibleLead, b2bFormatDeliveredLead, b2bEmailFormatOnlyLead]) {
    for (const badge of [s.phone, s.email, s.address, ...(s.company ? [s.company] : [])]) {
      for (const lbl of [badge.compactLabel, badge.shortLabel, badge.detailLabel]) {
        if (lbl) {
          assert.equal(devJargonRegex.test(lbl), false, `Jargon développeur détecté dans "${lbl}"`)
        }
      }
    }
  }

  // 3. Donnée fausse / rebond SMTP : aucun badge positif
  const suspectLead = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32470102030",
    email: "fake@yopmail.com",
    postal_code: "1780",
    email_delivery_status: "bounced",
    qualification_metadata: {
      verifications: {
        emailMx: { valid: false, isDisposable: true },
        emailDelivery: { status: "bounced" },
        walloniaAddress: { postalMismatch: true },
      },
    },
  })
  assert.equal(suspectLead.phone.tier, "none")
  assert.equal(suspectLead.phone.shortLabel, null)
  assert.equal(suspectLead.email.tier, "none")
  assert.equal(suspectLead.email.shortLabel, null)
  assert.equal(suspectLead.address.tier, "none")
  assert.equal(suspectLead.verifiedCount, 0)
  assert.equal(suspectLead.plausibleCount, 0)

  // 4. Token HMAC confirmation e-mail 1-clic & rendu dans l'e-mail
  const tok = confirmEmail.createProspectEmailVerifyToken("lead-uuid-1", "Jean@Gmail.com")
  assert.equal(confirmEmail.verifyProspectEmailVerifyToken("lead-uuid-1", "jean@gmail.com", tok), true)
  assert.equal(confirmEmail.verifyProspectEmailVerifyToken("lead-uuid-2", "jean@gmail.com", tok), false)

  const built = confirmEmail.buildProspectConfirmationEmail({
    leadId: "lead-uuid-1",
    email: "jean@gmail.com",
    firstName: "Jean",
    segment: "B2C",
    surfaceArea: 50,
    estimatedSavings: 1450,
    estimatedROIYears: 5.2,
  })
  assert.match(built.html, /\/api\/leads\/verify-email\?id=lead-uuid-1&(?:amp;)?token=/)
  assert.match(built.text, /\/api\/leads\/verify-email\?id=lead-uuid-1&token=/)
  assert.match(built.html, /de votre côté/i)
  assert.match(built.html, /mise en concurrence/i)
  assert.match(built.html, /meilleur prix/i)
  assert.match(built.html, /sans aucune contrepartie sur la qualité/i)
  assert.match(built.html, /Tier-1/i)
  assert.match(built.html, /RESCERT/)
  assert.match(built.text, /de votre côté/i)
  assert.match(built.text, /mise en concurrence/i)
  assert.match(built.text, /meilleur prix/i)
  assert.match(built.text, /sans aucune contrepartie sur la qualité/i)
  assert.equal(/<code>/i.test(built.html), false)
  assert.equal(/Fabrice Remacle/i.test(built.html), false)
  assert.equal(/Fabrice Remacle/i.test(built.text), false)
  assert.match(built.html, /INIT42 \(Nathan Remacle\)/)
  assert.match(built.text, /INIT42 \(Nathan Remacle\)/)
})

test("Soft OTP & Politique de Litiges alignée : non-bloquant à la soumission, délai 24h injoignable, written_first et seuil 8 %", () => {
  // 1. Contrat Soft OTP : app/api/leads/route.ts ne bloque plus avec requirePhoneOtp: true
  const leadsApiSrc = fs.readFileSync(
    path.join(__dirname, "..", "app", "api", "leads", "route.ts"),
    "utf8"
  )
  assert.equal(/requirePhoneOtp:\s*true/.test(leadsApiSrc), false)

  const verifyApiSrc = fs.readFileSync(
    path.join(__dirname, "..", "app", "api", "leads", "phone-otp", "verify", "route.ts"),
    "utf8"
  )
  assert.match(verifyApiSrc, /phone_verified:\s*true/)

  // 2. Politique de litiges : 24h minimum pour 'unreachable', immédiat pour 'wrong_number' / 'already_equipped'
  const now = Date.UTC(2026, 10, 18, 12, 0, 0)
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString()
  const thirtyHoursAgo = new Date(now - 30 * 60 * 60 * 1000).toISOString()
  const elevenDaysAgo = new Date(now - 11 * 24 * 60 * 60 * 1000).toISOString()
  const validDetails = "Appelé le 18/11 à 10h, 15h et 19/11 à 11h + SMS envoyé sans réponse."
  const validWrongNumberDetails =
    "Appelé le 18/11 à 10h15, message opérateur numéro non attribué et e-mail en erreur."

  const tooEarlyUnreachable = disputesPolicy.checkDisputeEligibility({
    reason: "unreachable",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: validDetails,
    contactPreference: "written_first",
    diligenceConfirmed: true,
  })
  assert.equal(tooEarlyUnreachable.eligible, false)
  assert.equal(tooEarlyUnreachable.code, "TOO_EARLY_FOR_UNREACHABLE")
  assert.equal(tooEarlyUnreachable.remainingHoursForUnreachable, 22)
  assert.match(tooEarlyUnreachable.error, /Approche écrite d'abord/)

  const immediateWrongNumber = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: validWrongNumberDetails,
    wrongNumberProof: "operator_unassigned",
    requireWrongNumberProof: true,
  })
  assert.equal(immediateWrongNumber.eligible, true)

  // Garde-fou anti-contournement : "Ne répond pas après 6 appelés" sous wrong_number doit être bloqué
  const misclassifiedWrongNumber = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: "Ne répond pas après 6 appelés",
    contactPreference: "written_first",
    wrongNumberProof: "operator_unassigned",
    requireWrongNumberProof: true,
    phoneVerified: true,
    wrongNumberVerifiedAck: true,
  })
  assert.equal(misclassifiedWrongNumber.eligible, false)
  assert.equal(misclassifiedWrongNumber.code, "MISCLASSIFIED_UNREACHABLE")
  assert.match(misclassifiedWrongNumber.error, /Écrit d'abord/)

  const missingProofWrongNumber = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: validWrongNumberDetails,
    requireWrongNumberProof: true,
  })
  assert.equal(missingProofWrongNumber.eligible, false)
  assert.equal(missingProofWrongNumber.code, "WRONG_NUMBER_PROOF_REQUIRED")

  const missingOtpAckWrongNumber = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: validWrongNumberDetails,
    wrongNumberProof: "operator_unassigned",
    requireWrongNumberProof: true,
    phoneVerified: true,
    wrongNumberVerifiedAck: false,
  })
  assert.equal(missingOtpAckWrongNumber.eligible, false)
  assert.equal(missingOtpAckWrongNumber.code, "WRONG_NUMBER_VERIFIED_ACK_REQUIRED")

  const validOtpAckWrongNumber = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: validWrongNumberDetails,
    wrongNumberProof: "operator_unassigned",
    requireWrongNumberProof: true,
    phoneVerified: true,
    wrongNumberVerifiedAck: true,
  })
  assert.equal(validOtpAckWrongNumber.eligible, true)

  // Garde-fou exclusions Art. 5.4 CGV sous motif 'other'
  for (const excludedText of [
    "La personne a changé d avis ne veut plus installer de panneaux.",
    "Le prospect trouve le devis trop cher et refuse le devis.",
    "Présence d'amiante découverte sur la toiture lors de la visite.",
  ]) {
    const resArt54 = disputesPolicy.checkDisputeEligibility({
      reason: "other",
      purchasedAt: twoHoursAgo,
      nowMs: now,
      details: excludedText,
    })
    assert.equal(resArt54.eligible, false, `Aurait dû bloquer Art. 5.4 : ${excludedText}`)
    assert.equal(resArt54.code, "EXCLUDED_BY_ART_5_4")
  }

  const validOtherAnomaly = disputesPolicy.checkDisputeEligibility({
    reason: "other",
    purchasedAt: twoHoursAgo,
    nowMs: now,
    details: "Fausse identité manifeste sur la fiche : nom et adresse totalement incohérents.",
  })
  assert.equal(validOtherAnomaly.eligible, true)

  const missingDiligence = disputesPolicy.checkDisputeEligibility({
    reason: "unreachable",
    purchasedAt: thirtyHoursAgo,
    nowMs: now,
    details: validDetails,
    contactPreference: "written_first",
    diligenceConfirmed: false,
  })
  assert.equal(missingDiligence.eligible, false)
  assert.equal(missingDiligence.code, "DILIGENCE_NOT_CONFIRMED")

  const okUnreachable = disputesPolicy.checkDisputeEligibility({
    reason: "unreachable",
    purchasedAt: thirtyHoursAgo,
    nowMs: now,
    details: validDetails,
    contactPreference: "written_first",
    diligenceConfirmed: true,
  })
  assert.equal(okUnreachable.eligible, true)

  const expiredWindow = disputesPolicy.checkDisputeEligibility({
    reason: "wrong_number",
    purchasedAt: elevenDaysAgo,
    nowMs: now,
    details: validDetails,
  })
  assert.equal(expiredWindow.eligible, false)
  assert.equal(expiredWindow.code, "WINDOW_EXPIRED")

  // 3. Calcul anti-abus 30 jours (> 8 % avec >= 2 litiges sur 30j)
  const stats = disputesPolicy.computePartnerDisputeStats30d({
    nowMs: now,
    purchases: [
      ...Array.from({ length: 10 }, (_, i) => ({
        partner_id: "p-abuser",
        purchased_at: new Date(now - (i + 1) * 86400000).toISOString(),
      })),
      {
        partner_id: "p-new-partner",
        purchased_at: twoHoursAgo,
      },
      ...Array.from({ length: 20 }, (_, i) => ({
        partner_id: "p-clean",
        purchased_at: new Date(now - (i + 1) * 86400000).toISOString(),
      })),
    ],
    disputes: [
      { partner_id: "p-abuser", status: "pending", created_at: twoHoursAgo },
      { partner_id: "p-abuser", status: "approved", created_at: thirtyHoursAgo },
      // 1 seul achat / 1 litige ne déclenche pas d'alerte fausse sur un nouveau compte
      { partner_id: "p-new-partner", status: "pending", created_at: twoHoursAgo },
      // 1/20 = 5% <= 8%
      { partner_id: "p-clean", status: "approved", created_at: thirtyHoursAgo },
    ],
  })

  const abuser = stats.get("p-abuser")
  assert.equal(abuser.purchases30d, 10)
  assert.equal(abuser.disputes30d, 2)
  assert.equal(abuser.disputeRatePct, 20)
  assert.equal(abuser.exceedsAbuseThreshold, true)

  const newbie = stats.get("p-new-partner")
  assert.equal(newbie.disputeRatePct, 100)
  assert.equal(newbie.exceedsAbuseThreshold, false)

  const clean = stats.get("p-clean")
  assert.equal(clean.disputeRatePct, 5)
  assert.equal(clean.exceedsAbuseThreshold, false)
})

test("Diagnostic téléphonique 2 couches (Lookup vs SMS/Appel OTP) : tous les statuts sans ambiguïté", () => {
  // 1. Cas Didier Dumont : Lookup ORANGE Belgium + SMS OTP validé en +56 s
  const dumontDiag = display.getPhoneVerificationDiagnostic({
    segment: "B2C",
    phone: "+32491148065",
    created_at: "2026-11-19T17:30:20.178Z",
    phone_verified: true,
    phone_verified_at: "2026-11-19T17:31:16.381Z",
    phone_verification_method: "twilio_sms",
    phone_carrier: "ORANGE Belgium (MOBISTAR)",
    phone_line_type: "mobile",
    qualification_metadata: {
      verifications: {
        twilioLookup: {
          configured: true,
          valid: true,
          lineType: "mobile",
          carrierName: "ORANGE Belgium (MOBISTAR)",
          checkedAt: "2026-11-19T17:30:20.000Z",
        },
        phoneOtp: {
          verified: true,
          status: "verified",
          channel: "sms",
          sentAt: "2026-11-19T17:30:20.381Z",
          verifiedAt: "2026-11-19T17:31:16.381Z",
        },
      },
    },
  })
  assert.equal(dumontDiag.lookup.status, "valid")
  assert.equal(dumontDiag.lookup.lineTypeLabel, "Mobile")
  assert.match(dumontDiag.lookup.detailText, /ORANGE Belgium/)
  assert.equal(dumontDiag.otp.verified, true)
  assert.equal(dumontDiag.otp.status, "verified")
  assert.equal(dumontDiag.otp.delaySeconds, 56)
  assert.match(dumontDiag.otp.detailText, /\+56 s/)
  assert.equal(dumontDiag.overallBadge.text, "SMS OTP vérifié")
  assert.equal(dumontDiag.overallBadge.tone, "success")

  // 2. Appel vocal OTP vérifié
  const callDiag = display.getPhoneVerificationDiagnostic({
    segment: "B2C",
    phone: "+3243669111",
    phone_verified: true,
    phone_verification_method: "twilio_call",
    qualification_metadata: {
      verifications: {
        twilioLookup: { configured: true, valid: true, lineType: "landline", carrierName: "Proximus" },
        phoneOtp: { verified: true, status: "verified", channel: "call", verifiedAt: "2026-11-19T10:00:30Z" },
      },
    },
  })
  assert.equal(callDiag.lookup.lineTypeLabel, "Fixe")
  assert.equal(callDiag.otp.badgeText, "Appel OTP vérifié")

  // 3. SMS bien envoyé, prospect n'a pas encore saisi le code (sent_pending)
  const pendingDiag = display.getPhoneVerificationDiagnostic({
    segment: "B2C",
    phone: "+32495256301",
    phone_verified: false,
    qualification_metadata: {
      verifications: {
        twilioLookup: { configured: true, valid: true, lineType: "mobile", carrierName: "TELENET n.v." },
        phoneOtp: { verified: false, status: "sent_pending", channel: "sms", sentAt: "2026-11-19T14:00:00Z", verifyFailedAttempts: 2 },
      },
    },
  })
  assert.equal(pendingDiag.otp.isTechnicalFailure, false)
  assert.equal(pendingDiag.otp.isProspectNotValidated, true)
  assert.match(pendingDiag.otp.detailText, /SMS OTP bien envoyé/)
  assert.match(pendingDiag.otp.detailText, /2 essai/)
  assert.equal(pendingDiag.overallBadge.text, "Lookup seul · SMS non validé")

  // 4. Prospect a cliqué "Continuer sans confirmer" après envoi SMS réussi
  const skippedDiag = display.getPhoneVerificationDiagnostic({
    segment: "B2C",
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        twilioLookup: { configured: true, valid: true, lineType: "mobile", carrierName: "Proximus" },
        phoneOtp: {
          verified: false,
          status: "skipped_by_prospect",
          channel: "sms",
          sentAt: "2026-11-19T14:00:00Z",
          skippedAt: "2026-11-19T14:00:45Z",
        },
      },
    },
  })
  assert.equal(skippedDiag.otp.isTechnicalFailure, false)
  assert.equal(skippedDiag.otp.isProspectNotValidated, true)
  assert.match(skippedDiag.otp.detailText, /Continuer sans confirmer/)
  assert.equal(skippedDiag.overallBadge.text, "Lookup seul · SMS ignoré")

  // 5. Prospect a cliqué "Continuer sans confirmer" après échec technique Twilio -> reste classé échec technique
  const skippedAfterFailDiag = display.getPhoneVerificationDiagnostic({
    segment: "B2C",
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        twilioLookup: { configured: true, valid: true, lineType: "mobile", carrierName: "Proximus" },
        phoneOtp: {
          verified: false,
          status: "skipped_by_prospect",
          failedAt: "2026-11-19T14:00:02Z",
          twilioCode: 21608,
          error: "Compte Twilio en attente de validation TrustHub",
        },
      },
    },
  })
  assert.equal(skippedAfterFailDiag.otp.isTechnicalFailure, true)
  assert.equal(skippedAfterFailDiag.otp.twilioCode, 21608)
  assert.equal(skippedAfterFailDiag.overallBadge.text, "Lookup seul · Échec SMS")

  // 6. Échec technique send_failed, rate_limited, not_configured, not_attempted_voip, awaiting_send, transientError Lookup
  const sendFailedDiag = display.getPhoneVerificationDiagnostic({
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        twilioLookup: { configured: true, valid: true, transientError: true },
        phoneOtp: { verified: false, status: "send_failed", twilioCode: 60200, error: "Numéro injoignable" },
      },
    },
  })
  assert.equal(sendFailedDiag.lookup.status, "transient_error")
  assert.equal(sendFailedDiag.otp.isTechnicalFailure, true)
  assert.match(sendFailedDiag.otp.badgeText, /#60200/)

  const rateLimitedDiag = display.getPhoneVerificationDiagnostic({
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        phoneOtp: { verified: false, status: "rate_limited", error: "Trop de demandes" },
      },
    },
  })
  assert.equal(rateLimitedDiag.otp.status, "rate_limited")
  assert.match(rateLimitedDiag.otp.badgeText, /rate limit/i)

  const notConfDiag = display.getPhoneVerificationDiagnostic({
    phone: "+32495256301",
    qualification_metadata: { verifications: { phoneOtp: { verified: false, status: "not_configured" } } },
  })
  assert.equal(notConfDiag.otp.isTechnicalFailure, true)

  const voipDiag = display.getPhoneVerificationDiagnostic({
    phone: "+32495256301",
    qualification_metadata: { verifications: { phoneOtp: { verified: false, status: "not_attempted_voip" } } },
  })
  assert.match(voipDiag.otp.badgeText, /VoIP/)

  const awaitingDiag = display.getPhoneVerificationDiagnostic({
    phone: "+32495256301",
    qualification_metadata: { verifications: { phoneOtp: { verified: false, status: "awaiting_send" } } },
  })
  assert.equal(awaitingDiag.otp.isProspectNotValidated, true)

  // 7. Vérification Summary : Lookup transientError ne doit JAMAIS produire "Ligne active"
  const transientSummary = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        twilioLookup: { valid: true, transientError: true, carrierName: "Fake" },
      },
    },
  })
  assert.equal(transientSummary.phone.tier, "plausible")
  assert.equal(transientSummary.phone.compactLabel, "Numéro valide (sans SMS)")

  const lookupOnlySummary = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    qualification_metadata: {
      verifications: {
        twilioLookup: { valid: true, carrierName: "Proximus" },
      },
    },
  })
  assert.equal(lookupOnlySummary.phone.compactLabel, "Ligne active (sans SMS)")
  assert.match(lookupOnlySummary.phone.shortLabel, /sans SMS/)

  const smsVerifiedSummary = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    phone_verified: true,
    phone_verification_method: "twilio_sms",
    phone_carrier: "Proximus",
  })
  assert.equal(smsVerifiedSummary.phone.tier, "verified")
  assert.equal(smsVerifiedSummary.phone.compactLabel, "Tél. vérifié SMS")
})

test("E-mails Admin & Installateur : clarté Lookup vs SMS OTP, alertes techniques, conformité charte", () => {
  // 1. E-mail Admin cas échec technique SMS -> alerte critique + objet [ATTENTION] + 2 lignes Lookup/OTP
  const failedAdminMail = notifyAdmin.buildAdminLeadAlertEmail({
    leadId: "0ea4c999-656b-4dfa-b1d2-a211692bf331",
    firstName: "Didier",
    lastName: "Dumont",
    email: "didier.dumont@hotmail.com",
    phone: "+32491148065",
    segment: "B2C",
    postalCode: "7000",
    city: "Mons",
    province: "hainaut",
    siteAddress: "Rue Massart 101",
    surfaceArea: 45,
    annualBill: 2200,
    leadScore: 60,
    creditCost: 3,
    verifications: {
      emailMx: { valid: true, isDisposable: false, domain: "hotmail.com", mxServers: ["mx.hotmail.com"] },
      twilioLookup: { configured: true, valid: true, lineType: "mobile", carrierName: "ORANGE Belgium (MOBISTAR)" },
      phoneOtp: { verified: false, status: "send_failed", channel: "sms", twilioCode: 21608, error: "Restriction TrustHub" },
    },
  })
  assert.match(failedAdminMail.subject, /^\[ATTENTION \d+ ALERTE/)
  assert.match(failedAdminMail.html, /Contrôle Lookup/)
  assert.match(failedAdminMail.html, /Vérification SMS \/ Appel/)
  assert.match(failedAdminMail.html, /ORANGE Belgium/)
  assert.match(failedAdminMail.html, /#21608/)
  assert.match(failedAdminMail.html, /Google Earth/)
  assert.match(failedAdminMail.html, /WalOnMap/)
  assert.equal(/Street View/i.test(failedAdminMail.html), false)
  assert.match(failedAdminMail.text, /Contrôle opérateur \(Lookup\)/)
  assert.match(failedAdminMail.text, /Vérification SMS\/Appel \(OTP\)/)
  assert.equal(/<code>/i.test(failedAdminMail.html), false)
  assert.equal(/Fabrice Remacle/i.test(failedAdminMail.html), false)

  // 2. E-mail Admin confirmation SMS tardive
  const lateOtpMail = notifyAdmin.buildAdminLeadOtpConfirmedEmail({
    leadId: "0ea4c999-656b-4dfa-b1d2-a211692bf331",
    firstName: "Didier",
    lastName: "Dumont",
    email: "didier.dumont@hotmail.com",
    phone: "+32491148065",
    phoneVerified: true,
    phoneVerifiedAt: "2026-11-19T17:31:16.381Z",
    phoneVerificationMethod: "twilio_sms",
    phoneCarrier: "ORANGE Belgium (MOBISTAR)",
    phoneLineType: "mobile",
    createdAt: "2026-11-19T17:30:20.178Z",
    segment: "B2C",
    postalCode: "7000",
    city: "Mons",
    leadScore: 75,
    creditCost: 3,
  })
  assert.match(lateOtpMail.subject, /SMS OTP vérifié/)
  assert.match(lateOtpMail.html, /75\/100/)
  assert.match(lateOtpMail.html, /\+56 s/)
  assert.equal(/<code>/i.test(lateOtpMail.html), false)

  // 3. E-mail Installateur Teaser : distinction claire SMS vérifié vs Lookup seul sans SMS
  const financials = pricing.calculateMarketplaceFinancials({
    segment: "B2C",
    surfaceArea: 45,
    surfaceType: "toiture",
    annualBill: 2200,
    creditCost: 3,
  })
  const baseLead = {
    id: "0ea4c999-656b-4dfa-b1d2-a211692bf331",
    segment: "B2C",
    province: "hainaut",
    postalCode: "7000",
    city: "Mons",
    surfaceType: "toiture",
    surfaceArea: 45,
    annualElectricityBill: 2200,
    phone: "+32491148065",
    firstName: "Didier",
    lastName: "Dumont",
    createdAt: "2026-11-19T17:30:20.178Z",
  }
  const verifiedTeaser = installerTeaser.renderInstallerLeadTeaserEmail({
    partner: { id: "p-1", companyName: "Solaire Mons SRL", credits: 10 },
    lead: {
      ...baseLead,
      phoneVerified: true,
      phoneVerificationMethod: "twilio_sms",
      phoneCarrier: "ORANGE Belgium (MOBISTAR)",
    },
    waveNumber: 1,
    takenSlots: 0,
    maxSlots: 3,
    creditCost: 3,
    financials,
  })
  assert.match(verifiedTeaser.html, /Téléphone vérifié par SMS/)
  assert.match(verifiedTeaser.text, /Téléphone vérifié par SMS/)
  assert.equal(/\b(otp|lookup|mx|mod\s?97|modulo|icar)\b/i.test(verifiedTeaser.html), false)
  assert.equal(/\b(otp|lookup|mx|mod\s?97|modulo|icar)\b/i.test(verifiedTeaser.text), false)

  const lookupTeaser = installerTeaser.renderInstallerLeadTeaserEmail({
    partner: { id: "p-1", companyName: "Solaire Mons SRL", credits: 10 },
    lead: {
      ...baseLead,
      phoneVerified: false,
      phoneVerificationMethod: "twilio_lookup",
      phoneCarrier: "ORANGE Belgium (MOBISTAR)",
    },
    waveNumber: 1,
    takenSlots: 0,
    maxSlots: 3,
    creditCost: 3,
    financials,
  })
  assert.match(lookupTeaser.html, /Ligne active · sans SMS/)
  assert.match(lookupTeaser.text, /Ligne active · sans SMS/)
  assert.equal(/Téléphone vérifié/i.test(lookupTeaser.html), false)
  assert.equal(/\b(otp|lookup|mx|mod\s?97|modulo|icar)\b/i.test(lookupTeaser.html), false)
  assert.equal(/\b(otp|lookup|mx|mod\s?97|modulo|icar)\b/i.test(lookupTeaser.text), false)
})

test("buildMapLinks : deep-links directs Maps, Google Earth et WalOnMap par coordonnées SPW ICAR et fallbacks", () => {
  // 1. Avec coordonnées SPW ICAR exactes (Rue Max Houben 5, 4800 Lambermont)
  const withCoords = addressSpw.buildMapLinks({
    streetAddress: "Rue Max Houben 5",
    postalCode: "4800",
    city: "Lambermont",
    coordinates: { lat: 50.58715549461765, lng: 5.826576687520938 },
  })
  assert.equal(
    withCoords.googleMapsUrl,
    "https://www.google.com/maps/search/?api=1&query=50.5871555,5.8265767"
  )
  assert.equal(
    withCoords.googleEarthUrl,
    "https://earth.google.com/web/search/50.5871555,5.8265767"
  )
  assert.equal(
    withCoords.walOnMapUrl,
    "https://geoportail.wallonie.be/carte#COOR=50.5871555,5.8265767,4326|SHOW=true"
  )

  // 2. Sans coordonnées mais avec adresse complète -> fallback recherche par adresse
  const withoutCoords = addressSpw.buildMapLinks({
    streetAddress: "Rue Max Houben 5",
    postalCode: "4800",
    city: "Lambermont",
    coordinates: null,
  })
  assert.equal(
    withoutCoords.googleMapsUrl,
    "https://www.google.com/maps/search/?api=1&query=Rue%20Max%20Houben%205%2C%204800%2C%20Lambermont%2C%20Belgique"
  )
  assert.equal(
    withoutCoords.googleEarthUrl,
    "https://earth.google.com/web/search/Rue%20Max%20Houben%205%2C%204800%2C%20Lambermont%2C%20Belgique"
  )
  assert.equal(
    withoutCoords.walOnMapUrl,
    "https://geoportail.wallonie.be/carte#ADR=Rue%20Max%20Houben%205%204800%20Lambermont|SHOW=true"
  )

  // 3. Entrées vides -> fallback propre vers la racine WalOnMap / Wallonie
  const empty = addressSpw.buildMapLinks({})
  assert.equal(
    empty.googleMapsUrl,
    "https://www.google.com/maps/search/?api=1&query=Wallonie%2C%20Belgique"
  )
  assert.equal(
    empty.googleEarthUrl,
    "https://earth.google.com/web/search/Wallonie%2C%20Belgique"
  )
  assert.equal(empty.walOnMapUrl, "https://geoportail.wallonie.be/carte")

  // 4. Coordonnées de niveau "street" / "locality" -> ignorées (jamais de centroïde de rue sur Maps/WalOnMap)
  const streetPrecision = addressSpw.buildMapLinks({
    streetAddress: "Rue du Centre 33/2",
    postalCode: "5170",
    city: "Lesve",
    coordinates: { lat: 50.3703345, lng: 4.7685551 },
    coordinatesPrecision: "street",
  })
  assert.equal(
    streetPrecision.googleMapsUrl,
    "https://www.google.com/maps/search/?api=1&query=Rue%20du%20Centre%2033%2F2%2C%205170%2C%20Lesve%2C%20Belgique"
  )
  assert.equal(
    streetPrecision.walOnMapUrl,
    "https://geoportail.wallonie.be/carte#ADR=Rue%20du%20Centre%2033%2F2%205170%20Lesve|SHOW=true"
  )
})

test("verifyWalloniaAddressStrict : ne retourne jamais street.geometry quand house.geometry manque (ancrage SPW + OSM + interpolation)", async () => {
  const originalFetch = globalThis.fetch
  const mkResp = (body, ok = true) => ({
    ok,
    status: ok ? 200 : 500,
    async json() {
      return body
    },
  })

  try {
    // Cas 1 : SPW confirme le n° 33 sans house.geometry (Rue du Centre 33/2, 5170 Lesve) -> OSM ancré SPW validé
    globalThis.fetch = async (url) => {
      const u = String(url)
      if (u.includes("/geolist?zone=5170&street=*")) {
        return mkResp({
          candidates: [
            {
              city: { ident: "92101", name: "Profondeville" },
              zone: { ident: "5170", name: "Lesve" },
              street: { ident: 7754984, name: "Rue du Centre" },
            },
          ],
        })
      }
      if (u.includes("/geocode?")) {
        return mkResp({
          candidates: [
            {
              score: 112,
              city: { ident: "92101", name: "Profondeville" },
              zone: { ident: "5170", name: "Lesve" },
              street: {
                ident: 7754984,
                name: "Rue du Centre",
                geometry: { type: "Point", coordinates: [4.7685551, 50.3703345] }, // centroïde dans les champs !
              },
              house: { ident: 411034, name: "33", rrn: "4801" }, // PAS de house.geometry !
            },
          ],
        })
      }
      if (u.includes("/geolist?street=7754984")) {
        return mkResp({
          candidates: [
            {
              house: { name: "31", geometry: { coordinates: [4.7779819, 50.3761059] } },
            },
            {
              house: { name: "35", geometry: { coordinates: [4.7770101, 50.3753542] } },
            },
          ],
        })
      }
      if (u.includes("photon.komoot.io")) {
        return mkResp({
          features: [
            // Mauvais résultat hors CP (5537) qui doit être rejeté
            {
              properties: {
                countrycode: "BE",
                postcode: "5537",
                street: "Rue du Centre",
                housenumber: "33",
              },
              geometry: { coordinates: [4.8410914, 50.3037686] },
            },
            // Bon bâtiment dans 5170 Lesve juste entre SPW 31 et 35
            {
              properties: {
                countrycode: "BE",
                postcode: "5170",
                street: "Rue du Centre",
                housenumber: "33",
              },
              geometry: { coordinates: [4.777221, 50.375473] },
            },
          ],
        })
      }
      return mkResp({}, false)
    }

    const res = await addressSpw.verifyWalloniaAddressStrict({
      postalCode: "5170",
      city: "Lesve",
      streetAddress: "Rue du Centre 33/2",
    })
    assert.equal(res.houseVerified, true)
    assert.equal(res.coordinatesPrecision, "house")
    assert.equal(res.coordinatesSource, "OSM_BUILDING_SPW_ANCHORED")
    assert.ok(res.coordinates)
    assert.ok(Math.abs(res.coordinates.lat - 50.375473) < 1e-5)
    assert.ok(Math.abs(res.coordinates.lng - 4.777221) < 1e-5)
    assert.notEqual(Number(res.coordinates.lat.toFixed(4)), 50.3703)
    assert.match(res.googleMapsUrl, /50\.375473,4\.777221/)

    // Cas 2 : Même situation mais OSM ne trouve rien -> interpolation entre SPW 31 et 35
    const freshSpw = loadTs("lib/address-spw.ts")
    globalThis.fetch = async (url) => {
      const u = String(url)
      if (u.includes("/geolist?zone=5170&street=*")) {
        return mkResp({
          candidates: [
            {
              city: { ident: "92101", name: "Profondeville" },
              zone: { ident: "5170", name: "Lesve" },
              street: { ident: 7754984, name: "Rue du Centre" },
            },
          ],
        })
      }
      if (u.includes("/geocode?")) {
        return mkResp({
          candidates: [
            {
              score: 112,
              city: { ident: "92101", name: "Profondeville" },
              zone: { ident: "5170", name: "Lesve" },
              street: {
                ident: 7754984,
                name: "Rue du Centre",
                geometry: { type: "Point", coordinates: [4.7685551, 50.3703345] },
              },
              house: { ident: 411034, name: "33", rrn: "4801" },
            },
          ],
        })
      }
      if (u.includes("/geolist?street=7754984")) {
        return mkResp({
          candidates: [
            { house: { name: "31", geometry: { coordinates: [4.7779819, 50.3761059] } } },
            { house: { name: "35", geometry: { coordinates: [4.7770101, 50.3753542] } } },
          ],
        })
      }
      if (u.includes("photon.komoot.io") || u.includes("nominatim.openstreetmap.org")) {
        return mkResp({ features: [] })
      }
      return mkResp({}, false)
    }

    const interp = await freshSpw.verifyWalloniaAddressStrict({
      postalCode: "5170",
      city: "Lesve",
      streetAddress: "Rue du Centre 33/2",
    })
    assert.equal(interp.coordinatesPrecision, "interpolated")
    assert.equal(interp.coordinatesSource, "SPW_NEIGHBORS_INTERPOLATED")
    assert.ok(interp.coordinates)
    assert.ok(interp.coordinates.lat > 50.3753 && interp.coordinates.lat < 50.3762)
    assert.ok(interp.coordinates.lng > 4.777 && interp.coordinates.lng < 4.778)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test("Google Solar Lot 1 : orientation, recalage 480 Wc/AC, toit plat B2B, DETECTED_ARRAYS et conformité ToS/anonymat", async () => {
  // 1. Conversion azimut -> orientation française + détection toit plat
  assert.equal(googleSolar.azimuthToFrenchOrientation(180, 35), "Plein Sud")
  assert.equal(googleSolar.azimuthToFrenchOrientation(135, 30), "Sud-Est")
  assert.equal(googleSolar.azimuthToFrenchOrientation(215, 34), "Sud-Ouest")
  assert.equal(googleSolar.azimuthToFrenchOrientation(90, 28), "Est")
  assert.equal(googleSolar.azimuthToFrenchOrientation(270, 28), "Ouest")
  assert.equal(googleSolar.azimuthToFrenchOrientation(45, 25), "Nord-Est")
  assert.equal(googleSolar.azimuthToFrenchOrientation(315, 25), "Nord-Ouest")
  assert.equal(googleSolar.azimuthToFrenchOrientation(5, 25), "Nord")
  assert.equal(googleSolar.azimuthToFrenchOrientation(180, 4), "Toit plat")

  // 2. Normalisation complète B2C : recalage 400 Wc -> 480 Wc, DC->AC 0,85, zéro fuite GPS/GeoJSON
  const samplePayload = {
    name: "buildings/ChIJ-test",
    center: { latitude: 50.6326, longitude: 5.5797 },
    boundingBox: { sw: { latitude: 50.632, longitude: 5.579 }, ne: { latitude: 50.633, longitude: 5.58 } },
    imageryDate: { year: 2025, month: 6, day: 18 },
    imageryQuality: "HIGH",
    solarPotential: {
      maxArrayPanelsCount: 20,
      maxArrayAreaMeters2: 39.2,
      maxSunshineHoursPerYear: 1095.4,
      panelCapacityWatts: 400,
      wholeRoofStats: { areaMeters2: 68.4, groundAreaMeters2: 56.1 },
      roofSegmentStats: [
        {
          pitchDegrees: 34.2,
          azimuthDegrees: 215.1,
          stats: {
            areaMeters2: 42.3,
            sunshineQuantiles: [200, 400, 600, 750, 860, 960, 1010, 1050, 1080, 1100, 1120],
          },
        },
        {
          pitchDegrees: 34.0,
          azimuthDegrees: 35.0,
          stats: { areaMeters2: 26.1, sunshineQuantiles: [100, 200, 300, 380, 440, 500] },
        },
      ],
      solarPanelConfigs: [
        { panelsCount: 10, yearlyEnergyDcKwh: 4200 },
        { panelsCount: 20, yearlyEnergyDcKwh: 8000 },
      ],
      solarPanels: [{ center: { latitude: 50.63261, longitude: 5.57971 }, orientation: "PORTRAIT" }],
    },
    detectedArrays: {
      detectionStatus: "DETECTION_STATUS_NO_ARRAYS_DETECTED",
      latestCaptureDate: { year: 2025, month: 6, day: 18 },
      arrays: [],
    },
  }

  const snapB2C = googleSolar.normalizeGoogleSolarBuildingInsights(samplePayload, {
    segment: "B2C",
    declaredSurfaceAreaM2: 42,
    checkedAt: "2026-11-30T14:00:00.000Z",
  })

  assert.equal(snapB2C.status, "ok")
  assert.equal(snapB2C.imageryQuality, "HIGH")
  assert.equal(snapB2C.imageryDate, "2025-06-18")
  assert.equal(snapB2C.wholeRoofAreaM2, 68.4)
  assert.equal(snapB2C.maxArrayAreaM2, 39.2)
  assert.equal(snapB2C.googlePanelCapacityWatts, 400)
  // 20 * 400 Wc = 8.0 kWc -> recalé 480 Wc = 9.6 kWc -> 20 panneaux 480 Wc
  assert.equal(snapB2C.estimatedMaxPowerKwc, 9.6)
  assert.equal(snapB2C.estimatedMaxPanels480Wc, 20)
  // Config la plus proche de 14 pan = 10 pan (4.0 kWc DC) -> 4200 * 0.85 / 4.0 = 893 kWh/kWc AC
  assert.equal(snapB2C.estimatedAnnualAcKwhPerKwc, 893)
  assert.equal(snapB2C.dominantOrientationLabel, "Sud-Ouest")
  assert.equal(snapB2C.existingArrays.status, "none_detected")
  assert.equal(snapB2C.surfaceMismatchFlag, "coherent")
  assert.equal(snapB2C.attribution, "Source: Includes solar data from Google")

  // Vérification stricte anti-fuite ToS / anonymat
  const serialized = JSON.stringify(snapB2C)
  assert.equal(/50\.6326|5\.5797|boundingBox|polygonGeojson|solarPanels/i.test(serialized), false)

  // 3. Plafonnement B2B toit plat (0,110 kWc/m²) + surfaceMismatchFlag declared_much_larger
  const flatB2BPayload = {
    imageryQuality: "MEDIUM",
    solarPotential: {
      maxArrayPanelsCount: 250,
      maxArrayAreaMeters2: 490,
      maxSunshineHoursPerYear: 1020,
      panelCapacityWatts: 400,
      wholeRoofStats: { areaMeters2: 500, groundAreaMeters2: 500 },
      roofSegmentStats: [{ pitchDegrees: 2.5, azimuthDegrees: 180, stats: { areaMeters2: 500 } }],
    },
    detectedArrays: {
      detectionStatus: "DETECTION_STATUS_ARRAYS_DETECTED",
      latestCaptureDate: { year: 2025, month: 8, day: 1 },
      arrays: [{ polygonGeojson: { type: "Polygon", coordinates: [[[5.5, 50.6]]] } }],
    },
  }
  const snapB2B = googleSolar.normalizeGoogleSolarBuildingInsights(flatB2BPayload, {
    segment: "B2B",
    roofMaterial: "plat_epdm",
    declaredSurfaceAreaM2: 1400,
  })
  assert.equal(snapB2B.isFlatRoofDetected, true)
  // Plafonné à 500 * 0,110 = 55,0 kWc (au lieu de 250 * 480 Wc = 120 kWc)
  assert.equal(snapB2B.estimatedMaxPowerKwc, 55)
  assert.equal(snapB2B.existingArrays.status, "detected")
  assert.equal(snapB2B.existingArrays.count, 1)
  assert.equal(snapB2B.surfaceMismatchFlag, "declared_much_larger")

  // 4. Court-circuits & gestion d'erreurs analyzeRoofWithGoogleSolar
  const skippedParking = await googleSolar.analyzeRoofWithGoogleSolar({
    coordinates: { lat: 50.63, lng: 5.57 },
    coordinatesPrecision: "house",
    surfaceType: "parking",
    apiKeyOverride: "dummy-key",
  })
  assert.equal(skippedParking.status, "skipped_non_roof")

  const skippedLow = await googleSolar.analyzeRoofWithGoogleSolar({
    coordinates: { lat: 50.63, lng: 5.57 },
    coordinatesPrecision: "street",
    surfaceType: "toiture",
    apiKeyOverride: "dummy-key",
  })
  assert.equal(skippedLow.status, "skipped_low_precision")

  const prevKey = process.env.GOOGLE_SOLAR_API_KEY
  delete process.env.GOOGLE_SOLAR_API_KEY
  const notConfigured = await googleSolar.analyzeRoofWithGoogleSolar({
    coordinates: { lat: 50.63, lng: 5.57 },
    coordinatesPrecision: "house",
    surfaceType: "toiture",
  })
  assert.equal(notConfigured.status, "not_configured")
  if (prevKey !== undefined) process.env.GOOGLE_SOLAR_API_KEY = prevKey

  const notFound = await googleSolar.analyzeRoofWithGoogleSolar({
    coordinates: { lat: 50.63, lng: 5.57 },
    coordinatesPrecision: "house",
    surfaceType: "toiture",
    apiKeyOverride: "dummy-key",
    fetchImpl: async () => new Response(JSON.stringify({ error: { code: 404 } }), { status: 404 }),
  })
  assert.equal(notFound.status, "not_found")

  // 5. Risk flags, display badges (zéro jargon) et e-mail teaser
  const solarFlags = risk.detectLeadRiskFlags({
    firstName: "Marc",
    lastName: "Lemaire",
    email: "marc@entreprise.be",
    phone: "+32495256301",
    postalCode: "4000",
    city: "Liège",
    siteAddress: "Rue de la Loi 12",
    province: "liege",
    segment: "B2B",
    company: "Test SA",
    companyVat: "BE0403170701",
    surfaceArea: 1400,
    annualElectricityBill: 45000,
    qualificationMetadata: { verifications: { googleSolar: snapB2B } },
  })
  const solarCodes = new Set(solarFlags.map((f) => f.code))
  assert.ok(solarCodes.has("EXISTING_SOLAR_DETECTED"))
  assert.ok(solarCodes.has("ROOF_SURFACE_MISMATCH"))

  const solarSummary = display.getLeadVerificationSummary({
    segment: "B2C",
    phone: "+32495256301",
    email: "jean@gmail.com",
    postal_code: "4000",
    qualification_metadata: { verifications: { googleSolar: snapB2C } },
  })
  assert.ok(solarSummary.roof3d)
  assert.equal(solarSummary.roof3d.tier, "verified")
  assert.equal(solarSummary.roof3d.compactLabel, "Vérifié Google Solar")
  assert.match(solarSummary.roof3d.detailLabel, /42 m² favorables \(68 m² tot\.\)/)
  const devJargonRegex = /\b(otp|lookup|mx|mod\s?97|modulo|icar|syntax|rebond)\b/i
  for (const lbl of [
    solarSummary.roof3d.compactLabel,
    solarSummary.roof3d.shortLabel,
    solarSummary.roof3d.detailLabel,
  ]) {
    assert.equal(devJargonRegex.test(lbl), false, `Jargon détecté dans "${lbl}"`)
  }

  const baseLeadInput = {
    partner: { id: "p-1", companyName: "Solaire Wallonie", credits: 12 },
    lead: {
      id: "11111111-2222-3333-4444-555555555555",
      segment: "B2C",
      province: "liege",
      postalCode: "4000",
      city: "Liège",
      surfaceType: "toiture",
      surfaceArea: 42,
      roofMaterial: "tuiles",
      annualElectricityBill: 1800,
      firstName: "Jean",
      lastName: "Dupont",
      createdAt: "2026-11-30T10:00:00.000Z",
      qualificationMetadata: { verifications: { googleSolar: snapB2C } },
    },
    waveNumber: 1,
    takenSlots: 0,
    maxSlots: 3,
    creditCost: 3,
    financials: pricing.calculateMarketplaceFinancials({
      segment: "B2C",
      surfaceArea: 42,
      surfaceType: "toiture",
      roofMaterial: "tuiles",
      annualBill: 1800,
    }),
  }

  const teaserWithSolar = installerTeaser.renderInstallerLeadTeaserEmail(baseLeadInput)
  assert.match(teaserWithSolar.html, /Vérifié Google Solar/)
  assert.match(teaserWithSolar.html, /Source: Includes solar data from Google/)
  assert.match(teaserWithSolar.text, /Vérifié Google Solar/)
  assert.match(teaserWithSolar.text, /Source: Includes solar data from Google/)

  const teaserWithoutSolar = installerTeaser.renderInstallerLeadTeaserEmail({
    ...baseLeadInput,
    lead: { ...baseLeadInput.lead, qualificationMetadata: {} },
  })
  assert.equal(/Source: Includes solar data from Google/.test(teaserWithoutSolar.html), false)
  assert.equal(/Vérifié Google Solar/.test(teaserWithoutSolar.html), false)
})

test("Google Solar Lot 2 : calibration pan favorable (158 m² total / 72 m² SE vs 65 m² déclarés), isolation masque BFS et rendu PNG", () => {
  // 1. Cas réel observé : 65 m² déclarés vs 72 m² Sud-Est + 87 m² Nord-Ouest = 158 m²
  const realCasePayload = {
    imageryQuality: "MEDIUM",
    imageryDate: { year: 2020, month: 5, day: 21 },
    solarPotential: {
      maxArrayPanelsCount: 56,
      maxArrayAreaMeters2: 110,
      maxSunshineHoursPerYear: 1136,
      panelCapacityWatts: 400,
      wholeRoofStats: { areaMeters2: 158, groundAreaMeters2: 132 },
      roofSegmentStats: [
        { pitchDegrees: 29.8, azimuthDegrees: 140, stats: { areaMeters2: 72, sunshineQuantiles: [200, 400, 600, 750, 900, 1050] } },
        { pitchDegrees: 39.2, azimuthDegrees: 320, stats: { areaMeters2: 87, sunshineQuantiles: [100, 250, 400, 520, 610, 700] } },
      ],
    },
    detectedArrays: { detectionStatus: "DETECTION_STATUS_NO_ARRAYS_DETECTED" },
  }
  const calibrated = googleSolar.normalizeGoogleSolarBuildingInsights(realCasePayload, {
    segment: "B2C",
    declaredSurfaceAreaM2: 65,
  })
  assert.equal(calibrated.wholeRoofAreaM2, 158)
  assert.equal(calibrated.favorableRoofAreaM2, 72)
  assert.equal(calibrated.surfaceMismatchFlag, "coherent")

  // 2. Isolation BFS du bâtiment central uniquement (voisins exclus)
  const w = 40
  const h = 40
  const maskGrid = new Uint8Array(w * h)
  // Bâtiment central (x: 15..24, y: 15..24 -> 100 px)
  for (let y = 15; y <= 24; y++) {
    for (let x = 15; x <= 24; x++) {
      maskGrid[y * w + x] = 1
    }
  }
  // Voisin gauche (x: 2..7, y: 14..22) et voisin droite (x: 31..37, y: 16..24)
  for (let y = 14; y <= 22; y++) {
    for (let x = 2; x <= 7; x++) maskGrid[y * w + x] = 1
  }
  for (let y = 16; y <= 24; y++) {
    for (let x = 31; x <= 37; x++) maskGrid[y * w + x] = 1
  }

  const isolated = googleSolarLayers.isolateCenterBuildingMask(maskGrid, w, h)
  assert.equal(isolated.pixelCount, 100)
  assert.equal(isolated.bbox.minX, 15)
  assert.equal(isolated.bbox.minY, 15)
  assert.equal(isolated.bbox.maxX, 24)
  assert.equal(isolated.bbox.maxY, 24)
  assert.equal(isolated.mask[16 * w + 4], 0)
  assert.equal(isolated.mask[18 * w + 33], 0)

  // 3. Rendu PNG thermique anonymisé (avec valeurs NoData -9999 ignorées)
  const fluxGrid = new Float32Array(w * h).fill(-9999)
  for (let y = 15; y <= 24; y++) {
    for (let x = 15; x <= 24; x++) {
      fluxGrid[y * w + x] = y < 20 ? 720 : 1080
    }
  }
  const fluxRes = googleSolarLayers.renderFluxHeatmapPng({
    targetMask: isolated.mask,
    maskWidth: w,
    maskHeight: h,
    bbox: isolated.bbox,
    fluxData: fluxGrid,
    fluxWidth: w,
    fluxHeight: h,
  })
  assert.equal(fluxRes.png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  assert.equal(fluxRes.png.readUInt32BE(16), 800)
  assert.equal(fluxRes.png.readUInt32BE(20), 534)
  assert.ok(fluxRes.fluxMaxKwh > fluxRes.fluxMinKwh)

  // 4. Rendu PNG vue aérienne RGB avec dimensions RGB != masque (80x80 vs 40x40)
  const rgbW = 80
  const rgbH = 80
  const rgbR = new Uint8Array(rgbW * rgbH).fill(110)
  const rgbG = new Uint8Array(rgbW * rgbH).fill(125)
  const rgbB = new Uint8Array(rgbW * rgbH).fill(105)
  const aerialPng = googleSolarLayers.renderAerialWithMaskOverlayPng({
    rgbR,
    rgbG,
    rgbB,
    rgbWidth: rgbW,
    rgbHeight: rgbH,
    targetMask: isolated.mask,
    maskWidth: w,
    maskHeight: h,
    bbox: isolated.bbox,
  })
  assert.equal(aerialPng.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  assert.equal(aerialPng.readUInt32BE(16), 800)
  assert.equal(aerialPng.readUInt32BE(20), 534)
})

test("Google Solar Lot 2.5 : projection UTM, codecs 3D, buildSolar3DModelPayload sans GPS et rendu HD", () => {
  // 1. Précision projection WGS84 -> UTM Zone 31N (EPSG:32631) sur Liège
  const utmCenter = googleSolarLayers.latLngToUtm(50.6388, 5.5653, 32631)
  assert.ok(utmCenter)
  assert.ok(Math.abs(utmCenter.easting - 681388.25) < 1.5, `easting inattendu: ${utmCenter.easting}`)
  assert.ok(Math.abs(utmCenter.northing - 5612799.8) < 1.5, `northing inattendu: ${utmCenter.northing}`)
  const utmBuilding = googleSolarLayers.latLngToUtm(50.6388027, 5.5654331, 32631)
  assert.ok(utmBuilding && utmBuilding.easting > 681360.3 && utmBuilding.easting < 681416.2)
  assert.equal(googleSolarLayers.latLngToUtm(50.63, 5.56, 4326), null)

  // 2. Round-trip codecs base64 Uint8 / Uint16 little-endian
  const u8In = new Uint8Array([0, 17, 128, 255, 42])
  const u8Out = solar3dTypes.decodeBase64ToUint8(solar3dTypes.encodeUint8ToBase64(u8In))
  assert.deepEqual(Array.from(u8Out), Array.from(u8In))

  const u16In = new Uint16Array([0, 255, 256, 4250, 65535])
  const u16Out = solar3dTypes.decodeBase64ToUint16(solar3dTypes.encodeUint16ToBase64(u16In))
  assert.deepEqual(Array.from(u16Out), Array.from(u16In))

  // 3. Projection panneaux + buildSolar3DModelPayload + exclusion voisin + zéro fuite GPS
  const w = 60
  const h = 60
  const maskGrid = new Uint8Array(w * h)
  const fluxGrid = new Float32Array(w * h).fill(650)
  const dsmGrid = new Float32Array(w * h).fill(70.0)

  // Bâtiment central : x [20..39], y [20..39]
  for (let y = 20; y <= 39; y++) {
    for (let x = 20; x <= 39; x++) {
      maskGrid[y * w + x] = 1
      fluxGrid[y * w + x] = y >= 30 ? 1080 : 740
      dsmGrid[y * w + x] = 74.5 + (y >= 30 ? (39 - y) * 0.25 : (y - 20) * 0.25)
    }
  }
  // Voisin séparé : x [4..10], y [4..10]
  for (let y = 4; y <= 10; y++) {
    for (let x = 4; x <= 10; x++) {
      maskGrid[y * w + x] = 1
    }
  }

  const isolated = googleSolarLayers.isolateCenterBuildingMask(maskGrid, w, h)
  assert.ok(isolated.bbox)
  const smoothMask = googleSolarLayers.smoothBuildingMask(isolated.mask, w, h)
  const smoothDsm = googleSolarLayers.smoothDsmInsideMask(dsmGrid, w, h)
  const cropWindow = googleSolarLayers.computeWorldCropWindow({
    bbox: isolated.bbox,
    maskWidth: w,
    maskHeight: h,
    paddingRatio: 0.22,
  })

  // Centre (50.6388, 5.5654), 0.1 m/px -> +0.5 m Est / -0.4 m Nord tombe dans le masque central,
  // tandis que -2.3 m Ouest / +2.3 m Nord tombe hors du masque isolé (voisin exclu)
  const rawPanelLayout = {
    panelWidthMeters: 1.045,
    panelHeightMeters: 1.879,
    panelCapacityWatts: 400,
    segments: [{ pitchDegrees: 30, azimuthDegrees: 180, planeHeightAtCenterMeters: 75, areaMeters2: 72 }],
    panels: [
      { lat: 50.638796, lng: 5.565407, orientation: "LANDSCAPE", yearlyEnergyDcKwh: 410, segmentIndex: 0 },
      { lat: 50.638822, lng: 5.565367, orientation: "PORTRAIT", yearlyEnergyDcKwh: 380, segmentIndex: 0 },
    ],
  }

  const projected = googleSolarLayers.projectPanelsToMask({
    rawPanelLayout,
    targetMask: isolated.mask,
    maskWidth: w,
    maskHeight: h,
    geoBbox: null,
    projectedCrs: null,
    centerCoords: { lat: 50.6388, lng: 5.5654 },
    pixelSizeMeters: 0.1,
  })
  assert.equal(projected.length, 1, "Seul le panneau sur le bâtiment isolé doit être conservé")

  const model3d = googleSolarLayers.buildSolar3DModelPayload({
    targetMask: isolated.mask,
    smoothMask,
    maskWidth: w,
    maskHeight: h,
    bbox: isolated.bbox,
    cropWindow,
    smoothDsm,
    dsmWidth: w,
    dsmHeight: h,
    fluxData: fluxGrid,
    fluxWidth: w,
    fluxHeight: h,
    fluxMinKwh: 550,
    fluxMaxKwh: 1120,
    spanMetersX: (cropWindow.cropW / w) * 6,
    spanMetersZ: (cropWindow.cropH / h) * 6,
    projectedPanels: projected,
    rawPanelLayout,
    segment: "B2C",
    imageryQuality: "HIGH",
    imageryDate: "2025-06-21",
  })

  assert.equal(model3d.version, 1)
  assert.equal(model3d.panels.length, 1)
  assert.equal(model3d.defaultPanelsCount, 1)
  assert.equal(solar3dTypes.decodeBase64ToUint16(model3d.heightsU16Base64).length, model3d.gridWidth * model3d.gridHeight)
  assert.equal(solar3dTypes.decodeBase64ToUint8(model3d.maskU8Base64).length, model3d.gridWidth * model3d.gridHeight)
  assert.equal(solar3dTypes.decodeBase64ToUint8(model3d.fluxU8Base64).length, model3d.gridWidth * model3d.gridHeight)

  const serialized = JSON.stringify(model3d)
  for (const forbidden of ['"lat"', '"lng"', '"latitude"', '"longitude"', '"easting"', '"northing"']) {
    assert.equal(serialized.includes(forbidden), false, `Clé GPS interdite trouvée: ${forbidden}`)
  }

  // 4. PNGs HD + texture aérienne pure avec en-tête PNG valide
  const fluxHd = googleSolarLayers.renderFluxHeatmapPng({
    targetMask: isolated.mask,
    smoothMask,
    maskWidth: w,
    maskHeight: h,
    bbox: isolated.bbox,
    fluxData: fluxGrid,
    fluxWidth: w,
    fluxHeight: h,
    dsmData: smoothDsm,
    dsmWidth: w,
    dsmHeight: h,
    panels: projected,
    defaultPanelsCount: model3d.defaultPanelsCount,
    pixelSizeMeters: 0.1,
  })
  assert.equal(fluxHd.png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
  assert.equal(fluxHd.png.readUInt32BE(16), 800)
  assert.equal(fluxHd.png.readUInt32BE(20), 534)

  const rgbR = new Uint8Array(w * h).fill(110)
  const rgbG = new Uint8Array(w * h).fill(120)
  const rgbB = new Uint8Array(w * h).fill(130)
  const texPng = googleSolarLayers.renderAerialTexturePng({
    rgbR,
    rgbG,
    rgbB,
    rgbWidth: w,
    rgbHeight: h,
    maskWidth: w,
    maskHeight: h,
    cropWindow,
  })
  assert.equal(texPng.subarray(0, 8).toString("hex"), "89504e470d0a1a0a")
})

test("Google Solar Sunroof HD : utmToLatLng, clipping mitoyenneté, palettes Ironbow/Indigo et privateGeo", () => {
  // 1. Round-trip UTM <-> WGS84 précis (< 1e-5 deg)
  const lat0 = 50.6388027
  const lng0 = 5.5654331
  const utm = googleSolarLayers.latLngToUtm(lat0, lng0, 32631)
  assert.ok(utm)
  const roundTrip = googleSolarLayers.utmToLatLng(utm.easting, utm.northing, 32631)
  assert.ok(roundTrip)
  assert.ok(Math.abs(roundTrip.lat - lat0) < 1e-5)
  assert.ok(Math.abs(roundTrip.lng - lng0) < 1e-5)
  assert.equal(googleSolarLayers.utmToLatLng(500000, 5600000, 4326), null)

  // 2. Palettes officielles Google Ironbow & Indigo
  const lowIron = solar3dTypes.sampleIronPaletteRgb(0)
  const highIron = solar3dTypes.sampleIronPaletteRgb(1)
  assert.ok(lowIron[0] >= 50 && lowIron[2] >= 50, "Le plancher doux évite le noir pur écrasé")
  assert.equal(highIron[0], 255)
  assert.equal(highIron[1], 255)
  assert.match(solar3dTypes.samplePanelYieldColorHex(0), /^#[0-9a-f]{6}$/i)
  assert.equal(solar3dTypes.samplePanelYieldColorHex(1), "#1a237e")

  // 3. Clipping mitoyenneté : un bloc continu de maisons mitoyennes est tranché par buildingBoundingBox
  const w = 60
  const h = 40
  const terracedMask = new Uint8Array(w * h)
  for (let y = 10; y <= 29; y++) {
    for (let x = 5; x <= 54; x++) {
      terracedMask[y * w + x] = 1
    }
  }
  // Maison cible au centre (x ~ 22..38) vs voisins collés (x 5..20 et 40..54)
  const { clipMask, seedPx } = googleSolarLayers.buildAllowedBuildingClipMask({
    rawPanelLayout: {
      panelWidthMeters: 1.045,
      panelHeightMeters: 1.879,
      panelCapacityWatts: 400,
      buildingCenter: { lat: 50.6388, lng: 5.5653 },
      buildingBoundingBox: {
        sw: { lat: 50.63879, lng: 5.565285 },
        ne: { lat: 50.63881, lng: 5.565315 },
      },
      segments: [],
      panels: [],
    },
    maskWidth: w,
    maskHeight: h,
    geoBbox: null,
    projectedCrs: null,
    centerCoords: { lat: 50.6388, lng: 5.5653 },
    pixelSizeMeters: 0.25,
  })
  assert.ok(clipMask && seedPx)

  const clipped = googleSolarLayers.isolateCenterBuildingMask(terracedMask, w, h, {
    clipMask,
    seedPx,
  })
  assert.ok(clipped.bbox)
  // Vérifie que les voisins (x <= 15 et x >= 45) ont été totalement exclus malgré le masque continu
  assert.equal(clipped.mask[20 * w + 10], 0)
  assert.equal(clipped.mask[20 * w + 48], 0)
  assert.ok(clipped.mask[20 * w + 30] === 1)

  // 4. privateGeo généré proprement avec panelCorners[i] à 4 sommets WGS84
  const cropWindow = googleSolarLayers.computeWorldCropWindow({
    bbox: clipped.bbox,
    maskWidth: w,
    maskHeight: h,
    paddingRatio: 0.34,
    targetAspect: 1.5,
  })
  const privateGeo = googleSolarLayers.buildUnlockedSolarGeoPayload({
    cropWindow,
    maskWidth: w,
    maskHeight: h,
    geoBbox: null,
    projectedCrs: null,
    centerCoords: { lat: 50.6388, lng: 5.5653 },
    pixelSizeMeters: 0.25,
    projectedPanels: [
      { px: 30, py: 20, pitchDeg: 32, azimuthDeg: 146, orientation: "L", acKwhYear: 410, segmentIndex: 0 },
    ],
    panelWidthMeters: 1.045,
    panelHeightMeters: 1.879,
  })
  assert.ok(privateGeo.cropBounds.north > privateGeo.cropBounds.south)
  assert.ok(privateGeo.cropBounds.east > privateGeo.cropBounds.west)
  assert.equal(privateGeo.panelCorners.length, 1)
  assert.equal(privateGeo.panelCorners[0].length, 4)
})

test("Affinage Google Solar : calculs kWc/marge/ROI, badge Vérifié Google Solar, filtrage flux et e-mail annonce", () => {
  // 1. Invariance sans Google Solar
  const baselineB2C = pricing.calculateMarketplaceFinancials({
    segment: "B2C",
    surfaceArea: 65,
    surfaceType: "toiture",
    annualBill: 3200,
    creditCost: 3,
    qualificationMetadata: {},
  })
  assert.equal(baselineB2C.googleSolarRefined, false)
  assert.equal(baselineB2C.normalizedSurfaceAreaM2, 65)

  // 2. Affinage B2C avec Google Solar (toiture partiellement exploitable + productible mesuré)
  const googleMeta = {
    verifications: {
      googleSolar: {
        status: "ok",
        checkedAt: "2026-11-30T10:00:00Z",
        imageryQuality: "MEDIUM",
        imageryDate: "2025-05-01",
        wholeRoofAreaM2: 72,
        favorableRoofAreaM2: 34,
        groundFootprintM2: 60,
        maxArrayAreaM2: 26,
        maxArrayPanelsCount: 14,
        googlePanelCapacityWatts: 400,
        estimatedMaxPowerKwc: 7.2,
        estimatedFavorablePowerKwc: 4.3,
        estimatedMaxPanels480Wc: 9,
        maxSunshineHoursPerYear: 1090,
        estimatedAnnualAcKwhPerKwc: 945,
        isFlatRoofDetected: false,
        dominantAzimuthDegrees: 215,
        dominantPitchDegrees: 32,
        dominantOrientationLabel: "Sud-Ouest",
        roofSegmentsCount: 2,
        topSegments: [],
        existingArrays: { status: "none_detected", count: 0, latestCaptureDate: null },
        surfaceMismatchFlag: "coherent",
        attribution: "Source: Includes solar data from Google",
      },
    },
  }

  const refinedB2C = pricing.calculateMarketplaceFinancials({
    segment: "B2C",
    surfaceArea: 65,
    surfaceType: "toiture",
    annualBill: 3200,
    creditCost: 3,
    qualificationMetadata: googleMeta,
  })
  assert.equal(refinedB2C.googleSolarRefined, true)
  assert.equal(refinedB2C.normalizedSurfaceAreaM2, 34)
  assert.equal(refinedB2C.specificYieldKwhPerKwc, 945)
  assert.ok(refinedB2C.estimatedPowerKwc <= 4.32, "La puissance doit être plafonnée par les pans favorables Google Solar")
  assert.ok(refinedB2C.estimatedPowerKwc < baselineB2C.estimatedPowerKwc)
  assert.equal(refinedB2C.annualProductionKwh, Math.round(refinedB2C.estimatedPowerKwc * 945))
  assert.ok(refinedB2C.estimatedInstallerMargin < baselineB2C.estimatedInstallerMargin)

  // 3. Affinage B2B avec Google Solar
  const baselineB2B = pricing.calculateMarketplaceFinancials({
    segment: "B2B",
    surfaceArea: 850,
    surfaceType: "toiture",
    annualBill: 45000,
    creditCost: 9,
    qualificationMetadata: {},
  })
  const refinedB2B = pricing.calculateMarketplaceFinancials({
    segment: "B2B",
    surfaceArea: 850,
    surfaceType: "toiture",
    annualBill: 45000,
    creditCost: 9,
    qualificationMetadata: {
      verifications: {
        googleSolar: {
          ...googleMeta.verifications.googleSolar,
          wholeRoofAreaM2: 420,
          favorableRoofAreaM2: 310,
          estimatedMaxPowerKwc: 36,
          estimatedFavorablePowerKwc: 28.8,
          estimatedAnnualAcKwhPerKwc: 890,
        },
      },
    },
  })
  assert.equal(refinedB2B.googleSolarRefined, true)
  assert.equal(refinedB2B.normalizedSurfaceAreaM2, 310)
  assert.equal(refinedB2B.specificYieldKwhPerKwc, 890)
  assert.ok(refinedB2B.estimatedPowerKwc <= 28.8)
  assert.ok(refinedB2B.estimatedPowerKwc < baselineB2B.estimatedPowerKwc)

  // 4. Badge Vérifié Google Solar (HIGH et MEDIUM passent en verified)
  const verif = display.getLeadVerificationSummary({
    segment: "B2C",
    postal_code: "5000",
    qualification_metadata: googleMeta,
  })
  assert.ok(verif.roof3d)
  assert.equal(verif.roof3d.tier, "verified")
  assert.equal(verif.roof3d.compactLabel, "Vérifié Google Solar")
  assert.equal(verif.roof3d.shortLabel, "Toiture vérifiée · Google Solar")

  // 5. Filtrage strict des anciennes cartes thermiques solar-flux-*.png de la marketplace
  assert.equal(
    leadImages.isGoogleSolarFluxImageUrl("https://cdn.example.com/leads/abc/solar-flux-1796050.png"),
    true
  )
  assert.equal(leadImages.isGoogleSolarFluxImageUrl("https://cdn.example.com/leads/abc/streetview.jpg"), false)
  const filteredItems = leadImages.getMarketplaceLeadImageItems({
    qualification_metadata: {
      roof_images: [
        "https://cdn.example.com/leads/abc/solar-flux-1796050.png",
        "https://cdn.example.com/leads/abc/facade-real.jpg",
      ],
    },
  })
  assert.equal(filteredItems.length, 1)
  assert.equal(filteredItems[0].url, "https://cdn.example.com/leads/abc/facade-real.jpg")

  // 6. E-mail d'annonce Google Solar : design tokens, attribution, visuels IA et anonymat
  const announcement = googleSolarAnnouncement.renderInstallerGoogleSolarAnnouncementEmail({
    partnerCompanyName: "Installateur Test SPRL",
  })
  assert.match(announcement.subject, /Google Solar/)
  assert.ok(announcement.html.includes("Vérifié Google Solar"))
  assert.ok(announcement.html.includes("Source: Includes solar data from Google"))
  assert.ok(announcement.html.includes("google-logo.png"))
  assert.ok(announcement.html.includes("google-solar-official-example.jpg"))
  assert.ok(announcement.html.includes("hero-google-solar-precision.jpg"))
  assert.ok(announcement.html.includes("visual-before-after-sizing.jpg"))
  assert.equal(/<code[\s>]/i.test(announcement.html), false, "Aucun tag <code> brut autorisé dans l'e-mail")
  const bodyWithoutLegalFooter = announcement.html.split("Plateforme éditée par")[0]
  assert.equal(/\b(Nathan|Fabrice)\b/i.test(bodyWithoutLegalFooter), false, "Anonymat strict requis hors pied légal")
  assert.equal(/\b(Nathan|Fabrice)\b/i.test(announcement.text), false, "Anonymat strict requis dans la version texte")
})





