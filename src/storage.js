(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ETFSimulatorStorage = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  const KEY = "vorsorgeklar.scenarios.v1";

  function readStore() {
    let raw;
    try {
      raw = globalThis.localStorage.getItem(KEY);
    } catch (error) {
      throw new Error(`Lokale Szenarien konnten nicht gelesen werden: ${error.message}`);
    }
    if (!raw) return { activeId: "", draft: null, items: [] };
    let value;
    try {
      value = JSON.parse(raw);
    } catch (error) {
      throw new Error(`Lokale Szenarien enthalten ungültige Daten: ${error.message}`);
    }
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Lokale Szenarien haben ein ungültiges Format.");
    }
    return { activeId: value.activeId || "", draft: value.draft || null, items: Array.isArray(value.items) ? value.items : [] };
  }

  function writeStore(store) {
    try {
      globalThis.localStorage.setItem(KEY, JSON.stringify(store));
    } catch (error) {
      throw new Error(`Lokale Szenarien konnten nicht gespeichert werden: ${error.message}`);
    }
    return true;
  }

  function saveDraft(scenario, activeId = "") {
    const store = readStore();
    store.draft = scenario;
    store.activeId = activeId;
    writeStore(store);
    return store;
  }

  function saveScenario(scenario) {
    const store = readStore();
    const item = {
      id: makeId(),
      name: (scenario.profile && scenario.profile.name) || "Mein Szenario",
      savedAt: new Date().toISOString(),
      data: scenario
    };
    store.items.unshift(item);
    store.activeId = item.id;
    store.draft = scenario;
    writeStore(store);
    return { store, item };
  }

  function loadScenario(id) {
    const store = readStore();
    const item = store.items.find((candidate) => candidate.id === id);
    if (!item) return null;
    store.activeId = id;
    store.draft = item.data;
    writeStore(store);
    return item.data;
  }

  function makeId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") return globalThis.crypto.randomUUID();
    return `sc-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  return { KEY, readStore, writeStore, saveDraft, saveScenario, loadScenario };
});
