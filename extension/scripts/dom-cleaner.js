(function (root) {
  "use strict";

  const DISTRACTION_E2E = Object.freeze([
    "nav-explore",
    "nav-live",
    "nav-friends",
    "nav-upload",
    "upload-icon",
    "nav-short-drama",
    "copyright",
    "suggest-accounts",
    "suggested-accounts",
    "get-app-button",
    "get-coins",
  ]);

  const DISTRACTION_HREF_PREFIXES = Object.freeze([
    "/live",
    "/explore",
    "/friends",
    "/upload",
    "/tiktokstudio",
    "/coin",
    "/download",
  ]);

  const CORE_KEEP_E2E = Object.freeze([
    "nav-foryou",
    "nav-following",
    "nav-search",
    "nav-search-icon",
    "nav-profile",
    "nav-inbox",
    "nav-messages",
    "nav-more-menu",
    "search-box",
    "search-box-button",
    "search-user-input",
    "top-login-button",
  ]);

  const CORE_NAV_SELECTOR = [
    '[data-e2e="nav-foryou"]',
    '[data-e2e="nav-following"]',
    '[data-e2e="nav-profile"]',
    '[data-e2e="nav-inbox"]',
    '[data-e2e="nav-messages"]',
    '[data-e2e="nav-search"]',
    '[data-e2e="nav-search-icon"]',
    '[data-e2e="nav-more-menu"]',
    '[data-e2e="top-login-button"]',
    '[data-e2e="tiktok-logo"]',
  ].join(", ");

  const PROTECTED_IDS = new Set(["app", "__next", "main-content-homepage_hot"]);
  const PROTECTED_TAGS = new Set(["html", "body", "main", "article", "video"]);
  const MAIN_CONTENT_SELECTOR = [
    "video",
    "main",
    "article",
    '[data-e2e="recommend-list-item-container"]',
    '[data-e2e="explore-item-list"]',
    '[data-e2e="explore-hero-section"]',
    '[data-e2e="search-card-desc"]',
    '[data-e2e="user-post-item-list"]',
  ].join(", ");

  const CORE_KEEP_SET = new Set(CORE_KEEP_E2E);
  const DISTRACTION_E2E_SET = new Set(DISTRACTION_E2E);

  const DISTRACTION_SELECTOR = [
    ...DISTRACTION_E2E.map((id) => `[data-e2e="${id}"]`),
    ...DISTRACTION_HREF_PREFIXES.flatMap((prefix) => [
      `a[href="${prefix}"]`,
      `a[href^="${prefix}/"]`,
      `a[href^="${prefix}?"]`,
    ]),
  ].join(", ");

  const CAPTION_SELECTOR = [
    '[data-e2e="video-desc"]',
    '[data-e2e="browse-video-desc"]',
    '[data-e2e="new-desc-span"]',
    '[data-e2e^="desc-span-"]',
  ].join(", ");

  const COMMENT_ANCHOR_SELECTOR = [
    '[data-e2e="comment-list"]',
    '[data-e2e="browse-comment-list"]',
    '[data-e2e="comment-input"]',
    '[data-e2e="comment-level-1"]',
    '[data-e2e="comment-item"]',
    '[data-e2e="comment-post"]',
    '[data-e2e="comment-username-1"]',
    '[data-e2e="comment-like-icon"]',
    '[data-e2e="comment-reply-1"]',
  ].join(", ");

  const COMMENT_BUTTON_SELECTOR = [
    '[data-e2e="comment-icon"]',
    '[data-e2e="browse-comment-icon"]',
    'button[aria-label*="comment" i]',
  ].join(", ");

  const TOPBAR_ANCHOR_SELECTOR = [
    '[data-e2e="tiktok-logo"]',
    '[data-e2e="explore-category-chip"]',
  ].join(", ");

  const SEARCH_UI_SELECTOR = '[data-e2e="search-user-input"], [data-e2e="search-box"], input[type="search"]';

  const ACTION_BAR_ANCHOR_SELECTOR = '[data-e2e="like-icon"], [data-e2e="comment-icon"]';

  const SIDEBAR_PEER_NAV_SELECTOR =
    '[data-e2e="nav-following"], [data-e2e="nav-explore"], [data-e2e="nav-live"], [data-e2e="nav-profile"], [data-e2e="nav-search"], a[href^="/following"], a[href^="/explore"]';

  const COMMENT_CLOSE_SELECTOR = '[data-e2e="browse-close"], button[aria-label*="close" i]';

  const FEED_MEDIA_SELECTOR = 'video, [data-e2e="feed-video"], .swiper';
  const FEED_SHELL_READY_SELECTOR = '[data-tiks-role="sidebar"], [data-e2e="nav-foryou"], a[href="/foryou"]';

  function hasFeedReadyContent(doc) {
    if (!doc || typeof doc.querySelector !== "function") {
      return false;
    }
    if (doc.querySelector('[role="dialog"]')) {
      return true;
    }
    return Boolean(doc.querySelector(FEED_MEDIA_SELECTOR)) && Boolean(doc.querySelector(FEED_SHELL_READY_SELECTOR));
  }

  function shouldShowBackButton(route) {
    return typeof route === "string" && route.length > 0 && route !== "feed";
  }

  function navigateBack(win) {
    if (
      win &&
      win.history &&
      typeof win.history.back === "function" &&
      win.history.length > 1
    ) {
      win.history.back();
      return "back";
    }
    if (win && win.location && typeof win.location.assign === "function") {
      win.location.assign("/foryou");
      return "foryou";
    }
    return "noop";
  }

  function normalizePath(pathname) {
    if (typeof pathname !== "string" || pathname.length === 0) {
      return "/";
    }
    const clean = pathname.split("?")[0].split("#")[0];
    return clean.length > 0 ? clean : "/";
  }

  function classifyRoute(pathname) {
    const p = normalizePath(pathname);
    if (p === "/" || p === "/foryou" || p === "/foryou/" || p === "/following" || p === "/following/") {
      return "feed";
    }
    if (p === "/search" || p.startsWith("/search/")) {
      return "search";
    }
    if (/^\/@[^/]+\/(?:video|photo)\//.test(p) || p.startsWith("/t/")) {
      return "video";
    }
    if (/^\/@[^/]+\/?$/.test(p)) {
      return "profile";
    }
    if (p === "/messages" || p.startsWith("/messages/")) {
      return "messages";
    }
    return "other";
  }

  function resolveRoute(pathname, hasFeedRoot) {
    const base = classifyRoute(pathname);
    if (hasFeedRoot && (base === "feed" || base === "video")) {
      return "feed";
    }
    return base;
  }

  function isCoreHref(href) {
    if (typeof href !== "string" || href.length === 0) {
      return false;
    }
    const path = normalizePath(href);
    return (
      path === "/" ||
      path === "/foryou" ||
      path.startsWith("/foryou/") ||
      path === "/following" ||
      path.startsWith("/following/") ||
      path === "/search" ||
      path.startsWith("/search/") ||
      path === "/messages" ||
      path.startsWith("/messages/") ||
      path.startsWith("/@")
    );
  }

  function matchesDistractionHref(href) {
    if (typeof href !== "string" || href.length === 0) {
      return false;
    }
    const path = normalizePath(href);
    return DISTRACTION_HREF_PREFIXES.some(
      (prefix) => path === prefix || path.startsWith(`${prefix}/`)
    );
  }

  function isDistractionElement(el) {
    if (!el || typeof el.getAttribute !== "function") {
      return false;
    }
    const e2e = el.getAttribute("data-e2e");
    if (e2e && CORE_KEEP_SET.has(e2e)) {
      return false;
    }
    const href = el.getAttribute("href");
    if (href && isCoreHref(href)) {
      return false;
    }
    if (e2e && DISTRACTION_E2E_SET.has(e2e)) {
      return true;
    }
    if (href && matchesDistractionHref(href)) {
      return true;
    }
    return false;
  }

  /**
   * Safety guard preventing layout/root wrappers from being misclassified as hideable
   * sidebar or topbar containers (especially in narrow portrait windows ~360-480px).
   */
  function hasProtectedChild(node) {
    if (!node || typeof node.querySelector !== "function") {
      return false;
    }
    return Boolean(node.querySelector(CORE_NAV_SELECTOR)) || Boolean(node.querySelector(MAIN_CONTENT_SELECTOR));
  }

  function hideDistractionWithWrapper(el, doc) {
    if (!el || !el.classList || typeof el.classList.add !== "function") {
      return;
    }
    el.classList.add("tiks-hidden");

    const itemBox = typeof el.closest === "function" ? el.closest("li, h2") : null;
    if (itemBox && itemBox.classList && !hasProtectedChild(itemBox)) {
      itemBox.classList.add("tiks-hidden");
    }

    const anchor = itemBox || el;
    const parent = anchor.parentElement;
    if (!parent || !parent.classList) {
      return;
    }
    const parentTag = parent.tagName ? String(parent.tagName).toLowerCase() : "";
    const isRoot = doc && (parent === doc.body || parent === doc.documentElement);
    const isSidebar =
      typeof parent.getAttribute === "function" && parent.getAttribute("data-tiks-role") === "sidebar";
    const singleChild = Boolean(parent.children && parent.children.length === 1);
    if (
      parentTag === "div" &&
      !isRoot &&
      parent.id !== "app" &&
      !isSidebar &&
      singleChild &&
      !hasProtectedChild(parent)
    ) {
      parent.classList.add("tiks-hidden");
    }
  }

  function isSafeToHideContainer(node, doc, viewportWidth, kind) {
    if (!node) {
      return false;
    }
    if (doc && (node === doc.body || node === doc.documentElement)) {
      return false;
    }
    if (node.id && PROTECTED_IDS.has(node.id)) {
      return false;
    }
    const tag = node.tagName ? String(node.tagName).toLowerCase() : "";
    if (PROTECTED_TAGS.has(tag)) {
      return false;
    }
    if (typeof node.querySelector === "function" && node.querySelector(MAIN_CONTENT_SELECTOR)) {
      return false;
    }
    if (kind === "sidebar") {
      const isSemantic = tag === "nav" || tag === "aside";
      if (!isSemantic && typeof node.getBoundingClientRect === "function" && viewportWidth > 0) {
        const rect = node.getBoundingClientRect();
        if (rect && rect.width >= viewportWidth * 0.85) {
          return false;
        }
      }
    }
    return true;
  }

  function toggleDatasetState(docEl, key, a, b) {
    if (!docEl || !docEl.dataset || !key) {
      return b;
    }
    const current = docEl.dataset[key];
    const next = current === b ? a : b;
    docEl.dataset[key] = next;
    return next;
  }

  function toggleCaptionExpand(el) {
    if (!el || !el.dataset) {
      return false;
    }
    if (el.dataset.tiksExpanded === "1") {
      delete el.dataset.tiksExpanded;
      return false;
    }
    el.dataset.tiksExpanded = "1";
    return true;
  }

  function getViewportWidth() {
    if (typeof window === "undefined") {
      return 1280;
    }
    return window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1280;
  }

  function findActiveCommentButton(doc) {
    const candidates = Array.from(doc.querySelectorAll(COMMENT_BUTTON_SELECTOR));
    if (candidates.length === 0) {
      return null;
    }
    const vh = typeof window !== "undefined" ? window.innerHeight || 800 : 800;
    const center = vh / 2;
    let best = null;
    let bestScore = Infinity;

    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      if (rect.bottom < 0 || rect.top > vh) {
        continue;
      }
      const dist = Math.abs((rect.top + rect.bottom) / 2 - center);
      if (dist < bestScore) {
        bestScore = dist;
        best = el;
      }
    }
    return best || candidates[0];
  }

  function isZeroRect(rect) {
    return !rect || (rect.width === 0 && rect.height === 0);
  }

  function hasMainSibling(node, doc) {
    if (!node || !node.parentElement) {
      return false;
    }
    const parent = node.parentElement;
    if (doc && (parent === doc.body || parent === doc.documentElement)) {
      return false;
    }
    return typeof parent.querySelector === "function" && Boolean(parent.querySelector(MAIN_CONTENT_SELECTOR));
  }

  function findSidebarContainer(doc, viewportWidth) {
    const vw = typeof viewportWidth === "number" ? viewportWidth : getViewportWidth();
    const anchor = doc.querySelector('[data-e2e="nav-foryou"], a[href="/foryou"]');
    if (!anchor) {
      const existing = Array.from(doc.querySelectorAll('[data-tiks-role="sidebar"]'));
      for (const el of existing) {
        if (isSafeToHideContainer(el, doc, vw, "sidebar")) {
          return el;
        }
      }
      return null;
    }

    let node = anchor.parentElement;
    let best = null;
    while (node && node !== doc.body && node !== doc.documentElement) {
      if (!isSafeToHideContainer(node, doc, vw, "sidebar")) {
        break;
      }
      const rect =
        typeof node.getBoundingClientRect === "function"
          ? node.getBoundingClientRect()
          : { width: 0, height: 0 };
      const tag = node.tagName ? node.tagName.toLowerCase() : "";
      const isSemantic = tag === "nav" || tag === "aside";
      const navHits =
        typeof node.querySelectorAll === "function"
          ? node.querySelectorAll(SIDEBAR_PEER_NAV_SELECTOR).length
          : 0;
      const alreadyTagged =
        typeof node.getAttribute === "function" && node.getAttribute("data-tiks-role") === "sidebar";

      if (isZeroRect(rect)) {
        const insideTagged =
          typeof node.closest === "function" && Boolean(node.closest('[data-tiks-role="sidebar"]'));
        if ((isSemantic || navHits >= 1) && (alreadyTagged || hasMainSibling(node, doc) || insideTagged)) {
          best = node;
        }
      } else if (isSemantic && rect.width <= 380) {
        best = node;
      } else if (rect.width > 0 && rect.width <= 380 && rect.height >= 240 && navHits >= 1) {
        best = node;
      }
      node = node.parentElement;
    }
    return best;
  }

  function findTopBarContainers(doc, viewportWidth) {
    const vw = typeof viewportWidth === "number" ? viewportWidth : getViewportWidth();
    const found = new Set();

    function containsSearchUi(el) {
      return Boolean(el && typeof el.querySelector === "function" && el.querySelector(SEARCH_UI_SELECTOR));
    }

    const existingTopbars = doc.querySelectorAll('[data-tiks-role="topbar"]');
    for (const el of existingTopbars) {
      if (typeof el.closest === "function" && el.closest('[data-tiks-role="sidebar"]')) {
        continue;
      }
      if (containsSearchUi(el)) {
        continue;
      }
      if (isSafeToHideContainer(el, doc, vw, "topbar")) {
        found.add(el);
      }
    }

    const semanticHeaders = doc.querySelectorAll('header, [role="banner"]');
    for (const el of semanticHeaders) {
      if (typeof el.closest === "function" && el.closest('[data-tiks-role="sidebar"]')) {
        continue;
      }
      if (containsSearchUi(el)) {
        continue;
      }
      if (isSafeToHideContainer(el, doc, vw, "topbar")) {
        const rect = el.getBoundingClientRect();
        if (rect.height <= 120) {
          found.add(el);
        }
      }
    }

    const anchors = doc.querySelectorAll(TOPBAR_ANCHOR_SELECTOR);
    for (const anchor of anchors) {
      if (typeof anchor.closest === "function" && anchor.closest('[data-tiks-role="sidebar"]')) {
        continue;
      }
      let node = anchor;
      let candidate = null;
      while (node && node !== doc.body && node !== doc.documentElement) {
        if (!isSafeToHideContainer(node, doc, vw, "topbar") || containsSearchUi(node)) {
          break;
        }
        const rect = node.getBoundingClientRect();
        const style = typeof window !== "undefined" && window.getComputedStyle ? window.getComputedStyle(node) : null;
        const pos = style ? style.position : "";
        if (rect.top <= 12 && rect.height > 0 && rect.height <= 104 && (pos === "fixed" || pos === "sticky" || rect.width >= vw * 0.6)) {
          candidate = node;
        }
        node = node.parentElement;
      }
      if (candidate) {
        found.add(candidate);
      }
    }

    return Array.from(found);
  }

  function looksLikeCommentsPanel(node) {
    if (!node) {
      return false;
    }
    if (typeof node.querySelector === "function") {
      if (node.querySelector(COMMENT_ANCHOR_SELECTOR)) {
        return true;
      }
      if (node.querySelector('[data-e2e*="comment" i]') && !node.querySelector('[data-e2e="comment-icon"]')) {
        return true;
      }
    }
    const text = typeof node.textContent === "string" ? node.textContent.slice(0, 240) : "";
    if (/^\s*(Comments|Komentar)\b/i.test(text) || /Log in to comment/i.test(text)) {
      return true;
    }
    return false;
  }

  function findCommentsDrawerContainer(doc, viewportWidth) {
    const vw = typeof viewportWidth === "number" ? viewportWidth : getViewportWidth();

    // Strategy 1: direct sibling of anchoring-player-column (works signed-in & signed-out)
    const playerCol = doc.querySelector('[data-e2e="anchoring-player-column"]');
    if (playerCol && playerCol.parentElement && playerCol.parentElement.children) {
      for (const sib of Array.from(playerCol.parentElement.children)) {
        if (sib === playerCol) {
          continue;
        }
        if (!isSafeToHideContainer(sib, doc, vw, "comments")) {
          continue;
        }
        const rect =
          typeof sib.getBoundingClientRect === "function"
            ? sib.getBoundingClientRect()
            : { width: 0, height: 0 };
        const alreadyTagged =
          typeof sib.getAttribute === "function" && sib.getAttribute("data-tiks-role") === "comments-drawer";
        if (
          ((isZeroRect(rect) && alreadyTagged) || (rect.width >= 140 && rect.height >= 200)) &&
          looksLikeCommentsPanel(sib)
        ) {
          return sib;
        }
      }
    }

    // Strategy 2: fallback anchor climb (e.g. /video/... routes)
    const anchor = doc.querySelector(COMMENT_ANCHOR_SELECTOR);
    if (!anchor) {
      return null;
    }

    let node = anchor;
    let best = anchor;
    while (node && node !== doc.body && node !== doc.documentElement) {
      if (!isSafeToHideContainer(node, doc, vw, "comments")) {
        break;
      }
      const rect = node.getBoundingClientRect();
      const alreadyTagged =
        typeof node.getAttribute === "function" && node.getAttribute("data-tiks-role") === "comments-drawer";
      if (isZeroRect(rect)) {
        if (alreadyTagged) {
          best = node;
        }
      } else if (rect.width >= 160 && rect.height >= 160) {
        best = node;
      }
      node = node.parentElement;
    }
    return best;
  }

  function markActionBars(doc) {
    const validBars = new Set();

    const verticalBars = doc.querySelectorAll('[data-e2e="anchoring-engagement-vertical"]');
    for (const el of verticalBars) {
      el.setAttribute("data-tiks-role", "action-bar");
      validBars.add(el);
    }

    const anchors = doc.querySelectorAll(ACTION_BAR_ANCHOR_SELECTOR);
    for (const anchor of anchors) {
      if (typeof anchor.closest === "function" && anchor.closest('[data-e2e="anchoring-engagement-vertical"]')) {
        continue;
      }
      let node = anchor.parentElement;
      let bar = null;
      while (node && node !== doc.body && node !== doc.documentElement) {
        if (typeof node.getAttribute === "function" && node.getAttribute("data-e2e") === "anchoring-chrome-host") {
          break;
        }
        if (typeof node.querySelector === "function" && node.querySelector("video, main")) {
          break;
        }
        const rect = node.getBoundingClientRect();
        if (rect.width > 0 && rect.width <= 100 && rect.height >= 120) {
          bar = node;
        }
        node = node.parentElement;
      }
      if (bar) {
        bar.setAttribute("data-tiks-role", "action-bar");
        validBars.add(bar);
      }
    }

    const existing = doc.querySelectorAll('[data-tiks-role="action-bar"]');
    for (const el of existing) {
      if (!validBars.has(el)) {
        el.removeAttribute("data-tiks-role");
      }
    }
  }

  function ensureSidebarFooterSlot(doc, sidebar) {
    if (!sidebar) {
      return;
    }
    let slot = doc.getElementById("tiks-sidebar-footer-slot");
    if (!slot) {
      slot = doc.createElement("div");
      slot.id = "tiks-sidebar-footer-slot";
      slot.setAttribute("data-tiks-role", "sidebar-footer-slot");
    }
    if (slot.parentElement !== sidebar) {
      sidebar.appendChild(slot);
    }
  }

  function ensureControls(doc, docEl, onToggleSidebar) {
    if (!doc.body) {
      return null;
    }

    let btn = doc.querySelector(".tiks-sidebar-toggle");
    if (!btn) {
      btn = doc.createElement("button");
      btn.type = "button";
      btn.className = "tiks-sidebar-toggle";
      btn.setAttribute("aria-label", "Toggle sidebar (B)");
      btn.setAttribute("title", "Sidebar (B)");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">' +
        '<line x1="4" y1="7" x2="20" y2="7"></line>' +
        '<line x1="4" y1="12" x2="20" y2="12"></line>' +
        '<line x1="4" y1="17" x2="20" y2="17"></line>' +
        "</svg>";
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onToggleSidebar();
      });
      doc.body.appendChild(btn);
    }

    let backdrop = doc.querySelector(".tiks-sidebar-backdrop");
    if (!backdrop) {
      backdrop = doc.createElement("div");
      backdrop.className = "tiks-sidebar-backdrop";
      backdrop.setAttribute("aria-hidden", "true");
      backdrop.addEventListener("click", () => {
        docEl.dataset.tiksSidebar = "collapsed";
        btn.setAttribute("aria-expanded", "false");
      });
      doc.body.appendChild(backdrop);
    }

    let backBtn = doc.querySelector(".tiks-back-btn");
    if (!backBtn) {
      backBtn = doc.createElement("button");
      backBtn.type = "button";
      backBtn.className = "tiks-back-btn";
      backBtn.setAttribute("aria-label", "Kembali");
      backBtn.setAttribute("title", "Kembali");
      backBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<polyline points="15 18 9 12 15 6"></polyline>' +
        "</svg>";
      backBtn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        navigateBack(window);
      });
      doc.body.appendChild(backBtn);
    }

    const isOpen = docEl.dataset.tiksSidebar === "open";
    btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    return btn;
  }

  function hasTextSelection(win) {
    if (!win || typeof win.getSelection !== "function") {
      return false;
    }
    const sel = win.getSelection();
    return Boolean(sel && String(sel).trim().length > 0);
  }

  function initDomCleaner() {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }
    const doc = document;
    const docEl = doc.documentElement;
    if (!docEl || docEl.dataset.tiksDomCleanerInit === "1") {
      return;
    }
    docEl.dataset.tiksDomCleanerInit = "1";

    let lastPathname = "";
    let rafPending = false;
    let observer = null;
    let loadingFallbackTimer = null;
    let lastCommentsOpenAt = 0;

    function clearLoadingState() {
      if (loadingFallbackTimer !== null) {
        window.clearTimeout(loadingFallbackTimer);
        loadingFallbackTimer = null;
      }
      if (docEl.dataset.tiksLoading) {
        delete docEl.dataset.tiksLoading;
      }
    }

    function syncRoute() {
      const pathname = window.location ? window.location.pathname : "/";
      const hasFeedRoot = Boolean(doc.getElementById("main-content-homepage_hot"));
      const nextRoute = resolveRoute(pathname, hasFeedRoot);
      if (pathname !== lastPathname || docEl.dataset.tiksRoute !== nextRoute) {
        lastPathname = pathname;
        docEl.dataset.tiksRoute = nextRoute;
      }
    }

    function findCommentsCloseButton(drawer) {
      if (!drawer || typeof drawer.querySelector !== "function") {
        return null;
      }
      const explicit = drawer.querySelector(COMMENT_CLOSE_SELECTOR);
      if (explicit) {
        return explicit;
      }
      if (typeof drawer.getBoundingClientRect !== "function" || typeof drawer.querySelectorAll !== "function") {
        return null;
      }
      const drawerRect = drawer.getBoundingClientRect();
      const buttons = drawer.querySelectorAll('button, [role="button"]');
      let best = null;
      let bestRight = -Infinity;
      for (const btn of buttons) {
        if (!btn.querySelector || !btn.querySelector("svg")) {
          continue;
        }
        const rect = btn.getBoundingClientRect();
        if (
          rect.width > 0 &&
          rect.width <= 52 &&
          rect.height > 0 &&
          rect.height <= 52 &&
          rect.top - drawerRect.top >= -4 &&
          rect.top - drawerRect.top <= 72 &&
          rect.right > bestRight
        ) {
          best = btn;
          bestRight = rect.right;
        }
      }
      return best;
    }

    function markDistractions() {
      if (!doc.body) {
        return;
      }
      const candidates = doc.querySelectorAll(DISTRACTION_SELECTOR);
      for (const el of candidates) {
        if (!isDistractionElement(el)) {
          continue;
        }
        hideDistractionWithWrapper(el, doc);
      }
    }

    function markCaptions() {
      const nodes = doc.querySelectorAll(CAPTION_SELECTOR);
      for (const node of nodes) {
        const e2e = node.getAttribute("data-e2e") || "";
        const target = e2e.startsWith("desc-span-") && node.parentElement ? node.parentElement : node;
        if (target.closest('[data-tiks-role="caption"]')) {
          continue;
        }
        if (target === doc.body || target === docEl) {
          continue;
        }
        target.setAttribute("data-tiks-role", "caption");
      }
    }

    function clearStaleRole(role, validSet) {
      const existing = doc.querySelectorAll(`[data-tiks-role="${role}"]`);
      for (const el of existing) {
        if (!validSet.has(el)) {
          el.removeAttribute("data-tiks-role");
        }
      }
    }

    function scanDom() {
      rafPending = false;
      syncRoute();
      if (!doc.body) {
        return;
      }

      const vw = getViewportWidth();
      ensureControls(doc, docEl, () => {
        window.dispatchEvent(new CustomEvent("tiks:toggle-sidebar"));
      });

      markDistractions();

      // Re-validate previously tagged sidebar so narrowing the window can never hide root wrappers.
      for (const el of doc.querySelectorAll('[data-tiks-role="sidebar"]')) {
        if (!isSafeToHideContainer(el, doc, vw, "sidebar")) {
          el.removeAttribute("data-tiks-role");
        }
      }

      const sidebar = findSidebarContainer(doc);
      const validSidebars = new Set();
      if (sidebar) {
        validSidebars.add(sidebar);
        sidebar.setAttribute("data-tiks-role", "sidebar");
        ensureSidebarFooterSlot(doc, sidebar);
      }
      clearStaleRole("sidebar", validSidebars);

      const topbars = findTopBarContainers(doc);
      const validTopbars = new Set(topbars);
      for (const bar of topbars) {
        bar.setAttribute("data-tiks-role", "topbar");
      }
      clearStaleRole("topbar", validTopbars);

      const drawer = findCommentsDrawerContainer(doc);
      const validDrawers = new Set();
      if (drawer) {
        validDrawers.add(drawer);
        drawer.setAttribute("data-tiks-role", "comments-drawer");
      }
      clearStaleRole("comments-drawer", validDrawers);
      if (!drawer && docEl.dataset.tiksComments === "open" && Date.now() - lastCommentsOpenAt > 600) {
        docEl.dataset.tiksComments = "collapsed";
      }

      markActionBars(doc);
      markCaptions();

      if (docEl.dataset.tiksLoading === "1") {
        if (
          docEl.dataset.tiksMinimal !== "1" ||
          docEl.dataset.tiksRoute !== "feed" ||
          hasFeedReadyContent(doc)
        ) {
          clearLoadingState();
        }
      }
    }

    function scheduleScan() {
      if (rafPending) {
        return;
      }
      rafPending = true;
      if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(scanDom);
      } else {
        window.setTimeout(scanDom, 16);
      }
    }

    function syncSidebarAria() {
      const btn = doc.querySelector(".tiks-sidebar-toggle");
      if (btn) {
        btn.setAttribute("aria-expanded", docEl.dataset.tiksSidebar === "open" ? "true" : "false");
      }
    }

    window.addEventListener("tiks:toggle-sidebar", () => {
      toggleDatasetState(docEl, "tiksSidebar", "open", "collapsed");
      syncSidebarAria();
    });

    window.addEventListener("tiks:toggle-comments", () => {
      const wasOpen = docEl.dataset.tiksComments === "open";
      if (wasOpen) {
        const active = doc.activeElement;
        if (active && typeof active.blur === "function" && active.closest('[data-tiks-role="comments-drawer"]')) {
          active.blur();
        }
        const drawer = doc.querySelector('[data-tiks-role="comments-drawer"]');
        const closeBtn = findCommentsCloseButton(drawer);
        docEl.dataset.tiksComments = "collapsed";
        if (closeBtn && typeof closeBtn.click === "function") {
          closeBtn.click();
        }
        return;
      }
      const existingDrawer = doc.querySelector('[data-tiks-role="comments-drawer"]');
      if (!existingDrawer) {
        const commentBtn = findActiveCommentButton(doc);
        if (commentBtn) {
          const clickable =
            (typeof commentBtn.closest === "function" && commentBtn.closest("button")) || commentBtn;
          if (typeof clickable.click === "function") {
            clickable.click();
          }
        }
      }
      docEl.dataset.tiksComments = "open";
      lastCommentsOpenAt = Date.now();
      scheduleScan();
    });

    window.addEventListener("tiks:settings-changed", () => {
      syncSidebarAria();
      scheduleScan();
    });

    window.addEventListener("resize", scheduleScan);
    window.addEventListener("popstate", scheduleScan);
    window.addEventListener("hashchange", scheduleScan);

    doc.addEventListener(
      "click",
      (ev) => {
        const target = ev.target;
        if (!target || typeof target.closest !== "function") {
          return;
        }

        if (target.closest('[data-e2e="comment-icon"], [data-e2e="browse-comment-icon"], button[aria-label*="comment" i]')) {
          docEl.dataset.tiksComments = "open";
          lastCommentsOpenAt = Date.now();
          scheduleScan();
          return;
        }

        const closeBtn = target.closest(COMMENT_CLOSE_SELECTOR);
        if (closeBtn && (closeBtn.getAttribute("data-e2e") === "browse-close" || closeBtn.closest('[data-tiks-role="comments-drawer"]'))) {
          docEl.dataset.tiksComments = "collapsed";
          return;
        }

        const activeDrawer = target.closest('[data-tiks-role="comments-drawer"]');
        if (activeDrawer) {
          const headerCloseBtn = findCommentsCloseButton(activeDrawer);
          if (headerCloseBtn && (target === headerCloseBtn || (headerCloseBtn.contains && headerCloseBtn.contains(target)))) {
            docEl.dataset.tiksComments = "collapsed";
            return;
          }
        }

        if (docEl.dataset.tiksMinimal === "1" && docEl.dataset.tiksCompactCaption === "1") {
          const caption = target.closest('[data-tiks-role="caption"]');
          if (caption && !target.closest("a, button") && !hasTextSelection(window)) {
            toggleCaptionExpand(caption);
          }
        }
      },
      true
    );

    function startObserver() {
      scanDom();
      if (observer || typeof MutationObserver === "undefined" || !doc.body) {
        return;
      }
      observer = new MutationObserver(() => {
        scheduleScan();
      });
      observer.observe(doc.body, {
        childList: true,
        subtree: true,
      });
    }

    syncRoute();
    if (
      docEl.dataset.tiksMinimal === "1" &&
      docEl.dataset.tiksRoute === "feed" &&
      !hasFeedReadyContent(doc)
    ) {
      docEl.dataset.tiksLoading = "1";
      loadingFallbackTimer = window.setTimeout(clearLoadingState, 2500);
    }
    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", startObserver, { once: true });
    } else {
      startObserver();
    }
  }

  if (typeof window !== "undefined") {
    initDomCleaner();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      DISTRACTION_E2E,
      DISTRACTION_HREF_PREFIXES,
      CORE_KEEP_E2E,
      classifyRoute,
      resolveRoute,
      isDistractionElement,
      hideDistractionWithWrapper,
      isSafeToHideContainer,
      isZeroRect,
      findSidebarContainer,
      findTopBarContainers,
      findCommentsDrawerContainer,
      markActionBars,
      hasFeedReadyContent,
      shouldShowBackButton,
      navigateBack,
      toggleDatasetState,
      toggleCaptionExpand,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
