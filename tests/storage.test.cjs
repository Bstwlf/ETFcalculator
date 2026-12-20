const test = require("node:test");
const assert = require("node:assert/strict");
const Storage = require("../src/storage.js");

function withLocalStorage(storage, callback) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  try {
    callback();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
    else delete globalThis.localStorage;
  }
}

test("Kind- und Haushalts-IDs bleiben beim Speichern und Ableiten eines Szenarios stabil", () => {
  const values = new Map();
  withLocalStorage({
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value)
  }, () => {
    const scenario = {
      householdId: "household-a",
      profile: { name: "Basis" },
      children: [{ id: "child-a", name: "Kind A" }]
    };
    const first = Storage.saveScenario(scenario);
    const loaded = Storage.loadScenario(first.item.id);
    const alternative = Storage.saveScenario({ ...loaded, profile: { name: "Alternative" } });
    assert.equal(alternative.item.data.householdId, "household-a");
    assert.equal(alternative.item.data.children[0].id, "child-a");
  });
});

test("Speicherfehler werden an den Aufrufer weitergegeben", () => {
  withLocalStorage({
    getItem: () => null,
    setItem: () => { throw new Error("quota exceeded"); }
  }, () => {
    assert.throws(() => Storage.saveDraft({ profile: {} }), /nicht gespeichert werden/u);
  });
});
