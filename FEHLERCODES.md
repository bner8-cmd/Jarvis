# Jarvis – Fehlercodes

Jeder Fehler in Jarvis erscheint mit einem Code (z. B. JV-101), einer klaren Erklärung und Lösungsschritten. Die Liste wird aus `frontend/src/lib/errors.ts` erzeugt. Befehle sind für den Mac angegeben; unter Windows zeigt Jarvis die Windows-Variante.

Bereiche:

- JV-1xx: KI-Modelle und KI-Antrieb (Ollama)
- JV-2xx: Einrichtung beim ersten Start
- JV-3xx: Laufender Betrieb
- JV-999: Unbekannter Fehler (noch nicht im Katalog)

## JV-101 – KI-Antrieb (Ollama) startet nicht

Jarvis konnte seinen eingebauten KI-Antrieb nicht starten oder nicht erreichen.

So behebst du es:

1. Jarvis komplett beenden (Menüleiste → Reaktor-Symbol → "Jarvis beenden") und neu öffnen.
2. Ist die Ollama-App installiert und gestartet? Falls nicht: den Befehl unten ausführen.
3. Hilft das nicht: den Computer neu starten und danach zuerst Ollama, dann Jarvis öffnen.

Befehl fürs Terminal:

```
curl -fL -o /tmp/Ollama.dmg https://ollama.com/download/Ollama.dmg && hdiutil attach -nobrowse -quiet -mountpoint /tmp/ollama-dmg /tmp/Ollama.dmg && cp -R /tmp/ollama-dmg/Ollama.app /Applications/ && hdiutil detach -quiet /tmp/ollama-dmg && open -a Ollama && echo OK
```

## JV-103 – Modell nicht gefunden

Ein Modell mit diesem Namen gibt es bei Ollama nicht (oder der Name ist falsch geschrieben).

So behebst du es:

1. Den Modellnamen prüfen, z. B. "qwen3:8b" (mit Doppelpunkt, ohne Leerzeichen).
2. Verfügbare Modelle findest du auf ollama.com/library.

## JV-104 – Zu wenig Speicherplatz

Auf deinem Computer ist nicht genug Platz frei, um das Modell zu speichern.

So behebst du es:

1. Mindestens 20 GB freimachen (Papierkorb leeren, grosse Downloads löschen).
2. Danach den Download nochmals starten.

## JV-105 – Zu wenig Arbeitsspeicher für dieses Modell

Das Modell ist zu gross für den Arbeitsspeicher (RAM) deines Computers.

So behebst du es:

1. Ein kleineres Modell wählen (Cmd + K), z. B. qwen3:4b oder qwen3:8b.
2. Andere grosse Programme schliessen und es nochmals versuchen.

## JV-106 – Keine Verbindung zum Internet oder zu Ollama

Der Download wurde unterbrochen oder der Server war nicht erreichbar.

So behebst du es:

1. Internetverbindung prüfen.
2. Den Download nach ein paar Minuten nochmals starten.

## JV-107 – Modell-Download fehlgeschlagen

Ollama hat den Download abgelehnt. Der genaue Grund steht unten in den technischen Details.

So behebst du es:

1. Ein anderes Modell wählen, z. B. qwen3:8b.
2. Jarvis neu starten und den Download nochmals versuchen.

## JV-108 – KI-Antrieb ist unvollständig – Ollama-App fehlt

Jarvis braucht die vollständige Ollama-App als KI-Antrieb. Der kleine, in Jarvis mitgelieferte Teil kann allein keine Modelle ausführen.

So behebst du es:

1. Jarvis beenden (Menüleiste → Reaktor-Symbol → "Jarvis beenden").
2. Im Terminal den Befehl unten ausführen (lädt Ollama von ollama.com, installiert und startet es).
3. Jarvis wieder öffnen. Ab jetzt startet Ollama automatisch mit deinem Computer.

Befehl fürs Terminal:

```
curl -fL -o /tmp/Ollama.dmg https://ollama.com/download/Ollama.dmg && hdiutil attach -nobrowse -quiet -mountpoint /tmp/ollama-dmg /tmp/Ollama.dmg && cp -R /tmp/ollama-dmg/Ollama.app /Applications/ && hdiutil detach -quiet /tmp/ollama-dmg && open -a Ollama && echo OK
```

## JV-201 – Hilfsprogramm "uv" fehlt

Jarvis braucht das Programm uv, um seinen Python-Teil einzurichten. Es ist nicht installiert oder wird nicht gefunden.

So behebst du es:

1. Das Vorbereitungs-Skript "mac-vorbereitung.sh" aus den Jarvis-Releases nochmals ausführen (Terminal: bash und die Datei hineinziehen).
2. Danach Jarvis komplett beenden und neu öffnen.

## JV-202 – Hilfsprogramm "git" fehlt

Jarvis braucht git, um sich beim ersten Start herunterzuladen.

So behebst du es:

1. Das Vorbereitungs-Skript "mac-vorbereitung.sh" aus den Jarvis-Releases nochmals ausführen (Terminal: bash und die Datei hineinziehen).
2. Danach Jarvis komplett beenden und neu öffnen.

## JV-203 – Rust fehlt

Ein Teil von Jarvis wird beim ersten Start mit Rust gebaut. Rust ist nicht installiert.

So behebst du es:

1. Das Vorbereitungs-Skript "mac-vorbereitung.sh" aus den Jarvis-Releases nochmals ausführen (Terminal: bash und die Datei hineinziehen).
2. Danach Jarvis komplett beenden und neu öffnen.

## JV-204 – Ein Jarvis-Baustein passt nicht zu deinem macOS

Der Rust-Baustein von Jarvis wurde mit einer Einstellung gebaut, die macOS 27 ablehnt. Er muss einmal neu gebaut werden.

So behebst du es:

1. Jarvis beenden.
2. Im Terminal den Befehl unten ausführen.
3. Jarvis wieder öffnen – der Baustein wird neu gebaut (einige Minuten).

Befehl fürs Terminal:

```
cd ~/Jarvis && git pull && rm -rf .venv && ~/.local/bin/uv cache clean openjarvis-rust
```

## JV-205 – Ein Jarvis-Baustein lässt sich nicht laden

Der Rust-Baustein von Jarvis wurde gebaut, startet aber nicht.

So behebst du es:

1. Jarvis beenden.
2. Im Terminal den Befehl unten ausführen und Jarvis wieder öffnen.
3. Bleibt der Fehler: die technischen Details kopieren und Claude schicken.

Befehl fürs Terminal:

```
cd ~/Jarvis && git pull && rm -rf .venv && ~/.local/bin/uv cache clean openjarvis-rust
```

## JV-206 – Jarvis konnte sich nicht herunterladen

Beim ersten Start lädt Jarvis seinen Hintergrund-Teil aus deinem GitHub-Projekt. Das hat nicht geklappt.

So behebst du es:

1. Internetverbindung prüfen.
2. Auf GitHub prüfen, ob dein Jarvis-Projekt auf "Public" steht (Settings → Danger Zone → Change visibility).
3. Jarvis neu öffnen.

## JV-207 – Einrichtung der Jarvis-Pakete fehlgeschlagen

Beim Installieren der Jarvis-Pakete ist ein Fehler aufgetreten (meist Internet oder fehlende Hilfsprogramme).

So behebst du es:

1. Internetverbindung prüfen.
2. Das Vorbereitungs-Skript "mac-vorbereitung.sh" aus den Jarvis-Releases nochmals ausführen (Terminal: bash und die Datei hineinziehen).
3. Jarvis komplett beenden und neu öffnen.

## JV-301 – Jarvis-Server antwortet nicht

Die Oberfläche erreicht den Jarvis-Hintergrunddienst nicht.

So behebst du es:

1. Ein paar Sekunden warten – nach dem Start braucht der Dienst kurz.
2. Sonst Jarvis komplett beenden und neu öffnen.

## JV-302 – Ein Anschluss (Port) ist schon belegt

Ein anderes Programm – oft eine zweite Jarvis- oder OpenJarvis-Instanz – benutzt bereits denselben Anschluss.

So behebst du es:

1. Alle Jarvis- und OpenJarvis-Fenster schliessen (auch in der Menüleiste beenden).
2. Den Computer neu starten, falls es danach weiterhin auftritt.

## JV-303 – API-Schlüssel fehlt oder ist ungültig

Ein Cloud-Modell (z. B. OpenAI, Anthropic, Google) hat den Schlüssel abgelehnt.

So behebst du es:

1. Unter Einstellungen → API-Schlüssel den Schlüssel prüfen bzw. neu eintragen.
2. Oder ein lokales Modell wählen (Cmd + K).

## JV-999 – Unbekannter Fehler

Der Fehler ist noch nicht im Katalog. In Jarvis auf "Details kopieren" klicken und den Text an Claude schicken; danach wird der Fehler in den Katalog aufgenommen.
