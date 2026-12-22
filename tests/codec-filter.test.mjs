import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  LOCAL_STORAGE_KEY,
  isCodecFilterEnabled,
  shouldBlockCodec,
  installCodecFilter,
} = require("../extension/scripts/codec-filter.js");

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

test("shouldBlockCodec rejects VP9 and AV1 MIME types when enabled", () => {
  const blocked = [
    'video/mp4; codecs="av01.0.08M.08"',
    'video/mp4; codecs="av01.0.04M.08, mp4a.40.2"',
    'video/webm; codecs="vp9"',
    'video/webm; codecs="vp09.00.41.08"',
    'video/webm; codecs="vp09.02.10.10, opus"',
    "video/vp9",
    "video/av1",
    'VIDEO/MP4; CODECS="AV01.0.05M.08"',
  ];

  for (const mime of blocked) {
    assert.equal(shouldBlockCodec(mime, true), true, `expected block for: ${mime}`);
    assert.equal(shouldBlockCodec(mime, false), false, `expected pass when disabled: ${mime}`);
  }
});

test("shouldBlockCodec allows H.264, HEVC, VP8, audio-only, and invalid inputs", () => {
  const allowed = [
    'video/mp4; codecs="avc1.640028"',
    'video/mp4; codecs="avc1.4D401F, mp4a.40.2"',
    'video/mp4; codecs="hev1.1.6.L93.B0"',
    'video/mp4; codecs="hvc1.1.6.L93.B0"',
    'video/webm; codecs="vp8"',
    'audio/webm; codecs="opus"',
    'audio/mp4; codecs="mp4a.40.2"',
    "",
    null,
    undefined,
    123,
  ];

  for (const mime of allowed) {
    assert.equal(shouldBlockCodec(mime, true), false, `expected allow for: ${String(mime)}`);
  }
});

test("isCodecFilterEnabled defaults to true unless explicitly '0'", () => {
  assert.equal(isCodecFilterEnabled(null), true);
  assert.equal(isCodecFilterEnabled(createMemoryStorage()), true);
  assert.equal(isCodecFilterEnabled(createMemoryStorage({ [LOCAL_STORAGE_KEY]: "1" })), true);
  assert.equal(isCodecFilterEnabled(createMemoryStorage({ [LOCAL_STORAGE_KEY]: "0" })), false);

  const brokenStorage = {
    getItem() {
      throw new Error("SecurityError");
    },
  };
  assert.equal(isCodecFilterEnabled(brokenStorage), true);
});

test("installCodecFilter wraps media APIs, honors live localStorage toggle, and is idempotent", async () => {
  const storage = createMemoryStorage({ [LOCAL_STORAGE_KEY]: "1" });
  const env = {
    localStorage: storage,
    MediaSource: {
      isTypeSupported: (mime) => Boolean(mime),
    },
    ManagedMediaSource: {
      isTypeSupported: (mime) => Boolean(mime),
    },
    HTMLMediaElement: {
      prototype: {
        canPlayType: (mime) => (mime ? "probably" : ""),
      },
    },
    navigator: {
      mediaCapabilities: {
        decodingInfo: async () => ({ supported: true, smooth: true, powerEfficient: true }),
      },
    },
  };

  assert.equal(installCodecFilter(env), true);
  assert.equal(installCodecFilter(env), false);

  assert.equal(env.MediaSource.isTypeSupported('video/mp4; codecs="av01.0.08M.08"'), false);
  assert.equal(env.ManagedMediaSource.isTypeSupported('video/webm; codecs="vp09.00.41.08"'), false);
  assert.equal(env.MediaSource.isTypeSupported('video/mp4; codecs="avc1.640028"'), true);

  assert.equal(env.HTMLMediaElement.prototype.canPlayType('video/webm; codecs="vp9"'), "");
  assert.equal(env.HTMLMediaElement.prototype.canPlayType('video/mp4; codecs="avc1.4D401F"'), "probably");

  const blockedCap = await env.navigator.mediaCapabilities.decodingInfo({
    type: "media-source",
    video: { contentType: 'video/mp4; codecs="av01.0.08M.08"' },
  });
  assert.deepEqual(blockedCap, { supported: false, smooth: false, powerEfficient: false });

  const h264Cap = await env.navigator.mediaCapabilities.decodingInfo({
    type: "media-source",
    video: { contentType: 'video/mp4; codecs="avc1.640028"' },
  });
  assert.deepEqual(h264Cap, { supported: true, smooth: true, powerEfficient: true });

  // Dynamic toggle off via localStorage mirror
  storage.setItem(LOCAL_STORAGE_KEY, "0");
  assert.equal(env.MediaSource.isTypeSupported('video/mp4; codecs="av01.0.08M.08"'), true);
  assert.equal(env.HTMLMediaElement.prototype.canPlayType('video/webm; codecs="vp9"'), "probably");
});
