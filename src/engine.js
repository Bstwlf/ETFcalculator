(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ETFSimulatorEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const LAW = Object.freeze({
    basicRateFirstBand: 0.5,
    basicBand1Limit: 360,
    basicRateSecondBand: 0.25,
    basicContributionLimit: 1800,
    minimumOwnContribution: 120,
    childRate: 1,
    childCap: 300,
    maxAnnualProductContribution: 6840,
    youngSaverAge: 25,
    youngSaverBonus: 200,
    maxBasicAllowance: 540,
    defaultEquityFundExemption: 0.3,
    capitalIncomeTax: 0.25,
    solidaritySurcharge: 0.055,
    defaultBasisRate: 0.032
  });
  const MAX_MONTHLY_CONTRIBUTION = 10000;

  const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, Number(value) || 0));

  function monthsBetween(start, end) {
    if (!start || !end) return 0;
    const a = new Date(`${start}T00:00:00Z`);
    const b = new Date(`${end}T00:00:00Z`);
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b <= a) return 0;
    let months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
    if (b.getUTCDate() < a.getUTCDate()) months -= 1;
    return Math.max(0, months);
  }

  function dateAtAge(birthDate, age) {
    if (!birthDate || !Number.isFinite(Number(age))) return "";
    const d = new Date(`${birthDate}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return "";
    const year = d.getUTCFullYear() + Number(age);
    const month = d.getUTCMonth();
    const day = Math.min(d.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  function ageOnDate(birthDate, onDate) {
    if (!birthDate || !onDate) return null;
    const born = new Date(`${birthDate}T00:00:00Z`);
    const at = new Date(`${onDate}T00:00:00Z`);
    if (Number.isNaN(born.getTime()) || Number.isNaN(at.getTime()) || at < born) return null;
    let age = at.getUTCFullYear() - born.getUTCFullYear();
    if (at.getUTCMonth() < born.getUTCMonth() || (at.getUTCMonth() === born.getUTCMonth() && at.getUTCDate() < born.getUTCDate())) age -= 1;
    return age;
  }

  function firstFullMonthStart(dateString) {
    const date = new Date(`${dateString}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return dateString;
    if (date.getUTCDate() > 1) {
      date.setUTCDate(1);
      date.setUTCMonth(date.getUTCMonth() + 1);
    }
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
  }

  function childEligibleInYear(child, year) {
    if (!child || child.included === false || child.assigned === false || !child.id) return false;
    const birthYear = Number(String(child.birthDate || "").slice(0, 4));
    if (!Number.isFinite(birthYear) || birthYear > year) return false;
    const endYear = Number(child.kindergeldEndYear);
    return Number.isFinite(endYear) && year <= endYear;
  }

  function calculateGrant({ ownContribution, children = [], directEligibility = true, annualAge, entrantBonusAvailable = false }) {
    const own = Math.max(0, Number(ownContribution) || 0);
    const qualifiedChildren = [];
    const seen = new Set();
    for (const child of children) {
      // The yearly entitlement is checked by the caller; callers may pass a prefiltered list.
      if (!child || child.included === false || child.assigned === false || !child.id || child.eligible === false) continue;
      if (seen.has(child.id)) continue;
      seen.add(child.id);
      qualifiedChildren.push(child);
    }

    const hasMinimum = own >= LAW.minimumOwnContribution;
    let basic = 0;
    let childGrant = 0;
    let youngBonus = 0;
    if (hasMinimum && directEligibility) {
      basic = LAW.basicRateFirstBand * Math.min(own, LAW.basicBand1Limit) +
        LAW.basicRateSecondBand * Math.min(Math.max(0, own - LAW.basicBand1Limit), LAW.basicContributionLimit - LAW.basicBand1Limit);
      basic = Math.min(LAW.maxBasicAllowance, basic);
      childGrant = qualifiedChildren.reduce((sum) => sum + Math.min(LAW.childCap, LAW.childRate * Math.min(own, LAW.basicContributionLimit)), 0);
      if (entrantBonusAvailable && Number(annualAge) < LAW.youngSaverAge) youngBonus = LAW.youngSaverBonus;
    }
    return {
      ownContribution: roundMoney(own),
      minimumMet: hasMinimum,
      basic: roundMoney(basic),
      child: roundMoney(childGrant),
      youngBonus: roundMoney(youngBonus),
      total: roundMoney(basic + childGrant + youngBonus),
      qualifiedChildIds: qualifiedChildren.map((child) => child.id)
    };
  }

  function vpaForLot({ referencePrice, closingPrice, basisRate, heldMonths = 12 }) {
    const ref = Math.max(0, Number(referencePrice) || 0);
    const close = Math.max(0, Number(closingPrice) || 0);
    const basis = Math.max(0, Number(basisRate) || 0);
    const months = clamp(heldMonths, 0, 12);
    const baseReturn = ref * 0.7 * basis;
    const profitCap = Math.max(0, close - ref);
    return roundMoney(Math.min(baseReturn, profitCap) * (months / 12));
  }

  function cloneLots(lots) {
    return lots.map((lot) => ({ ...lot }));
  }

  function lotsValue(lots, price) {
    return lots.reduce((sum, lot) => sum + Math.max(0, lot.shares) * price, 0);
  }

  function sellFifo(lots, shareCount, price, taxableShare = 0.7) {
    let remaining = Math.max(0, Number(shareCount) || 0);
    let proceeds = 0;
    let cost = 0;
    let priorVpa = 0;
    let soldShares = 0;
    for (const lot of lots) {
      if (remaining <= 1e-10) break;
      const sold = Math.min(lot.shares, remaining);
      if (sold <= 0) continue;
      proceeds += sold * price;
      cost += sold * lot.unitCost;
      priorVpa += sold * lot.vpPerShare;
      soldShares += sold;
      lot.shares -= sold;
      remaining -= sold;
    }
    for (let i = lots.length - 1; i >= 0; i--) {
      if (lots[i].shares <= 1e-10) lots.splice(i, 1);
    }
    const adjustedGain = proceeds - cost - priorVpa;
    return {
      shares: soldShares,
      proceeds: roundMoney(proceeds),
      cost: roundMoney(cost),
      priorVpa: roundMoney(priorVpa),
      adjustedGain: roundMoney(adjustedGain),
      taxableGain: roundMoney(adjustedGain * taxableShare),
      remainingUnfilledShares: remaining
    };
  }

  function harvestGains(lots, price, remainingAllowance, taxableShare = 0.7) {
    let remainingTaxAllowance = Math.max(0, Number(remainingAllowance) || 0);
    let realizedTaxable = 0;
    let realizedGross = 0;
    let harvestedShares = 0;
    let nextId = lots.reduce((m, lot) => Math.max(m, Number(lot.id) || 0), 0) + 1;
    const originalLots = lots.slice();
    for (const lot of originalLots) {
      if (remainingTaxAllowance <= 1e-7 || lot.shares <= 1e-10) break;
      const adjustedGainPerShare = price - lot.unitCost - lot.vpPerShare;
      if (adjustedGainPerShare <= 1e-10) continue;
      const taxablePerShare = adjustedGainPerShare * taxableShare;
      const sharesToSell = Math.min(lot.shares, remainingTaxAllowance / taxablePerShare);
      const gain = sharesToSell * adjustedGainPerShare;
      const taxBase = gain * taxableShare;
      lot.shares -= sharesToSell;
      harvestedShares += sharesToSell;
      realizedGross += gain;
      realizedTaxable += taxBase;
      remainingTaxAllowance -= taxBase;
      lots.push({ id: nextId++, shares: sharesToSell, unitCost: price, vpPerShare: 0, yearRefPrice: price, heldMonths: 12, acquiredMonth: 11 });
    }
    for (let i = lots.length - 1; i >= 0; i--) {
      if (lots[i].shares <= 1e-10) lots.splice(i, 1);
    }
    return {
      realizedGross: roundMoney(realizedGross),
      realizedTaxable: roundMoney(realizedTaxable),
      harvestedShares: roundMoney(harvestedShares),
      remainingAllowance: Math.max(0, roundMoney(remainingTaxAllowance))
    };
  }

  function taxDue(taxableIncome, allowance, rate) {
    return roundMoney(Math.max(0, (Number(taxableIncome) - Math.max(0, Number(allowance) || 0)) * Math.max(0, Number(rate) || 0)));
  }

  function payTaxFromLots(lots, price, taxableBaseBeforePayment, allowance, taxRate, taxableShare = 0.7) {
    const availableValue = lotsValue(lots, price);
    if (availableValue <= 0) return { taxPaid: 0, taxableGainFromPaymentSale: 0, sale: null };
    let cashNeeded = Math.min(availableValue, taxDue(taxableBaseBeforePayment, allowance, taxRate));
    for (let i = 0; i < 30; i++) {
      const trial = cloneLots(lots);
      const trialSale = sellFifo(trial, cashNeeded / price, price, taxableShare);
      const next = Math.min(availableValue, taxDue(taxableBaseBeforePayment + trialSale.taxableGain, allowance, taxRate));
      if (Math.abs(next - cashNeeded) < 0.005) { cashNeeded = next; break; }
      cashNeeded = next;
    }
    const sale = sellFifo(lots, cashNeeded / price, price, taxableShare);
    const actualTax = Math.min(sale.proceeds, taxDue(taxableBaseBeforePayment + sale.taxableGain, allowance, taxRate));
    return { taxPaid: roundMoney(actualTax), taxableGainFromPaymentSale: sale.taxableGain, sale };
  }

  function normalizeScenario(input) {
    const now = input.today || new Date().toISOString().slice(0, 10);
    const profile = input.profile || {};
    const birthDate = profile.birthDate || "1988-01-01";
    const retirementAge = clamp(profile.retirementAge ?? 67, 55, 75);
    const retirementDate = profile.retirementDate || dateAtAge(birthDate, retirementAge);
    const endAge = Math.max(retirementAge + 1, clamp(input.endAge ?? 90, 60, 110));
    const endDate = dateAtAge(birthDate, endAge);
    const monthlyContribution = clamp(input.monthlyContribution ?? 150, 0, MAX_MONTHLY_CONTRIBUTION);
    const annualGrossReturn = clamp(input.annualGrossReturn ?? 0.05, -0.5, 1);
    const annualCost = clamp(input.annualCost ?? 0.0025, 0, 0.5);
    const personalRetirementTax = clamp(input.personalRetirementTax ?? 0.25, 0, 1);
    const availableAllowance = clamp(input.availableAllowance ?? 1000, 0, 100000);
    const equityExemption = clamp(input.equityExemption ?? LAW.defaultEquityFundExemption, 0, 1);
    const fundTaxRate = clamp(input.fundTaxRate ?? LAW.capitalIncomeTax * (1 + LAW.solidaritySurcharge), 0, 1);
    const fundType = input.fundType || "equity";
    const children = Array.isArray(input.children) ? input.children.map((c, i) => ({
      id: c.id || `child-${i + 1}`,
      name: c.name || `Kind ${i + 1}`,
      birthDate: c.birthDate || "",
      kindergeldEndYear: Number(c.kindergeldEndYear),
      included: c.included !== false,
      assigned: c.assigned !== false,
      eligible: c.eligible !== false
    })) : [];
    const basisRates = {};
    for (const [year, rate] of Object.entries(input.basisRates || {})) {
      if (Number.isFinite(Number(rate))) basisRates[year] = clamp(rate, 0, 1);
    }
    return {
      today: now,
      profile: { ...profile, name: profile.name || "Mein Vorsorgeprofil", birthDate, retirementAge, retirementDate },
      endAge,
      endDate,
      monthlyContribution,
      annualGrossReturn,
      annualCost,
      personalRetirementTax,
      availableAllowance,
      equityExemption: fundType === "equity" ? equityExemption : 0,
      fundTaxRate,
      basisRates,
      futureBasisRate: clamp(input.futureBasisRate ?? input.basisRateDefault ?? LAW.defaultBasisRate, 0, 1),
      directEligibility: input.directEligibility !== false,
      entrantBonusAvailable: Boolean(input.entrantBonusAvailable),
      entrantBonusUsed: Boolean(input.entrantBonusUsed),
      useTaxAdvantageEstimate: Boolean(input.useTaxAdvantageEstimate),
      currentMarginalRate: clamp(input.currentMarginalRate ?? 0.3, 0, 1),
      children
    };
  }

  function yearBasisRate(scenario, year) {
    if (Object.prototype.hasOwnProperty.call(scenario.basisRates, year)) {
      return scenario.basisRates[year];
    }
    return scenario.futureBasisRate;
  }

  function calculateScenario(input) {
    const rawContribution = Number((input || {}).monthlyContribution ?? 150);
    if (!Number.isFinite(rawContribution) || rawContribution < 0 || rawContribution > MAX_MONTHLY_CONTRIBUTION) {
      return { valid: false, error: `Die monatliche Sparrate muss zwischen 0 € und ${MAX_MONTHLY_CONTRIBUTION.toLocaleString("de-DE")} € liegen.` };
    }
    const s = normalizeScenario(input || {});
    const simulationStartDate = firstFullMonthStart(s.today);
    const totalMonths = monthsBetween(simulationStartDate, s.endDate);
    const savingsMonths = monthsBetween(simulationStartDate, s.profile.retirementDate);
    const drawMonths = Math.max(0, totalMonths - savingsMonths);
    if (totalMonths < 1 || savingsMonths < 1 || drawMonths < 1) {
      return { valid: false, error: "Der Rentenbeginn muss nach heute liegen und vor dem gewählten Endalter." };
    }

    const priceGrowth = Math.pow(Math.max(0.000001, (1 + s.annualGrossReturn) * (1 - s.annualCost)), 1 / 12);
    const monthReturn = priceGrowth - 1;
    const start = new Date(`${simulationStartDate}T00:00:00Z`);
    const startMonth = start.getUTCMonth();
    const savingStartYear = start.getUTCFullYear();
    const funded = { balance: 0, own: 0, grants: 0, tax: 0, unpromotedBalance: 0, unpromotedBasis: 0, rows: [] };
    const lots = [];
    let price = 1;
    let lotId = 1;
    let sharesBought = 0;
    let taxFreeGainHarvested = 0;
    let capitalIncomeYtd = 0;
    let vpaYtd = 0;
    let harvestedTaxableYtd = 0;
    let savingTaxYtd = 0;
    let freeTaxSavingTotal = 0;
    let freeTaxDrawdownTotal = 0;
    let fundedTaxDrawdownTotal = 0;
    let grossWithdrawalYtd = 0;
    let realizedTaxableYtd = 0;
    let yearOwn = 0;
    let yearFreeOwn = 0;
    let yearExcludedSurplus = 0;
    let yearEligibleOwn = 0;
    let yearGrant = 0;
    let yearVpaGross = 0;
    let yearHarvestGross = 0;
    let yearPaymentSaleTaxable = 0;
    let yearWithdrawals = [];
    let yearRows = [];
    let monthlyRows = [];
    let savingsGrossTaxAdvantage = 0;
    let freeOwnTotal = 0;
    let excludedSurplusTotal = 0;
    let entryBonusWasPaid = s.entrantBonusUsed;
    let retirementValues = null;
    let scheduledFunded = null;
    let scheduledFree = null;
    const capitalTaxableShare = 1 - s.equityExemption;
    const allYears = new Set();

    function beginCalendarYear(monthIndex) {
      if (monthIndex === 0 || (startMonth + monthIndex) % 12 === 0) {
        for (const lot of lots) {
          lot.yearRefPrice = price;
          lot.heldMonths = 12;
        }
      }
      const y = savingStartYear + Math.floor((startMonth + monthIndex) / 12);
      allYears.add(y);
      capitalIncomeYtd = 0;
      vpaYtd = 0;
      harvestedTaxableYtd = 0;
      savingTaxYtd = 0;
      grossWithdrawalYtd = 0;
      realizedTaxableYtd = 0;
      yearOwn = 0;
      yearFreeOwn = 0;
      yearExcludedSurplus = 0;
      yearEligibleOwn = 0;
      yearGrant = 0;
      yearVpaGross = 0;
      yearHarvestGross = 0;
      yearPaymentSaleTaxable = 0;
      yearWithdrawals = [];
      return y;
    }

    let currentYear = savingStartYear;
    for (let m = 0; m < totalMonths; m++) {
      const absoluteMonth = startMonth + m;
      const calendarYear = savingStartYear + Math.floor(absoluteMonth / 12);
      const monthInYear = absoluteMonth % 12;
      const monthNumber = m + 1;
      const saving = m < savingsMonths;
      if (m === 0 || calendarYear !== currentYear) {
        currentYear = calendarYear;
        beginCalendarYear(m);
      }

      const priceAtMonthOpen = price;
      if (saving) {
        const freeContribution = s.monthlyContribution;
        const fundedContribution = Math.min(freeContribution, LAW.maxAnnualProductContribution / 12);
        const excludedSurplus = freeContribution - fundedContribution;
        if (freeContribution > 0) {
          const shares = freeContribution / priceAtMonthOpen;
          lots.push({ id: lotId++, shares, unitCost: priceAtMonthOpen, vpPerShare: 0, yearRefPrice: priceAtMonthOpen, heldMonths: 12 - monthInYear, acquiredMonth: monthInYear });
          sharesBought += shares;
          freeOwnTotal += freeContribution;
          yearFreeOwn += freeContribution;
          yearOwn += fundedContribution;
          yearExcludedSurplus += excludedSurplus;
          excludedSurplusTotal += excludedSurplus;
          funded.balance += fundedContribution;
          funded.own += fundedContribution;
          const eligiblePart = s.directEligibility ? Math.min(fundedContribution, Math.max(0, LAW.basicContributionLimit - yearEligibleOwn)) : 0;
          const unpromotedPart = fundedContribution - eligiblePart;
          yearEligibleOwn += eligiblePart;
          funded.unpromotedBalance += unpromotedPart;
          funded.unpromotedBasis += unpromotedPart;
          monthlyRows.push({
            month: monthNumber,
            year: calendarYear,
            phase: "Ansparung",
            ownContribution: roundMoney(fundedContribution),
            freeContribution: roundMoney(freeContribution),
            excludedSurplus: roundMoney(excludedSurplus),
            freeValue: null,
            fundedValue: null
          });
        }
      }

      price *= priceGrowth;
      funded.balance *= priceGrowth;
      funded.unpromotedBalance *= priceGrowth;
      if (saving) {
        const row = monthlyRows[monthlyRows.length - 1] || { month: monthNumber, year: calendarYear, phase: "Ansparung", ownContribution: 0 };
        row.freeValue = roundMoney(lotsValue(lots, price));
        row.fundedValue = roundMoney(funded.balance);
        row.price = price;
      }

      if (!saving && scheduledFunded !== null) {
        const grossFunded = Math.min(funded.balance, scheduledFunded);
        const fundedOpeningValue = funded.balance;
        const withdrawalDate = new Date(Date.UTC(calendarYear, monthInYear + 1, 0));
        const withdrawalDateString = `${withdrawalDate.getUTCFullYear()}-${String(withdrawalDate.getUTCMonth() + 1).padStart(2, "0")}-${String(withdrawalDate.getUTCDate()).padStart(2, "0")}`;
        const withdrawalAge = ageOnDate(s.profile.birthDate, withdrawalDateString) ?? 0;
        const contractMonths = monthsBetween(simulationStartDate, withdrawalDateString);
        const fundedTaxBase = fundedWithdrawalTaxBase({
          grossWithdrawal: grossFunded,
          totalValue: fundedOpeningValue,
          unpromotedValue: funded.unpromotedBalance,
          unpromotedBasis: funded.unpromotedBasis,
          age: withdrawalAge,
          contractMonths
        });
        funded.unpromotedBalance = Math.max(0, funded.unpromotedBalance - fundedTaxBase.unpromotedGross);
        funded.unpromotedBasis = Math.max(0, funded.unpromotedBasis - fundedTaxBase.unpromotedBasisWithdrawn);
        funded.balance -= grossFunded;
        const fundedTax = Math.min(grossFunded, fundedTaxBase.taxableBase * s.personalRetirementTax);
        const fundedNet = grossFunded - fundedTax;
        fundedTaxDrawdownTotal += fundedTax;
        const requestedFree = Math.min(lotsValue(lots, price), scheduledFree || 0);
        const sale = sellFifo(lots, requestedFree / price, price, capitalTaxableShare);
        const grossFree = sale.proceeds;
        const freeTaxableGain = sale.taxableGain;
        capitalIncomeYtd += freeTaxableGain;
        realizedTaxableYtd += freeTaxableGain;
        grossWithdrawalYtd += grossFree;
        const event = { month: monthNumber, year: calendarYear, gross: grossFree, net: grossFree, taxableGain: freeTaxableGain };
        yearWithdrawals.push(event);
        monthlyRows.push({ month: monthNumber, year: calendarYear, phase: "Auszahlung", fundedGross: roundMoney(grossFunded), freeGross: grossFree, fundedNet: roundMoney(fundedNet), freeNet: null, fundedValue: roundMoney(funded.balance), freeValue: roundMoney(lotsValue(lots, price)), price });
        if (grossFunded <= 0 && grossFree <= 0) break;
      }

      const atCalendarYearEnd = monthInYear === 11 || m === totalMonths - 1;
      if (atCalendarYearEnd) {
        if (monthInYear === 11) {
          const heldMonthsForLot = (lot) => clamp(lot.heldMonths, 0, 12);
          for (const lot of lots) {
            const vpa = vpaForLot({ referencePrice: lot.yearRefPrice, closingPrice: price, basisRate: yearBasisRate(s, calendarYear), heldMonths: heldMonthsForLot(lot) });
            lot.vpPerShare += vpa;
            const lotVpa = vpa * lot.shares;
            yearVpaGross += lotVpa;
            vpaYtd += lotVpa * capitalTaxableShare;
          }
        }
        capitalIncomeYtd += vpaYtd;

        let grant = { basic: 0, child: 0, youngBonus: 0, total: 0, qualifiedChildIds: [] };
        if (yearOwn > 0 && calendarYear >= 2027) {
          const yearChildren = s.children.filter((child) => childEligibleInYear(child, calendarYear));
          const annualAge = ageOnDate(s.profile.birthDate, `${calendarYear}-01-01`) ?? 0;
          grant = calculateGrant({
            ownContribution: yearOwn,
            children: yearChildren,
            directEligibility: s.directEligibility,
            annualAge,
            entrantBonusAvailable: s.entrantBonusAvailable && !entryBonusWasPaid
          });
          yearGrant = grant.total;
          if (grant.youngBonus > 0) entryBonusWasPaid = true;
          funded.grants += grant.total;
          funded.balance += grant.total;
        }

        const unusedAllowance = Math.max(0, s.availableAllowance - Math.max(0, capitalIncomeYtd));
        const harvest = monthInYear === 11
          ? harvestGains(lots, price, unusedAllowance, capitalTaxableShare)
          : { realizedGross: 0, realizedTaxable: 0, harvestedShares: 0, remainingAllowance: unusedAllowance };
        yearHarvestGross += harvest.realizedGross;
        harvestedTaxableYtd += harvest.realizedTaxable;
        capitalIncomeYtd += harvest.realizedTaxable;
        taxFreeGainHarvested += harvest.realizedGross;

        const grossInYear = yearWithdrawals.reduce((sum, e) => sum + e.gross, 0);
        if (grossInYear > 0) {
          const taxOnYear = taxDue(capitalIncomeYtd, s.availableAllowance, s.fundTaxRate);
          const allocatedTax = Math.min(taxOnYear, grossInYear);
          freeTaxDrawdownTotal += allocatedTax;
          for (const event of yearWithdrawals) event.net = event.gross - allocatedTax * event.gross / grossInYear;
          for (const event of yearWithdrawals) {
            const row = monthlyRows.findLast ? monthlyRows.findLast((r) => r.year === event.year && r.month === event.month && r.phase === "Auszahlung") : [...monthlyRows].reverse().find((r) => r.year === event.year && r.month === event.month && r.phase === "Auszahlung");
            if (row) row.freeNet = roundMoney(event.net);
          }
          const yearGross = yearWithdrawals.reduce((sum, e) => sum + e.gross, 0);
          const yearNet = yearWithdrawals.reduce((sum, e) => sum + e.net, 0);
          yearRows.push({
            year: calendarYear,
            phase: "Auszahlung",
            vpaGross: roundMoney(yearVpaGross),
            vpaTaxable: roundMoney(vpaYtd),
            realizedTaxable: roundMoney(realizedTaxableYtd + harvestedTaxableYtd),
            capitalTaxBase: roundMoney(capitalIncomeYtd),
            allowanceUsed: Math.min(s.availableAllowance, Math.max(0, roundMoney(capitalIncomeYtd))),
            estimatedTax: roundMoney(allocatedTax),
            grossWithdrawal: roundMoney(yearGross),
            netWithdrawal: roundMoney(yearNet),
            fundedPortfolio: roundMoney(funded.balance),
            freePortfolio: roundMoney(lotsValue(lots, price))
          });
        } else {
          const settled = payTaxFromLots(lots, price, capitalIncomeYtd, s.availableAllowance, s.fundTaxRate, capitalTaxableShare);
          savingTaxYtd = settled.taxPaid;
          freeTaxSavingTotal += savingTaxYtd;
          capitalIncomeYtd += settled.taxableGainFromPaymentSale;
        }

        if (yearOwn > 0 || saving) {
          funded.rows.push({
            year: calendarYear,
            ownContribution: roundMoney(yearOwn),
            freeOwnContribution: roundMoney(yearFreeOwn),
            excludedSurplus: roundMoney(yearExcludedSurplus),
            basicAllowance: grant.basic,
            childAllowance: grant.child,
            youngSaverBonus: grant.youngBonus,
            totalAllowances: grant.total,
            eligibleOwnContribution: roundMoney(yearEligibleOwn),
            unpromotedOwnContribution: roundMoney(Math.max(0, yearOwn - yearEligibleOwn)),
            vpaGross: roundMoney(yearVpaGross),
            vpaTaxable: roundMoney(vpaYtd),
            harvestedGross: roundMoney(harvest.realizedGross),
            harvestedTaxable: harvest.realizedTaxable,
            capitalTaxBase: roundMoney(capitalIncomeYtd),
            allowanceUsed: Math.min(s.availableAllowance, Math.max(0, roundMoney(capitalIncomeYtd))),
            estimatedTax: savingTaxYtd,
            freePortfolio: roundMoney(lotsValue(lots, price)),
            fundedPortfolio: roundMoney(funded.balance),
            childIds: grant.qualifiedChildIds
          });
          const contributionEligibleForTax = Math.min(yearOwn, LAW.basicContributionLimit);
          if (s.useTaxAdvantageEstimate) {
            const estimatedDeduction = contributionEligibleForTax + grant.total;
            const relief = Math.max(0, estimatedDeduction * s.currentMarginalRate - grant.total);
            savingsGrossTaxAdvantage += relief;
          }
        }
      }

      if (m === savingsMonths - 1) {
        // The selected retirement date is valued at the end of the last saving month.
        retirementValues = { funded: funded.balance, free: lotsValue(lots, price), price };
        scheduledFunded = annuityPayment(funded.balance, monthReturn, drawMonths);
        scheduledFree = annuityPayment(lotsValue(lots, price), monthReturn, drawMonths);
      }
    }

    const freeEndValue = roundMoney(lotsValue(lots, price));
    const fundedEndValue = roundMoney(funded.balance);
    const drawRows = yearRows;
    const totalGrossWithdrawal = drawRows.reduce((sum, row) => sum + row.grossWithdrawal, 0);
    const totalNetWithdrawal = drawRows.reduce((sum, row) => sum + row.netWithdrawal, 0);
    const fundedWithdrawalRows = monthlyRows.filter((row) => row.phase === "Auszahlung");
    const fundedGrossTotal = fundedWithdrawalRows.reduce((sum, row) => sum + row.fundedGross, 0);
    const fundedNetTotal = fundedWithdrawalRows.reduce((sum, row) => sum + row.fundedNet, 0);
    const totalOwn = roundMoney(funded.own);
    const totalGrant = roundMoney(funded.grants);
    const totalSavingsTax = roundMoney(freeTaxSavingTotal);
    const averageNetFree = drawMonths > 0 ? roundMoney(totalNetWithdrawal / drawMonths) : 0;
    const averageGrossFree = drawMonths > 0 ? roundMoney(totalGrossWithdrawal / drawMonths) : 0;
    const averageNetFunded = drawMonths > 0 ? roundMoney(fundedNetTotal / drawMonths) : 0;
    const averageGrossFunded = drawMonths > 0 ? roundMoney(fundedGrossTotal / drawMonths) : 0;

    return {
      valid: true,
      assumptions: {
        today: s.today,
        simulationStartDate,
        retirementDate: s.profile.retirementDate,
        endDate: s.endDate,
        savingMonths: savingsMonths,
        drawMonths,
        monthlyContribution: s.monthlyContribution,
        annualGrossReturn: s.annualGrossReturn,
        annualCost: s.annualCost,
        personalRetirementTax: s.personalRetirementTax,
        capitalTaxRate: s.fundTaxRate,
        availableAllowance: s.availableAllowance,
        equityExemption: s.equityExemption,
        basisRates: { ...s.basisRates },
        futureBasisRate: s.futureBasisRate,
        directEligibility: s.directEligibility
      },
      summary: {
        ownContributions: totalOwn,
        fundedOwnContributions: totalOwn,
        freeOwnContributions: roundMoney(freeOwnTotal),
        excludedSurplus: roundMoney(excludedSurplusTotal),
        totalAllowances: totalGrant,
        fundedRetirementValue: roundMoney(retirementValues?.funded || 0),
        freeRetirementValue: roundMoney(retirementValues?.free || 0),
        fundedEndValue,
        freeEndValue,
        fundedTax: roundMoney(fundedTaxDrawdownTotal),
        freeTaxSaving: totalSavingsTax,
        freeTaxDrawdown: roundMoney(freeTaxDrawdownTotal),
        fundedGrossMonthly: averageGrossFunded,
        fundedNetMonthly: averageNetFunded,
        freeGrossMonthly: averageGrossFree,
        freeNetMonthly: averageNetFree,
        freeTaxPaidDuringSaving: totalSavingsTax,
        freeTaxPaidDuringDrawdown: roundMoney(freeTaxDrawdownTotal),
        taxAdvantageEstimate: roundMoney(savingsGrossTaxAdvantage),
        totalFreeGrossWithdrawal: roundMoney(totalGrossWithdrawal),
        totalFreeNetWithdrawal: roundMoney(totalNetWithdrawal),
        totalFundedGrossWithdrawal: roundMoney(fundedGrossTotal),
        totalFundedNetWithdrawal: roundMoney(fundedNetTotal),
        harvestedGross: roundMoney(taxFreeGainHarvested),
        fundedRemaining: fundedEndValue,
        freeRemaining: freeEndValue
      },
      annualSavings: funded.rows,
      annualDrawdown: drawRows,
      monthly: monthlyRows,
      debug: {
        finalPrice: price,
        finalLots: cloneLots(lots),
        remainingShares: roundMoney(lots.reduce((sum, lot) => sum + lot.shares, 0)),
        totalSharesBought: roundMoney(sharesBought),
        totalHarvestedGross: roundMoney(taxFreeGainHarvested),
        fundedUnpromotedBalance: roundMoney(funded.unpromotedBalance),
        fundedUnpromotedBasis: roundMoney(funded.unpromotedBasis),
        entryBonusPaid: entryBonusWasPaid,
        yearCount: allYears.size
      }
    };
  }

  function annuityPayment(presentValue, monthlyRate, months) {
    const pv = Math.max(0, Number(presentValue) || 0);
    const n = Math.max(1, Math.floor(Number(months) || 1));
    const r = Number(monthlyRate) || 0;
    if (Math.abs(r) < 1e-10) return roundMoney(pv / n);
    const denominator = 1 - Math.pow(1 + r, -n);
    return denominator <= 0 ? roundMoney(pv / n) : roundMoney(pv * r / denominator);
  }

  function fundedWithdrawalTaxBase({ grossWithdrawal, totalValue, unpromotedValue, unpromotedBasis, age, contractMonths }) {
    const gross = Math.max(0, Number(grossWithdrawal) || 0);
    const total = Math.max(0, Number(totalValue) || 0);
    const unpromoted = Math.min(total, Math.max(0, Number(unpromotedValue) || 0));
    const basis = Math.max(0, Number(unpromotedBasis) || 0);
    if (gross <= 0 || total <= 0 || unpromoted <= 0) return { taxableBase: roundMoney(gross), unpromotedGross: 0, unpromotedBasisWithdrawn: 0, taxableUnpromotedGain: 0 };
    const unpromotedGross = Math.min(gross, gross * unpromoted / total);
    const basisWithdrawn = unpromotedGross / unpromoted * basis;
    const gain = Math.max(0, unpromotedGross - basisWithdrawn);
    const halfGainTreatment = Number(age) >= 62 && Number(contractMonths) >= 144;
    const taxableUnpromotedGain = gain * (halfGainTreatment ? 0.5 : 1);
    return {
      taxableBase: roundMoney(gross - unpromotedGross + taxableUnpromotedGain),
      unpromotedGross: roundMoney(unpromotedGross),
      unpromotedBasisWithdrawn: roundMoney(basisWithdrawn),
      taxableUnpromotedGain: roundMoney(taxableUnpromotedGain)
    };
  }

  return {
    LAW,
    MAX_MONTHLY_CONTRIBUTION,
    roundMoney,
    monthsBetween,
    dateAtAge,
    ageOnDate,
    childEligibleInYear,
    calculateGrant,
    vpaForLot,
    lotsValue,
    sellFifo,
    harvestGains,
    taxDue,
    payTaxFromLots,
    annuityPayment,
    fundedWithdrawalTaxBase,
    normalizeScenario,
    yearBasisRate,
    calculateScenario
  };
});
