#!/bin/bash
# ---------------------------------------------------------------------------
# Jarvis – einmalige Einrichtung zum Bauen direkt auf diesem Mac
#
# Starten (im Terminal):
#   bash /Applications/Jarvis/Jarvis/jarvis-setup/mac-entwickler-setup.sh
#
# Danach gibt es den Befehl "jarvis-update". Er übernimmt neue Änderungen
# (.patch-Dateien aus "Downloads"), baut Jarvis und installiert die neue
# Version in etwa 1–3 Minuten. Kein GitHub-Bau und kein Download mehr nötig.
#
# Installiert wird nur, was fehlt:
#   - Rust      (in ~/.cargo, falls noch nicht da)
#   - Node.js   (in ~/.jarvis-tools, stört nichts anderes auf dem Mac)
#   - die Bau-Pakete von Jarvis (im Ordner frontend/node_modules)
# ---------------------------------------------------------------------------
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
TOOLS="$HOME/.jarvis-tools"
NPM_VERSION="11.19.0"

titel() { printf "\n\033[1;36m%s\033[0m\n" "$1"; }
ok()    { printf "\033[1;32m✓ %s\033[0m\n" "$1"; }
info()  { printf "  %s\n" "$1"; }
fehler() {
  printf "\n\033[1;31m✗ %s\033[0m\n" "$1"
  [ -n "${2:-}" ] && printf "  So behebst du es: %s\n" "$2"
  printf "  Schick Claude einen Screenshot von diesem Fenster.\n"
  exit 1
}

[ "$(uname -s)" = "Darwin" ] || fehler "JV-401 Dieses Skript ist nur für den Mac." ""
case "$(uname -m)" in
  arm64)  NODE_ARCH="darwin-arm64" ;;
  x86_64) NODE_ARCH="darwin-x64" ;;
  *)      fehler "JV-401 Unbekannter Prozessor: $(uname -m)" "" ;;
esac

printf "\033[1;36m== J.A.R.V.I.S. – Bauen auf diesem Mac einrichten ==\033[0m\n"
info "Jarvis-Ordner: $REPO"

# 1) Apple-Entwicklerwerkzeuge -------------------------------------------------
titel "Schritt 1/5: Apple-Entwicklerwerkzeuge"
if xcode-select -p >/dev/null 2>&1; then
  ok "vorhanden"
else
  xcode-select --install || true
  fehler "JV-402 Die Apple-Entwicklerwerkzeuge fehlen." \
    "Im Fenster, das sich öffnet, auf 'Installieren' klicken. Danach dieses Skript nochmals starten."
fi

# 2) Rust ---------------------------------------------------------------------
titel "Schritt 2/5: Rust"
if [ -x "$HOME/.cargo/bin/cargo" ]; then
  ok "schon installiert"
else
  info "Rust wird installiert (etwa 1 GB, ein paar Minuten) ..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs \
    | sh -s -- -y --default-toolchain stable --profile minimal \
    || fehler "JV-403 Rust konnte nicht installiert werden." "Internetverbindung prüfen und das Skript nochmals starten."
fi
export PATH="$HOME/.cargo/bin:$PATH"
ok "$(rustc --version)"

# 3) Node.js ------------------------------------------------------------------
titel "Schritt 3/5: Node.js"
if [ -x "$TOOLS/node/bin/node" ]; then
  ok "schon installiert ($("$TOOLS/node/bin/node" --version))"
else
  info "Node.js 22 wird geladen (etwa 50 MB) ..."
  BASE="https://nodejs.org/dist/latest-v22.x"
  SUMS="$(curl -fsSL "$BASE/SHASUMS256.txt")" \
    || fehler "JV-404 Node.js konnte nicht geladen werden." "Internetverbindung prüfen und das Skript nochmals starten."
  FILE="$(printf "%s\n" "$SUMS" | awk -v a="$NODE_ARCH" '$2 ~ ("-" a ".tar.gz$") {print $2; exit}')"
  SHA="$(printf "%s\n" "$SUMS" | awk -v f="$FILE" '$2 == f {print $1; exit}')"
  [ -n "$FILE" ] && [ -n "$SHA" ] || fehler "JV-404 Node.js-Download nicht gefunden." "Später nochmals versuchen."
  TMP="$(mktemp -d)"
  curl -fL --progress-bar -o "$TMP/$FILE" "$BASE/$FILE" \
    || fehler "JV-404 Node.js konnte nicht geladen werden." "Internetverbindung prüfen und das Skript nochmals starten."
  echo "$SHA  $TMP/$FILE" | shasum -a 256 -c - >/dev/null \
    || fehler "JV-404 Der Node.js-Download ist beschädigt." "Das Skript nochmals starten."
  mkdir -p "$TOOLS/node"
  tar -xzf "$TMP/$FILE" -C "$TOOLS/node" --strip-components 1
  rm -rf "$TMP"
  ok "installiert ($("$TOOLS/node/bin/node" --version))"
fi
export PATH="$TOOLS/node/bin:$PATH"
if [ "$(npm --version)" != "$NPM_VERSION" ]; then
  info "npm $NPM_VERSION wird eingerichtet ..."
  npm install --global "npm@$NPM_VERSION" >/dev/null 2>&1 \
    || fehler "JV-404 npm konnte nicht eingerichtet werden." "Internetverbindung prüfen und das Skript nochmals starten."
fi
ok "npm $(npm --version)"

# 4) Befehl "jarvis-update" ---------------------------------------------------
titel "Schritt 4/5: Befehl 'jarvis-update' einrichten"
ZSHRC="$HOME/.zshrc"
MARK="# >>> Jarvis (lokaler Bau) >>>"
if ! grep -qF "$MARK" "$ZSHRC" 2>/dev/null; then
  {
    echo ""
    echo "$MARK"
    echo "export PATH=\"\$HOME/.jarvis-tools/node/bin:\$HOME/.cargo/bin:\$PATH\""
    echo "alias jarvis-update='bash \"$REPO/jarvis-setup/jarvis-update.sh\"'"
    echo "# <<< Jarvis (lokaler Bau) <<<"
  } >> "$ZSHRC"
fi
ok "eingerichtet (gilt in jedem neuen Terminal-Fenster)"

# Ab jetzt gelten nur .patch-Dateien, die NACH diesem Moment heruntergeladen werden.
touch "$REPO/.jarvis-letztes-update"

# 5) Bau-Pakete ---------------------------------------------------------------
titel "Schritt 5/5: Bau-Pakete von Jarvis laden"
cd "$REPO/frontend"
npm ci --no-audit --no-fund \
  || fehler "JV-405 Die Bau-Pakete konnten nicht geladen werden." "Internetverbindung prüfen und das Skript nochmals starten."
ok "geladen"

titel "Einrichtung fertig. Jetzt folgt der erste Bau (etwa 5–10 Minuten) ..."
bash "$REPO/jarvis-setup/jarvis-update.sh"
