# Jarvis – Anleitung Schritt für Schritt

Diese Anleitung bringt dich von der ZIP-Datei bis zum laufenden Jarvis auf Mac und Windows.
Du brauchst dafür keine Programmierkenntnisse. Zeitaufwand: etwa 1–2 Stunden, davon viel Warten.

## Überblick

1. GitHub-Konto erstellen
2. GitHub Desktop installieren
3. Jarvis-Code zu GitHub hochladen
4. Installer automatisch bauen lassen
5. Jarvis auf dem Mac installieren
6. Jarvis auf Windows installieren
7. Erster Start

Warum GitHub? Eine Mac-App kann nur auf einem Mac gebaut werden, eine Windows-App nur auf
Windows. GitHub stellt beides gratis zur Verfügung und baut die Installer automatisch –
genau so macht es auch das Original-OpenJarvis.

---

## 1. GitHub-Konto erstellen

1. Öffne https://github.com/signup
2. E-Mail-Adresse eingeben, Passwort wählen, Benutzernamen wählen (z. B. `benhaener`)
3. Das kleine Rätsel lösen, den Code aus der Bestätigungs-Mail eingeben
4. Bei der Frage nach einem Plan: "Free" (gratis) wählen

## 2. GitHub Desktop installieren

GitHub Desktop ist ein Programm, mit dem du Ordner ohne Befehle zu GitHub hochlädst.

1. Öffne https://desktop.github.com und lade GitHub Desktop herunter
2. Mac: die heruntergeladene Datei öffnen und "GitHub Desktop" in den Ordner "Programme" ziehen
   Windows: die heruntergeladene Datei doppelklicken
3. GitHub Desktop starten und auf "Sign in to GitHub.com" klicken, mit deinem neuen Konto anmelden

## 3. Jarvis-Code hochladen

1. Die ZIP-Datei `jarvis-quellcode.zip` entpacken (Doppelklick). Es entsteht der Ordner `Jarvis`.
   Tipp: Leg den Ordner an einen festen Ort, z. B. in "Dokumente".
2. In GitHub Desktop oben im Menü: "File" → "Add Local Repository…"
3. "Choose…" klicken und den Ordner `Jarvis` auswählen
4. GitHub Desktop meldet "This directory does not appear to be a Git repository".
   Auf den blauen Link "create a repository" klicken
5. Im nächsten Fenster nichts ändern, unten auf "Create Repository" klicken
6. Oben auf "Publish repository" klicken
7. Wichtig: das Häkchen bei "Keep this code private" ENTFERNEN
   (Die Jarvis-App lädt beim ersten Start ihr Backend von hier – das geht nur bei einem
   öffentlichen Repository. Ausserdem sind die Mac-Builds nur so unbegrenzt gratis.)
8. Auf "Publish Repository" klicken und warten, bis es fertig ist

## 4. Installer bauen lassen

1. Öffne im Browser https://github.com/DEIN-BENUTZERNAME/Jarvis
2. Oben auf den Reiter "Actions" klicken
3. Falls eine grüne Schaltfläche "I understand my workflows, go ahead and enable them" erscheint: anklicken
4. Links auf "Jarvis bauen (Mac + Windows)" klicken
5. Rechts auf "Run workflow" und dann auf den grünen Knopf "Run workflow" klicken
6. Warten: Der Build dauert etwa 30–60 Minuten. Ein grüner Haken heisst "fertig",
   ein rotes X heisst "Fehler" (dann Screenshot machen und mir schicken)
7. Danach auf der Startseite deines Repositorys rechts auf "Releases" klicken.
   Dort liegen:
   - `Jarvis_1.0.x_universal.dmg` – für den Mac
   - `Jarvis_1.0.x_x64-setup.exe` – für Windows
   - `mac-vorbereitung.sh` und `windows-vorbereitung.ps1` – die Vorbereitungs-Skripte

Für eine neue Version (nachdem du etwas geändert hast) einfach Schritt 4 wiederholen.

## 5. Installation auf dem Mac

1. Aus den Releases `…universal.dmg` und `mac-vorbereitung.sh` herunterladen
2. Die .dmg-Datei doppelklicken und das Jarvis-Symbol in den Ordner "Programme" ziehen
3. Programm "Terminal" öffnen: Cmd + Leertaste drücken, "Terminal" tippen, Enter
4. Im Terminal `bash ` tippen (mit einem Leerzeichen danach), dann die Datei
   `mac-vorbereitung.sh` aus dem Download-Ordner ins Terminal-Fenster ziehen und Enter drücken
5. Das Skript installiert git, uv und Rust und gibt Jarvis frei.
   Falls ein Fenster "Entwicklerwerkzeuge installieren" erscheint: "Installieren" klicken,
   warten, danach Schritt 4 nochmals ausführen
6. Jarvis im Ordner "Programme" oder im Launchpad öffnen

Falls der Mac sagt "Jarvis ist beschädigt" oder "kann nicht geöffnet werden":
Schritt 4 nochmals ausführen. (Das kommt, weil die App kein kostenpflichtiges
Apple-Entwicklerzertifikat hat – die App ist nicht wirklich beschädigt.)

## 6. Installation auf Windows

1. Aus den Releases `…x64-setup.exe` und `windows-vorbereitung.ps1` herunterladen
2. Startmenü öffnen, "PowerShell" tippen, Rechtsklick → "Als Administrator ausführen"
3. Folgende Zeile eintippen und Enter drücken:

   ```
   powershell -ExecutionPolicy Bypass -File "$HOME\Downloads\windows-vorbereitung.ps1"
   ```

4. Das Skript installiert Git, uv, die Visual Studio Build Tools und Rust (kann 15–30 Minuten dauern)
5. Danach den PC neu starten
6. Die `…x64-setup.exe` doppelklicken. Falls "Der Computer wurde durch Windows geschützt"
   erscheint: "Weitere Informationen" → "Trotzdem ausführen"
7. Jarvis über das Startmenü öffnen

## 7. Erster Start

- Jarvis richtet sich beim ersten Start selbst ein: lädt das Backend aus deinem
  GitHub-Repository in den Ordner `Jarvis` in deinem Benutzerordner, installiert Python-Pakete
  und baut einen Baustein. Das dauert 5–15 Minuten – einfach offen lassen
- Danach fragt Jarvis, wo die KI laufen soll. Für den Anfang "Lokal auf diesem Computer (Ollama)" wählen:
  Jarvis lädt ein passendes Modell für deinen Computer herunter (mehrere GB)
- Alternativ kannst du unter "Einstellungen" → "API-Schlüssel" einen Schlüssel von
  OpenAI, Anthropic oder Google eintragen und Cloud-Modelle nutzen

## Häufige Fragen

Ich habe etwas am Code geändert – wie kommt das in die App?
In GitHub Desktop links unten eine kurze Beschreibung eintippen, "Commit to main" klicken,
dann oben "Push origin". Danach Schritt 4 wiederholen. Änderungen am Backend (z. B. an der
Jarvis-Persönlichkeit in `src/openjarvis/core/config.py`) übernimmt die App zusätzlich, wenn
du den Ordner `Jarvis` in deinem Benutzerordner löschst und Jarvis neu startest.

Wo stelle ich die Persönlichkeit von Jarvis ein?
In `src/openjarvis/core/config.py`, Abschnitt `default_system_prompt`.

Automatische Updates?
Sind bewusst ausgeschaltet, damit sich die App nie zum Original-OpenJarvis "aktualisiert".
Neue Versionen installierst du, indem du die neue .dmg/.exe aus den Releases installierst.
