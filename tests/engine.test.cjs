const test = require("node:test");
const assert = require("node:assert/strict");
const E = require("../src/engine.js");

test("Grundzulage bildet die gesetzliche Staffel und Höchstgrenze ab", () => {
  assert.equal(E.calculateGrant({ ownContribution: 119 }).total, 0);
  assert.equal(E.calculateGrant({ ownContribution: 120 }).basic, 60);
  assert.equal(E.calculateGrant({ ownContribution: 360 }).basic, 180);
  assert.equal(E.calculateGrant({ ownContribution: 1800 }).basic, 540);
  assert.equal(E.calculateGrant({ ownContribution: 5000 }).basic, 540);
});

test("Kinderzulage folgt dem Beitrag, ist je Kind gedeckelt und zählt eine ID nur einmal", () => {
  const child = { id: "k1", eligible: true };
  const result = E.calculateGrant({ ownContribution: 150, children: [child, { ...child }] });
  assert.equal(result.child, 150);
  assert.equal(result.total, 225);
  assert.equal(E.calculateGrant({ ownContribution: 400, children: [{ id: "k1" }, { id: "k2" }] }).child, 600);
  assert.equal(E.calculateGrant({ ownContribution: 1800, directEligibility: false, children: [child] }).total, 0);
});

test("Berufseinsteigerbonus wird einmalig unter 25 angesetzt", () => {
  assert.equal(E.calculateGrant({ ownContribution: 120, annualAge: 24, entrantBonusAvailable: true }).youngBonus, 200);
  assert.equal(E.calculateGrant({ ownContribution: 120, annualAge: 25, entrantBonusAvailable: true }).youngBonus, 0);
});

test("Jahres-Overrides haben Vorrang vor der ausdrücklich gesetzten Zukunftsannahme", () => {
  const scenario = E.normalizeScenario({
    basisRates: { 2026: 0.032 },
    futureBasisRate: 0.02
  });
  assert.equal(E.yearBasisRate(scenario, 2026), 0.032);
  assert.equal(E.yearBasisRate(scenario, 2027), 0.02);
});

test("Die neuen Förderregeln werden nicht vor dem Beitragsjahr 2027 angesetzt", () => {
  const result = E.calculateScenario({
    today: "2026-01-01",
    profile: { birthDate: "1988-01-01", retirementAge: 55, retirementDate: "2026-12-31" },
    endAge: 60,
    monthlyContribution: 150,
    annualGrossReturn: 0,
    annualCost: 0,
    directEligibility: true,
    children: []
  });
  assert.equal(result.valid, true);
  assert.equal(result.annualSavings.find((row) => row.year === 2026).totalAllowances, 0);
});

test("Vorabpauschale verwendet 70 Prozent des Basiszinses und monatsanteilige Werte", () => {
  assert.equal(E.vpaForLot({ referencePrice: 100, closingPrice: 110, basisRate: 0.032, heldMonths: 12 }), 2.24);
  assert.equal(E.vpaForLot({ referencePrice: 100, closingPrice: 110, basisRate: 0.032, heldMonths: 6 }), 1.12);
  assert.equal(E.vpaForLot({ referencePrice: 100, closingPrice: 99, basisRate: 0.032, heldMonths: 12 }), 0);
});

test("FIFO-Verkauf bucht Anschaffungskosten und bereits angesetzte Vorabpauschale proportional aus", () => {
  const lots = [{ id: 1, shares: 1, unitCost: 80, vpPerShare: 2 }];
  const sale = E.sellFifo(lots, 0.5, 100, 0.7);
  assert.equal(sale.proceeds, 50);
  assert.equal(sale.cost, 40);
  assert.equal(sale.priorVpa, 1);
  assert.equal(sale.adjustedGain, 9);
  assert.equal(sale.taxableGain, 6.3);
  assert.equal(lots[0].shares, 0.5);
  assert.equal(lots[0].vpPerShare, 2);
});

test("Tax-Gain-Harvesting setzt für verkaufte und wiedergekaufte Stücke neue Einstandskosten", () => {
  const lots = [{ id: 1, shares: 10, unitCost: 80, vpPerShare: 2 }];
  const harvest = E.harvestGains(lots, 100, 63, 0.7);
  assert.equal(harvest.realizedGross, 90);
  assert.equal(harvest.realizedTaxable, 63);
  assert.equal(harvest.harvestedShares, 5);
  assert.equal(lots.reduce((sum, lot) => sum + lot.shares, 0), 10);
  assert.equal(lots[0].shares, 5);
  assert.equal(lots.at(-1).unitCost, 100);
  assert.equal(lots.at(-1).vpPerShare, 0);
});

test("Nicht geförderte Auszahlungsteile versteuern nur den Gewinn, bei erfüllter 62/12-Regel zur Hälfte", () => {
  const eligible = E.fundedWithdrawalTaxBase({ grossWithdrawal: 1000, totalValue: 10000, unpromotedValue: 3000, unpromotedBasis: 2000, age: 63, contractMonths: 144 });
  assert.equal(eligible.unpromotedGross, 300);
  assert.equal(eligible.unpromotedBasisWithdrawn, 200);
  assert.equal(eligible.taxableUnpromotedGain, 50);
  assert.equal(eligible.taxableBase, 750);
  const notEligible = E.fundedWithdrawalTaxBase({ grossWithdrawal: 1000, totalValue: 10000, unpromotedValue: 3000, unpromotedBasis: 2000, age: 61, contractMonths: 144 });
  assert.equal(notEligible.taxableBase, 800);
});

test("Konstanter Sparbeitrag ohne Rendite erhält den eingezahlten Depotwert und wird bis zum Endalter entnommen", () => {
  const result = E.calculateScenario({
    today: "2026-01-01",
    profile: { name: "Test", birthDate: "1988-01-01", retirementAge: 41, retirementDate: "2029-01-01" },
    endAge: 43,
    monthlyContribution: 100,
    annualGrossReturn: 0,
    annualCost: 0,
    personalRetirementTax: 0,
    availableAllowance: 1000,
    directEligibility: false,
    children: []
  });
  assert.equal(result.valid, true);
  assert.equal(result.summary.ownContributions, 3600);
  assert.equal(result.summary.fundedRetirementValue, 3600);
  assert.equal(result.summary.freeRetirementValue, 3600);
  assert.ok(result.summary.fundedEndValue < 1);
  assert.ok(result.summary.freeEndValue < 1);
});

test("Günstigerprüfungsschätzwert bleibt außerhalb des Vertragsguthabens", () => {
  const base = {
    today: "2026-01-01",
    profile: { birthDate: "1988-01-01", retirementAge: 41, retirementDate: "2029-01-01" },
    endAge: 42, monthlyContribution: 150, annualGrossReturn: 0.03, annualCost: 0.0025,
    directEligibility: true, availableAllowance: 1000, personalRetirementTax: 0.25, children: []
  };
  const off = E.calculateScenario({ ...base, useTaxAdvantageEstimate: false });
  const on = E.calculateScenario({ ...base, useTaxAdvantageEstimate: true, currentMarginalRate: 0.4 });
  assert.equal(on.summary.fundedRetirementValue, off.summary.fundedRetirementValue);
  assert.ok(on.summary.taxAdvantageEstimate > 0);
});

test("Sparraten oberhalb des Produktlimits werden nur im freien Depot investiert", () => {
  const result = E.calculateScenario({
    today: "2026-01-01",
    profile: { birthDate: "1988-01-01", retirementAge: 39, retirementDate: "2027-01-01" },
    endAge: 40,
    monthlyContribution: 1000,
    annualGrossReturn: 0,
    annualCost: 0,
    directEligibility: false,
    children: []
  });
  assert.equal(result.valid, true);
  assert.equal(result.summary.fundedOwnContributions, 6840);
  assert.equal(result.summary.freeOwnContributions, 12000);
  assert.equal(result.summary.excludedSurplus, 5160);
  assert.equal(result.summary.fundedRetirementValue, 6840);
  assert.equal(result.summary.freeRetirementValue, 12000);
});

test("Sparraten über dem Eingabelimit werden mit verständlichem Fehler abgelehnt", () => {
  const result = E.calculateScenario({ monthlyContribution: E.MAX_MONTHLY_CONTRIBUTION + 1 });
  assert.equal(result.valid, false);
  assert.match(result.error, /monatliche Sparrate/u);
});

test("Einsteigerbonus wird pro Simulation höchstens einmal und bei vorherigem Bezug gar nicht gezahlt", () => {
  const base = {
    today: "2027-01-01",
    profile: { birthDate: "2003-12-31", retirementAge: 24, retirementDate: "2027-12-31" },
    endAge: 25,
    monthlyContribution: 120,
    annualGrossReturn: 0,
    annualCost: 0,
    directEligibility: true,
    entrantBonusAvailable: true,
    children: []
  };
  const fresh = E.calculateScenario(base);
  const used = E.calculateScenario({ ...base, entrantBonusUsed: true });
  assert.equal(fresh.valid, true);
  assert.equal(used.valid, true);
  assert.equal(fresh.annualSavings.reduce((sum, row) => sum + row.youngSaverBonus, 0), 200);
  assert.equal(used.annualSavings.reduce((sum, row) => sum + row.youngSaverBonus, 0), 0);
});

test("Vorabpauschale wird am Ende eines angebrochenen Simulationsjahres nicht als volles Jahr angesetzt", () => {
  const result = E.calculateScenario({
    today: "2026-01-01",
    profile: { birthDate: "1968-08-15", retirementAge: 60, retirementDate: "2028-08-15" },
    endAge: 61,
    monthlyContribution: 100,
    annualGrossReturn: 0.1,
    annualCost: 0,
    basisRates: { 2026: 0.032 },
    futureBasisRate: 0.032,
    directEligibility: false,
    children: []
  });
  assert.equal(result.valid, true);
  const finalYear = result.annualDrawdown.find((row) => row.year === 2029);
  assert.ok(finalYear);
  assert.equal(finalYear.vpaGross, 0);
});
