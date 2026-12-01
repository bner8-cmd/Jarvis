#!/bin/bash
# ---------------------------------------------------------------------------
# Jarvis – Vorbereitung für den Mac (einmalig ausführen)
#
# So startest du dieses Skript:
#   1. Programm "Terminal" öffnen (Cmd + Leertaste, "Terminal" tippen, Enter)
#   2. "bash " tippen (mit Leerzeichen danach)
#   3. Diese Datei ins Terminal-Fenster ziehen und Enter drücken
#
# Das Skript installiert, was Jarvis im Hintergrund braucht:
#   - Apple-Entwicklerwerkzeuge (enthält "git")
#   - uv   (verwaltet Python für das Jarvis-Backend)
#   - Rust (wird einmalig zum Bauen eines Jarvis-Bausteins gebraucht)
#   - Ollama (der KI-Antrieb, der die Modelle ausführt)
# und erlaubt danach das Öffnen von Jarvis (Apple-Sperre für Apps aus dem
# Internet ohne Apple-Zertifikat aufheben).
# ---------------------------------------------------------------------------
set -e

gruen() { printf "\033[1;36m%s\033[0m\n" "$1"; }
gelb()  { printf "\033[1;33m%s\033[0m\n" "$1"; }

gruen "== J.A.R.V.I.S. – Vorbereitung für den Mac =="
echo

# 1) Apple-Entwicklerwerkzeuge (git)
if ! xcode-select -p >/dev/null 2>&1; then
  gelb "Schritt 1/5: Apple-Entwicklerwerkzeuge fehlen noch."
  echo "Gleich öffnet sich ein Fenster – dort auf 'Installieren' klicken."
  echo "Wenn die Installation fertig ist, dieses Skript bitte NOCHMALS starten."
  xcode-select --install || true
  exit 0
fi
gruen "Schritt 1/5: Apple-Entwicklerwerkzeuge (git) sind vorhanden. ✓"

# 2) uv
if command -v uv >/dev/null 2>&1 || [ -x "$HOME/.local/bin/uv" ]; then
  gruen "Schritt 2/5: uv ist schon installiert. ✓"
else
  gelb "Schritt 2/5: uv wird installiert ..."
  curl -LsSf https://astral.sh/uv/install.sh | sh
  gruen "uv installiert. ✓"
fi

# 3) Rust
if command -v cargo >/dev/null 2>&1 || [ -x "$HOME/.cargo/bin/cargo" ]; then
  gruen "Schritt 3/5: Rust ist schon installiert. ✓"
else
  gelb "Schritt 3/5: Rust wird installiert (dauert 1–3 Minuten) ..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable
  gruen "Rust installiert. ✓"
fi

# 4) Ollama (KI-Antrieb)
if [ -d "/Applications/Ollama.app" ]; then
  gruen "Schritt 4/5: Ollama ist schon installiert. ✓"
else
  gelb "Schritt 4/5: Ollama wird installiert (ca. 200 MB) ..."
  curl -fL -o /tmp/Ollama.dmg https://ollama.com/download/Ollama.dmg
  hdiutil attach -nobrowse -quiet -mountpoint /tmp/ollama-dmg /tmp/Ollama.dmg
  cp -R /tmp/ollama-dmg/Ollama.app /Applications/
  hdiutil detach -quiet /tmp/ollama-dmg
  rm -f /tmp/Ollama.dmg
  gruen "Ollama installiert. ✓"
fi
open -a Ollama || true

# 5) Apple-Sperre für Jarvis aufheben
if [ -d "/Applications/Jarvis.app" ]; then
  xattr -cr "/Applications/Jarvis.app"
  gruen "Schritt 5/5: Jarvis darf jetzt geöffnet werden. ✓"
else
  gelb "Schritt 5/5: Jarvis.app ist noch nicht im Ordner 'Programme'."
  echo "Zieh Jarvis zuerst aus der .dmg-Datei in 'Programme' und starte dann dieses Skript nochmals."
  exit 0
fi

echo
gruen "Fertig! Öffne jetzt Jarvis über das Launchpad oder den Ordner 'Programme'."
echo "Beim ersten Start richtet sich Jarvis selbst ein (5–15 Minuten, je nach Internet)."
