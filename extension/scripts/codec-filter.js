(function (root) {
  "use strict";

  const LOCAL_STORAGE_KEY = "tiks_codec_filter";
  const BLOCKED_CODEC_RE = /(?:^|[\s,;"'=/.])(?:vp0?9|av0?1)(?:$|[\s,;"'.\-])/i;
  const INSTALLED_FLAG = "__tiksCodecFilterInstalled";

  /**
   * Read the synchronous localStorage mirror so MAIN world matches user preference at t=0.
   * Any value other than "0" keeps the filter enabled by default.
   */
  function isCodecFilterEnabled(storage) {
    if (!storage || typeof storage.getItem !== "function") {
      return true;
    }
    try {
      return storage.getItem(LOCAL_STORAGE_KEY) !== "0";
    } catch (_err) {
      return true;
    }
  }

  function shouldBlockCodec(mime, enabled) {
    return Boolean(enabled) && typeof mime === "string" && BLOCKED_CODEC_RE.test(mime);
  }

  function installCodecFilter(env) {
    if (!env || env[INSTALLED_FLAG]) {
      return false;
    }

    const enabledNow = () => isCodecFilterEnabled(env.localStorage);

    for (const ctorName of ["MediaSource", "ManagedMediaSource"]) {
      const ctor = env[ctorName];
      if (ctor && typeof ctor.isTypeSupported === "function") {
        const origIsTypeSupported = ctor.isTypeSupported.bind(ctor);
        ctor.isTypeSupported = function isTypeSupported(mime) {
          if (shouldBlockCodec(mime, enabledNow())) {
            return false;
          }
          return origIsTypeSupported(mime);
        };
      }
    }

    if (
      env.HTMLMediaElement &&
      env.HTMLMediaElement.prototype &&
      typeof env.HTMLMediaElement.prototype.canPlayType === "function"
    ) {
      const origCanPlayType = env.HTMLMediaElement.prototype.canPlayType;
      env.HTMLMediaElement.prototype.canPlayType = function canPlayType(mime) {
        if (shouldBlockCodec(mime, enabledNow())) {
          return "";
        }
        return origCanPlayType.call(this, mime);
      };
    }

    const mc = env.navigator && env.navigator.mediaCapabilities;
    if (mc && typeof mc.decodingInfo === "function") {
      const origDecodingInfo = mc.decodingInfo.bind(mc);
      mc.decodingInfo = function decodingInfo(config) {
        const contentType = config && config.video && config.video.contentType;
        if (shouldBlockCodec(contentType, enabledNow())) {
          return Promise.resolve({
            supported: false,
            smooth: false,
            powerEfficient: false,
          });
        }
        return origDecodingInfo(config);
      };
    }

    try {
      Object.defineProperty(env, INSTALLED_FLAG, {
        value: true,
        configurable: true,
      });
    } catch (_err) {
      env[INSTALLED_FLAG] = true;
    }

    return true;
  }

  if (typeof window !== "undefined") {
    installCodecFilter(window);
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      LOCAL_STORAGE_KEY,
      BLOCKED_CODEC_RE,
      isCodecFilterEnabled,
      shouldBlockCodec,
      installCodecFilter,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
