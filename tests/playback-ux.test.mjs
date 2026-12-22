import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  SPEED_STEPS,
  nextPlaybackRate,
  isEditableTarget,
  classifyShortcut,
  findActiveVideo,
  isVideoInViewport,
  handleVisibilityAutoPause,
} = require("../extension/scripts/playback-ux.js");
const {
  LOCAL_STORAGE_KEY,
  isPhotoAutoSlideDisabled,
  shouldAllowSlideAdvance,
  guardSwiperInstance,
  stepActiveSwiper,
} = require("../extension/scripts/photo-slide-guard.js");

function fakeElement(tagName, opts = {}) {
  const attrs = opts.attrs || {};
  return {
    tagName: tagName.toUpperCase(),
    isContentEditable: Boolean(opts.isContentEditable),
    shadowRoot: opts.shadowRoot || null,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
    closest() {
      return opts.closestMatch || null;
    },
  };
}

function fakeMedia(rect, paused = false) {
  let pauseCount = 0;
  return {
    get paused() {
      return paused;
    },
    get pauseCount() {
      return pauseCount;
    },
    pause() {
      paused = true;
      pauseCount += 1;
    },
    getBoundingClientRect() {
      return rect;
    },
  };
}

test("isEditableTarget blocks inputs, contentEditable, roles, and shadow inputs", () => {
  assert.equal(isEditableTarget(fakeElement("input"), {}), true);
  assert.equal(isEditableTarget(fakeElement("textarea"), {}), true);
  assert.equal(isEditableTarget(fakeElement("select"), {}), true);
  assert.equal(isEditableTarget(fakeElement("div", { isContentEditable: true }), {}), true);
  assert.equal(isEditableTarget(fakeElement("div", { attrs: { contenteditable: "true" } }), {}), true);
  assert.equal(isEditableTarget(fakeElement("div", { attrs: { contenteditable: "" } }), {}), true);
  assert.equal(isEditableTarget(fakeElement("div", { attrs: { role: "textbox" } }), {}), true);
  assert.equal(isEditableTarget(fakeElement("span", { closestMatch: {} }), {}), true);

  const shadowInput = fakeElement("input");
  const shadowHost = fakeElement("div", { shadowRoot: { activeElement: shadowInput } });
  assert.equal(isEditableTarget(fakeElement("div"), { activeElement: shadowHost }), true);

  assert.equal(isEditableTarget(fakeElement("video"), { activeElement: fakeElement("body") }), false);
  assert.equal(isEditableTarget(null, null), false);
});

test("classifyShortcut maps required shortcuts and ignores browser combos", () => {
  assert.equal(classifyShortcut({ key: "j" }), "next-video");
  assert.equal(classifyShortcut({ key: "J" }), "next-video");
  assert.equal(classifyShortcut({ key: "ArrowDown" }), "next-video");
  assert.equal(classifyShortcut({ key: "k" }), "prev-video");
  assert.equal(classifyShortcut({ key: "ArrowUp" }), "prev-video");
  assert.equal(classifyShortcut({ key: " ", code: "Space" }), "toggle-play");
  assert.equal(classifyShortcut({ key: "ArrowLeft" }), "seek-back");
  assert.equal(classifyShortcut({ key: "ArrowRight" }), "seek-forward");
  assert.equal(classifyShortcut({ key: "m" }), "toggle-mute");
  assert.equal(classifyShortcut({ key: "l" }), "toggle-like");
  assert.equal(classifyShortcut({ key: "c" }), "toggle-comments");
  assert.equal(classifyShortcut({ key: "v" }), "toggle-captions");
  assert.equal(classifyShortcut({ key: "V" }), "toggle-captions");
  assert.equal(classifyShortcut({ key: "b" }), "toggle-sidebar");
  assert.equal(classifyShortcut({ key: "/" }), "focus-search");
  assert.equal(classifyShortcut({ key: "s" }), "cycle-speed");
  assert.equal(classifyShortcut({ key: "g" }), "toggle-settings");
  assert.equal(classifyShortcut({ key: "G" }), "toggle-settings");
  assert.equal(classifyShortcut({ key: ",", altKey: true }), null);
  assert.equal(classifyShortcut({ key: "ArrowLeft", altKey: true }), "nav-back");
  assert.equal(classifyShortcut({ key: "Escape" }), "escape");

  // Browser shortcuts must pass through untouched
  assert.equal(classifyShortcut({ key: "r", ctrlKey: true }), null);
  assert.equal(classifyShortcut({ key: "c", ctrlKey: true }), null);
  assert.equal(classifyShortcut({ key: "l", metaKey: true }), null);
  assert.equal(classifyShortcut({ key: "I", ctrlKey: true, shiftKey: true }), null);
  assert.equal(classifyShortcut(null), null);
});

test("nextPlaybackRate cycles through SPEED_STEPS cleanly", () => {
  assert.deepEqual(SPEED_STEPS, [1.0, 1.25, 1.5, 2.0]);
  assert.equal(nextPlaybackRate(1.0), 1.25);
  assert.equal(nextPlaybackRate(1.25), 1.5);
  assert.equal(nextPlaybackRate(1.5), 2.0);
  assert.equal(nextPlaybackRate(2.0), 1.0);
  assert.equal(nextPlaybackRate(1.1), 1.25);
  assert.equal(nextPlaybackRate(3.0), 1.0);
});

test("findActiveVideo and isVideoInViewport pick visible video inside viewport", () => {
  const vh = 668;
  const offTop = fakeMedia({ width: 420, height: 668, top: -700, bottom: -32 });
  const active = fakeMedia({ width: 420, height: 668, top: 0, bottom: 668 });
  const peekBottom = fakeMedia({ width: 420, height: 668, top: 600, bottom: 1268 });
  const zeroSize = fakeMedia({ width: 0, height: 0, top: 0, bottom: 0 });

  assert.equal(findActiveVideo([offTop, zeroSize, peekBottom, active], vh), active);
  assert.equal(findActiveVideo([offTop, zeroSize], vh), null);

  assert.equal(isVideoInViewport(active, vh), true);
  assert.equal(isVideoInViewport(offTop, vh), false);
  assert.equal(isVideoInViewport(peekBottom, vh), false);
  assert.equal(isVideoInViewport(zeroSize, vh), false);
});

test("handleVisibilityAutoPause pauses only when hidden and enabled", () => {
  const playing = fakeMedia({ width: 420, height: 668, top: 0, bottom: 668 }, false);
  const alreadyPaused = fakeMedia({ width: 420, height: 668, top: 0, bottom: 668 }, true);

  assert.deepEqual(handleVisibilityAutoPause("visible", true, [playing, alreadyPaused]), []);
  assert.equal(playing.pauseCount, 0);

  assert.deepEqual(handleVisibilityAutoPause("hidden", false, [playing, alreadyPaused]), []);
  assert.equal(playing.pauseCount, 0);

  const paused = handleVisibilityAutoPause("hidden", true, [playing, alreadyPaused]);
  assert.equal(paused.length, 1);
  assert.equal(paused[0], playing);
  assert.equal(playing.pauseCount, 1);
  assert.equal(alreadyPaused.pauseCount, 0);
});

test("photo-slide-guard blocks automatic advance while keeping manual advance working", () => {
  const storageOn = { getItem: (k) => (k === LOCAL_STORAGE_KEY ? "1" : null) };
  const storageOff = { getItem: (k) => (k === LOCAL_STORAGE_KEY ? "0" : null) };
  const storageEmpty = { getItem: () => null };

  assert.equal(isPhotoAutoSlideDisabled(storageEmpty), true);
  assert.equal(isPhotoAutoSlideDisabled(storageOn), true);
  assert.equal(isPhotoAutoSlideDisabled(storageOff), false);

  assert.equal(shouldAllowSlideAdvance(false, 1000, 0), true);
  assert.equal(shouldAllowSlideAdvance(true, 1000, 0), false);
  assert.equal(shouldAllowSlideAdvance(true, 1000, 600), true);
  assert.equal(shouldAllowSlideAdvance(true, 2000, 600), false);

  let stopCalls = 0;
  let startCalls = 0;
  let slideNextCalls = 0;
  let disabled = true;
  let lastInteraction = 0;
  let now = 5000;

  const swiper = {
    autoplay: {
      stop() {
        stopCalls += 1;
      },
      start() {
        startCalls += 1;
        return true;
      },
    },
    slideNext() {
      slideNextCalls += 1;
      return true;
    },
  };

  assert.equal(
    guardSwiperInstance(swiper, () => disabled, () => lastInteraction, () => now),
    true
  );
  // Second install is idempotent (still stops autoplay if disabled)
  assert.equal(
    guardSwiperInstance(swiper, () => disabled, () => lastInteraction, () => now),
    false
  );
  assert.equal(stopCalls, 2);

  // Blocked while disabled and no recent user interaction
  assert.equal(swiper.autoplay.start(), false);
  assert.equal(startCalls, 0);
  assert.equal(swiper.slideNext(), false);
  assert.equal(slideNextCalls, 0);

  // Allowed right after user interaction
  lastInteraction = 4800;
  assert.equal(swiper.slideNext(), true);
  assert.equal(slideNextCalls, 1);

  // Allowed when setting is turned off
  disabled = false;
  lastInteraction = 0;
  assert.equal(swiper.autoplay.start(), true);
  assert.equal(startCalls, 1);
  assert.equal(swiper.slideNext(), true);
  assert.equal(slideNextCalls, 2);
});

test("stepActiveSwiper advances and rewinds the most visible swiper instance", () => {
  const calls = [];
  const offscreen = {
    swiper: {
      slideNext: () => calls.push("off-next"),
      slidePrev: () => calls.push("off-prev"),
    },
    getBoundingClientRect: () => ({ width: 420, height: 600, top: -700, bottom: -100 }),
  };
  const visible = {
    swiper: {
      slideNext: () => calls.push("vis-next"),
      slidePrev: () => calls.push("vis-prev"),
    },
    getBoundingClientRect: () => ({ width: 420, height: 600, top: 20, bottom: 620 }),
  };

  assert.equal(stepActiveSwiper([offscreen, visible], 668, 1), true);
  assert.equal(stepActiveSwiper([offscreen, visible], 668, -1), true);
  assert.deepEqual(calls, ["vis-next", "vis-prev"]);
  assert.equal(stepActiveSwiper([offscreen], 668, 1), false);
});
