#!/usr/bin/env bash
set -euo pipefail

SCRIPT_PATH="$(readlink -f "${BASH_SOURCE[0]}")"
REPO_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"

BIN_DIR="${XDG_BIN_HOME:-$HOME/.local/bin}"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
APPS_DIR="${DATA_DIR}/applications"
ICON_DIR="${DATA_DIR}/icons/hicolor/scalable/apps"

usage() {
  cat <<'EOF'
Usage: ./install.sh

Install tiks launcher symlink, SVG icon, and desktop entry into user XDG dirs.
EOF
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then
  usage
  exit 0
elif [[ $# -gt 0 ]]; then
  echo "install.sh: unknown option: $1" >&2
  exit 2
fi

mkdir -p "$BIN_DIR" "$APPS_DIR" "$ICON_DIR"

for script in "${REPO_DIR}/bin/tiks" "${REPO_DIR}/install.sh" "${REPO_DIR}/uninstall.sh"; do
  [[ -x "$script" ]] || chmod +x "$script"
done
ln -sfn "${REPO_DIR}/bin/tiks" "${BIN_DIR}/tiks"
install -m 0644 "${REPO_DIR}/assets/tiks.svg" "${ICON_DIR}/tiks.svg"

DESKTOP_TARGET="${APPS_DIR}/tiks.desktop"
sed "s|^Exec=tiks$|Exec=${BIN_DIR}/tiks|" "${REPO_DIR}/desktop/tiks.desktop" > "$DESKTOP_TARGET"
chmod 0644 "$DESKTOP_TARGET"

if command -v desktop-file-validate >/dev/null 2>&1; then
  desktop-file-validate "$DESKTOP_TARGET"
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APPS_DIR" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -q -f -t "${DATA_DIR}/icons/hicolor" >/dev/null 2>&1 || true
fi

cat <<EOF
Installed tiks:
  Launcher : ${BIN_DIR}/tiks -> ${REPO_DIR}/bin/tiks
  Icon     : ${ICON_DIR}/tiks.svg
  Desktop  : ${DESKTOP_TARGET}

Commands:
  tiks                Launch TikTok in isolated Chrome App Mode
  tiks --gpu          Open chrome://gpu in the tiks profile
  tiks --extensions   Open chrome://extensions in the tiks profile
EOF
