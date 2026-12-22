import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  STORAGE_KEY,
  LOCAL_KEYS,
  DEFAULTS,
  mergeSettings,
  applyBootstrapFromLocalStorage,
  createSettingsManager,
} = require("../extension/scripts/settings.js");

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

function createFakeStorageArea(initial = {}) {
  const store = { ...initial };
  return {
    store,
    async get(key) {
      return { [key]: store[key] };
    },
    async set(obj) {
      Object.assign(store, obj);
    },
  };
}

function createFakeEventTarget() {
  const events = [];
  return {
    events,
    dispatchEvent(ev) {
      events.push(ev);
      return true;
    },
  };
}

class FakeCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

test("DEFAULTS matches SPEC schema and is frozen", () => {
  assert.equal(Object.isFrozen(DEFAULTS), true);
  assert.deepEqual(DEFAULTS, {
    minimalMode: true,
    codecFilterVp9Av1: true,
    disableHeavyCss: true,
    autoPauseInactive: true,
    autoScroll: false,
    disablePhotoAutoSlide: true,
    compactCaption: true,
    sidebarCollapsed: true,
    commentsDrawerCollapsed: true,
    savedVolume: null,
    playbackRate: 1.0,
  });
});

test("mergeSettings sanitizes invalid types, clamps numbers, and drops unknown keys", () => {
  const merged = mergeSettings({
    minimalMode: "nope",
    codecFilterVp9Av1: false,
    savedVolume: 1.8,
    playbackRate: 0.1,
    unknownFlag: 123,
  });

  assert.equal(merged.minimalMode, true);
  assert.equal(merged.codecFilterVp9Av1, false);
  assert.equal(merged.savedVolume, 1);
  assert.equal(merged.playbackRate, 0.25);
  assert.equal("unknownFlag" in merged, false);

  const clampedHigh = mergeSettings({ savedVolume: -0.5, playbackRate: 99, autoScroll: true });
  assert.equal(clampedHigh.savedVolume, 0);
  assert.equal(clampedHigh.playbackRate, 4.0);
  assert.equal(clampedHigh.autoScroll, true);

  const nulledVol = mergeSettings({ savedVolume: null });
  assert.equal(nulledVol.savedVolume, null);
});

test("applyBootstrapFromLocalStorage sets dataset attributes synchronously", () => {
  const docEl = { dataset: {} };
  const ls = createMemoryStorage({
    [LOCAL_KEYS.minimalMode]: "0",
    [LOCAL_KEYS.noHeavyCss]: "1",
  });
  applyBootstrapFromLocalStorage(ls, docEl);
  assert.equal(docEl.dataset.tiksMinimal, "0");
  assert.equal(docEl.dataset.tiksNoHeavyCss, "1");
  assert.equal(docEl.dataset.tiksSidebar, "collapsed");
  assert.equal(docEl.dataset.tiksComments, "collapsed");

  const openEl = { dataset: {} };
  const openLs = createMemoryStorage({
    [LOCAL_KEYS.sidebarCollapsed]: "0",
    [LOCAL_KEYS.commentsCollapsed]: "0",
  });
  applyBootstrapFromLocalStorage(openLs, openEl);
  assert.equal(openEl.dataset.tiksMinimal, "1");
  assert.equal(openEl.dataset.tiksNoHeavyCss, "1");
  assert.equal(openEl.dataset.tiksSidebar, "open");
  assert.equal(openEl.dataset.tiksComments, "open");
});

test("createSettingsManager load, get isolation, set, subscribe, and reset obey contract", async () => {
  const storageArea = createFakeStorageArea({
    [STORAGE_KEY]: {
      autoScroll: true,
      codecFilterVp9Av1: false,
    },
  });
  const localStorage = createMemoryStorage();
  const docEl = { dataset: {} };
  const eventTarget = createFakeEventTarget();

  const manager = createSettingsManager({
    storageArea,
    localStorage,
    documentElement: docEl,
    eventTarget,
    CustomEvent: FakeCustomEvent,
  });

  const loaded = await manager.load();
  assert.equal(loaded.autoScroll, true);
  assert.equal(loaded.codecFilterVp9Av1, false);
  assert.equal(localStorage.getItem(LOCAL_KEYS.codecFilter), "0");
  assert.equal(localStorage.getItem(LOCAL_KEYS.disablePhotoAutoSlide), "1");
  assert.equal(docEl.dataset.tiksMinimal, "1");
  assert.equal(docEl.dataset.tiksSidebar, "collapsed");
  assert.equal(docEl.dataset.tiksComments, "collapsed");

  // Mutating get() snapshot must not mutate internal state
  const snap = manager.get();
  snap.minimalMode = false;
  assert.equal(manager.get().minimalMode, true);

  // Live DOM toggle state should not be overwritten by unrelated set() calls
  docEl.dataset.tiksSidebar = "open";

  const seen = [];
  const unsub = manager.subscribe((next) => seen.push(next));

  const updated = await manager.set({ savedVolume: 0.65, codecFilterVp9Av1: true });
  assert.equal(updated.savedVolume, 0.65);
  assert.equal(updated.codecFilterVp9Av1, true);
  assert.equal(storageArea.store[STORAGE_KEY].savedVolume, 0.65);
  assert.equal(localStorage.getItem(LOCAL_KEYS.codecFilter), "1");
  assert.equal(docEl.dataset.tiksSidebar, "open");
  assert.equal(seen.length, 1);
  assert.equal(eventTarget.events.length, 1);
  assert.equal(eventTarget.events[0].type, "tiks:settings-changed");
  assert.equal(eventTarget.events[0].detail.savedVolume, 0.65);

  unsub();
  const afterReset = await manager.reset();
  assert.deepEqual(afterReset, DEFAULTS);
  assert.equal(docEl.dataset.tiksSidebar, "collapsed");
  assert.equal(docEl.dataset.tiksComments, "collapsed");
  assert.equal(seen.length, 1);
  assert.equal(eventTarget.events.length, 2);
});
