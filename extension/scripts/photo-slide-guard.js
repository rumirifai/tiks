(function (root) {
  "use strict";

  const LOCAL_STORAGE_KEY = "tiks_disable_photo_autoslide";
  const USER_INTERACTION_WINDOW_MS = 650;
  const SWIPER_SELECTOR = ".swiper, .swiper-initialized";
  const GUARDED_FLAG = "__tiksPhotoGuardInstalled";
  const INSTALLED_FLAG = "__tiksPhotoSlideGuardInit";

  function isPhotoAutoSlideDisabled(storage) {
    if (!storage || typeof storage.getItem !== "function") {
      return true;
    }
    try {
      return storage.getItem(LOCAL_STORAGE_KEY) !== "0";
    } catch (_err) {
      return true;
    }
  }

  function shouldAllowSlideAdvance(disabled, nowMs, lastUserInteractionMs, windowMs) {
    if (!disabled) {
      return true;
    }
    const maxWindow = typeof windowMs === "number" ? windowMs : USER_INTERACTION_WINDOW_MS;
    if (typeof lastUserInteractionMs !== "number" || lastUserInteractionMs <= 0) {
      return false;
    }
    return nowMs - lastUserInteractionMs <= maxWindow;
  }

  function guardSwiperInstance(swiper, getDisabled, getLastInteractionMs, nowFn) {
    if (!swiper || typeof swiper !== "object") {
      return false;
    }
    const now = typeof nowFn === "function" ? nowFn : Date.now;
    const isDisabled = typeof getDisabled === "function" ? getDisabled : () => true;
    const getLastMs = typeof getLastInteractionMs === "function" ? getLastInteractionMs : () => 0;

    if (isDisabled() && swiper.autoplay && typeof swiper.autoplay.stop === "function") {
      try {
        swiper.autoplay.stop();
      } catch (_err) {
        // Ignore teardown races on detached swipers.
      }
    }

    if (swiper[GUARDED_FLAG]) {
      return false;
    }

    if (swiper.autoplay && typeof swiper.autoplay.start === "function") {
      const origStart = swiper.autoplay.start;
      swiper.autoplay.start = function start() {
        if (isDisabled()) {
          return false;
        }
        return origStart.apply(this, arguments);
      };
    }

    if (typeof swiper.slideNext === "function") {
      const origSlideNext = swiper.slideNext;
      swiper.slideNext = function slideNext() {
        if (!shouldAllowSlideAdvance(isDisabled(), now(), getLastMs())) {
          return false;
        }
        return origSlideNext.apply(this, arguments);
      };
    }

    try {
      Object.defineProperty(swiper, GUARDED_FLAG, {
        value: true,
        configurable: true,
      });
    } catch (_err) {
      swiper[GUARDED_FLAG] = true;
    }

    return true;
  }

  function stepActiveSwiper(swiperElements, viewportHeight, direction) {
    if (!swiperElements || !viewportHeight || viewportHeight <= 0) {
      return false;
    }
    const list = Array.from(swiperElements);
    const center = viewportHeight / 2;
    let bestSwiper = null;
    let bestOverlap = 0;
    let bestDist = Infinity;

    for (const el of list) {
      if (!el || !el.swiper || typeof el.getBoundingClientRect !== "function") {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      const top = Math.max(0, rect.top);
      const bottom = Math.min(viewportHeight, rect.bottom);
      const overlap = Math.max(0, bottom - top);
      if (overlap <= 0) {
        continue;
      }
      const dist = Math.abs((rect.top + rect.bottom) / 2 - center);
      if (overlap > bestOverlap + 1 || (Math.abs(overlap - bestOverlap) <= 1 && dist < bestDist)) {
        bestSwiper = el.swiper;
        bestOverlap = overlap;
        bestDist = dist;
      }
    }

    if (!bestSwiper) {
      return false;
    }
    if (direction > 0 && typeof bestSwiper.slideNext === "function") {
      bestSwiper.slideNext();
      return true;
    }
    if (direction < 0 && typeof bestSwiper.slidePrev === "function") {
      bestSwiper.slidePrev();
      return true;
    }
    return false;
  }

  function installPhotoSlideGuard() {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }
    if (window[INSTALLED_FLAG]) {
      return;
    }
    window[INSTALLED_FLAG] = true;

    let lastUserInteractionMs = 0;
    let rafPending = false;
    let observer = null;

    function markUserInteraction() {
      lastUserInteractionMs = Date.now();
    }

    function isDisabledNow() {
      return isPhotoAutoSlideDisabled(window.localStorage);
    }

    function scanSwipers() {
      rafPending = false;
      const nodes = document.querySelectorAll(SWIPER_SELECTOR);
      for (const el of nodes) {
        if (el && el.swiper) {
          guardSwiperInstance(el.swiper, isDisabledNow, () => lastUserInteractionMs, Date.now);
        }
      }
    }

    function scheduleScan() {
      if (rafPending) {
        return;
      }
      rafPending = true;
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(scanSwipers);
      } else {
        window.setTimeout(scanSwipers, 16);
      }
    }

    for (const type of ["pointerdown", "mousedown", "touchstart", "click"]) {
      document.addEventListener(
        type,
        (ev) => {
          if (ev && ev.isTrusted) {
            markUserInteraction();
          }
        },
        true
      );
    }

    document.addEventListener(
      "keydown",
      (ev) => {
        if (ev && ev.isTrusted && (ev.key === "ArrowLeft" || ev.key === "ArrowRight")) {
          markUserInteraction();
        }
      },
      true
    );

    window.addEventListener("tiks:manual-slide", () => {
      markUserInteraction();
    });

    window.addEventListener("tiks:photo-autoslide-sync", () => {
      scanSwipers();
    });

    window.addEventListener("tiks:photo-step-next", () => {
      markUserInteraction();
      scanSwipers();
      stepActiveSwiper(document.querySelectorAll(SWIPER_SELECTOR), window.innerHeight || 800, 1);
    });

    window.addEventListener("tiks:photo-step-prev", () => {
      markUserInteraction();
      scanSwipers();
      stepActiveSwiper(document.querySelectorAll(SWIPER_SELECTOR), window.innerHeight || 800, -1);
    });

    function start() {
      scanSwipers();
      if (observer || typeof MutationObserver === "undefined" || !document.body) {
        return;
      }
      observer = new MutationObserver(() => {
        scheduleScan();
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });
    }

    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    installPhotoSlideGuard();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      LOCAL_STORAGE_KEY,
      USER_INTERACTION_WINDOW_MS,
      isPhotoAutoSlideDisabled,
      shouldAllowSlideAdvance,
      guardSwiperInstance,
      stepActiveSwiper,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
