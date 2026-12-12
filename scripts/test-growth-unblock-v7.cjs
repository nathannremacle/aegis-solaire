const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const vm = require("node:vm")
const path = require("node:path")
const ts = require("typescript")

const ROOT = path.resolve(__dirname, "..")
const LEGAL_FOOTER = "Plateforme éditée par INIT42 (Nathan Remacle) · BCE BE 1039.899.980 · Liège, Belgique"

function createCachedLoader(mocks = {}, env = {}, globals = {}) {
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

function assertEmailCompliance(html, name) {
  assert.ok(html.includes("/stop/"), `${name} doit inclure un lien 1-clic /stop/`)
  assert.ok(html.includes("/verifier-mon-devis"), `${name} doit inclure le contrôle gratuit /verifier-mon-devis`)
  assert.equal(/xxxx/i.test(html), false, `${name} ne doit jamais utiliser xxxx`)
  assert.equal(/<code\b/i.test(html), false, `${name} ne doit contenir aucune balise <code> brute`)
  assert.equal(/Fabrice Remacle/i.test(html), false, `${name} ne doit pas mentionner Fabrice Remacle`)
  const withoutLegalFooter = html.split(LEGAL_FOOTER).join("")
  assert.equal(/Nathan Remacle/i.test(withoutLegalFooter), false, `${name} ne doit pas mentionner Nathan Remacle hors mention légale`)
}

test("Bruxelles (1000-1299) et Wallonie acceptés en B2C, Flandre rejetée", () => {
  const load = createCachedLoader()
  const val = load("lib/leads-validation.ts")

  assert.equal(val.isSupportedB2CPostalCode("1000"), true)
  assert.equal(val.isSupportedB2CPostalCode("1180"), true)
  assert.equal(val.isSupportedB2CPostalCode("1200"), true)
  assert.equal(val.getSupportedB2CProvinceKeyFromPostalCode("1180"), "bruxelles")

  assert.equal(val.isSupportedB2CPostalCode("1300"), true)
  assert.equal(val.getSupportedB2CProvinceKeyFromPostalCode("1300"), "brabant_wallon")
  assert.equal(val.isSupportedB2CPostalCode("4000"), true)
  assert.equal(val.getSupportedB2CProvinceKeyFromPostalCode("4000"), "liege")
  assert.equal(val.isSupportedB2CPostalCode("5000"), true)
  assert.equal(val.getSupportedB2CProvinceKeyFromPostalCode("5000"), "namur")

  assert.equal(val.isSupportedB2CPostalCode("2000"), false)
  assert.equal(val.isSupportedB2CPostalCode("9000"), false)
  assert.equal(val.getSupportedB2CProvinceKeyFromPostalCode("9000"), null)
})

test("calculateB2CSolarROI calcule les Certificats Verts Brugel à Bruxelles uniquement", () => {
  const load = createCachedLoader()
  const solar = load("lib/solar-assumptions.ts")

  const bxl = solar.calculateB2CSolarROI({
    annualBill: 1800,
    consumptionKwh: 4500,
    surfaceAreaM2: 40,
    roofMaterial: "tuiles",
    province: "bruxelles",
  })
  const liege = solar.calculateB2CSolarROI({
    annualBill: 1800,
    consumptionKwh: 4500,
    surfaceAreaM2: 40,
    roofMaterial: "tuiles",
    province: "liege",
  })

  assert.equal(bxl.isBrussels, true)
  assert.ok(bxl.estimatedBrusselsCvPerYearEur > 0)
  assert.equal(liege.isBrussels, false)
  assert.equal(liege.estimatedBrusselsCvPerYearEur, 0)
})

test("leadSubmitSchema accepte l'étape 6A b2c_devis_landing sans siteAddress mais rejette la Flandre (2000)", () => {
  const load = createCachedLoader()
  const schemaMod = load("lib/leads-schema.ts")

  const valid6A = schemaMod.leadSubmitSchema.safeParse({
    segment: "B2C",
    sourceForm: "b2c_devis_landing",
    firstName: "Jean",
    lastName: "Dupont",
    email: "jean.dupont@gmail.com",
    phone: "+32472819453",
    surfaceType: "toiture",
    surfaceArea: 42,
    roofMaterial: "tuiles",
    ownershipStatus: "owner",
    annualElectricityBill: 1650,
    province: "bruxelles",
    postalCode: "1180",
    city: "Uccle",
    marketingConsent: true,
  })
  assert.equal(valid6A.success, true)

  const invalidFlanders = schemaMod.leadSubmitSchema.safeParse({
    segment: "B2C",
    sourceForm: "b2c_devis_landing",
    firstName: "Jean",
    lastName: "Dupont",
    email: "jean.dupont@gmail.com",
    phone: "+32472819453",
    surfaceType: "toiture",
    surfaceArea: 42,
    roofMaterial: "tuiles",
    ownershipStatus: "owner",
    annualElectricityBill: 1650,
    province: "antwerpen",
    postalCode: "2000",
    city: "Antwerpen",
    marketingConsent: true,
  })
  assert.equal(invalidFlanders.success, false)
})

test("HMAC opt-out tokens & Watchdog feedback tokens rejettent toute falsification", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { PARTNER_NOTIFY_SECRET: "test-secret-v7" }
  )
  const optout = load("lib/communication-optout.ts")
  const watchdog = load("lib/prospect-watchdog-checkin-email.ts")

  const tok = optout.createCommunicationOptoutToken({
    audience: "prospect",
    channel: "sms",
    email: "client@exemple.be",
    phone: "0470 11 22 33",
    leadId: "lead-123",
  })
  const decoded = optout.verifyCommunicationOptoutToken(tok)
  assert.equal(decoded?.audience, "prospect")
  assert.equal(decoded?.channel, "sms")
  assert.equal(decoded?.phoneE164, "+32470112233")
  assert.equal(optout.verifyCommunicationOptoutToken(`${tok}tamper`), null)

  const wTok = watchdog.createWatchdogFeedbackToken({
    leadId: "lead-456",
    milestone: "j5",
    email: "client@exemple.be",
  })
  const wDecoded = watchdog.verifyWatchdogFeedbackToken(wTok)
  assert.equal(wDecoded?.leadId, "lead-456")
  assert.equal(wDecoded?.milestone, "j5")
  assert.equal(watchdog.verifyWatchdogFeedbackToken(`${wTok}x`), null)
})

test("Tous les e-mails prospects (Warm Handshake, Exclusif, Watchdog J5/J21) respectent anonymat, /stop/ et /verifier-mon-devis", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com", PARTNER_NOTIFY_SECRET: "test-secret-v7" }
  )
  const sharedMod = load("lib/prospect-partner-match-notification.ts")
  const exclMod = load("lib/prospect-exclusive-match-email.ts")
  const watchdogMod = load("lib/prospect-watchdog-checkin-email.ts")

  const shared = sharedMod.buildProspectSharedMatchEmail({
    leadId: "lead-shared-001",
    email: "prospect@exemple.be",
    phone: "+32475112233",
    firstName: "Sophie",
    city: "Wavre",
    province: "brabant_wallon",
    estimatedPowerKwc: 5.2,
    surfaceArea: 38,
    grd: "ores",
    contactPreference: "written_first",
    partnerCompany: "Solar Pro BW SRL",
    partnerEmail: "contact@solarprobw.be",
    partnerPhone: "+3210456789",
    partnerCity: "Wavre",
    slotIndex: 1,
    maxSlots: 3,
  })
  assertEmailCompliance(shared.html, "WarmHandshakeShared")

  const excl = exclMod.buildProspectExclusiveMatchEmail({
    leadId: "lead-excl-002",
    email: "prospect@exemple.be",
    firstName: "Sophie",
    city: "Uccle",
    province: "bruxelles",
    estimatedPowerKwc: 6.0,
    surfaceArea: 45,
    grd: "sibelga",
    contactPreference: "written_first",
    partnerCompany: "Bruxelles Solaire SRL",
    partnerEmail: "info@bruxellessolaire.be",
    partnerPhone: "+322112233",
    partnerCity: "Bruxelles",
  })
  assertEmailCompliance(excl.html, "WarmHandshakeExclusive")

  const j5 = watchdogMod.buildProspectWatchdogJ5Email({
    leadId: "lead-wd-5",
    firstName: "Sophie",
    email: "prospect@exemple.be",
    phone: "+32475112233",
    province: "namur",
    city: "Namur",
  })
  assertEmailCompliance(j5.html, "WatchdogJ5")

  const j21 = watchdogMod.buildProspectWatchdogJ21Email({
    leadId: "lead-wd-21",
    firstName: "Sophie",
    email: "prospect@exemple.be",
    phone: "+32475112233",
    province: "bruxelles",
    city: "Ixelles",
  })
  assertEmailCompliance(j21.html, "WatchdogJ21")
})

test("Sniper Local calcule la proximité < 15 km, masque ****** et détaille le complément hybride crédits + cash", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { PARTNER_NOTIFY_SECRET: "test-secret-v7", NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com" }
  )
  const sniper = load("lib/local-sniper.ts")

  const res = sniper.computeSniperMatchesForLead({
    lead: {
      id: "lead-sniper-1",
      segment: "B2C",
      province: "brabant_wallon",
      city: "Wavre",
      postal_code: "1300",
      estimated_power_kwc: 5.2,
      credit_cost: 3,
      last_name: "Dupont",
      allocation_mode: "shared_3",
    },
    registeredPartners: [
      {
        id: "p-hybrid",
        company_name: "Atelier Solaire BW",
        email: "bw@example.be",
        phone: "+32471001122",
        credits: 2, // 2 sur 3 requis -> 2 cr. + 1 cr. à régler
        segment: "ALL",
        target_provinces: ["brabant_wallon"],
        is_test: false,
        email_notifications_enabled: true,
      },
    ],
    externalRescertList: [
      {
        companyName: "Proche Ottignies Solaire",
        certifiedPerson: "Marc Exemple",
        email: "proche@example.be",
        phone: "0475998877",
        postalCode: "1340",
        city: "Ottignies",
      },
      {
        companyName: "Loin Arlon Solaire",
        certifiedPerson: "Luc Lointain",
        email: "loin@example.be",
        phone: "0475000000",
        postalCode: "6700",
        city: "Arlon",
      },
    ],
  })

  assert.equal(res.registeredPartners.length, 1)
  assert.equal(res.registeredPartners[0].isHybridCheckout, true)
  assert.match(res.registeredPartners[0].hybridBreakdownLabel, /2 cr\. \+ 1 cr\. à régler/)
  assert.ok(res.registeredPartners[0].speedDialScript.includes("****** Dupont"))
  assert.equal(/xxxx/i.test(res.registeredPartners[0].speedDialScript), false)

  assert.equal(res.externalRescertCandidates.length, 1)
  assert.equal(res.externalRescertCandidates[0].companyName, "Proche Ottignies Solaire")
  assert.ok((res.externalRescertCandidates[0].distanceKm ?? 99) < 15)
})

test("Géolocalisation 4 chiffres BE ne retourne jamais 0.0 km entre deux codes postaux distincts (5377 vs 5300/5380)", () => {
  const load = createCachedLoader()
  const geo = load("lib/belgium-postcodes-geo.ts")

  const sameCp = geo.estimateDistanceBetweenPostcodesKm("5377", "5377")
  const sinsinAndenne = geo.estimateDistanceBetweenPostcodesKm("5377", "5300")
  const sinsinFernelmont = geo.estimateDistanceBetweenPostcodesKm("5377", "5380")
  const liegeHerstal = geo.estimateDistanceBetweenPostcodesKm("4000", "4040")

  assert.equal(sameCp, 2.5)
  assert.ok(sinsinAndenne !== null && sinsinAndenne > 10, `5377<->5300=${sinsinAndenne}`)
  assert.ok(sinsinFernelmont !== null && sinsinFernelmont > 15, `5377<->5380=${sinsinFernelmont}`)
  assert.ok(liegeHerstal !== null && liegeHerstal > 1, `4000<->4040=${liegeHerstal}`)
})

test("Confirmation e-mail B2C single_vetted reste strictement cohérente avec 1 seul installateur et Sniper ne double pas 6 cr.", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { PARTNER_NOTIFY_SECRET: "test-secret-v7", NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com" }
  )
  const conf = load("lib/prospect-confirmation-email.ts")
  const sniper = load("lib/local-sniper.ts")

  const rendered = conf.buildProspectConfirmationEmail({
    leadId: "lead-single-1",
    firstName: "Kurt",
    email: "kurt@exemple.be",
    segment: "B2C",
    province: "namur",
    allocationMode: "single_vetted",
    surfaceArea: 30,
    estimatedSavings: 1400,
    estimatedROIYears: 5.5,
  })
  assert.equal(/3 devis mis en concurrence/i.test(rendered.html), false)
  assert.equal(/Jusqu'à 3 installateurs RESCERT mis en concurrence/i.test(rendered.html), false)
  assert.ok(rendered.html.includes("1 seul installateur RESCERT retenu"))

  const singleRes = sniper.computeSniperMatchesForLead({
    lead: {
      id: "lead-single-6",
      segment: "B2C",
      province: "namur",
      city: "Sinsin",
      postal_code: "5377",
      estimated_power_kwc: 4.0,
      credit_cost: 6,
      last_name: "Test",
      allocation_mode: "single_vetted",
    },
    registeredPartners: [
      {
        id: "p1",
        company_name: "Namur PV",
        email: "namur@example.be",
        credits: 0,
        segment: "ALL",
        target_provinces: ["namur"],
        is_test: false,
        email_notifications_enabled: true,
      },
    ],
    externalRescertList: [],
  })
  const exclMod = load("lib/prospect-exclusive-match-email.ts")
  const exclSingle = exclMod.buildProspectExclusiveMatchEmail({
    leadId: "lead-single-1",
    firstName: "Kurt",
    email: "kurt@exemple.be",
    province: "namur",
    city: "Sinsin",
    estimatedPowerKwc: 5.3,
    surfaceArea: 65,
    contactPreference: "written_first",
    allocationMode: "single_vetted",
    partnerCompany: "Horizon-Energie",
    partnerEmail: "jerome@horizon-energie.be",
    partnerPhone: "+32474975705",
    partnerRescertRef: "07909",
    partnerCity: "Philippeville",
  })
  assert.ok(exclSingle.html.includes("1 partenaire RESCERT sélectionné pour vous"))
  assert.ok(exclSingle.html.includes("interlocuteur unique"))
  assert.equal(/2 propositions écartées/i.test(exclSingle.text), false)
  assert.equal(/1 retenu sur 3/i.test(exclSingle.text), false)

  const exclShared = exclMod.buildProspectExclusiveMatchEmail({
    leadId: "lead-shared-1",
    firstName: "Marie",
    email: "marie@exemple.be",
    province: "namur",
    city: "Namur",
    estimatedPowerKwc: 4.5,
    surfaceArea: 40,
    contactPreference: "written_first",
    allocationMode: "shared_3",
    partnerCompany: "Horizon-Energie",
  })
  assert.ok(exclShared.html.includes("1 partenaire RESCERT retenu sur 3"))
  assert.ok(exclShared.text.includes("2 propositions écartées"))

  assert.equal(singleRes.registeredPartners[0].requiredCredits, 6)
})

test("6B optional address : lead B2C Wallonie/Bruxelles publiable sans rue, risk warning non critique, et lien signé /completer-adresse", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com", PARTNER_NOTIFY_SECRET: "test-secret-v8" }
  )
  const qualityMod = load("lib/lead-quality.ts")
  const riskMod = load("lib/admin/lead-risk.ts")
  const addrTokenMod = load("lib/address-completion-token.ts")
  const confirmMod = load("lib/prospect-confirmation-email.ts")

  const wavreNoAddress = qualityMod.evaluateLeadPublishability({
    segment: "B2C",
    province: "brabant_wallon",
    postal_code: "1300",
    city: "Wavre",
    site_address: null,
    surface_area: 45,
    surface_type: "toiture",
    annual_electricity_bill: 2100,
    first_name: "Laurence",
    last_name: "Hollinger",
    email: "laurence@hotmail.com",
    phone: "+32475524637",
  })
  assert.equal(wavreNoAddress.isPublishable, true)
  assert.equal(wavreNoAddress.missingFields.length, 0)
  assert.ok(wavreNoAddress.warnings.some((w) => /Adresse chantier/i.test(w)))

  const uccleNoAddress = qualityMod.evaluateLeadPublishability({
    segment: "B2C",
    province: "bruxelles",
    postal_code: "1180",
    city: "Uccle",
    site_address: "",
    surface_area: 40,
    surface_type: "toiture",
    annual_electricity_bill: 1900,
    first_name: "Jean",
    last_name: "Dupont",
    email: "jean.dupont@gmail.com",
    phone: "+32475524637",
  })
  assert.equal(uccleNoAddress.isPublishable, true)

  const flandersBlocked = qualityMod.evaluateLeadPublishability({
    segment: "B2C",
    province: "antwerpen",
    postal_code: "2000",
    city: "Antwerpen",
    site_address: "Meir 1",
    surface_area: 45,
    surface_type: "toiture",
    annual_electricity_bill: 2100,
    email: "jan@gmail.com",
    phone: "+32475524637",
  })
  assert.equal(flandersBlocked.isPublishable, false)

  const flags = riskMod.detectLeadRiskFlags({
    firstName: "Laurence",
    lastName: "Hollinger",
    email: "laurence@hotmail.com",
    phone: "+32475524637",
    postalCode: "1300",
    city: "Wavre",
    siteAddress: null,
    province: "brabant_wallon",
    segment: "B2C",
  })
  const missingFlag = flags.find((f) => f.code === "MISSING_ADDRESS")
  assert.ok(missingFlag)
  assert.equal(missingFlag.severity, "warning")
  assert.equal(flags.some((f) => f.severity === "critical"), false)

  const tok = addrTokenMod.createAddressCompletionToken("lead-123", "laurence@hotmail.com")
  assert.equal(addrTokenMod.verifyAddressCompletionToken("lead-123", "laurence@hotmail.com", tok), true)
  assert.equal(addrTokenMod.verifyAddressCompletionToken("lead-123", "autre@hotmail.com", tok), false)
  assert.equal(addrTokenMod.verifyAddressCompletionToken("lead-123", "laurence@hotmail.com", `${tok}x`), false)

  const mailWithoutAddr = confirmMod.buildProspectConfirmationEmail({
    leadId: "lead-123",
    email: "laurence@hotmail.com",
    firstName: "Laurence",
    segment: "B2C",
    province: "brabant_wallon",
    siteAddress: null,
  })
  assert.ok(mailWithoutAddr.html.includes("/completer-adresse?id=lead-123&amp;token="))
  assert.ok(mailWithoutAddr.text.includes("/completer-adresse?id=lead-123&token="))

  const mailWithAddr = confirmMod.buildProspectConfirmationEmail({
    leadId: "lead-123",
    email: "laurence@hotmail.com",
    firstName: "Laurence",
    segment: "B2C",
    province: "brabant_wallon",
    siteAddress: "Rue de Bruxelles 14",
  })
  assert.equal(mailWithAddr.html.includes("/completer-adresse"), false)
})

test("E-mails installateurs : mention sans adresse à la publication, puis notification dédiée quand l'adresse arrive", () => {
  const load = createCachedLoader(
    { "@/lib/supabase/admin": { createServiceRoleClient: () => ({}) } },
    { NEXT_PUBLIC_SITE_URL: "https://www.aegissolaire.com", PARTNER_NOTIFY_SECRET: "test-secret-v8" }
  )
  const teaserMod = load("lib/email-templates/installer-lead-teaser.ts")
  const assignedMod = load("lib/notify-installateur.ts")
  const updateMod = load("lib/email-templates/installer-lead-address-update.ts")
  const pricingMod = load("lib/marketplace-pricing.ts")

  const financials = pricingMod.calculateMarketplaceFinancials({
    segment: "B2C",
    surfaceArea: 45,
    surfaceType: "toiture",
    annualBill: 2100,
    creditCost: 3,
  })

  const teaserNoAddr = teaserMod.renderInstallerLeadTeaserEmail({
    partner: { id: "p-1", companyName: "Solar BW", credits: 10 },
    lead: {
      id: "11111111-1111-1111-1111-111111111111",
      segment: "B2C",
      province: "brabant_wallon",
      postalCode: "1300",
      city: "Wavre",
      siteAddress: null,
      surfaceType: "toiture",
      surfaceArea: 45,
      annualElectricityBill: 2100,
      firstName: "Laurence",
      lastName: "Hollinger",
      createdAt: "2026-12-12T12:00:00.000Z",
    },
    waveNumber: 1,
    takenSlots: 0,
    maxSlots: 3,
    creditCost: 3,
    financials,
  })
  assert.ok(teaserNoAddr.html.includes("Adresse chantier non encore renseignée par le prospect"))
  assert.ok(teaserNoAddr.text.includes("rue exacte pas encore renseignée"))

  const teaserWithAddr = teaserMod.renderInstallerLeadTeaserEmail({
    partner: { id: "p-1", companyName: "Solar BW", credits: 10 },
    lead: {
      id: "11111111-1111-1111-1111-111111111111",
      segment: "B2C",
      province: "brabant_wallon",
      postalCode: "1300",
      city: "Wavre",
      siteAddress: "Rue de Bruxelles 14",
      surfaceType: "toiture",
      surfaceArea: 45,
      annualElectricityBill: 2100,
      firstName: "Laurence",
      lastName: "Hollinger",
      createdAt: "2026-12-12T12:00:00.000Z",
    },
    waveNumber: 1,
    takenSlots: 0,
    maxSlots: 3,
    creditCost: 3,
    financials,
  })
  assert.equal(teaserWithAddr.html.includes("Adresse chantier non encore renseignée"), false)

  const assignedNoAddr = assignedMod.buildLeadAssignedEmail({
    first_name: "Laurence",
    last_name: "Hollinger",
    email: "laurence@hotmail.com",
    phone: "+32475524637",
    postal_code: "1300",
    city: "Wavre",
    site_address: null,
    province: "brabant_wallon",
    job_title: "Propriétaire",
    company: null,
    surface_type: "toiture",
    surface_area: 45,
    annual_electricity_bill: 2100,
  })
  assert.ok(assignedNoAddr.html.includes("rue exacte non encore renseignée"))

  const buyerUpdate = updateMod.renderInstallerLeadAddressUpdateEmail({
    mode: "unlocked_buyer",
    partner: { id: "p-1", companyName: "Solar BW", email: "contact@solarbw.be", credits: 10 },
    lead: {
      id: "11111111-1111-1111-1111-111111111111",
      segment: "B2C",
      firstName: "Laurence",
      lastName: "Hollinger",
      email: "laurence@hotmail.com",
      phone: "+32475524637",
      province: "brabant_wallon",
      postalCode: "1300",
      city: "Wavre",
      siteAddress: "Rue de Bruxelles 14",
      estimatedPowerKwc: 5.4,
    },
  })
  assert.ok(buyerUpdate.subject.includes("Adresse exacte ajoutée"))
  assert.ok(buyerUpdate.html.includes("Rue de Bruxelles 14"))
  assert.ok(buyerUpdate.html.includes("Google Maps"))
  assert.equal(buyerUpdate.html.includes("Nathan Remacle"), true) // uniquement footer légal INIT42

  const teaserUpdate = updateMod.renderInstallerLeadAddressUpdateEmail({
    mode: "marketplace_teaser",
    partner: { id: "p-2", companyName: "Solar Namur", email: "contact@solarnamur.be", credits: 6 },
    lead: {
      id: "11111111-1111-1111-1111-111111111111",
      segment: "B2C",
      firstName: "Laurence",
      lastName: "Hollinger",
      province: "brabant_wallon",
      postalCode: "1300",
      city: "Wavre",
      siteAddress: "Rue de Bruxelles 14",
      estimatedPowerKwc: 5.4,
      creditCost: 3,
      remainingSlots: 2,
      maxSlots: 3,
    },
  })
  assert.ok(teaserUpdate.subject.includes("Mise à jour dossier"))
  assert.ok(teaserUpdate.html.includes("****** Hollinger"))
  assert.equal(teaserUpdate.html.includes("Rue de Bruxelles 14"), false)
  assert.equal(teaserUpdate.text.includes("Rue de Bruxelles 14"), false)
  assert.equal(teaserUpdate.html.includes("Laurence"), false)
})
