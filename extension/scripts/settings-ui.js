(function (root) {
  "use strict";

  const SETTINGS_CONTROLS = Object.freeze([
    {
      key: "minimalMode",
      label: "Mode Tampilan Minimalis",
      desc: "Sembunyikan distraksi & topbar di luar Search",
    },
    {
      key: "codecFilterVp9Av1",
      label: "Filter Codec VP9/AV1 (HW H.264/HEVC)",
      desc: "Wajib untuk hardware decode Intel HD 520",
      needsReload: true,
    },
    {
      key: "disableHeavyCss",
      label: "Matikan Efek CSS Berat",
      desc: "Hilangkan blur & animasi dekoratif mahal",
    },
    {
      key: "autoPauseInactive",
      label: "Auto-Pause Saat Jendela Tersembunyi",
      desc: "Tetap jalan saat side-by-side",
    },
    {
      key: "autoScroll",
      label: "Auto-Scroll ke Video Berikutnya",
      desc: "Lanjut otomatis saat video selesai",
    },
    {
      key: "disablePhotoAutoSlide",
      label: "Matikan Auto-Slide VT Foto",
      desc: "Musik latar tetap berjalan",
    },
    {
      key: "compactCaption",
      label: "Ringkas Caption (Maks 2 Baris)",
      desc: "Klik caption untuk melihat penuh",
    },
    {
      key: "sidebarCollapsed",
      label: "Sidebar Tertutup Saat Buka App",
      desc: "Akses lewat tombol ☰ atau shortcut B",
    },
    {
      key: "commentsDrawerCollapsed",
      label: "Komentar Tertutup Saat Buka App",
      desc: "Buka lewat tombol komentar atau shortcut C",
    },
  ]);

  const SHORTCUT_HINTS = Object.freeze([
    { key: "J / K / ↑ / ↓", label: "Video berikut / sebelumnya" },
    { key: "Space", label: "Play / Pause" },
    { key: "← / →", label: "Mundur / maju 5 detik (atau geser foto)" },
    { key: "M", label: "Mute / Unmute" },
    { key: "L", label: "Like video aktif" },
    { key: "C", label: "Buka / tutup komentar" },
    { key: "V", label: "Toggle Caption / Subtitle (CC)" },
    { key: "B", label: "Buka / tutup sidebar" },
    { key: "/", label: "Fokus kolom Search" },
    { key: "S", label: "Kecepatan 1x / 1.25x / 1.5x / 2x" },
    { key: "Alt+←", label: "Kembali ke halaman sebelumnya" },
    { key: "G", label: "Buka / tutup Pengaturan tiks" },
    { key: "Esc", label: "Tutup panel / overlay aktif" },
  ]);

  const OVERLAY_CSS = `
    :host {
      all: initial;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    }

    .tiks-toast {
      position: fixed;
      left: 50%;
      bottom: 84px;
      transform: translateX(-50%) translateY(8px);
      z-index: 2147483500;
      padding: 8px 14px;
      border-radius: 999px;
      background: rgba(18, 18, 22, 0.92);
      border: 1px solid rgba(255, 255, 255, 0.16);
      color: #f4f4f6;
      font-size: 13px;
      font-weight: 500;
      line-height: 1.2;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.14s ease, transform 0.14s ease;
    }

    .tiks-toast.is-visible {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }

    .tiks-overlay {
      position: fixed;
      inset: 0;
      z-index: 2147483400;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 12px;
      background: rgba(0, 0, 0, 0.62);
      box-sizing: border-box;
    }

    .tiks-overlay.is-open {
      display: flex;
      pointer-events: auto;
    }

    .tiks-panel {
      width: min(380px, calc(100vw - 24px));
      max-height: calc(100dvh - 32px);
      display: flex;
      flex-direction: column;
      background: #141418;
      color: #f2f2f5;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 14px;
      box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);
      overflow: hidden;
      box-sizing: border-box;
    }

    .tiks-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 14px 16px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }

    .tiks-title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      letter-spacing: 0.01em;
    }

    .tiks-close {
      width: 30px;
      height: 30px;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 8px;
      background: transparent;
      color: #d8d8df;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
    }

    .tiks-close:hover {
      background: rgba(255, 255, 255, 0.08);
    }

    .tiks-body {
      padding: 12px 16px 16px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .tiks-reload-banner {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      background: rgba(254, 44, 85, 0.14);
      border: 1px solid rgba(254, 44, 85, 0.38);
      font-size: 12px;
      color: #ffdce3;
    }

    .tiks-reload-banner.is-visible {
      display: flex;
    }

    .tiks-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 0;
      cursor: pointer;
    }

    .tiks-row-text {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .tiks-row-label {
      font-size: 13px;
      font-weight: 500;
      color: #f2f2f5;
    }

    .tiks-row-desc {
      font-size: 11px;
      color: #9b9ba6;
      line-height: 1.3;
    }

    .tiks-switch {
      appearance: none;
      position: relative;
      flex-shrink: 0;
      width: 38px;
      height: 22px;
      margin: 0;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .tiks-switch::after {
      content: "";
      position: absolute;
      top: 3px;
      left: 3px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #fff;
      transition: transform 0.15s ease;
    }

    .tiks-switch:checked {
      background: #fe2c55;
    }

    .tiks-switch:checked::after {
      transform: translateX(16px);
    }

    .tiks-section-title {
      margin: 8px 0 2px;
      padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #9b9ba6;
    }

    .tiks-shortcuts {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 6px 10px;
      font-size: 12px;
      align-items: center;
    }

    .tiks-kbd {
      display: inline-block;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      color: #e6e6ec;
      white-space: nowrap;
    }

    .tiks-shortcut-label {
      color: #c2c2cc;
    }

    .tiks-footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      padding: 12px 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      background: #101014;
    }

    .tiks-btn {
      padding: 7px 12px;
      border-radius: 8px;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: rgba(255, 255, 255, 0.06);
      color: #f2f2f5;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }

    .tiks-btn:hover {
      background: rgba(255, 255, 255, 0.12);
    }

    .tiks-btn-primary {
      background: #fe2c55;
      border-color: #fe2c55;
      color: #fff;
    }

    .tiks-btn-primary:hover {
      background: #e12248;
    }
  `;

  function initSettingsUi() {
    if (typeof window === "undefined" || typeof document === "undefined") {
      return;
    }
    const doc = document;
    const docEl = doc.documentElement;
    if (!docEl || docEl.dataset.tiksSettingsUiInit === "1") {
      return;
    }
    docEl.dataset.tiksSettingsUiInit = "1";

    let host = null;
    let shadow = null;
    let overlayEl = null;
    let reloadBannerEl = null;
    let toastEl = null;
    let toastTimer = null;
    let initialCodecFilter = null;
    let slotObserver = null;
    const inputs = new Map();

    function getCurrentSettings() {
      if (window.TiksSettings && typeof window.TiksSettings.get === "function") {
        return window.TiksSettings.get();
      }
      return {};
    }

    function showToast(message) {
      ensureShadowUi();
      if (!toastEl || !message) {
        return;
      }
      toastEl.textContent = String(message);
      toastEl.classList.add("is-visible");
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        toastTimer = null;
        if (toastEl) {
          toastEl.classList.remove("is-visible");
        }
      }, 1500);
    }

    function syncControls(settings) {
      if (!settings) {
        return;
      }
      if (initialCodecFilter === null && typeof settings.codecFilterVp9Av1 === "boolean") {
        initialCodecFilter = settings.codecFilterVp9Av1;
      }
      for (const ctrl of SETTINGS_CONTROLS) {
        const input = inputs.get(ctrl.key);
        if (input) {
          input.checked = Boolean(settings[ctrl.key]);
        }
      }
      if (reloadBannerEl && initialCodecFilter !== null) {
        const changed = Boolean(settings.codecFilterVp9Av1) !== initialCodecFilter;
        reloadBannerEl.classList.toggle("is-visible", changed);
      }
    }

    function ensureShadowUi() {
      if (host) {
        if (!host.isConnected && doc.body) {
          doc.body.appendChild(host);
        }
        return;
      }
      if (!doc.body) {
        return;
      }
      host = doc.getElementById("tiks-settings-host");
      if (!host) {
        host = doc.createElement("div");
        host.id = "tiks-settings-host";
        doc.body.appendChild(host);
      }
      shadow = host.shadowRoot || host.attachShadow({ mode: "open" });

      const style = doc.createElement("style");
      style.textContent = OVERLAY_CSS;

      toastEl = doc.createElement("div");
      toastEl.className = "tiks-toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");

      overlayEl = doc.createElement("div");
      overlayEl.className = "tiks-overlay";
      overlayEl.addEventListener("click", (ev) => {
        if (ev.target === overlayEl) {
          setOverlayOpen(false);
        }
      });

      const panel = doc.createElement("div");
      panel.className = "tiks-panel";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-label", "Pengaturan tiks");

      const header = doc.createElement("div");
      header.className = "tiks-header";
      const title = doc.createElement("h2");
      title.className = "tiks-title";
      title.textContent = "Pengaturan tiks";
      const closeBtn = doc.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "tiks-close";
      closeBtn.setAttribute("aria-label", "Tutup pengaturan");
      closeBtn.textContent = "×";
      closeBtn.addEventListener("click", () => setOverlayOpen(false));
      header.appendChild(title);
      header.appendChild(closeBtn);

      const body = doc.createElement("div");
      body.className = "tiks-body";

      reloadBannerEl = doc.createElement("div");
      reloadBannerEl.className = "tiks-reload-banner";
      const reloadText = doc.createElement("span");
      reloadText.textContent = "Filter codec diubah. Muat ulang agar berlaku penuh.";
      const reloadBtn = doc.createElement("button");
      reloadBtn.type = "button";
      reloadBtn.className = "tiks-btn tiks-btn-primary";
      reloadBtn.textContent = "Reload Halaman";
      reloadBtn.addEventListener("click", () => {
        window.location.reload();
      });
      reloadBannerEl.appendChild(reloadText);
      reloadBannerEl.appendChild(reloadBtn);
      body.appendChild(reloadBannerEl);

      for (const ctrl of SETTINGS_CONTROLS) {
        const row = doc.createElement("label");
        row.className = "tiks-row";

        const textWrap = doc.createElement("span");
        textWrap.className = "tiks-row-text";
        const label = doc.createElement("span");
        label.className = "tiks-row-label";
        label.textContent = ctrl.label;
        const desc = doc.createElement("span");
        desc.className = "tiks-row-desc";
        desc.textContent = ctrl.desc;
        textWrap.appendChild(label);
        textWrap.appendChild(desc);

        const toggle = doc.createElement("input");
        toggle.type = "checkbox";
        toggle.className = "tiks-switch";
        toggle.addEventListener("change", () => {
          const patch = { [ctrl.key]: toggle.checked };
          if (window.TiksSettings && typeof window.TiksSettings.set === "function") {
            window.TiksSettings.set(patch).then((next) => {
              syncControls(next);
            });
          }
        });

        inputs.set(ctrl.key, toggle);
        row.appendChild(textWrap);
        row.appendChild(toggle);
        body.appendChild(row);
      }

      const shortcutTitle = doc.createElement("div");
      shortcutTitle.className = "tiks-section-title";
      shortcutTitle.textContent = "Shortcut Keyboard";
      body.appendChild(shortcutTitle);

      const grid = doc.createElement("div");
      grid.className = "tiks-shortcuts";
      for (const item of SHORTCUT_HINTS) {
        const kbd = doc.createElement("kbd");
        kbd.className = "tiks-kbd";
        kbd.textContent = item.key;
        const desc = doc.createElement("span");
        desc.className = "tiks-shortcut-label";
        desc.textContent = item.label;
        grid.appendChild(kbd);
        grid.appendChild(desc);
      }
      body.appendChild(grid);

      const footer = doc.createElement("div");
      footer.className = "tiks-footer";
      const resetBtn = doc.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "tiks-btn";
      resetBtn.textContent = "Reset ke Default";
      resetBtn.addEventListener("click", () => {
        if (window.TiksSettings && typeof window.TiksSettings.reset === "function") {
          window.TiksSettings.reset().then((next) => {
            syncControls(next);
            showToast("Pengaturan direset ke default");
          });
        }
      });
      footer.appendChild(resetBtn);

      panel.appendChild(header);
      panel.appendChild(body);
      panel.appendChild(footer);
      overlayEl.appendChild(panel);

      shadow.appendChild(style);
      shadow.appendChild(toastEl);
      shadow.appendChild(overlayEl);

      syncControls(getCurrentSettings());
    }

    function setOverlayOpen(open) {
      ensureShadowUi();
      if (!overlayEl) {
        return;
      }
      overlayEl.classList.toggle("is-open", open);
      docEl.dataset.tiksSettingsOpen = open ? "1" : "0";
      if (open) {
        syncControls(getCurrentSettings());
      }
    }

    function ensureSidebarGearButton() {
      const slot = doc.getElementById("tiks-sidebar-footer-slot");
      if (!slot) {
        return;
      }
      if (doc.getElementById("tiks-settings-trigger")) {
        return;
      }
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.id = "tiks-settings-trigger";
      btn.className = "tiks-sidebar-gear";
      btn.setAttribute("aria-label", "Pengaturan tiks (G)");
      btn.setAttribute("title", "Pengaturan tiks (G)");
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="3"></circle>' +
        '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>' +
        "</svg>" +
        '<span class="tiks-gear-label">Pengaturan tiks</span>';
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (docEl.dataset.tiksSidebar === "open") {
          window.dispatchEvent(new CustomEvent("tiks:toggle-sidebar"));
        }
        window.dispatchEvent(new CustomEvent("tiks:open-settings"));
      });
      slot.appendChild(btn);
    }

    window.addEventListener("tiks:open-settings", () => {
      setOverlayOpen(true);
    });

    window.addEventListener("tiks:toggle-settings", () => {
      setOverlayOpen(docEl.dataset.tiksSettingsOpen !== "1");
    });

    window.addEventListener("tiks:settings-changed", (ev) => {
      syncControls((ev && ev.detail) || getCurrentSettings());
    });

    window.addEventListener("tiks:toast", (ev) => {
      const msg = ev && ev.detail && ev.detail.message;
      if (msg) {
        showToast(msg);
      }
    });

    function start() {
      ensureShadowUi();
      ensureSidebarGearButton();
      if (!slotObserver && typeof MutationObserver !== "undefined" && doc.body) {
        slotObserver = new MutationObserver(() => {
          if (host && !host.isConnected && doc.body) {
            doc.body.appendChild(host);
          }
          ensureSidebarGearButton();
        });
        slotObserver.observe(doc.body, {
          childList: true,
          subtree: true,
        });
      }
    }

    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
  }

  if (typeof window !== "undefined" && typeof document !== "undefined") {
    initSettingsUi();
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      SETTINGS_CONTROLS,
      SHORTCUT_HINTS,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
