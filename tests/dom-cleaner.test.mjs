import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DISTRACTION_E2E,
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
} = require("../extension/scripts/dom-cleaner.js");

function fakeEl(attrs = {}, dataset = {}) {
  return {
    dataset: { ...dataset },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
  };
}

test("classifyRoute maps TikTok paths accurately", () => {
  assert.equal(classifyRoute("/"), "feed");
  assert.equal(classifyRoute("/foryou"), "feed");
  assert.equal(classifyRoute("/foryou/"), "feed");
  assert.equal(classifyRoute("/following"), "feed");
  assert.equal(classifyRoute("/following/"), "feed");
  assert.equal(classifyRoute("/search"), "search");
  assert.equal(classifyRoute("/search/user?q=test"), "search");
  assert.equal(classifyRoute("/@creator"), "profile");
  assert.equal(classifyRoute("/@creator/"), "profile");
  assert.equal(classifyRoute("/@creator/video/7401234567890"), "video");
  assert.equal(classifyRoute("/t/ZS123456/"), "video");
  assert.equal(classifyRoute("/messages"), "messages");
  assert.equal(classifyRoute("/messages?u=1"), "messages");
  assert.equal(classifyRoute("/explore"), "other");
});

test("resolveRoute keeps feed route while FYP comments briefly change URL to /video/ or /photo/", () => {
  assert.equal(classifyRoute("/@creator/photo/7401234567890"), "video");
  assert.equal(resolveRoute("/@creator/video/123456", true), "feed");
  assert.equal(resolveRoute("/@creator/video/123456", false), "video");
  assert.equal(resolveRoute("/@creator/photo/7401234567890", true), "feed");
  assert.equal(resolveRoute("/@creator/photo/7401234567890", false), "video");
  assert.equal(resolveRoute("/@creator", true), "profile");
  assert.equal(resolveRoute("/foryou", false), "feed");
});

test("isDistractionElement flags distractions and protects core navigation", () => {
  for (const e2e of DISTRACTION_E2E) {
    assert.equal(isDistractionElement(fakeEl({ "data-e2e": e2e })), true, `expected distraction for ${e2e}`);
  }

  assert.equal(isDistractionElement(fakeEl({ href: "/live" })), true);
  assert.equal(isDistractionElement(fakeEl({ href: "/explore?tab=1" })), true);
  assert.equal(isDistractionElement(fakeEl({ href: "/friends" })), true);
  assert.equal(isDistractionElement(fakeEl({ href: "/upload" })), true);
  assert.equal(isDistractionElement(fakeEl({ href: "/tiktokstudio/upload" })), true);

  for (const e2e of CORE_KEEP_E2E) {
    assert.equal(isDistractionElement(fakeEl({ "data-e2e": e2e })), false, `must keep core element ${e2e}`);
  }

  assert.equal(isDistractionElement(fakeEl({ href: "/foryou" })), false);
  assert.equal(isDistractionElement(fakeEl({ href: "/following" })), false);
  assert.equal(isDistractionElement(fakeEl({ href: "/search?q=live" })), false);
  assert.equal(isDistractionElement(fakeEl({ href: "/messages" })), false);
  assert.equal(isDistractionElement(fakeEl({ href: "/@me" })), false);

  // Core data-e2e always wins even if href looks unusual
  assert.equal(isDistractionElement(fakeEl({ "data-e2e": "nav-foryou", href: "/explore" })), false);
  assert.equal(isDistractionElement(null), false);
});

test("toggleDatasetState switches between two states cleanly", () => {
  const docEl = { dataset: { tiksSidebar: "collapsed" } };
  assert.equal(toggleDatasetState(docEl, "tiksSidebar", "open", "collapsed"), "open");
  assert.equal(docEl.dataset.tiksSidebar, "open");
  assert.equal(toggleDatasetState(docEl, "tiksSidebar", "open", "collapsed"), "collapsed");
  assert.equal(docEl.dataset.tiksSidebar, "collapsed");

  const emptyEl = { dataset: {} };
  assert.equal(toggleDatasetState(emptyEl, "tiksComments", "open", "collapsed"), "collapsed");
});

test("toggleCaptionExpand toggles data-tiks-expanded attribute", () => {
  const el = fakeEl();
  assert.equal(toggleCaptionExpand(el), true);
  assert.equal(el.dataset.tiksExpanded, "1");
  assert.equal(toggleCaptionExpand(el), false);
  assert.equal(el.dataset.tiksExpanded, undefined);
});

test("isSafeToHideContainer prevents blanking root or content wrappers in narrow windows", () => {
  const body = { tagName: "BODY", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 380 }) };
  const docEl = { tagName: "HTML", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 380 }) };
  const doc = { body, documentElement: docEl };

  assert.equal(isSafeToHideContainer(null, doc, 380, "sidebar"), false);
  assert.equal(isSafeToHideContainer(body, doc, 380, "sidebar"), false);
  assert.equal(isSafeToHideContainer(docEl, doc, 380, "topbar"), false);
  assert.equal(isSafeToHideContainer({ tagName: "DIV", id: "app", querySelector: () => null, getBoundingClientRect: () => ({ width: 380 }) }, doc, 380, "sidebar"), false);
  assert.equal(isSafeToHideContainer({ tagName: "MAIN", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 300 }) }, doc, 1280, "sidebar"), false);
  assert.equal(isSafeToHideContainer({ tagName: "DIV", id: "", querySelector: (sel) => (sel.includes("video") ? {} : null), getBoundingClientRect: () => ({ width: 240 }) }, doc, 1280, "sidebar"), false);
  assert.equal(isSafeToHideContainer({ tagName: "DIV", id: "", querySelector: (sel) => (sel.includes("explore-item-list") ? {} : null), getBoundingClientRect: () => ({ width: 320 }) }, doc, 380, "sidebar"), false);

  // Regression: non-nav wrapper >= 85% of a narrow mobile-sized viewport must NOT be hidden as sidebar
  assert.equal(
    isSafeToHideContainer(
      { tagName: "DIV", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 360 }) },
      doc,
      380,
      "sidebar"
    ),
    false
  );

  // Legitimate sidebar containers remain allowed
  assert.equal(
    isSafeToHideContainer(
      { tagName: "DIV", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 240 }) },
      doc,
      1280,
      "sidebar"
    ),
    true
  );
  assert.equal(
    isSafeToHideContainer(
      { tagName: "NAV", id: "", querySelector: () => null, getBoundingClientRect: () => ({ width: 220 }) },
      doc,
      460,
      "sidebar"
    ),
    true
  );
});

function createNode(tagName, attrs = {}, rect = { width: 0, height: 0 }) {
  const classes = new Set();
  const node = {
    tagName: tagName.toUpperCase(),
    id: attrs.id || "",
    attrs: { ...attrs },
    children: [],
    parentElement: null,
    _rect: { ...rect },
    classList: {
      add(cls) {
        classes.add(cls);
      },
      contains(cls) {
        return classes.has(cls);
      },
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(this.attrs, name) ? this.attrs[name] : null;
    },
    setAttribute(name, value) {
      this.attrs[name] = String(value);
      if (name === "id") this.id = String(value);
    },
    removeAttribute(name) {
      delete this.attrs[name];
      if (name === "id") this.id = "";
    },
    getBoundingClientRect() {
      return { ...this._rect };
    },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    matches(selector) {
      return selector.split(",").some((raw) => {
        const s = raw.trim();
        if (!s) return false;
        if (
          s === "video" ||
          s === "main" ||
          s === "article" ||
          s === "nav" ||
          s === "aside" ||
          s === "header" ||
          s === "li" ||
          s === "h2" ||
          s === "div"
        ) {
          return this.tagName.toLowerCase() === s;
        }
        if (s.startsWith(".")) {
          return this.classList.contains(s.slice(1));
        }
        const attrMatch = s.match(/^([a-z0-9]+)?\[([a-z0-9-]+)(?:(\^)?="([^"]+)")?\]$/i);
        if (attrMatch) {
          const [, tag, attr, prefix, val] = attrMatch;
          if (tag && this.tagName.toLowerCase() !== tag.toLowerCase()) return false;
          const actual = this.getAttribute(attr);
          if (actual === null) return false;
          if (val === undefined) return true;
          return prefix ? actual.startsWith(val) : actual === val;
        }
        return false;
      });
    },
    querySelectorAll(selector) {
      const results = [];
      const walk = (curr) => {
        for (const child of curr.children) {
          if (child.matches(selector)) results.push(child);
          walk(child);
        }
      };
      walk(this);
      return results;
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null;
    },
    closest(selector) {
      let curr = this;
      while (curr) {
        if (curr.matches(selector)) return curr;
        curr = curr.parentElement;
      }
      return null;
    },
  };
  return node;
}

test("findSidebarContainer preserves sidebar wrapper when display:none yields 0x0 rect", () => {
  const docEl = createNode("html", {}, { width: 427, height: 571 });
  const body = createNode("body", {}, { width: 427, height: 571 });
  const app = createNode("div", { id: "app" }, { width: 427, height: 571 });
  const flexRow = createNode("div", {}, { width: 427, height: 571 });
  const sidebarStatic = createNode("div", {}, { width: 72, height: 571 });
  const sidebarFixed = createNode("div", {}, { width: 72, height: 571 });
  const navForYou = createNode("a", { "data-e2e": "nav-foryou" }, { width: 40, height: 23 });
  const navFollowing = createNode("a", { "data-e2e": "nav-following" }, { width: 40, height: 23 });
  const main = createNode("main", { id: "main-content-homepage_hot" }, { width: 420, height: 571 });
  const video = createNode("video", {}, { width: 427, height: 571 });

  docEl.appendChild(body);
  body.appendChild(app);
  app.appendChild(flexRow);
  flexRow.appendChild(sidebarStatic);
  sidebarStatic.appendChild(sidebarFixed);
  sidebarFixed.appendChild(navForYou);
  sidebarFixed.appendChild(navFollowing);
  flexRow.appendChild(main);
  main.appendChild(video);

  const doc = {
    body,
    documentElement: docEl,
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };

  assert.equal(findSidebarContainer(doc, 427), sidebarStatic);
  assert.equal(isZeroRect({ width: 0, height: 0 }), true);
  assert.equal(isZeroRect({ width: 72, height: 571 }), false);

  // Simulate minimal.css applying display: none !important to sidebarStatic
  sidebarStatic.setAttribute("data-tiks-role", "sidebar");
  sidebarStatic._rect = { width: 0, height: 0 };
  sidebarFixed._rect = { width: 0, height: 0 };
  navForYou._rect = { width: 0, height: 0 };
  navFollowing._rect = { width: 0, height: 0 };

  assert.equal(findSidebarContainer(doc, 427), sidebarStatic);
  assert.notEqual(findSidebarContainer(doc, 427), flexRow);
  assert.notEqual(findSidebarContainer(doc, 427), app);
});

test("markActionBars targets anchoring-engagement-vertical and clears anchoring-chrome-host", () => {
  const body = createNode("body", {}, { width: 427, height: 571 });
  const main = createNode("main", { id: "main-content-homepage_hot" }, { width: 420, height: 571 });
  const playerCol = createNode("div", { "data-e2e": "anchoring-player-column" }, { width: 443, height: 571 });
  const chromeHost = createNode(
    "div",
    { "data-e2e": "anchoring-chrome-host", "data-tiks-role": "action-bar" },
    { width: 425, height: 479 }
  );
  const contentsWrap = createNode("div", {}, { width: 0, height: 0 });
  const verticalBar = createNode(
    "div",
    { "data-e2e": "anchoring-engagement-vertical" },
    { width: 48, height: 198 }
  );
  const section = createNode("section", {}, { width: 34, height: 198 });
  const likeIcon = createNode("div", { "data-e2e": "like-icon" }, { width: 34, height: 42 });
  const commentIcon = createNode("div", { "data-e2e": "comment-icon" }, { width: 34, height: 42 });

  body.appendChild(main);
  main.appendChild(playerCol);
  playerCol.appendChild(chromeHost);
  chromeHost.appendChild(contentsWrap);
  contentsWrap.appendChild(verticalBar);
  verticalBar.appendChild(section);
  section.appendChild(likeIcon);
  section.appendChild(commentIcon);

  const doc = {
    body,
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };

  markActionBars(doc);

  assert.equal(verticalBar.getAttribute("data-tiks-role"), "action-bar");
  assert.equal(chromeHost.getAttribute("data-tiks-role"), null);
});

test("hideDistractionWithWrapper hides h2 and single wrapper div without touching core nav", () => {
  const docEl = createNode("html");
  const body = createNode("body");
  const sidebar = createNode("div", { "data-tiks-role": "sidebar" });
  const navList = createNode("div");

  const forYouWrap = createNode("div");
  const forYouH2 = createNode("h2");
  const forYouLink = createNode("a", { "data-e2e": "nav-foryou" });
  forYouH2.appendChild(forYouLink);
  forYouWrap.appendChild(forYouH2);

  const followingWrap = createNode("div");
  const followingH2 = createNode("h2");
  const followingLink = createNode("a", { "data-e2e": "nav-following" });
  followingH2.appendChild(followingLink);
  followingWrap.appendChild(followingH2);

  const exploreWrap = createNode("div");
  const exploreH2 = createNode("h2");
  const exploreLink = createNode("a", { "data-e2e": "nav-explore" });
  exploreH2.appendChild(exploreLink);
  exploreWrap.appendChild(exploreH2);

  docEl.appendChild(body);
  body.appendChild(sidebar);
  sidebar.appendChild(navList);
  navList.appendChild(forYouWrap);
  navList.appendChild(followingWrap);
  navList.appendChild(exploreWrap);

  const doc = { body, documentElement: docEl };

  hideDistractionWithWrapper(exploreLink, doc);

  assert.equal(exploreLink.classList.contains("tiks-hidden"), true);
  assert.equal(exploreH2.classList.contains("tiks-hidden"), true);
  assert.equal(exploreWrap.classList.contains("tiks-hidden"), true);

  assert.equal(forYouWrap.classList.contains("tiks-hidden"), false);
  assert.equal(forYouH2.classList.contains("tiks-hidden"), false);
  assert.equal(followingWrap.classList.contains("tiks-hidden"), false);
  assert.equal(navList.classList.contains("tiks-hidden"), false);
  assert.equal(sidebar.classList.contains("tiks-hidden"), false);
});

test("hasFeedReadyContent waits for both media and sidebar hydration unless dialog is shown", () => {
  const emptyDoc = createNode("body");
  emptyDoc.appendChild(createNode("div", { id: "app" }));
  assert.equal(hasFeedReadyContent(emptyDoc), false);
  assert.equal(hasFeedReadyContent(null), false);

  // Media mounted while left sidebar skeleton is still unhydrated -> still loading
  const videoOnlyDoc = createNode("body");
  videoOnlyDoc.appendChild(createNode("video"));
  assert.equal(hasFeedReadyContent(videoOnlyDoc), false);

  const navOnlyDoc = createNode("body");
  navOnlyDoc.appendChild(createNode("a", { "data-e2e": "nav-foryou" }));
  assert.equal(hasFeedReadyContent(navOnlyDoc), false);

  // Media + hydrated nav/sidebar -> ready
  const videoWithNavDoc = createNode("body");
  videoWithNavDoc.appendChild(createNode("video"));
  videoWithNavDoc.appendChild(createNode("a", { "data-e2e": "nav-foryou" }));
  assert.equal(hasFeedReadyContent(videoWithNavDoc), true);

  const feedVideoWithSidebarDoc = createNode("body");
  feedVideoWithSidebarDoc.appendChild(createNode("section", { "data-e2e": "feed-video" }));
  feedVideoWithSidebarDoc.appendChild(createNode("div", { "data-tiks-role": "sidebar" }));
  assert.equal(hasFeedReadyContent(feedVideoWithSidebarDoc), true);

  const swiperWithNavDoc = createNode("body");
  const swiperNode = createNode("div");
  swiperNode.classList.add("swiper");
  swiperWithNavDoc.appendChild(swiperNode);
  swiperWithNavDoc.appendChild(createNode("a", { "data-e2e": "nav-foryou" }));
  assert.equal(hasFeedReadyContent(swiperWithNavDoc), true);

  // Login / verification dialog bypasses wait immediately
  const dialogDoc = createNode("body");
  dialogDoc.appendChild(createNode("div", { role: "dialog" }));
  assert.equal(hasFeedReadyContent(dialogDoc), true);
});

test("shouldShowBackButton only enables back button on non-feed routes", () => {
  assert.equal(shouldShowBackButton("feed"), false);
  assert.equal(shouldShowBackButton(""), false);
  assert.equal(shouldShowBackButton(null), false);

  assert.equal(shouldShowBackButton("profile"), true);
  assert.equal(shouldShowBackButton("search"), true);
  assert.equal(shouldShowBackButton("video"), true);
  assert.equal(shouldShowBackButton("messages"), true);
  assert.equal(shouldShowBackButton("other"), true);
});

test("navigateBack uses history.back when possible and falls back to /foryou", () => {
  let backCalls = 0;
  let assignTarget = null;
  const winWithHistory = {
    history: {
      length: 3,
      back() {
        backCalls += 1;
      },
    },
    location: {
      assign(url) {
        assignTarget = url;
      },
    },
  };

  assert.equal(navigateBack(winWithHistory), "back");
  assert.equal(backCalls, 1);
  assert.equal(assignTarget, null);

  let fallbackTarget = null;
  const winNoHistory = {
    history: {
      length: 1,
      back() {
        throw new Error("should not call back when length <= 1");
      },
    },
    location: {
      assign(url) {
        fallbackTarget = url;
      },
    },
  };

  assert.equal(navigateBack(winNoHistory), "foryou");
  assert.equal(fallbackTarget, "/foryou");

  assert.equal(navigateBack(null), "noop");
});

test("findTopBarContainers never hides search drawer or header containing search input", () => {
  const docEl = createNode("html", {}, { width: 420, height: 668 });
  const body = createNode("body", {}, { width: 420, height: 668 });

  const searchDrawer = createNode("header", { "data-tiks-role": "topbar" }, { width: 320, height: 80 });
  const searchBox = createNode("div", { "data-e2e": "search-box" }, { width: 280, height: 40 });
  const searchInput = createNode("input", { "data-e2e": "search-user-input" }, { width: 240, height: 32 });
  searchBox.appendChild(searchInput);
  searchDrawer.appendChild(searchBox);

  const promoHeader = createNode("header", {}, { width: 420, height: 56 });
  const logo = createNode("div", { "data-e2e": "tiktok-logo" }, { width: 96, height: 32 });
  promoHeader.appendChild(logo);

  docEl.appendChild(body);
  body.appendChild(searchDrawer);
  body.appendChild(promoHeader);

  const doc = {
    body,
    documentElement: docEl,
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };

  const found = findTopBarContainers(doc, 420);
  assert.equal(found.includes(searchDrawer), false);
  assert.equal(found.includes(promoHeader), true);
});

test("findCommentsDrawerContainer detects signed-out comments sibling next to player column", () => {
  const docEl = createNode("html", {}, { width: 420, height: 668 });
  const body = createNode("body", {}, { width: 420, height: 668 });
  const row = createNode("div", {}, { width: 420, height: 668 });
  const playerCol = createNode("div", { "data-e2e": "anchoring-player-column" }, { width: 120, height: 668 });
  const video = createNode("video", {}, { width: 120, height: 220 });
  const commentsPanel = createNode("div", {}, { width: 300, height: 668 });
  commentsPanel.textContent = "Comments 103 Log in to comment";

  docEl.appendChild(body);
  body.appendChild(row);
  playerCol.appendChild(video);
  row.appendChild(playerCol);
  row.appendChild(commentsPanel);

  const doc = {
    body,
    documentElement: docEl,
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };

  const found = findCommentsDrawerContainer(doc, 420);
  assert.equal(found, commentsPanel);
  assert.notEqual(found, playerCol);
});
