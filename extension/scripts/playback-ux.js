(function (root) {
  "use strict";

  const SPEED_STEPS = Object.freeze([1.0, 1.25, 1.5, 2.0]);
  const EDITABLE_TAGS = new Set(["input", "textarea", "select"]);
  const EDITABLE_ROLES = new Set(["textbox", "searchbox", "combobox"]);
  const EDITABLE_CLOSEST_SELECTOR =
    'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="searchbox"], [role="combobox"]';

  function nextPlaybackRate(current) {
    const num = typeof current === "number" && Number.isFinite(current) ? current : 1.0;
    for (let i = 0; i < SPEED_STEPS.length; i += 1) {
      if (Math.abs(SPEED_STEPS[i] - num) < 0.05) {
        return SPEED_STEPS[(i + 1) % SPEED_STEPS.length];
      }
    }
    const nextHigher = SPEED_STEPS.find((step) => step > num);
    return nextHigher || SPEED_STEPS[0];
  }

  function getDeepActiveElement(doc) {
    let active = doc && doc.activeElement ? doc.activeElement : null;
    const seen = new Set();
    while (active && !seen.has(active) && active.shadowRoot && active.shadowRoot.activeElement) {
      seen.add(active);
      active = active.shadowRoot.activeElement;
    }
    return active;
  }

  function isSingleEditableNode(el) {
    if (!el || typeof el !== "object") {
      return false;
    }
    const tag = el.tagName ? String(el.tagName).toLowerCase() : "";
    if (EDITABLE_TAGS.has(tag)) {
      return true;
    }
    if (el.isContentEditable === true) {
      return true;
    }
    if (typeof el.getAttribute === "function") {
      const ce = el.getAttribute("contenteditable");
      if (ce === "" || ce === "true" || ce === "plaintext-only") {
        return true;
      }
      const role = el.getAttribute("role");
      if (role && EDITABLE_ROLES.has(String(role).toLowerCase())) {
        return true;
      }
    }
    if (typeof el.closest === "function" && el.closest(EDITABLE_CLOSEST_SELECTOR)) {
      return true;
    }
    return false;
  }

  function isEditableTarget(target, doc) {
    if (isSingleEditableNode(target)) {
      return true;
    }
    const deepActive = getDeepActiveElement(doc);
    if (deepActive && deepActive !== target && isSingleEditableNode(deepActive)) {
      return true;
    }
    return false;
  }

  function classifyShortcut(ev) {
    if (!ev) {
      return null;
    }
    const key = typeof ev.key === "string" ? ev.key : "";
    const code = typeof ev.code === "string" ? ev.code : "";
    const alt = Boolean(ev.altKey);
    const ctrl = Boolean(ev.ctrlKey);
    const meta = Boolean(ev.metaKey);

    if (alt && !ctrl && !meta && key === "ArrowLeft") {
      return "nav-back";
    }
    if (!alt && !ctrl && !meta && key === "Escape") {
      return "escape";
    }
    if (ctrl || meta || alt) {
      return null;
    }

    const lower = key.toLowerCase();
    if (lower === "g") {
      return "toggle-settings";
    }
    if (lower === "j" || key === "ArrowDown") {
      return "next-video";
    }
    if (lower === "k" || key === "ArrowUp") {
      return "prev-video";
    }
    if (key === " " || code === "Space") {
      return "toggle-play";
    }
    if (key === "ArrowLeft") {
      return "seek-back";
    }
    if (key === "ArrowRight") {
      return "seek-forward";
    }
    if (lower === "m") {
      return "toggle-mute";
    }
    if (lower === "l") {
      return "toggle-like";
    }
    if (lower === "c") {
      return "toggle-comments";
    }
    if (lower === "v") {
      return "toggle-captions";
    }
    if (lower === "b") {
      return "toggle-sidebar";
    }
    if (key === "/") {
      return "focus-search";
    }
    if (lower === "s") {
      return "cycle-speed";
    }
    return null;
  }

  function getVerticalOverlap(rect, viewportHeight) {
    const top = Math.max(0, rect.top);
    const bottom = Math.min(viewportHeight, rect.bottom);
    return Math.max(0, bottom - top);
  }

  function findActiveVideo(videos, viewportHeight) {
    if (!videos || !viewportHeight || viewportHeight <= 0) {
      return null;
    }
    const list = Array.from(videos);
    const center = viewportHeight / 2;
    let best = null;
    let bestOverlap = 0;
    let bestDist = Infinity;

    for (const video of list) {
      if (!video || typeof video.getBoundingClientRect !== "function") {
        continue;
      }
      const rect = video.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      const overlap = getVerticalOverlap(rect, viewportHeight);
      if (overlap <= 0) {
        continue;
      }
      const dist = Math.abs((rect.top + rect.bottom) / 2 - center);
      if (overlap > bestOverlap + 1 || (Math.abs(overlap - bestOverlap) <= 1 && dist < bestDist)) {
        best = video;
        bestOverlap = overlap;
        bestDist = dist;
      }
    }
    return best;
  }

  function isVideoInViewport(video, viewportHeight) {
    if (!video || typeof video.getBoundingClientRect !== "function" || !viewportHeight || viewportHeight <= 0) {
      return false;
    }
    const rect = video.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return false;
    }
    const overlap = getVerticalOverlap(rect, viewportHeight);
    return overlap >= 0.25 * Math.min(rect.height, viewportHeight);
  }

  function handleVisibilityAutoPause(visibilityState, enabled, mediaList) {
    const paused = [];
    if (!enabled || visibilityState !== "hidden" || !mediaList) {
      return paused;
    }
    for (const media of mediaList) {
      if (!media || media.paused || typeof media.pause !== "function") {
        continue;
      }
      try {
        media.pause();
        paused.push(media);
      } catch (_err) {
        // Ignore media elements mid-teardown.
      }
    }
    return paused;
  }

  function initPlaybackUx() {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }
    const doc = document;
    const docEl = doc.documentElement;
    if (!docEl || docEl.dataset.tiksPlaybackUxInit === "1") {
      return;
    }
    docEl.dataset.tiksPlaybackUxInit = "1";

    let settings =
      window.TiksSettings && typeof window.TiksSettings.get === "function"
        ? window.TiksSettings.get()
        : {
            autoPauseInactive: true,
            autoScroll: false,
            disablePhotoAutoSlide: true,
            savedVolume: null,
            playbackRate: 1.0,
          };

    let lastPhotoGuardSetting = settings.disablePhotoAutoSlide;
    let applyingSavedProps = false;
    let volumeSaveTimer = null;
    let scrollPauseTimer = null;

    function emitToast(message) {
      window.dispatchEvent(new CustomEvent("tiks:toast", { detail: { message } }));
    }

    function stopEvent(ev) {
      if (!ev) {
        return;
      }
      if (typeof ev.preventDefault === "function") {
        ev.preventDefault();
      }
      if (typeof ev.stopPropagation === "function") {
        ev.stopPropagation();
      }
      if (typeof ev.stopImmediatePropagation === "function") {
        ev.stopImmediatePropagation();
      }
    }

    function syncFromSettings(next) {
      if (!next || typeof next !== "object") {
        return;
      }
      settings = next;
      if (settings.disablePhotoAutoSlide !== lastPhotoGuardSetting) {
        lastPhotoGuardSetting = settings.disablePhotoAutoSlide;
        window.dispatchEvent(new CustomEvent("tiks:photo-autoslide-sync"));
      }
      const active = getActiveVideo();
      if (active) {
        active.loop = !settings.autoScroll;
      }
    }

    if (window.TiksSettings && typeof window.TiksSettings.subscribe === "function") {
      window.TiksSettings.subscribe(syncFromSettings);
    }
    window.addEventListener("tiks:settings-changed", (ev) => {
      if (ev && ev.detail) {
        syncFromSettings(ev.detail);
      }
    });

    function getViewportHeight() {
      return window.innerHeight || docEl.clientHeight || 800;
    }

    function getActiveVideo() {
      return findActiveVideo(doc.querySelectorAll("video"), getViewportHeight());
    }

    function getActiveArticle() {
      const articles = Array.from(doc.querySelectorAll('article[data-e2e="recommend-list-item-container"]'));
      if (articles.length === 0) {
        return null;
      }
      return findActiveVideo(articles, getViewportHeight());
    }

    function getActiveAudio() {
      const article = getActiveArticle();
      const scope = article || doc;
      const audios = Array.from(scope.querySelectorAll("audio"));
      return audios.find((a) => !a.paused) || audios[0] || null;
    }

    function getActiveMedia() {
      return getActiveVideo() || getActiveAudio();
    }

    function applySavedMediaProps(video) {
      if (!video || String(video.tagName || "").toLowerCase() !== "video") {
        return;
      }
      applyingSavedProps = true;
      try {
        if (typeof settings.savedVolume === "number" && Number.isFinite(settings.savedVolume)) {
          video.volume = Math.min(1, Math.max(0, settings.savedVolume));
        }
        if (typeof settings.playbackRate === "number" && Number.isFinite(settings.playbackRate)) {
          video.playbackRate = settings.playbackRate;
        }
        if (docEl.dataset.tiksRoute === "feed") {
          video.loop = !settings.autoScroll;
        }
      } catch (_err) {
        // Ignore read-only media errors.
      } finally {
        applyingSavedProps = false;
      }
    }

    function scrollToNeighborArticle(direction) {
      const articles = Array.from(doc.querySelectorAll('article[data-e2e="recommend-list-item-container"]'));
      if (articles.length > 0) {
        const active = findActiveVideo(articles, getViewportHeight()) || articles[0];
        const idx = articles.indexOf(active);
        const target = articles[idx + direction];
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ block: "center", behavior: "auto" });
          return true;
        }
      }
      window.scrollBy(0, direction * getViewportHeight());
      return false;
    }

    function clickLikeOnActive() {
      const article = getActiveArticle();
      const selectors = '[data-e2e="like-icon"], [data-e2e="browse-like-icon"]';
      let icon = article ? article.querySelector(selectors) : null;
      if (!icon) {
        icon = findActiveVideo(doc.querySelectorAll(selectors), getViewportHeight());
      }
      if (!icon) {
        return false;
      }
      const btn = typeof icon.closest === "function" ? icon.closest("button") || icon : icon;
      if (typeof btn.click === "function") {
        btn.click();
        return true;
      }
      return false;
    }

    function focusSearchInput() {
      const inputSelector = '[data-e2e="search-user-input"], input[type="search"]';

      function tryFocusVisible() {
        const nodes = doc.querySelectorAll(inputSelector);
        for (const el of nodes) {
          if (el && typeof el.focus === "function" && typeof el.getBoundingClientRect === "function") {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) {
              el.focus();
              return true;
            }
          }
        }
        return false;
      }

      if (tryFocusVisible()) {
        return;
      }
      if (docEl.dataset.tiksSidebar !== "open") {
        window.dispatchEvent(new CustomEvent("tiks:toggle-sidebar"));
      }
      window.setTimeout(() => {
        const navBtn = doc.querySelector('[data-e2e="nav-search"], [data-e2e="nav-search-icon"]');
        if (navBtn && typeof navBtn.click === "function") {
          navBtn.click();
        }
        let attempts = 0;
        const poll = () => {
          attempts += 1;
          if (tryFocusVisible()) {
            return;
          }
          if (attempts < 4) {
            window.setTimeout(poll, 100);
          }
        };
        window.setTimeout(poll, 100);
      }, 60);
    }

    function navigateBack() {
      if (window.history && typeof window.history.back === "function" && window.history.length > 1) {
        window.history.back();
        return;
      }
      if (window.location && typeof window.location.assign === "function") {
        window.location.assign("/foryou");
      }
    }

    function triggerPhotoSlide(direction) {
      const article = getActiveArticle() || doc;
      if (!article.querySelector(".swiper")) {
        return false;
      }
      window.dispatchEvent(
        new CustomEvent(direction > 0 ? "tiks:photo-step-next" : "tiks:photo-step-prev")
      );
      emitToast(direction > 0 ? "Slide →" : "Slide ←");
      return true;
    }

    function handleSeek(deltaSeconds) {
      const article = getActiveArticle();
      if (article && article.querySelector(".swiper")) {
        triggerPhotoSlide(deltaSeconds > 0 ? 1 : -1);
        return;
      }
      const video = getActiveVideo();
      if (video && Number.isFinite(video.currentTime)) {
        const maxDur = Number.isFinite(video.duration) ? video.duration : Infinity;
        video.currentTime = Math.min(maxDur, Math.max(0, video.currentTime + deltaSeconds));
        emitToast(deltaSeconds > 0 ? "+5d" : "-5d");
        return;
      }
      triggerPhotoSlide(deltaSeconds > 0 ? 1 : -1);
    }

    function toggleCaptionsOnActive() {
      const selectors = [
        '[data-e2e*="caption-icon" i]',
        '[data-e2e*="captions" i]',
        '[data-e2e*="subtitle" i]',
        'button[aria-label*="caption" i]',
        'button[aria-label*="subtitle" i]',
        'button[aria-label*="takarir" i]',
        '[role="button"][aria-label*="caption" i]',
        '[role="button"][aria-label*="subtitle" i]',
        '[role="button"][aria-label*="takarir" i]',
      ].join(", ");

      const article = getActiveArticle();
      const scope = article || doc;
      const candidates = Array.from(scope.querySelectorAll(selectors)).filter(
        (el) => el && (!el.getAttribute || el.getAttribute("data-tiks-role") !== "caption")
      );
      let btn = findActiveVideo(candidates, getViewportHeight()) || candidates[0] || null;
      if (!btn && scope !== doc) {
        const docCandidates = Array.from(doc.querySelectorAll(selectors)).filter(
          (el) => el && (!el.getAttribute || el.getAttribute("data-tiks-role") !== "caption")
        );
        btn = findActiveVideo(docCandidates, getViewportHeight()) || docCandidates[0] || null;
      }
      if (btn) {
        const clickable = (typeof btn.closest === "function" && btn.closest("button")) || btn;
        if (typeof clickable.click === "function") {
          clickable.click();
          emitToast("Caption (CC)");
          return true;
        }
      }

      const video = getActiveVideo();
      const tracks = video && video.textTracks;
      if (tracks && tracks.length > 0) {
        let nextShowing = true;
        for (let i = 0; i < tracks.length; i += 1) {
          if (tracks[i].mode === "showing") {
            nextShowing = false;
            break;
          }
        }
        for (let i = 0; i < tracks.length; i += 1) {
          tracks[i].mode = nextShowing ? "showing" : "hidden";
        }
        emitToast(nextShowing ? "Caption aktif" : "Caption nonaktif");
        return true;
      }

      emitToast("Caption tidak tersedia");
      return false;
    }

    function pauseOffscreenVideos() {
      if (!settings.autoPauseInactive) {
        return;
      }
      const vh = getViewportHeight();
      const videos = doc.querySelectorAll("video");
      for (const video of videos) {
        if (!video.paused && !isVideoInViewport(video, vh)) {
          try {
            video.pause();
          } catch (_err) {
            // Ignore detached video errors.
          }
        }
      }
    }

    window.addEventListener(
      "keydown",
      (ev) => {
        const action = classifyShortcut(ev);
        if (!action) {
          return;
        }

        if (action === "escape") {
          if (docEl.dataset.tiksSettingsOpen === "1") {
            stopEvent(ev);
            window.dispatchEvent(new CustomEvent("tiks:toggle-settings"));
            return;
          }
          if (docEl.dataset.tiksComments === "open") {
            stopEvent(ev);
            window.dispatchEvent(new CustomEvent("tiks:toggle-comments"));
            return;
          }
          if (docEl.dataset.tiksSidebar === "open") {
            stopEvent(ev);
            window.dispatchEvent(new CustomEvent("tiks:toggle-sidebar"));
            return;
          }
          const active = getDeepActiveElement(doc);
          if (active && typeof active.blur === "function" && isSingleEditableNode(active)) {
            active.blur();
          }
          return;
        }

        if (isEditableTarget(ev.target, doc)) {
          return;
        }

        if (action === "toggle-settings") {
          stopEvent(ev);
          window.dispatchEvent(new CustomEvent("tiks:toggle-settings"));
          return;
        }

        if (action === "nav-back") {
          stopEvent(ev);
          navigateBack();
          return;
        }

        // Prevent video shortcuts from leaking while settings overlay is open.
        if (docEl.dataset.tiksSettingsOpen === "1") {
          return;
        }

        switch (action) {
          case "next-video":
            stopEvent(ev);
            scrollToNeighborArticle(1);
            break;
          case "prev-video":
            stopEvent(ev);
            scrollToNeighborArticle(-1);
            break;
          case "toggle-play": {
            const media = getActiveMedia();
            if (!media) {
              break;
            }
            stopEvent(ev);
            if (media.paused) {
              const p = media.play();
              if (p && typeof p.catch === "function") {
                p.catch(() => {});
              }
            } else {
              media.pause();
            }
            break;
          }
          case "seek-back":
            stopEvent(ev);
            handleSeek(-5);
            break;
          case "seek-forward":
            stopEvent(ev);
            handleSeek(5);
            break;
          case "toggle-mute": {
            const media = getActiveMedia();
            if (!media) {
              break;
            }
            stopEvent(ev);
            media.muted = !media.muted;
            emitToast(media.muted ? "Mute" : "Suara aktif");
            break;
          }
          case "toggle-like":
            if (clickLikeOnActive()) {
              stopEvent(ev);
            }
            break;
          case "toggle-comments":
            stopEvent(ev);
            window.dispatchEvent(new CustomEvent("tiks:toggle-comments"));
            break;
          case "toggle-captions":
            stopEvent(ev);
            toggleCaptionsOnActive();
            break;
          case "toggle-sidebar":
            stopEvent(ev);
            window.dispatchEvent(new CustomEvent("tiks:toggle-sidebar"));
            break;
          case "focus-search":
            stopEvent(ev);
            focusSearchInput();
            break;
          case "cycle-speed": {
            stopEvent(ev);
            const nextRate = nextPlaybackRate(settings.playbackRate);
            const active = getActiveVideo();
            if (active) {
              active.playbackRate = nextRate;
            }
            if (window.TiksSettings && typeof window.TiksSettings.set === "function") {
              window.TiksSettings.set({ playbackRate: nextRate });
            } else {
              settings.playbackRate = nextRate;
            }
            emitToast(`Kecepatan ${nextRate}x`);
            break;
          }
          default:
            break;
        }
      },
      true
    );

    // Block TikTok's built-in Captions ("CC") hotkey from firing on C keyup/keypress.
    for (const type of ["keyup", "keypress"]) {
      window.addEventListener(
        type,
        (ev) => {
          if (
            !ev ||
            ev.ctrlKey ||
            ev.metaKey ||
            ev.altKey ||
            !ev.key ||
            ev.key.toLowerCase() !== "c"
          ) {
            return;
          }
          if (isEditableTarget(ev.target, doc)) {
            return;
          }
          stopEvent(ev);
        },
        true
      );
    }

    doc.addEventListener(
      "loadedmetadata",
      (ev) => {
        applySavedMediaProps(ev.target);
      },
      true
    );

    doc.addEventListener(
      "play",
      (ev) => {
        const target = ev.target;
        if (target && String(target.tagName || "").toLowerCase() === "video") {
          applySavedMediaProps(target);
          pauseOffscreenVideos();
        }
      },
      true
    );

    doc.addEventListener(
      "volumechange",
      (ev) => {
        if (applyingSavedProps) {
          return;
        }
        const media = ev.target;
        if (!media || String(media.tagName || "").toLowerCase() !== "video" || media.muted) {
          return;
        }
        const vol = Math.round(media.volume * 100) / 100;
        if (!Number.isFinite(vol)) {
          return;
        }
        if (volumeSaveTimer !== null) {
          window.clearTimeout(volumeSaveTimer);
        }
        volumeSaveTimer = window.setTimeout(() => {
          volumeSaveTimer = null;
          if (window.TiksSettings && typeof window.TiksSettings.set === "function") {
            window.TiksSettings.set({ savedVolume: vol });
          } else {
            settings.savedVolume = vol;
          }
        }, 300);
      },
      true
    );

    doc.addEventListener(
      "ended",
      (ev) => {
        if (!settings.autoScroll || docEl.dataset.tiksRoute !== "feed") {
          return;
        }
        const target = ev.target;
        if (!target || String(target.tagName || "").toLowerCase() !== "video") {
          return;
        }
        if (target === getActiveVideo()) {
          scrollToNeighborArticle(1);
        }
      },
      true
    );

    // Strictly visibilitychange (NO window.blur) so side-by-side playback stays active.
    doc.addEventListener("visibilitychange", () => {
      handleVisibilityAutoPause(
        doc.visibilityState,
        Boolean(settings.autoPauseInactive),
        doc.querySelectorAll("video, audio")
      );
    });

    window.addEventListener(
      "scroll",
      () => {
        if (!settings.autoPauseInactive || scrollPauseTimer !== null) {
          return;
        }
        scrollPauseTimer = window.setTimeout(() => {
          scrollPauseTimer = null;
          pauseOffscreenVideos();
        }, 180);
      },
      { passive: true }
    );
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    initPlaybackUx();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SPEED_STEPS,
      nextPlaybackRate,
      getDeepActiveElement,
      isEditableTarget,
      classifyShortcut,
      findActiveVideo,
      isVideoInViewport,
      handleVisibilityAutoPause,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
