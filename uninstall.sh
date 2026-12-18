#!/usr/bin/env bash
set -euo pipefail

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS_DIR="${DATA_DIR}/applications"
ICON_DIR="${DATA_DIR}/icons/hicolor/scalable/apps"
PROFILE_ROOT="${DATA_DIR}/tiks"

PURGE=0

usage() {
  cat <<'EOF'
Usage: ./uninstall.sh [--purge]

Remove tiks launcher symlink, desktop entry, and icon.
By default, preserves the isolated Chrome profile (keeps TikTok login).

Options:
  --purge     Also remove ~/.local/share/tiks (including chrome-profile)
  -h, --help  Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --purge)
      PURGE=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "uninstall.sh: unknown option: $1" >&2
      exit 2
      ;;
  esac
done

rm -f "${BIN_DIR}/tiks" "${APPS_DIR}/tiks.desktop" "${ICON_DIR}/tiks.svg"

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -f -t "${DATA_DIR}/icons/hicolor" >/dev/null 2>&1 || true
fi

if [[ "$PURGE" -eq 1 ]]; then
  rm -rf "$PROFILE_ROOT"
  echo "Removed tiks launcher, desktop entry, icon, and profile data (${PROFILE_ROOT})."
else
  echo "Removed tiks launcher, desktop entry, and icon."
  echo "Preserved isolated Chrome profile at: ${PROFILE_ROOT}/chrome-profile (use --purge to delete)."
fi
