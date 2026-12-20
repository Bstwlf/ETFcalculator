(function () {
  "use strict";
  const Engine = window.ETFSimulatorEngine;
  const Storage = window.ETFSimulatorStorage;
  const $ = (id) => document.getElementById(id);
  const money = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 });
  const today = localToday();
  let state = null;
  let activeSavedId = "";
  let scheduled = false;

  function localToday() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function makeDefaultScenario() {
    const birthDate = "1988-09-01";
    return {
      today,
      profile: {
        name: "Mein Vorsorgeprofil",
        birthDate,
        retirementAge: 67,
        retirementDate: Engine.dateAtAge(birthDate, 67)
      },
      endAge: 90,
      monthlyContribution: 150,
      annualGrossReturn: 0.05,
      annualCost: 0.0025,
      personalRetirementTax: 0.25,
      availableAllowance: 1000,
      equityExemption: 0.3,
      fundType: "equity",
      fundTaxRate: 0.25 * 1.055,
      basisRates: { 2026: 0.032 },
      futureBasisRate: 0.032,
      householdId: makeId(),
      directEligibility: true,
      entrantBonusAvailable: false,
      entrantBonusUsed: false,
      useTaxAdvantageEstimate: false,
      currentMarginalRate: 0.3,
      children: []
    };
  }

  function setValue(id, value) {
    const node = $(id);
    if (node) node.value = value == null ? "" : String(value);
  }

  function setForm(scenario) {
    state = JSON.parse(JSON.stringify(scenario));
    state.householdId = state.householdId || makeId();
    state.futureBasisRate = state.futureBasisRate ?? state.basisRateDefault ?? 0.032;
    const p = state.profile || {};
    setValue("profile-name", p.name || "Mein Vorsorgeprofil");
    setValue("birth-date", p.birthDate || "");
    setValue("retirement-age", p.retirementAge || 67);
    setValue("retirement-date", p.retirementDate || Engine.dateAtAge(p.birthDate || "1988-09-01", p.retirementAge || 67));
    setValue("end-age", state.endAge || 90);
    setPair("monthly-contribution", state.monthlyContribution ?? 150);
    setPair("return", (state.annualGrossReturn ?? 0.05) * 100);
    setPair("cost", (state.annualCost ?? 0.0025) * 100);
    setPair("retirement-tax", (state.personalRetirementTax ?? 0.25) * 100);
    setPair("allowance", state.availableAllowance ?? 1000);
    setValue("direct-eligibility", state.directEligibility === false ? "no" : "yes");
    setValue("fund-type", state.fundType || "equity");
    setValue("future-basis-rate", (state.futureBasisRate * 100).toFixed(2));
    setValue("entrant-bonus", state.entrantBonusAvailable ? "yes" : "no");
    setValue("entrant-bonus-used", state.entrantBonusUsed ? "yes" : "no");
    setValue("current-marginal-rate", ((state.currentMarginalRate ?? 0.3) * 100).toFixed(0));
    $("use-tax-advantage").checked = Boolean(state.useTaxAdvantageEstimate);
    renderBasisRateOverrides(state.basisRates || {});
    renderChildren(state.children || []);
    updateAgePreview();
  }

  function setPair(key, value) {
    const range = $(`${key}-range`);
    const number = $(`${key}-number`);
    if (range) range.value = String(value);
    if (number) number.value = String(value);
  }

  function childDataFromDom() {
    return [...document.querySelectorAll(".child-card")].map((card, index) => {
      const birthDate = card.querySelector(".child-birth").value;
      const endYear = Number(card.querySelector(".child-end-year").value);
      return {
        id: card.dataset.id,
        name: card.querySelector(".child-name").value.trim() || `Kind ${index + 1}`,
        birthDate,
        kindergeldEndYear: Number.isFinite(endYear) ? endYear : null,
        included: true,
        assigned: true,
        eligible: true
      };
    });
  }

  function readBasisRateOverrides() {
    const rates = { ...(state?.basisRates || {}) };
    document.querySelectorAll(".basis-rate-override").forEach((input) => {
      if (input.value.trim() === "") {
        delete rates[input.dataset.year];
        return;
      }
      const rate = Number(input.value);
      if (Number.isFinite(rate)) rates[input.dataset.year] = rate / 100;
    });
    return rates;
  }

  function renderBasisRateOverrides(rates) {
    const host = $("basis-rate-overrides");
    if (!host) return;
    host.replaceChildren();
    const startYear = Number(today.slice(0, 4));
    const endDate = Engine.dateAtAge($("birth-date").value || "1988-09-01", Number($("end-age").value) || 90);
    const endYear = Number(endDate.slice(0, 4));
    for (let year = startYear; year <= endYear; year++) {
      const row = document.createElement("label");
      row.className = "basis-rate-override-row";
      const yearLabel = document.createElement("span");
      yearLabel.textContent = String(year);
      const input = document.createElement("input");
      input.className = "basis-rate-override";
      input.type = "number";
      input.min = "0";
      input.max = "20";
      input.step = "0.01";
      input.dataset.year = String(year);
      input.value = Object.prototype.hasOwnProperty.call(rates, year) ? (Number(rates[year]) * 100).toFixed(2) : "";
      input.placeholder = "Zukunft";
      input.setAttribute("aria-label", `Basiszins für ${year} in Prozent`);
      const unit = document.createElement("span");
      unit.textContent = "%";
      row.append(yearLabel, input, unit);
      host.appendChild(row);
    }
  }

  function readForm() {
    const birthDate = $("birth-date").value;
    const retirementDate = $("retirement-date").value;
    const result = {
      today,
      profile: {
        name: $("profile-name").value.trim() || "Mein Vorsorgeprofil",
        birthDate,
        retirementAge: Number($("retirement-age").value) || 67,
        retirementDate
      },
      endAge: Number($("end-age").value) || 90,
      monthlyContribution: Number($("monthly-contribution-number").value) || 0,
      annualGrossReturn: (Number($("return-number").value) || 0) / 100,
      annualCost: (Number($("cost-number").value) || 0) / 100,
      personalRetirementTax: (Number($("retirement-tax-number").value) || 0) / 100,
      availableAllowance: Number($("allowance-number").value) || 0,
      equityExemption: 0.3,
      fundType: $("fund-type").value,
      fundTaxRate: 0.25 * 1.055,
      basisRates: readBasisRateOverrides(),
      futureBasisRate: (Number($("future-basis-rate").value) || 0) / 100,
      householdId: state?.householdId || makeId(),
      directEligibility: $("direct-eligibility").value === "yes",
      entrantBonusAvailable: $("entrant-bonus").value === "yes",
      entrantBonusUsed: $("entrant-bonus-used").value === "yes",
      useTaxAdvantageEstimate: $("use-tax-advantage").checked,
      currentMarginalRate: (Number($("current-marginal-rate").value) || 0) / 100,
      children: childDataFromDom()
    };
    return result;
  }

  function updateAgePreview() {
    const age = Engine.ageOnDate($("birth-date").value, today);
    $("current-age").textContent = age === null ? "–" : `${age} Jahre`;
    const endAge = Number($("end-age").value) || 90;
    const retirementAge = Number($("retirement-age").value) || 67;
    if (endAge <= retirementAge) {
      $("end-age").setCustomValidity("Das Endalter muss über dem Rentenalter liegen.");
    } else {
      $("end-age").setCustomValidity("");
    }
    document.querySelectorAll(".child-card").forEach((card) => {
      const childAge = Engine.ageOnDate(card.querySelector(".child-birth").value, today);
      card.querySelector(".child-age").textContent = childAge === null ? "–" : `${childAge} Jahre`;
      const endYear = Number(card.querySelector(".child-end-year").value);
      const birth = card.querySelector(".child-birth").value;
      const years = Number.isFinite(endYear) && birth ? Math.max(0, endYear - Number(birth.slice(0, 4)) + 1) : 0;
      card.querySelector(".child-eligibility").textContent = birth && years > 0
        ? `Voraussichtlich bis einschließlich ${endYear} berücksichtigt (Planungsannahme, etwa ${years} Beitragsjahre). Der tatsächliche Kindergeldanspruch ist jährlich zu prüfen.`
        : "Geburtsdatum und angenommenes Förderende eingeben.";
    });
  }

  function renderChildren(children) {
    const host = $("children-list");
    host.replaceChildren();
    if (!children.length) {
      const empty = document.createElement("div");
      empty.className = "children-empty";
      empty.textContent = "Noch keine Kinder zugeordnet. Fügen Sie nur förderberechtigte Kinder für diesen Vertrag hinzu.";
      host.appendChild(empty);
      return;
    }
    children.forEach((child, index) => {
      const node = $("child-template").content.firstElementChild.cloneNode(true);
      node.dataset.id = child.id || makeId();
      node.querySelector(".child-index").textContent = `0${index + 1}`;
      node.querySelector(".child-title").textContent = child.name || `Zugeordnetes Kind ${index + 1}`;
      node.querySelector(".child-name").value = child.name || "";
      node.querySelector(".child-birth").value = child.birthDate || "";
      node.querySelector(".child-end-year").value = child.kindergeldEndYear || (child.birthDate ? Number(child.birthDate.slice(0, 4)) + 18 : new Date().getFullYear() + 18);
      node.querySelector(".remove-child").addEventListener("click", () => {
        state = readForm();
        state.children = state.children.filter((item) => item.id !== node.dataset.id);
        renderChildren(state.children);
        scheduleRecalculate();
      });
      node.querySelectorAll("input").forEach((input) => input.addEventListener("input", () => {
        node.querySelector(".child-title").textContent = node.querySelector(".child-name").value.trim() || `Zugeordnetes Kind ${index + 1}`;
        updateAgePreview();
        scheduleRecalculate();
      }));
      host.appendChild(node);
    });
    updateAgePreview();
  }

  function makeId() {
    return window.crypto?.randomUUID ? window.crypto.randomUUID() : `child-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function scheduleRecalculate() {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(() => {
      scheduled = false;
      recalculate();
    });
  }

  function recalculate(markAsDraft = true) {
    const scenario = readForm();
    state = scenario;
    updateAgePreview();
    let result;
    try {
      result = Engine.calculateScenario(scenario);
    } catch (error) {
      console.error("Szenario konnte nicht berechnet werden.", error);
      clearResults();
      showError("Die Berechnung ist fehlgeschlagen. Bitte prüfen Sie die Eingaben oder laden Sie die Seite neu.");
      return;
    }
    const error = $("error-message");
    if (!result.valid) {
      clearResults();
      showError(result.error);
      return;
    }
    showError("");
    renderResults(result, scenario);
    if (markAsDraft && activeSavedId) {
      activeSavedId = "";
      renderSavedSelect();
    }
    try {
      Storage.saveDraft(scenario, markAsDraft ? "" : activeSavedId);
    } catch (storageError) {
      showError(storageError.message);
    }
  }

  function showError(message) {
    const error = $("error-message");
    error.hidden = !message;
    error.textContent = message;
  }

  function clearResults() {
    [
      "funded-retirement-value", "free-retirement-value", "funded-net-monthly", "free-net-monthly",
      "funded-end-value", "free-end-value", "funded-tax", "free-tax", "funded-income-label",
      "free-income-label", "funded-excluded-surplus", "funded-own-contributions", "free-own-contributions"
    ].forEach((id) => text(id, "–"));
    $("funded-income-bar").style.width = "0";
    $("free-income-bar").style.width = "0";
    text("calculation-date", "–");
    text("basis-rate-assumption-results", "Keine gültige Berechnung verfügbar.");
    text("break-even-text", "Keine gültige Berechnung verfügbar.");
    $("wealth-chart").replaceChildren();
    $("audit-table").querySelector("tbody").replaceChildren();
    document.querySelector(".tax-estimate-note")?.remove();
  }

  function renderResults(result, scenario) {
    const r = result.summary;
    text("funded-retirement-value", money.format(r.fundedRetirementValue));
    text("free-retirement-value", money.format(r.freeRetirementValue));
    text("funded-net-monthly", `${money.format(r.fundedNetMonthly)} / Monat`);
    text("free-net-monthly", `${money.format(r.freeNetMonthly)} / Monat`);
    text("funded-end-value", money.format(r.fundedEndValue));
    text("free-end-value", money.format(r.freeEndValue));
    text("funded-tax", money.format(r.fundedTax));
    text("free-tax", money.format(r.freeTaxSaving + r.freeTaxDrawdown));
    text("funded-excluded-surplus", money.format(r.excludedSurplus));
    text("funded-own-contributions", money.format(r.fundedOwnContributions));
    text("free-own-contributions", money.format(r.freeOwnContributions));
    text("funded-income-label", money.format(r.fundedNetMonthly));
    text("free-income-label", money.format(r.freeNetMonthly));
    $("calculation-date").textContent = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium" }).format(new Date());
    const overrides = Object.entries(scenario.basisRates || {})
      .sort(([yearA], [yearB]) => Number(yearA) - Number(yearB))
      .map(([year, rate]) => `${year}: ${pct.format(rate * 100)} %`)
      .join(", ") || "keine";
    text("basis-rate-assumption-results", `Basiszins-Annahmen: ${overrides}; Zukunftsannahme ${pct.format(scenario.futureBasisRate * 100)} % für Jahre ohne Override.`);
    const maxIncome = Math.max(1, r.fundedNetMonthly, r.freeNetMonthly);
    $("funded-income-bar").style.width = `${Math.max(1, r.fundedNetMonthly / maxIncome * 100)}%`;
    $("free-income-bar").style.width = `${Math.max(1, r.freeNetMonthly / maxIncome * 100)}%`;
    const breakEven = r.fundedGrossMonthly > 0 ? (1 - r.freeNetMonthly / r.fundedGrossMonthly) * 100 : NaN;
    const thresholdText = Number.isFinite(breakEven) && breakEven >= 0 && breakEven <= 100
      ? `Bei ungefähr ${pct.format(breakEven)} % effektivem Ruhestandssteuersatz gleichen sich die monatlichen Nettoauszahlungen an.`
      : `Mit den aktuellen Annahmen hat eine Variante über den getesteten Steuersatzbereich durchgehend die höhere Nettoauszahlung.`;
    text("break-even-text", thresholdText);
    if (scenario.useTaxAdvantageEstimate) {
      const note = document.createElement("div");
      note.className = "tax-estimate-note";
      note.textContent = `Zusätzliche Steuerentlastung (vereinfachter Schätzwert, außerhalb der Depots): ${money.format(r.taxAdvantageEstimate)} über die Ansparphase.`;
      const existing = document.querySelector(".tax-estimate-note");
      if (existing) existing.remove();
      $("ergebnisse").insertBefore(note, $("ergebnisse").querySelector(".result-cards"));
    } else {
      document.querySelector(".tax-estimate-note")?.remove();
    }
    renderChart(result);
    renderAuditTable(result);
  }

  function text(id, value) { $(id).textContent = value; }

  function renderChart(result) {
    const byYear = new Map();
    for (const row of result.annualSavings) {
      byYear.set(row.year, { year: row.year, funded: row.fundedPortfolio, free: row.freePortfolio });
    }
    for (const row of result.annualDrawdown) {
      const old = byYear.get(row.year) || { year: row.year };
      byYear.set(row.year, { ...old, funded: row.fundedPortfolio, free: row.freePortfolio });
    }
    const points = [...byYear.values()].sort((a, b) => a.year - b.year);
    if (points.length && points[0].year > Number(String(state.today).slice(0, 4))) {
      points.unshift({ year: Number(String(state.today).slice(0, 4)), funded: 0, free: 0 });
    } else if (points.length) {
      points.unshift({ year: points[0].year, funded: 0, free: 0 });
    }
    const host = $("wealth-chart");
    if (!points.length) { host.replaceChildren(); return; }
    const w = 800, h = 240, left = 64, right = 12, top = 14, bottom = 30;
    const chartW = w - left - right, chartH = h - top - bottom;
    const maxValue = Math.max(1, ...points.flatMap((p) => [p.funded || 0, p.free || 0]));
    const maxTick = niceCeiling(maxValue);
    const x = (i) => left + (points.length < 2 ? chartW / 2 : i / (points.length - 1) * chartW);
    const y = (v) => top + chartH - (Math.max(0, v || 0) / maxTick) * chartH;
    const pathFor = (key) => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
    const grid = [];
    for (let i = 0; i <= 4; i++) {
      const value = maxTick * i / 4;
      const yy = y(value);
      grid.push(`<line x1="${left}" x2="${w - right}" y1="${yy}" y2="${yy}" stroke="#edf0ec" stroke-width="1"/>`);
      grid.push(`<text x="${left - 8}" y="${yy + 3}" text-anchor="end" font-size="9" fill="#87928a">${compactMoney(value)}</text>`);
    }
    const xLabels = points.filter((_, i) => i === 0 || i === points.length - 1 || (points.length > 7 && i % Math.ceil(points.length / 5) === 0));
    const labels = xLabels.map((point) => {
      const i = points.indexOf(point);
      return `<text x="${x(i)}" y="${h - 7}" text-anchor="middle" font-size="9" fill="#87928a">${point.year}</text>`;
    }).join("");
    host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${grid.join("")}<path d="${pathFor("funded")}" fill="none" stroke="#2a6949" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="${pathFor("free")}" fill="none" stroke="#5575ca" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${labels}</svg>`;
  }

  function niceCeiling(value) {
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1, value))));
    const normalized = value / magnitude;
    const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return nice * magnitude;
  }

  function compactMoney(value) {
    if (value >= 1_000_000) return `${pct.format(value / 1_000_000)} Mio.`;
    if (value >= 10_000) return `${pct.format(value / 1000)} Tsd.`;
    return money.format(value).replace(/,00\s?€/u, " €");
  }

  function renderAuditTable(result) {
    const rows = new Map();
    for (const row of result.annualSavings) rows.set(row.year, { ...row, phase: "Ansparung" });
    for (const row of result.annualDrawdown) {
      const old = rows.get(row.year) || {};
      rows.set(row.year, { ...old, ...row, phase: "Auszahlung" });
    }
    const body = $("audit-table").querySelector("tbody");
    body.replaceChildren();
    for (const row of [...rows.values()].sort((a, b) => a.year - b.year)) {
      const tr = document.createElement("tr");
      const values = [
        row.year,
        money.format(row.ownContribution || 0),
        money.format(row.freeOwnContribution || 0),
        money.format(row.excludedSurplus || 0),
        money.format(row.unpromotedOwnContribution || 0),
        money.format(row.basicAllowance || 0),
        money.format(row.childAllowance || 0),
        money.format(row.vpaGross || 0),
        money.format(row.harvestedGross ?? row.realizedTaxable ?? 0),
        money.format(row.allowanceUsed || 0),
        money.format(row.estimatedTax || 0),
        money.format(row.fundedPortfolio || 0),
        money.format(row.freePortfolio || 0)
      ];
      values.forEach((value) => { const td = document.createElement("td"); td.textContent = value; tr.appendChild(td); });
      body.appendChild(tr);
    }
  }

  function setPairEvents() {
    document.querySelectorAll("input[data-range-for]").forEach((range) => {
      const number = $(range.dataset.rangeFor);
      range.addEventListener("input", () => { number.value = range.value; scheduleRecalculate(); });
      number.addEventListener("input", () => { range.value = number.value; scheduleRecalculate(); });
      number.addEventListener("change", () => { range.value = number.value; scheduleRecalculate(); });
    });
  }

  function setInputEvents() {
    const inputs = ["profile-name", "end-age", "direct-eligibility", "fund-type", "future-basis-rate", "entrant-bonus", "entrant-bonus-used", "current-marginal-rate", "use-tax-advantage"];
    for (const id of inputs) {
      const node = $(id);
      node.addEventListener(node.type === "checkbox" || node.tagName === "SELECT" ? "change" : "input", scheduleRecalculate);
      if (node.type !== "checkbox" && node.tagName !== "SELECT") node.addEventListener("change", scheduleRecalculate);
    }
    $("birth-date").addEventListener("change", () => {
      setValue("retirement-date", Engine.dateAtAge($("birth-date").value, Number($("retirement-age").value) || 67));
      updateAgePreview();
      renderBasisRateOverrides(readBasisRateOverrides());
      scheduleRecalculate();
    });
    $("retirement-age").addEventListener("input", () => {
      setValue("retirement-date", Engine.dateAtAge($("birth-date").value, Number($("retirement-age").value) || 67));
      scheduleRecalculate();
    });
    $("retirement-date").addEventListener("change", () => {
      const age = Engine.ageOnDate($("birth-date").value, $("retirement-date").value);
      if (age !== null) setValue("retirement-age", age);
      scheduleRecalculate();
    });
    $("end-age").addEventListener("input", () => {
      renderBasisRateOverrides(readBasisRateOverrides());
      scheduleRecalculate();
    });
    $("end-age").addEventListener("change", scheduleRecalculate);
    $("basis-rate-overrides").addEventListener("input", (event) => {
      if (event.target.matches(".basis-rate-override")) scheduleRecalculate();
    });
  }

  function renderSavedSelect() {
    let store;
    try {
      store = Storage.readStore();
    } catch (error) {
      showError(error.message);
      return;
    }
    const select = $("saved-scenarios");
    const current = activeSavedId;
    select.replaceChildren();
    const draft = document.createElement("option");
    draft.value = "";
    draft.textContent = "Aktueller Entwurf";
    select.appendChild(draft);
    for (const item of store.items) {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name;
      select.appendChild(option);
    }
    select.value = current;
  }

  function addChild() {
    state = readForm();
    const next = [...state.children, { id: makeId(), name: "", birthDate: "", kindergeldEndYear: null, included: true, assigned: true }];
    state.children = next;
    renderChildren(next);
    scheduleRecalculate();
    const cards = document.querySelectorAll(".child-card");
    cards[cards.length - 1]?.querySelector(".child-name")?.focus();
  }

  function setSavedScenarioEvents() {
    $("save-scenario").addEventListener("click", () => {
      try {
        const scenario = readForm();
        const saved = Storage.saveScenario(scenario);
        activeSavedId = saved.item.id;
        renderSavedSelect();
        const button = $("save-scenario");
        const oldText = button.textContent;
        button.textContent = "Gespeichert ✓";
        window.setTimeout(() => { button.textContent = oldText; }, 1400);
      } catch (error) {
        showError(error.message);
      }
    });
    $("saved-scenarios").addEventListener("change", (event) => {
      activeSavedId = event.target.value;
      try {
        if (!activeSavedId) {
          const draft = Storage.readStore().draft;
          setForm(draft || makeDefaultScenario());
        } else {
          const loaded = Storage.loadScenario(activeSavedId);
          if (loaded) setForm(loaded);
        }
        recalculate(false);
      } catch (error) {
        showError(error.message);
      }
    });
    $("export-pdf").addEventListener("click", () => window.print());
  }

  function init() {
    if (!Engine || !Storage) return;
    let store;
    try {
      store = Storage.readStore();
    } catch (error) {
      showError(error.message);
      return;
    }
    const scenario = store.draft || makeDefaultScenario();
    activeSavedId = store.activeId || "";
    setForm(scenario);
    renderSavedSelect();
    setPairEvents();
    setInputEvents();
    setSavedScenarioEvents();
    $("add-child").addEventListener("click", addChild);
    recalculate(false);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
