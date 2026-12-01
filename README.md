<div align="center">
  <img alt="J.A.R.V.I.S." src="frontend/src-tauri/icons/128x128@2x.png" width="160">

  <h1>J.A.R.V.I.S.</h1>
  <p><i>Dein persönlicher KI-Assistent – läuft lokal auf deinem Mac und Windows-PC.</i></p>
</div>

---

Jarvis ist eine angepasste Version von [OpenJarvis](https://github.com/open-jarvis/OpenJarvis)
(Stanford, Apache-2.0-Lizenz). Die KI läuft direkt auf deinem Gerät; Cloud-Modelle
(OpenAI, Anthropic, Google …) kannst du optional mit eigenem API-Schlüssel zuschalten.

Die Schritt-für-Schritt-Anleitung (GitHub-Konto, Installer bauen, Installation auf
Mac und Windows) steht in [ANLEITUNG-JARVIS.md](ANLEITUNG-JARVIS.md).

## Änderungen gegenüber OpenJarvis

- Name, App-ID (`ch.jarvis.desktop`), Fenstertitel und Installer heissen "Jarvis"
- Eigenes Arc-Reactor-Logo und Iron-Man-HUD-Design (dunkel, Cyan-Glow, HUD-Raster)
- Deutsche Oberfläche für Chat, Seitenleiste, Startbildschirm und Einstellungen
- Jarvis-Persönlichkeit: antwortet auf Deutsch in Schweizer Schreibweise, ruhig, präzise, mit trockenem Humor
- Die Desktop-App lädt ihr Backend aus **diesem** Repository (nicht aus dem Original)
- Keine Nutzungsdaten an das OpenJarvis-Team (PostHog-Analytics entfernt)
- Automatische Updates vom Original abgeschaltet (die App kann sich nie zum Original-OpenJarvis "aktualisieren")
- Eigener, vereinfachter GitHub-Build: `.github/workflows/jarvis-build.yml` baut `.dmg` (Mac) und `.exe` (Windows)
- Vorbereitungs-Skripte für Mac und Windows in `jarvis-setup/`

Die originale OpenJarvis-Beschreibung findest du in [README-OpenJarvis.md](README-OpenJarvis.md).

## Lizenz

Apache License 2.0 – siehe [LICENSE](LICENSE). Copyright der Originalsoftware bei den
OpenJarvis-Autoren. "OpenJarvis" ist der Name des Originalprojekts; Jarvis ist kein
offizielles OpenJarvis-Produkt.
