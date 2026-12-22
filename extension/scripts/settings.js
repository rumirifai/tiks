(function (root) {
  "use strict";

  const STORAGE_KEY = "tiks_settings";
  const LOCAL_KEYS = Object.freeze({
    codecFilter: "tiks_codec_filter",
    minimalMode: "tiks_minimal_mode",
    noHeavyCss: "tiks_no_heavy_css",
    sidebarCollapsed: "tiks_sidebar_collapsed",
    commentsCollapsed: "tiks_comments_collapsed",
    disablePhotoAutoSlide: "tiks_disable_photo_autoslide",
  });

  const DEFAULTS = Object.freeze({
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

  const BOOLEAN_KEYS = [
    "minimalMode",
    "codecFilterVp9Av1",
    "disableHeavyCss",
    "autoPauseInactive",
    "autoScroll",
    "disablePhotoAutoSlide",
    "compactCaption",
    "sidebarCollapsed",
    "commentsDrawerCollapsed",
  ];

  function clamp(num, min, max) {
    return Math.min(max, Math.max(min, num));
  }

  function mergeSettings(raw) {
    const next = { ...DEFAULTS };
    if (!raw || typeof raw !== "object") {
      return next;
    }

    for (const key of BOOLEAN_KEYS) {
      if (typeof raw[key] === "boolean") {
        next[key] = raw[key];
      }
    }

    if (raw.savedVolume === null) {
      next.savedVolume = null;
    } else if (typeof raw.savedVolume === "number" && Number.isFinite(raw.savedVolume)) {
      next.savedVolume = clamp(raw.savedVolume, 0, 1);
    }

    if (typeof raw.playbackRate === "number" && Number.isFinite(raw.playbackRate)) {
      next.playbackRate = clamp(raw.playbackRate, 0.25, 4.0);
    }

    return next;
  }

  function syncMirror(settings, storage) {
    if (!storage || typeof storage.setItem !== "function") {
      return;
    }
    try {
      storage.setItem(LOCAL_KEYS.codecFilter, settings.codecFilterVp9Av1 ? "1" : "0");
      storage.setItem(LOCAL_KEYS.minimalMode, settings.minimalMode ? "1" : "0");
      storage.setItem(LOCAL_KEYS.noHeavyCss, settings.disableHeavyCss ? "1" : "0");
      storage.setItem(LOCAL_KEYS.sidebarCollapsed, settings.sidebarCollapsed ? "1" : "0");
      storage.setItem(LOCAL_KEYS.commentsCollapsed, settings.commentsDrawerCollapsed ? "1" : "0");
      storage.setItem(LOCAL_KEYS.disablePhotoAutoSlide, settings.disablePhotoAutoSlide ? "1" : "0");
    } catch (_err) {
      // Ignore storage access restrictions (e.g. private contexts).
    }
  }

  function applyDataset(settings, docEl, options) {
    if (!docEl || !docEl.dataset) {
      return;
    }
    const forceLayout = Boolean(options && options.forceLayout);
    docEl.dataset.tiksMinimal = settings.minimalMode ? "1" : "0";
    docEl.dataset.tiksNoHeavyCss = settings.disableHeavyCss ? "1" : "0";
    docEl.dataset.tiksCompactCaption = settings.compactCaption ? "1" : "0";

    if (forceLayout || !docEl.dataset.tiksSidebar) {
      docEl.dataset.tiksSidebar = settings.sidebarCollapsed ? "collapsed" : "open";
    }
    if (forceLayout || !docEl.dataset.tiksComments) {
      docEl.dataset.tiksComments = settings.commentsDrawerCollapsed ? "collapsed" : "open";
    }
  }

  function applyBootstrapFromLocalStorage(storage, docEl) {
    if (!docEl || !docEl.dataset) {
      return;
    }
    let minimal = "1";
    let noHeavy = "1";
    let sidebar = "collapsed";
    let comments = "collapsed";
    if (storage && typeof storage.getItem === "function") {
      try {
        if (storage.getItem(LOCAL_KEYS.minimalMode) === "0") {
          minimal = "0";
        }
        if (storage.getItem(LOCAL_KEYS.noHeavyCss) === "0") {
          noHeavy = "0";
        }
        if (storage.getItem(LOCAL_KEYS.sidebarCollapsed) === "0") {
          sidebar = "open";
        }
        if (storage.getItem(LOCAL_KEYS.commentsCollapsed) === "0") {
          comments = "open";
        }
      } catch (_err) {
        // Keep defaults when localStorage is unavailable.
      }
    }
    docEl.dataset.tiksMinimal = minimal;
    docEl.dataset.tiksNoHeavyCss = noHeavy;
    docEl.dataset.tiksSidebar = sidebar;
    docEl.dataset.tiksComments = comments;
  }

  function storageGet(storageArea, key) {
    if (!storageArea || typeof storageArea.get !== "function") {
      return Promise.resolve({});
    }
    if (storageArea.get.length <= 1) {
      try {
        return Promise.resolve(storageArea.get(key) || {});
      } catch (err) {
        return Promise.reject(err);
      }
    }
    return new Promise((resolve, reject) => {
      storageArea.get(key, (result) => {
        const lastErr = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.lastError;
        if (lastErr) {
          reject(new Error(lastErr.message));
          return;
        }
        resolve(result || {});
      });
    });
  }

  function storageSet(storageArea, payload) {
    if (!storageArea || typeof storageArea.set !== "function") {
      return Promise.resolve();
    }
    if (storageArea.set.length <= 1) {
      try {
        return Promise.resolve(storageArea.set(payload));
      } catch (err) {
        return Promise.reject(err);
      }
    }
    return new Promise((resolve, reject) => {
      storageArea.set(payload, () => {
        const lastErr = typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.lastError;
        if (lastErr) {
          reject(new Error(lastErr.message));
          return;
        }
        resolve();
      });
    });
  }

  function createSettingsManager(env) {
    const storageArea = env && env.storageArea;
    const localStorageRef = env && env.localStorage;
    const docEl = env && env.documentElement;
    const eventTarget = env && env.eventTarget;
    const EventCtor = (env && env.CustomEvent) || (typeof CustomEvent !== "undefined" ? CustomEvent : null);

    let current = { ...DEFAULTS };
    const listeners = new Set();

    function notify(snapshot, options) {
      syncMirror(snapshot, localStorageRef);
      applyDataset(snapshot, docEl, options);

      for (const fn of listeners) {
        try {
          fn({ ...snapshot });
        } catch (_err) {
          // Keep remaining subscribers running if one fails.
        }
      }

      if (eventTarget && typeof eventTarget.dispatchEvent === "function" && EventCtor) {
        eventTarget.dispatchEvent(
          new EventCtor("tiks:settings-changed", {
            detail: { ...snapshot },
          })
        );
      }
    }

    async function load() {
      let raw = null;
      try {
        const res = await storageGet(storageArea, STORAGE_KEY);
        raw = res ? res[STORAGE_KEY] : null;
      } catch (_err) {
        raw = null;
      }
      current = mergeSettings(raw);
      const snapshot = { ...current };
      syncMirror(snapshot, localStorageRef);
      applyDataset(snapshot, docEl, { forceLayout: true });
      return snapshot;
    }

    function get() {
      return { ...current };
    }

    async function set(partial) {
      const patch = partial && typeof partial === "object" ? partial : {};
      const next = mergeSettings({ ...current, ...patch });
      current = next;
      const snapshot = { ...next };
      await storageSet(storageArea, { [STORAGE_KEY]: snapshot });
      notify(snapshot, {
        forceLayout:
          Object.prototype.hasOwnProperty.call(patch, "sidebarCollapsed") ||
          Object.prototype.hasOwnProperty.call(patch, "commentsDrawerCollapsed"),
      });
      return { ...snapshot };
    }

    async function reset() {
      current = { ...DEFAULTS };
      const snapshot = { ...current };
      await storageSet(storageArea, { [STORAGE_KEY]: snapshot });
      notify(snapshot, { forceLayout: true });
      return { ...snapshot };
    }

    function subscribe(fn) {
      if (typeof fn !== "function") {
        return function noop() {};
      }
      listeners.add(fn);
      return function unsubscribe() {
        listeners.delete(fn);
      };
    }

    function applyExternal(raw) {
      current = mergeSettings(raw);
      const snapshot = { ...current };
      notify(snapshot, { forceLayout: false });
      return { ...snapshot };
    }

    return {
      DEFAULTS,
      load,
      get,
      set,
      reset,
      subscribe,
      _applyExternal: applyExternal,
    };
  }

  if (typeof window !== "undefined") {
    const docEl = typeof document !== "undefined" ? document.documentElement : null;
    applyBootstrapFromLocalStorage(window.localStorage, docEl);

    const storageArea =
      typeof chrome !== "undefined" && chrome.storage && chrome.storage.local
        ? chrome.storage.local
        : null;

    const manager = createSettingsManager({
      storageArea,
      localStorage: window.localStorage,
      documentElement: docEl,
      eventTarget: window,
      CustomEvent: typeof CustomEvent !== "undefined" ? CustomEvent : null,
    });

    const publicApi = {
      DEFAULTS: manager.DEFAULTS,
      load: manager.load,
      get: manager.get,
      set: manager.set,
      reset: manager.reset,
      subscribe: manager.subscribe,
    };

    root.TiksSettings = publicApi;
    manager.load();

    if (
      typeof chrome !== "undefined" &&
      chrome.storage &&
      chrome.storage.onChanged &&
      typeof chrome.storage.onChanged.addListener === "function"
    ) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "local" && changes && changes[STORAGE_KEY]) {
          manager._applyExternal(changes[STORAGE_KEY].newValue);
        }
      });
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      STORAGE_KEY,
      LOCAL_KEYS,
      DEFAULTS,
      mergeSettings,
      syncMirror,
      applyDataset,
      applyBootstrapFromLocalStorage,
      createSettingsManager,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
