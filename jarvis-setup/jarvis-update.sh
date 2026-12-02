#!/bin/bash
# ---------------------------------------------------------------------------
# Jarvis – Änderungen übernehmen, bauen und installieren
#
# Aufruf im Terminal:  jarvis-update
# (eingerichtet von jarvis-setup/mac-entwickler-setup.sh)
#
# 1. holt neue Änderungen von GitHub und aus "Downloads" (.patch, älteste zuerst)
# 2. baut Jarvis auf diesem Mac
# 3. ersetzt /Applications/Jarvis.app und startet Jarvis neu
#
# Der Knopf "Jetzt aktualisieren" in Jarvis ruft das Skript in zwei Teilen auf:
#   --build-only    Schritte 1–2 (Jarvis läuft weiter und zeigt das Ergebnis)
#   --install-only  Schritte 3–4 (läuft im Hintergrund weiter, nachdem sich
#                   Jarvis selbst beendet hat)
# ---------------------------------------------------------------------------
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.jarvis-tools/node/bin:$HOME/.cargo/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$PATH"
MARKER="$REPO/.jarvis-letztes-update"
LOG="$REPO/jarvis-update.log"
BUILT="$REPO/.jarvis-gebaut"
START=$(date +%s)
MODUS="${1:-alles}"

# --install-only löst sich von Jarvis, damit es weiterläuft, wenn Jarvis beendet wird.
if [ "$MODUS" = "--install-only" ] && [ -z "${JARVIS_DETACHED:-}" ]; then
  JARVIS_DETACHED=1 nohup /bin/bash "$0" --install-only >>"$REPO/jarvis-install.log" 2>&1 </dev/null &
  exit 0
fi

titel() { printf "\n\033[1;36m%s\033[0m\n" "$1"; }
ok()    { printf "\033[1;32m✓ %s\033[0m\n" "$1"; }
info()  { printf "  %s\n" "$1"; }
fehler() {
  printf "\n\033[1;31m✗ %s\033[0m\n" "$1"
  [ -n "${2:-}" ] && printf "  So behebst du es: %s\n" "$2"
  printf "  Schick Claude einen Screenshot von diesem Fenster.\n"
  exit 1
}

[ -x "$HOME/.jarvis-tools/node/bin/node" ] && command -v cargo >/dev/null 2>&1 \
  || fehler "JV-410 Das Bauen auf diesem Mac ist noch nicht eingerichtet." \
     "Zuerst einmal ausführen: bash \"$REPO/jarvis-setup/mac-entwickler-setup.sh\""

case "$(uname -m)" in
  arm64)  TRIPLE="aarch64-apple-darwin" ;;
  x86_64) TRIPLE="x86_64-apple-darwin" ;;
  *)      fehler "JV-401 Unbekannter Prozessor: $(uname -m)" "" ;;
esac

printf "\033[1;36m== J.A.R.V.I.S. – Update ==\033[0m\n"

# Spracherkennung: das genauere Whisper-Modell für (Schweizer-)Deutsch, einmalig.
WHISPER_MODELL="large-v3-turbo"
sprache_einrichten() {
  local PY="$HOME/Jarvis/.venv/bin/python"
  local OK="$HOME/.openjarvis/.whisper-$WHISPER_MODELL-bereit"
  if [ ! -f "$OK" ]; then
    titel "Spracherkennung verbessern (einmalig)"
    info "Lädt das genauere Sprachmodell (etwa 1.6 GB, 3–10 Minuten) ..."
    if [ -x "$PY" ] && "$PY" -c "from faster_whisper import WhisperModel; WhisperModel('$WHISPER_MODELL', device='cpu', compute_type='int8')" >>"$LOG" 2>&1; then
      mkdir -p "$HOME/.openjarvis" && touch "$OK"
      ok "Sprachmodell geladen"
    else
      info "Hinweis: Das Sprachmodell konnte nicht geladen werden – Jarvis nutzt weiter das kleine Modell."
      return 0
    fi
  fi
  # In ~/.openjarvis/config.toml eintragen: [speech] model = "large-v3-turbo"
  /usr/bin/python3 - "$WHISPER_MODELL" <<'PY' || info "Hinweis: config.toml konnte nicht angepasst werden."
import os, re, sys
model = sys.argv[1]
path = os.path.expanduser("~/.openjarvis/config.toml")
text = open(path, encoding="utf-8").read() if os.path.exists(path) else ""
lines = text.splitlines()
start = next((i for i, l in enumerate(lines) if l.strip() == "[speech]"), None)
entry = 'model = "%s"' % model
if start is None:
    lines += ["", "[speech]", entry]
else:
    end = next((i for i in range(start + 1, len(lines)) if lines[i].strip().startswith("[")), len(lines))
    for i in range(start + 1, end):
        if re.match(r"\s*model\s*=", lines[i]):
            lines[i] = entry
            break
    else:
        lines.insert(start + 1, entry)
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
PY
}

installieren() {
  local APP VERSION
  APP="$(sed -n 1p "$BUILT" 2>/dev/null || true)"
  VERSION="$(sed -n 2p "$BUILT" 2>/dev/null || true)"
  [ -n "$APP" ] && [ -d "$APP" ] || fehler "JV-412 Es gibt noch keine gebaute Version zum Installieren." "Nochmals aktualisieren."

  titel "Schritt 3/4: Installieren"
  osascript -e 'if application id "ch.jarvis.desktop" is running then tell application id "ch.jarvis.desktop" to quit' >/dev/null 2>&1 || true
  for _ in $(seq 1 30); do
    pgrep -f "/Applications/Jarvis.app/Contents/MacOS/" >/dev/null 2>&1 || break
    sleep 1
  done
  pkill -f "/Applications/Jarvis.app/Contents/MacOS/" >/dev/null 2>&1 || true
  # Den Jarvis-Hintergrundserver neu starten lassen, damit neue Einstellungen gelten.
  pkill -f "jarvis serve --port 8000" >/dev/null 2>&1 || true
  # Den KI-Teil (~/Jarvis, Python) auf denselben Stand bringen; der neu
  # gestartete Server übernimmt die Änderungen.
  local BACKEND="$HOME/Jarvis"
  if [ -d "$BACKEND/src/openjarvis" ] && [ -d "$REPO/src/openjarvis" ] && [ "$BACKEND" != "$REPO" ]; then
    if { command -v rsync >/dev/null 2>&1 && rsync -a --exclude '__pycache__' "$REPO/src/openjarvis/" "$BACKEND/src/openjarvis/"; } 2>>"$LOG" \
      || cp -R "$REPO/src/openjarvis/." "$BACKEND/src/openjarvis/" 2>>"$LOG"; then
      ok "KI-Teil aktualisiert"
    else
      info "Hinweis: Der KI-Teil konnte nicht aktualisiert werden."
    fi
  fi
  if [ -e /Applications/Jarvis.app ] && ! rm -rf /Applications/Jarvis.app 2>/dev/null; then
    # macOS schützt Apps manchmal vor dem Terminal; der Finder darf sie löschen (in den Papierkorb).
    osascript -e 'tell application "Finder" to delete (POSIX file "/Applications/Jarvis.app" as alias)' >/dev/null 2>&1 || true
  fi
  [ ! -e /Applications/Jarvis.app ] \
    || fehler "JV-413 Die alte Jarvis-App konnte nicht ersetzt werden." \
       "Systemeinstellungen → Datenschutz & Sicherheit → App-Verwaltung → Terminal einschalten. Dann nochmals 'jarvis-update' eingeben."
  ditto "$APP" /Applications/Jarvis.app
  xattr -cr /Applications/Jarvis.app 2>/dev/null || true
  ok "installiert"

  titel "Schritt 4/4: Jarvis starten"
  open /Applications/Jarvis.app \
    || fehler "JV-414 Jarvis ist installiert, startete aber nicht." "Jarvis im Ordner Programme per Doppelklick öffnen."
  DAUER=$(( $(date +%s) - START ))
  ok "Jarvis $VERSION läuft (Dauer: $((DAUER / 60)) Min. $((DAUER % 60)) Sek.)"
}

if [ "$MODUS" = "--install-only" ]; then
  installieren
  exit 0
fi

# 1) Neue Änderungen ---------------------------------------------------------
titel "Schritt 1/4: Neue Änderungen übernehmen"
cd "$REPO"
[ -f "$MARKER" ] || touch "$MARKER"
NEU=0
# Neue Änderungen von GitHub (nur wenn es dort welche gibt und nichts im Weg steht).
if git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
  if git fetch --quiet 2>/dev/null; then
    HINTER="$(git rev-list --count 'HEAD..@{u}' 2>/dev/null || echo 0)"
    if [ "${HINTER:-0}" -gt 0 ]; then
      if git merge --ff-only --quiet '@{u}' 2>/dev/null; then
        ok "von GitHub übernommen: $HINTER Änderung(en)"
        NEU=$((NEU + HINTER))
      else
        info "Hinweis: Änderungen auf GitHub konnten nicht übernommen werden (lokale Änderungen im Weg)"
      fi
    fi
  else
    info "Hinweis: GitHub nicht erreichbar – baue ohne Änderungen von dort"
  fi
fi
# Neue .patch-Dateien, nach Download-Zeit sortiert (älteste zuerst).
LISTE="$(find "$HOME/Downloads" -maxdepth 1 -name '*.patch' -newer "$MARKER" -print0 2>/dev/null \
  | xargs -0 -I{} stat -f '%m	%N' {} 2>/dev/null | sort -n | cut -f2-)"
if [ -n "$LISTE" ]; then
  while IFS= read -r PATCH; do
    [ -n "$PATCH" ] || continue
    NAME="$(basename "$PATCH")"
    if git apply --check "$PATCH" 2>/dev/null; then
      git apply "$PATCH"
      ok "übernommen: $NAME"
      NEU=$((NEU + 1))
    elif git apply --reverse --check "$PATCH" 2>/dev/null; then
      info "schon drin: $NAME"
    else
      fehler "JV-411 Die Änderung \"$NAME\" passt nicht zum Stand von Jarvis." \
        "Claude fragen; die Datei wurde nicht verändert."
    fi
  done <<< "$LISTE"
fi
[ "$NEU" -gt 0 ] || info "keine neuen Änderungen – baue den aktuellen Stand"

# 2) Bauen ------------------------------------------------------------------
titel "Schritt 2/4: Jarvis bauen"
cd "$REPO/frontend"
if [ ! -d node_modules ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  info "Bau-Pakete werden aktualisiert ..."
  npm ci --no-audit --no-fund >"$LOG" 2>&1 \
    || { tail -n 30 "$LOG"; fehler "JV-405 Die Bau-Pakete konnten nicht geladen werden." "Internetverbindung prüfen und nochmals 'jarvis-update' eingeben."; }
fi

# Ollama-Teil, den Tauri mitverpacken will (Jarvis nutzt die Ollama-App).
BIN="$REPO/frontend/src-tauri/binaries"
mkdir -p "$BIN"
if [ ! -x "$BIN/ollama-$TRIPLE" ]; then
  if [ -x /Applications/Ollama.app/Contents/Resources/ollama ]; then
    cp /Applications/Ollama.app/Contents/Resources/ollama "$BIN/ollama-$TRIPLE"
  else
    printf '#!/bin/sh\necho "Jarvis nutzt die Ollama-App." >&2\nexit 1\n' > "$BIN/ollama-$TRIPLE"
  fi
  chmod +x "$BIN/ollama-$TRIPLE"
fi

# Versionsnummer = Bauzeit, z. B. 2.261201.2015 = 01.12.2026, 20:15 Uhr.
MINUTE="$(date +%H%M | sed 's/^0*//')"
VERSION="2.$(date +%y%m%d).${MINUTE:-0}"
ORIGIN="$(git -C "$REPO" remote get-url origin 2>/dev/null || echo "")"
OWNER_REPO="$(printf "%s" "$ORIGIN" | sed -E 's#(\.git)?$##; s#^.*github\.com[:/]##')"
[ -n "$OWNER_REPO" ] || OWNER_REPO="bner8-cmd/Jarvis"
cat > src-tauri/tauri.local.conf.json <<JSON
{
  "version": "$VERSION",
  "bundle": { "createUpdaterArtifacts": false },
  "plugins": {
    "updater": {
      "endpoints": ["https://github.com/$OWNER_REPO/releases/latest/download/latest.json"]
    }
  }
}
JSON

info "Version $VERSION – das dauert beim ersten Mal 5–10 Minuten, danach 1–3 Minuten ..."
if ! JARVIS_BACKEND_REPO="https://github.com/$OWNER_REPO.git" VITE_JARVIS_REPO_DIR="$REPO" \
  npx tauri build --target "$TRIPLE" --bundles app --config src-tauri/tauri.local.conf.json >"$LOG" 2>&1; then
  echo ""
  tail -n 40 "$LOG"
  fehler "JV-412 Jarvis konnte nicht gebaut werden (Details oben, ganzes Protokoll: $LOG)." \
    "Screenshot an Claude schicken. Die installierte Jarvis-Version bleibt unverändert."
fi
APP="$REPO/frontend/src-tauri/target/$TRIPLE/release/bundle/macos/Jarvis.app"
[ -d "$APP" ] || fehler "JV-412 Die gebaute App wurde nicht gefunden: $APP" "Screenshot an Claude schicken."
ok "gebaut"
printf "%s\n%s\n" "$APP" "$VERSION" > "$BUILT"

sprache_einrichten

# Ab jetzt gelten nur neuere .patch-Dateien.
touch "$MARKER"

if [ "$MODUS" = "--build-only" ]; then
  ok "Version $VERSION ist gebaut und bereit zum Installieren"
  exit 0
fi
installieren
