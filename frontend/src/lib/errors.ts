/**
 * Jarvis error catalogue.
 *
 * Every error the app shows goes through explainError(): it turns a raw
 * technical message (from Rust, Python, Ollama or the network) into a clearly
 * defined German explanation with a stable code, what happened, and the exact
 * steps to fix it. The raw text is kept as "technical details" so nothing is
 * lost. Unknown errors get code JV-999 instead of a cryptic message.
 */

export interface ExplainedError {
  /** Stable code, e.g. "JV-101". Mention it when asking for help. */
  code: string;
  /** Short German headline. */
  title: string;
  /** One or two sentences: what went wrong, in plain words. */
  what: string;
  /** Concrete steps, in order. */
  fix: string[];
  /** Optional command the user can copy into the Terminal. */
  command?: string;
  /** The original message, unchanged. */
  raw: string;
}

interface Rule {
  code: string;
  match: RegExp;
  title: string;
  what: string;
  fix: string[];
  command?: string;
}

const isWindows =
  typeof navigator !== 'undefined' && /Windows/i.test(navigator.userAgent || '');

const OLLAMA_INSTALL_COMMAND = isWindows
  ? 'winget install --id Ollama.Ollama -e'
  : 'curl -fL -o /tmp/Ollama.dmg https://ollama.com/download/Ollama.dmg && hdiutil attach -nobrowse -quiet -mountpoint /tmp/ollama-dmg /tmp/Ollama.dmg && cp -R /tmp/ollama-dmg/Ollama.app /Applications/ && hdiutil detach -quiet /tmp/ollama-dmg && open -a Ollama && echo OK';

const SETUP_SCRIPT_HINT = isWindows
  ? 'Das Vorbereitungs-Skript "windows-vorbereitung.ps1" aus den Jarvis-Releases nochmals ausführen und den PC neu starten.'
  : 'Das Vorbereitungs-Skript "mac-vorbereitung.sh" aus den Jarvis-Releases nochmals ausführen (Terminal: bash und die Datei hineinziehen).';

// Order matters: the first matching rule wins, so specific rules come first.
const RULES: Rule[] = [
  // --- KI-Modelle / Ollama -------------------------------------------------
  {
    code: 'JV-108',
    match: /llama-server binary not found|runner.*not found|requires MLX support|MLX runtime is not available|no compatible (GPU|runner)/i,
    title: 'KI-Antrieb ist unvollständig – Ollama-App fehlt',
    what:
      'Jarvis braucht die vollständige Ollama-App als KI-Antrieb. Der kleine, in Jarvis mitgelieferte Teil kann allein keine Modelle ausführen.',
    fix: [
      'Jarvis beenden (Menüleiste → Reaktor-Symbol → "Jarvis beenden").',
      isWindows
        ? 'In PowerShell den Befehl unten ausführen (installiert Ollama).'
        : 'Im Terminal den Befehl unten ausführen (lädt Ollama von ollama.com, installiert und startet es).',
      'Jarvis wieder öffnen. Ab jetzt startet Ollama automatisch mit deinem Computer.',
    ],
    command: OLLAMA_INSTALL_COMMAND,
  },
  {
    code: 'JV-103',
    match: /file does not exist|manifest.*not found|model ['"]?[\w.:-]+['"]? not found|pull model manifest/i,
    title: 'Modell nicht gefunden',
    what: 'Ein Modell mit diesem Namen gibt es bei Ollama nicht (oder der Name ist falsch geschrieben).',
    fix: [
      'Den Modellnamen prüfen, z. B. "qwen3:8b" (mit Doppelpunkt, ohne Leerzeichen).',
      'Verfügbare Modelle findest du auf ollama.com/library.',
    ],
  },
  {
    code: 'JV-104',
    match: /no space left|not enough (disk )?space|insufficient (disk|storage)/i,
    title: 'Zu wenig Speicherplatz',
    what: 'Auf deinem Computer ist nicht genug Platz frei, um das Modell zu speichern.',
    fix: [
      'Mindestens 20 GB freimachen (Papierkorb leeren, grosse Downloads löschen).',
      'Danach den Download nochmals starten.',
    ],
  },
  {
    code: 'JV-105',
    match: /requires more system memory|out of memory|not enough memory|model requires more/i,
    title: 'Zu wenig Arbeitsspeicher für dieses Modell',
    what: 'Das Modell ist zu gross für den Arbeitsspeicher (RAM) deines Computers.',
    fix: [
      'Ein kleineres Modell wählen (Cmd + K), z. B. qwen3:4b oder qwen3:8b.',
      'Andere grosse Programme schliessen und es nochmals versuchen.',
    ],
  },
  {
    code: 'JV-101',
    match: /Could not start Ollama|Ollama.*(unreachable|not running)|connect(ion)? refused.*11434/i,
    title: 'KI-Antrieb (Ollama) startet nicht',
    what: 'Jarvis konnte seinen eingebauten KI-Antrieb nicht starten oder nicht erreichen.',
    fix: [
      'Jarvis komplett beenden (Menüleiste → Reaktor-Symbol → "Jarvis beenden") und neu öffnen.',
      'Ist die Ollama-App installiert und gestartet? Falls nicht: den Befehl unten ausführen.',
      'Hilft das nicht: den Computer neu starten und danach zuerst Ollama, dann Jarvis öffnen.',
    ],
    command: OLLAMA_INSTALL_COMMAND,
  },
  {
    code: 'JV-106',
    match: /Pull request failed|error sending request|dns error|timed out|timeout|network is unreachable/i,
    title: 'Keine Verbindung zum Internet oder zu Ollama',
    what: 'Der Download wurde unterbrochen oder der Server war nicht erreichbar.',
    fix: [
      'Internetverbindung prüfen.',
      'Den Download nach ein paar Minuten nochmals starten.',
    ],
  },
  {
    code: 'JV-107',
    match: /Pull returned status 5\d\d|Failed to pull/i,
    title: 'Modell-Download fehlgeschlagen',
    what: 'Ollama hat den Download abgelehnt. Der genaue Grund steht unten in den technischen Details.',
    fix: [
      'Ein anderes Modell wählen, z. B. qwen3:8b.',
      'Jarvis neu starten und den Download nochmals versuchen.',
    ],
  },
  // --- Einrichtung (erster Start) -----------------------------------------
  {
    code: 'JV-204',
    match: /mis-aligned LINKEDIT/i,
    title: 'Ein Jarvis-Baustein passt nicht zu deinem macOS',
    what:
      'Der Rust-Baustein von Jarvis wurde mit einer Einstellung gebaut, die macOS 27 ablehnt. Er muss einmal neu gebaut werden.',
    fix: [
      'Jarvis beenden.',
      'Im Terminal den Befehl unten ausführen.',
      'Jarvis wieder öffnen – der Baustein wird neu gebaut (einige Minuten).',
    ],
    command: 'cd ~/Jarvis && git pull && rm -rf .venv && ~/.local/bin/uv cache clean openjarvis-rust',
  },
  {
    code: 'JV-201',
    match: /Could not find ['"`]?uv|uv(\.exe)?['"`]? (is )?not (found|installed)|spawn.*uv/i,
    title: 'Hilfsprogramm "uv" fehlt',
    what: 'Jarvis braucht das Programm uv, um seinen Python-Teil einzurichten. Es ist nicht installiert oder wird nicht gefunden.',
    fix: [SETUP_SCRIPT_HINT, 'Danach Jarvis komplett beenden und neu öffnen.'],
  },
  {
    code: 'JV-202',
    match: /Could not find ['"`]?git|git(\.exe)?['"`]? (is )?not (found|installed)|xcrun: error|xcode-select/i,
    title: 'Hilfsprogramm "git" fehlt',
    what: 'Jarvis braucht git, um sich beim ersten Start herunterzuladen.',
    fix: [SETUP_SCRIPT_HINT, 'Danach Jarvis komplett beenden und neu öffnen.'],
  },
  {
    code: 'JV-203',
    match: /Rust toolchain|rustc|cargo(\.exe)? (is )?not (found|installed)|rustup/i,
    title: 'Rust fehlt',
    what: 'Ein Teil von Jarvis wird beim ersten Start mit Rust gebaut. Rust ist nicht installiert.',
    fix: [SETUP_SCRIPT_HINT, 'Danach Jarvis komplett beenden und neu öffnen.'],
  },
  {
    code: 'JV-206',
    match: /konnte nicht heruntergeladen werden|Failed to download OpenJarvis|git clone|Repository not found|could not read Username/i,
    title: 'Jarvis konnte sich nicht herunterladen',
    what:
      'Beim ersten Start lädt Jarvis seinen Hintergrund-Teil aus deinem GitHub-Projekt. Das hat nicht geklappt.',
    fix: [
      'Internetverbindung prüfen.',
      'Auf GitHub prüfen, ob dein Jarvis-Projekt auf "Public" steht (Settings → Danger Zone → Change visibility).',
      'Jarvis neu öffnen.',
    ],
  },
  {
    code: 'JV-205',
    match: /openjarvis_rust.*not importable|No module named ['"]?openjarvis_rust/i,
    title: 'Ein Jarvis-Baustein lässt sich nicht laden',
    what: 'Der Rust-Baustein von Jarvis wurde gebaut, startet aber nicht.',
    fix: [
      'Jarvis beenden.',
      'Im Terminal den Befehl unten ausführen und Jarvis wieder öffnen.',
      'Bleibt der Fehler: die technischen Details kopieren und Claude schicken.',
    ],
    command: 'cd ~/Jarvis && git pull && rm -rf .venv && ~/.local/bin/uv cache clean openjarvis-rust',
  },
  {
    code: 'JV-207',
    match: /uv sync|Failed to (build|prepare)|dependency resolution|No solution found/i,
    title: 'Einrichtung der Jarvis-Pakete fehlgeschlagen',
    what: 'Beim Installieren der Jarvis-Pakete ist ein Fehler aufgetreten (meist Internet oder fehlende Hilfsprogramme).',
    fix: [
      'Internetverbindung prüfen.',
      SETUP_SCRIPT_HINT,
      'Jarvis komplett beenden und neu öffnen.',
    ],
  },
  // --- Laufender Betrieb ---------------------------------------------------
  {
    code: 'JV-302',
    match: /address already in use|port .* (is )?(already )?in use|EADDRINUSE/i,
    title: 'Ein Anschluss (Port) ist schon belegt',
    what: 'Ein anderes Programm – oft eine zweite Jarvis- oder OpenJarvis-Instanz – benutzt bereits denselben Anschluss.',
    fix: [
      'Alle Jarvis- und OpenJarvis-Fenster schliessen (auch in der Menüleiste beenden).',
      'Den Computer neu starten, falls es danach weiterhin auftritt.',
    ],
  },
  {
    code: 'JV-301',
    match: /Failed to fetch|NetworkError|ECONNREFUSED|Cannot reach|nicht erreichbar|Load failed/i,
    title: 'Jarvis-Server antwortet nicht',
    what: 'Die Oberfläche erreicht den Jarvis-Hintergrunddienst nicht.',
    fix: [
      'Ein paar Sekunden warten – nach dem Start braucht der Dienst kurz.',
      'Sonst Jarvis komplett beenden und neu öffnen.',
    ],
  },
  {
    code: 'JV-303',
    match: /api key|unauthorized|401|invalid_api_key|authentication/i,
    title: 'API-Schlüssel fehlt oder ist ungültig',
    what: 'Ein Cloud-Modell (z. B. OpenAI, Anthropic, Google) hat den Schlüssel abgelehnt.',
    fix: [
      'Unter Einstellungen → API-Schlüssel den Schlüssel prüfen bzw. neu eintragen.',
      'Oder ein lokales Modell wählen (Cmd + K).',
    ],
  },
];

/** Turn any raw error into a clearly defined German explanation. */
export function explainError(raw: unknown): ExplainedError {
  const text =
    raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : JSON.stringify(raw ?? '');
  const rule = RULES.find((r) => r.match.test(text));
  if (rule) {
    return {
      code: rule.code,
      title: rule.title,
      what: rule.what,
      fix: rule.fix,
      command: rule.command,
      raw: text,
    };
  }
  return {
    code: 'JV-999',
    title: 'Unbekannter Fehler',
    what: 'Dieser Fehler ist noch nicht im Jarvis-Fehlerkatalog. Die technischen Details unten zeigen, was genau passiert ist.',
    fix: [
      'Jarvis komplett beenden und neu öffnen.',
      'Bleibt der Fehler: "Details kopieren" klicken und den Text an Claude schicken.',
    ],
    raw: text,
  };
}

/** One-line German summary, for logs and small spaces. */
export function shortError(raw: unknown): string {
  const e = explainError(raw);
  return `${e.code}: ${e.title}`;
}

/** The explanation as Markdown, for places that render chat messages. */
export function errorAsMarkdown(raw: unknown): string {
  const e = explainError(raw);
  const steps = e.fix.map((s, i) => `${i + 1}. ${s}`).join('\n');
  const cmd = e.command ? `\n\nBefehl fürs Terminal:\n\n\`\`\`\n${e.command}\n\`\`\`` : '';
  const details = e.raw.length > 600 ? `${e.raw.slice(0, 600)}…` : e.raw;
  return `**${e.code} – ${e.title}**\n\n${e.what}\n\nSo behebst du es:\n\n${steps}${cmd}\n\n> Technische Details: ${details.replace(/\n/g, ' ')}`;
}
