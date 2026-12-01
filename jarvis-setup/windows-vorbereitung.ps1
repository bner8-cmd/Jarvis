# ---------------------------------------------------------------------------
# Jarvis – Vorbereitung für Windows (einmalig ausführen)
#
# So startest du dieses Skript:
#   1. Startmenü öffnen, "PowerShell" tippen, Rechtsklick -> "Als Administrator ausführen"
#   2. Diese Zeile eingeben (Pfad ggf. anpassen) und Enter drücken:
#        powershell -ExecutionPolicy Bypass -File "$HOME\Downloads\windows-vorbereitung.ps1"
#
# Das Skript installiert, was Jarvis im Hintergrund braucht:
#   - Git                         (lädt das Jarvis-Backend herunter)
#   - uv                          (verwaltet Python für das Jarvis-Backend)
#   - Rust + Visual Studio Build Tools (C++) (bauen einmalig einen Jarvis-Baustein)
#   - Ollama                      (KI-Antrieb, fuehrt die Modelle aus)
# ---------------------------------------------------------------------------
$ErrorActionPreference = 'Continue'

function Info($t) { Write-Host $t -ForegroundColor Cyan }
function Hinweis($t) { Write-Host $t -ForegroundColor Yellow }

Info "== J.A.R.V.I.S. - Vorbereitung fuer Windows =="
Write-Host ""

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Hinweis "winget fehlt. Bitte im Microsoft Store den 'App-Installer' installieren/aktualisieren und das Skript erneut starten."
    exit 1
}

function Installiere($id, $name, $extra) {
    $vorhanden = winget list --id $id -e --accept-source-agreements 2>$null | Select-String $id
    if ($vorhanden) {
        Info "$name ist schon installiert. OK"
    } else {
        Hinweis "$name wird installiert ..."
        if ($extra) {
            winget install --id $id -e --accept-package-agreements --accept-source-agreements --override $extra
        } else {
            winget install --id $id -e --accept-package-agreements --accept-source-agreements
        }
    }
}

# 1) Git
Installiere 'Git.Git' 'Schritt 1/5: Git' $null

# 2) uv
if ((Get-Command uv -ErrorAction SilentlyContinue) -or (Test-Path "$HOME\.local\bin\uv.exe")) {
    Info "Schritt 2/5: uv ist schon installiert. OK"
} else {
    Hinweis "Schritt 2/5: uv wird installiert ..."
    powershell -ExecutionPolicy Bypass -c "irm https://astral.sh/uv/install.ps1 | iex"
}

# 3) Visual Studio Build Tools (C++), nötig für Rust unter Windows
Installiere 'Microsoft.VisualStudio.2022.BuildTools' 'Schritt 3/5: Visual Studio Build Tools (C++, dauert 5-15 Minuten)' '--quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended'

# 4) Rust
if ((Get-Command cargo -ErrorAction SilentlyContinue) -or (Test-Path "$HOME\.cargo\bin\cargo.exe")) {
    Info "Schritt 4/5: Rust ist schon installiert. OK"
} else {
    Installiere 'Rustlang.Rustup' 'Schritt 4/5: Rust' $null
    $rustup = "$HOME\.cargo\bin\rustup.exe"
    if (Test-Path $rustup) { & $rustup default stable }
}

# 5) Ollama (KI-Antrieb, fuehrt die Modelle aus)
Installiere 'Ollama.Ollama' 'Schritt 5/5: Ollama' $null

Write-Host ""
Info "Fertig! Bitte einmal ab- und wieder anmelden (oder neu starten),"
Info "dann die Jarvis-Setup-Datei (.exe) installieren und Jarvis starten."
Write-Host "Beim ersten Start richtet sich Jarvis selbst ein (5-15 Minuten, je nach Internet)."
Write-Host "Falls Windows 'Der Computer wurde durch Windows geschuetzt' zeigt:"
Write-Host "  'Weitere Informationen' -> 'Trotzdem ausfuehren' klicken."
