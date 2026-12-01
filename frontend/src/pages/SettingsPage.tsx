import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Palette,
  Globe,
  Cpu,
  Database,
  Info,
  Check,
  Sun,
  Moon,
  Monitor,
  Download,
  Upload,
  Trash2,
  Mic,
  Key,
  Search,
  Brain,
  RefreshCw,
} from 'lucide-react';
import { useAppStore, type ThemeMode } from '../lib/store';
import { deviceTimeZone, listTimeZones, resolveTimeZone, utcOffsetLabel } from '../lib/timezone';
import {
  checkHealth,
  fetchSpeechHealth,
  fetchTtsHealth,
  getMemoryStats,
  getCloudKeyStatus,
  saveCloudKey,
  fetchToolCredentialStatus,
  saveToolCredentials,
  deleteToolCredential,
  isTauri,
  type MemoryStats,
} from '../lib/api';
import { describeSystemVoice, listGermanVoices, previewVoice, usesMacVoices, voiceLabel } from '../lib/tts';

// Jarvis: GitHub repository whose releases are the app's updates.
const JARVIS_RELEASES_API = 'https://api.github.com/repos/bner8-cmd/Jarvis/releases/latest';
const JARVIS_RELEASES_PAGE = 'https://github.com/bner8-cmd/Jarvis/releases/latest';

const CLOUD_KEY_STATUS_CHANGED = 'openjarvis-cloud-key-status-changed';

/** True if version `a` (e.g. "1.0.10") is newer than `b`. */
export function isNewerVersion(a: string, b: string): boolean {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

/** Open a web page in the normal browser (the desktop window cannot). */
async function openExternal(url: string): Promise<void> {
  if (isTauri()) {
    try {
      const { open } = await import('@tauri-apps/plugin-shell');
      await open(url);
      return;
    } catch {
      // Fall through to the browser API below.
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function OllamaModelList() {
  const [models, setModels] = useState<Array<{ name: string; size: number }>>([]);
  useEffect(() => {
    fetch('http://localhost:11434/api/tags')
      .then(r => r.json())
      .then(data => setModels((data.models || []).map((m: any) => ({ name: m.name, size: m.size }))))
      .catch(() => setModels([]));
  }, []);
  if (models.length === 0) return <span className="text-xs" style={{ color: 'var(--color-text-tertiary)' }}>Keine Modelle installiert</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {models.map(m => (
        <span key={m.name} className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px]"
          style={{ background: 'var(--color-bg-tertiary)', color: 'var(--color-text)' }}>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)', display: 'inline-block' }} />
          {m.name} ({(m.size / 1e9).toFixed(1)} GB)
        </span>
      ))}
    </div>
  );
}

function ApiKeyInput({
  keyName,
  placeholder,
  toolName,
}: {
  keyName: string;
  placeholder: string;
  toolName?: string;
}) {
  const [value, setValue] = useState('');
  const [saved, setSaved] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const [error, setError] = useState('');
  const desktopKeyStorage = isTauri();
  const serverToolStorage = !desktopKeyStorage && !!toolName;
  const canManage = desktopKeyStorage || serverToolStorage;

  const refresh = useCallback(async () => {
    if (!canManage) {
      setHasKey(false);
      return;
    }
    try {
      const status = desktopKeyStorage
        ? await getCloudKeyStatus()
        : await fetchToolCredentialStatus(toolName!);
      setHasKey(!!status[keyName]);
    } catch {
      setHasKey(false);
    }
  }, [canManage, desktopKeyStorage, keyName, toolName]);

  useEffect(() => {
    void refresh();
    window.addEventListener(CLOUD_KEY_STATUS_CHANGED, refresh);
    return () => window.removeEventListener(CLOUD_KEY_STATUS_CHANGED, refresh);
  }, [refresh]);

  const save = async (v: string) => {
    const next = v.trim();
    if (!next) return;
    setError('');
    try {
      if (desktopKeyStorage) {
        await saveCloudKey(keyName, next);
      } else if (toolName) {
        await saveToolCredentials(toolName, { [keyName]: next });
      } else {
        return;
      }
      setValue('');
      setHasKey(true);
      setSaved(true);
      window.dispatchEvent(new Event(CLOUD_KEY_STATUS_CHANGED));
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e?.message || 'Schlüssel konnte nicht gespeichert werden');
    }
  };

  const remove = async () => {
    setError('');
    try {
      if (desktopKeyStorage) {
        await saveCloudKey(keyName, '');
      } else if (toolName) {
        await deleteToolCredential(toolName, keyName);
      } else {
        return;
      }
      setValue('');
      setHasKey(false);
      setSaved(true);
      window.dispatchEvent(new Event(CLOUD_KEY_STATUS_CHANGED));
      setTimeout(() => setSaved(false), 2000);
    } catch (e: any) {
      setError(e?.message || 'Schlüssel konnte nicht entfernt werden');
    }
  };

  return (
    <div className="flex items-center gap-2">
      <input
        type="password"
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={() => { if (value.trim()) void save(value); }}
        placeholder={hasKey ? 'Sicher gespeichert' : placeholder}
        disabled={!canManage}
        className="w-48 px-2 py-1 rounded text-xs"
        style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }} />
      {hasKey && (
        <button
          onClick={() => void remove()}
          className="px-2 py-1 rounded text-[10px] cursor-pointer"
          style={{ color: 'var(--color-error)', border: '1px solid var(--color-error)' }}
        >
          Entfernen
        </button>
      )}
      {saved && <span className="text-[10px]" style={{ color: 'var(--color-success)' }}>Gespeichert</span>}
      {error && <span className="text-[10px]" style={{ color: 'var(--color-error)' }}>{error}</span>}
    </div>
  );
}

function CloudProviderStatus({ label, keyName }: { label: string; keyName: string }) {
  const [hasKey, setHasKey] = useState(false);
  const desktopKeyStorage = isTauri();

  const refresh = useCallback(async () => {
    if (!desktopKeyStorage) {
      setHasKey(false);
      return;
    }
    try {
      const status = await getCloudKeyStatus();
      setHasKey(!!status[keyName]);
    } catch {
      setHasKey(false);
    }
  }, [desktopKeyStorage, keyName]);

  useEffect(() => {
    void refresh();
    window.addEventListener(CLOUD_KEY_STATUS_CHANGED, refresh);
    return () => window.removeEventListener(CLOUD_KEY_STATUS_CHANGED, refresh);
  }, [refresh]);

  return (
    <span className="flex items-center gap-1 text-xs" style={{ color: 'var(--color-text-secondary)' }}>
      <span style={{
        width: 6, height: 6, borderRadius: '50%', display: 'inline-block',
        background: hasKey ? 'var(--color-success)' : 'var(--color-text-tertiary)',
      }} />
      {label}
    </span>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="rounded-xl p-5"
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
    >
      <h3 className="text-sm font-semibold mb-4" style={{ color: 'var(--color-text)' }}>
        {title}
      </h3>
      {children}
    </div>
  );
}

function SettingRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3" style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
      <div className="min-w-0">
        <div className="text-sm" style={{ color: 'var(--color-text)' }}>{label}</div>
        {description && (
          <div className="text-xs mt-0.5 break-words" style={{ color: 'var(--color-text-tertiary)' }}>{description}</div>
        )}
      </div>
      <div>{children}</div>
    </div>
  );
}

type MemoryStatus =
  | { kind: 'loading' }
  | { kind: 'ready'; stats: MemoryStats }
  | { kind: 'error'; message: string };

export function MemoryStatusRow({
  status,
  onRetry,
}: {
  status: MemoryStatus;
  onRetry: () => void;
}) {
  const stats = status.kind === 'ready' ? status.stats : null;
  const description = status.kind === 'error'
    ? status.message
    : status.kind === 'loading'
      ? 'Wird geprüft...'
      : stats?.backend === 'none'
        ? 'Gedächtnis ist nicht eingerichtet'
        : 'Jarvis merkt sich Inhalte aus deinen Datenquellen und Dokumenten';
  const label = status.kind === 'loading'
    ? 'Wird geprüft...'
    : stats?.backend === 'none'
      ? 'Nicht eingerichtet'
      : stats
        ? `${stats.entries} Einträge`
        : 'Nicht erreichbar';

  return (
    <SettingRow label="Gespeicherte Erinnerungen" description={description}>
      <div className="flex items-center gap-2">
        <Brain size={14} style={{ color: stats && stats.backend !== 'none' ? 'var(--color-accent)' : 'var(--color-text-tertiary)' }} />
        <span className="text-xs whitespace-nowrap" style={{ color: 'var(--color-text-secondary)' }}>
          {label}
        </span>
        {status.kind === 'error' && (
          <button
            type="button"
            onClick={onRetry}
            className="text-xs underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--color-accent)' }}
          >
            Nochmals
          </button>
        )}
      </div>
    </SettingRow>
  );
}

const themeOptions: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Hell', icon: Sun },
  { value: 'dark', label: 'HUD (dunkel)', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function SettingsPage() {
  const settings = useAppStore((s) => s.settings);
  const timeZones = useMemo(listTimeZones, []);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const conversations = useAppStore((s) => s.conversations);
  const serverInfo = useAppStore((s) => s.serverInfo);
  const [healthy, setHealthy] = useState<boolean | null>(null);
  const [speechBackendAvailable, setSpeechBackendAvailable] = useState<boolean | null>(null);
  const [ttsBackend, setTtsBackend] = useState<{ available: boolean; backend?: string; voice_id?: string } | null>(null);
  // Jarvis: the computer's own German voice, used when no server voice exists.
  const [systemVoice, setSystemVoice] = useState<string | null>(null);
  const [germanVoices, setGermanVoices] = useState<{ name: string; lang: string }[]>([]);
  const [macVoices, setMacVoices] = useState(false);
  const [saved, setSaved] = useState(false);

  // Jarvis: updates are the GitHub releases of Ben's repository. The built-in
  // auto-updater is not set up for them, so check the latest release directly.
  const [updateCheckState, setUpdateCheckState] = useState<'idle' | 'checking' | 'available' | 'latest' | 'error'>('idle');
  const [updateInfo, setUpdateInfo] = useState('');

  // Jarvis: local build on this Mac (only in builds made by jarvis-update.sh).
  const repoDir = import.meta.env.VITE_JARVIS_REPO_DIR || '';
  const [selfUpdateState, setSelfUpdateState] = useState<'idle' | 'building' | 'installing' | 'error' | 'done'>('idle');
  const [selfUpdateLog, setSelfUpdateLog] = useState('');

  const handleSelfUpdate = useCallback(async () => {
    if (!repoDir) return;
    const script = `${repoDir}/jarvis-setup/jarvis-update.sh`;
    const clean = (t: string) => t.replace(/\x1b\[[0-9;]*m/g, '').trim();
    setSelfUpdateState('building');
    setSelfUpdateLog('');
    try {
      const { Command } = await import('@tauri-apps/plugin-shell');
      const out = await Command.create('jarvis-update-build', [script, '--build-only']).execute();
      const text = clean(`${out.stdout}\n${out.stderr}`);
      if (out.code !== 0) {
        setSelfUpdateState('error');
        setSelfUpdateLog(text.split('\n').slice(-25).join('\n'));
        return;
      }
      setSelfUpdateLog(text.split('\n').slice(-12).join('\n'));
      setSelfUpdateState('installing');
      // Runs on in the background, replaces the app and starts it again.
      await Command.create('jarvis-update-install', [script, '--install-only']).execute();
      const { exit } = await import('@tauri-apps/plugin-process');
      await exit(0);
    } catch (e: any) {
      setSelfUpdateState('error');
      setSelfUpdateLog(`JV-415 Aktualisieren konnte nicht gestartet werden: ${e?.message ?? String(e)}`);
    }
  }, [repoDir]);

  const handleCheckNow = useCallback(async () => {
    setUpdateCheckState('checking');
    setUpdateInfo('');
    try {
      const res = await fetch(JARVIS_RELEASES_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`GitHub antwortet mit ${res.status}`);
      const data = await res.json();
      const latest = String(data.tag_name || '').replace(/^jarvis-v/, '').replace(/^v/, '');
      let current = '';
      try {
        const { getVersion } = await import('@tauri-apps/api/app');
        current = await getVersion();
      } catch {
        current = '';
      }
      if (latest && current && isNewerVersion(latest, current)) {
        setUpdateCheckState('available');
        setUpdateInfo(`Neue Version ${latest} verfügbar (du hast ${current}).`);
      } else {
        setUpdateCheckState('latest');
        setUpdateInfo(current ? `Du hast die neueste Version (${current}).` : `Neueste Version: ${latest}.`);
      }
    } catch (e: any) {
      setUpdateCheckState('error');
      setUpdateInfo(`Prüfen fehlgeschlagen: ${e?.message ?? 'keine Verbindung zu GitHub'}`);
    }
  }, []);

  const [memoryStatus, setMemoryStatus] = useState<MemoryStatus>({ kind: 'loading' });
  const memoryRequestId = useRef(0);
  const refreshMemoryStatus = useCallback(async () => {
    const requestId = ++memoryRequestId.current;
    setMemoryStatus({ kind: 'loading' });
    try {
      const stats = await getMemoryStats();
      if (requestId === memoryRequestId.current) {
        setMemoryStatus({ kind: 'ready', stats });
      }
    } catch (error) {
      if (requestId === memoryRequestId.current) {
        setMemoryStatus({
          kind: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }, []);

  useEffect(() => {
    void refreshMemoryStatus();
    const onFocus = () => { void refreshMemoryStatus(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      ++memoryRequestId.current;
    };
  }, [refreshMemoryStatus, settings.apiUrl]);

  useEffect(() => {
    checkHealth().then(setHealthy);
    fetchSpeechHealth()
      .then((h) => setSpeechBackendAvailable(h.available))
      .catch(() => setSpeechBackendAvailable(false));
    fetchTtsHealth()
      .then((h) => setTtsBackend(h))
      .catch(() => setTtsBackend({ available: false }));
    describeSystemVoice()
      .then(setSystemVoice)
      .catch(() => setSystemVoice(null));
    listGermanVoices()
      .then(setGermanVoices)
      .catch(() => setGermanVoices([]));
    usesMacVoices()
      .then(setMacVoices)
      .catch(() => setMacVoices(false));
  }, []);

  const showSaved = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  const handleExport = () => {
    const data = localStorage.getItem('openjarvis-conversations') || '{}';
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `openjarvis-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string);
          if (data.version === 1) {
            localStorage.setItem('openjarvis-conversations', JSON.stringify(data));
            useAppStore.getState().loadConversations();
            showSaved();
          }
        } catch {}
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const [confirmClear, setConfirmClear] = useState(false);
  const handleClear = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    localStorage.removeItem('openjarvis-conversations');
    useAppStore.getState().loadConversations();
    setConfirmClear(false);
    showSaved();
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <header className="mb-6">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>
              Einstellungen
            </h1>
            {saved && (
              <span className="flex items-center gap-1 text-xs px-2 py-1 rounded-full" style={{
                background: 'var(--color-accent-subtle)',
                color: 'var(--color-success)',
              }}>
                <Check size={12} /> Gespeichert
              </span>
            )}
          </div>
          <p className="text-sm mt-2 max-w-2xl" style={{ color: 'var(--color-text-secondary)' }}>
            Hier stellst du ein, wie Jarvis aussieht, spricht und antwortet.
          </p>
        </header>

        <div className="flex flex-col gap-4">
          {/* Appearance */}
          <Section title="Darstellung">
            <SettingRow label="Design" description="So sieht Jarvis aus">
              <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: 'var(--color-bg-secondary)' }}>
                {themeOptions.map((opt) => {
                  const isActive = settings.theme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      onClick={() => { updateSettings({ theme: opt.value }); showSaved(); }}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer"
                      style={{
                        background: isActive ? 'var(--color-surface)' : 'transparent',
                        color: isActive ? 'var(--color-text)' : 'var(--color-text-tertiary)',
                        boxShadow: isActive ? 'var(--shadow-sm)' : 'none',
                      }}
                    >
                      <opt.icon size={14} />
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </SettingRow>
            <SettingRow label="Schriftgrösse">
              <select
                value={settings.fontSize}
                onChange={(e) => { updateSettings({ fontSize: e.target.value as any }); showSaved(); }}
                className="text-sm px-3 py-1.5 rounded-lg outline-none cursor-pointer"
                style={{
                  background: 'var(--color-bg-secondary)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <option value="small">Klein</option>
                <option value="default">Normal</option>
                <option value="large">Gross</option>
              </select>
            </SettingRow>
            <SettingRow
              label="Zeitzone"
              description={`Für Datum und Uhrzeit in Antworten. Jetzt: ${resolveTimeZone(settings.timeZone)} (${utcOffsetLabel(resolveTimeZone(settings.timeZone))})`}
            >
              <select
                aria-label="Zeitzone"
                value={settings.timeZone}
                onChange={(e) => { updateSettings({ timeZone: e.target.value }); showSaved(); }}
                className="text-sm px-3 py-1.5 rounded-lg outline-none cursor-pointer max-w-[14rem]"
                style={{
                  background: 'var(--color-bg-secondary)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              >
                <option value="">Automatisch ({deviceTimeZone()})</option>
                {timeZones.map((zone) => (
                  <option key={zone} value={zone}>{zone}</option>
                ))}
              </select>
            </SettingRow>
          </Section>

          {/* Connection */}
          <Section title="Verbindung">
            <SettingRow label="Server-Status" description={serverInfo ? `${serverInfo.engine} / ${serverInfo.model}` : 'Nicht verbunden'}>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: healthy === true ? 'var(--color-success)' : healthy === false ? 'var(--color-error)' : 'var(--color-text-tertiary)' }}
                />
                <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                  {healthy === true ? 'Verbunden' : healthy === false ? 'Nicht verbunden' : 'Wird geprüft...'}
                </span>
              </div>
            </SettingRow>
            <SettingRow label="API URL" description="Nur nötig, wenn das Backend auf einem anderen Port oder Rechner läuft">
              <input
                type="text"
                value={settings.apiUrl}
                onChange={(e) => { updateSettings({ apiUrl: e.target.value }); showSaved(); }}
                placeholder="http://localhost:8000"
                className="text-sm px-3 py-1.5 rounded-lg outline-none w-56"
                style={{
                  background: 'var(--color-bg-secondary)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </SettingRow>
            <SettingRow label="API-Schlüssel" description="Nur nötig, wenn der Server mit einem API-Schlüssel gestartet wurde">
              <input
                type="password"
                value={settings.apiKey}
                onChange={(e) => { updateSettings({ apiKey: e.target.value }); showSaved(); }}
                placeholder="OPENJARVIS_API_KEY"
                autoComplete="off"
                className="text-sm px-3 py-1.5 rounded-lg outline-none w-56"
                style={{
                  background: 'var(--color-bg-secondary)',
                  color: 'var(--color-text)',
                  border: '1px solid var(--color-border)',
                }}
              />
            </SettingRow>
          </Section>

          {/* Models */}
          <Section title="Modelle">
            <SettingRow label="Lokale Modelle (Ollama)" description="Modelle, die direkt auf deinem Gerät laufen">
              <OllamaModelList />
            </SettingRow>
            <div className="text-xs mt-2 px-1" style={{ color: 'var(--color-text-tertiary)' }}>
              Weitere Modelle herunterladen: im Chat Cmd + K drücken → Reiter „Download“.
            </div>
            <SettingRow label="Cloud-Anbieter" description="Grüner Punkt = Schlüssel ist hinterlegt. Ohne Schlüssel funktionieren Cloud-Modelle nicht.">
              <div className="flex flex-wrap gap-3">
                <CloudProviderStatus label="OpenAI" keyName="OPENAI_API_KEY" />
                <CloudProviderStatus label="Anthropic" keyName="ANTHROPIC_API_KEY" />
                <CloudProviderStatus label="Google" keyName="GEMINI_API_KEY" />
                <CloudProviderStatus label="OpenRouter" keyName="OPENROUTER_API_KEY" />
                <CloudProviderStatus label="Atlas Cloud" keyName="ATLASCLOUD_API_KEY" />
              </div>
            </SettingRow>
          </Section>

          {/* API Keys */}
          <Section title="API-Schlüssel (nur für Cloud-Modelle)">
            <div className="text-xs mb-1 px-1" style={{ color: 'var(--color-text-tertiary)' }}>
              Nicht nötig: Jarvis läuft lokal und gratis mit qwen3:8b. Ein Schlüssel ist nur nötig, wenn du ein
              Cloud-Modell nutzen willst. Das kostet beim jeweiligen Anbieter Geld.
            </div>
            <SettingRow label="OpenAI" description="ChatGPT-Modelle (platform.openai.com)">
              <ApiKeyInput keyName="OPENAI_API_KEY" placeholder="sk-..." />
            </SettingRow>
            <SettingRow label="Anthropic" description="Claude-Modelle (console.anthropic.com)">
              <ApiKeyInput keyName="ANTHROPIC_API_KEY" placeholder="sk-ant-..." />
            </SettingRow>
            <SettingRow label="Google" description="Gemini-Modelle (aistudio.google.com)">
              <ApiKeyInput keyName="GEMINI_API_KEY" placeholder="AI..." />
            </SettingRow>
            <SettingRow label="OpenRouter" description="Viele Anbieter mit einem Schlüssel (openrouter.ai)">
              <ApiKeyInput keyName="OPENROUTER_API_KEY" placeholder="sk-or-..." />
            </SettingRow>
            <SettingRow label="Atlas Cloud" description="Modelle über Atlas Cloud">
              <ApiKeyInput keyName="ATLASCLOUD_API_KEY" placeholder="Schlüssel" />
            </SettingRow>
          </Section>

          {/* Tools */}
          <Section title="Werkzeuge">
            <SettingRow label="Websuche" description="Damit Jarvis im Internet suchen kann. Gratis-Schlüssel auf tavily.com">
              <ApiKeyInput keyName="TAVILY_API_KEY" placeholder="tvly-..." toolName="web_search" />
            </SettingRow>
          </Section>

          {/* Memory */}
          <Section title="Gedächtnis">
            <MemoryStatusRow status={memoryStatus} onRetry={() => { void refreshMemoryStatus(); }} />
          </Section>

          {/* Model defaults */}
          <Section title="Modell-Standardwerte">
            <SettingRow label="Kreativität" description={`${settings.temperature} – tief = sachlich, hoch = verspielter`}>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={settings.temperature}
                onChange={(e) => { updateSettings({ temperature: parseFloat(e.target.value) }); showSaved(); }}
                className="w-32 cursor-pointer accent-[var(--color-accent)]"
              />
            </SettingRow>
            <SettingRow label="Maximale Antwortlänge" description={`${settings.maxTokens} Tokens (etwa ${Math.round(settings.maxTokens * 0.75)} Wörter)`}>
              <input
                type="range"
                min="256"
                max="32768"
                step="256"
                value={settings.maxTokens}
                onChange={(e) => { updateSettings({ maxTokens: parseInt(e.target.value) }); showSaved(); }}
                className="w-32 cursor-pointer accent-[var(--color-accent)]"
              />
            </SettingRow>
          </Section>

          {/* Speech */}
          <Section title="Sprache">
            <SettingRow label="Spracheingabe" description="Mikrofon für Diktat aktivieren">
              <button
                onClick={() => { updateSettings({ speechEnabled: !settings.speechEnabled }); showSaved(); }}
                className="relative w-11 h-6 rounded-full transition-colors cursor-pointer"
                style={{
                  background: settings.speechEnabled ? 'var(--color-accent)' : 'var(--color-bg-tertiary)',
                }}
              >
                <span
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform bg-white"
                  style={{
                    transform: settings.speechEnabled ? 'translateX(20px)' : 'translateX(0)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  }}
                />
              </button>
            </SettingRow>
            <SettingRow label="Sprachausgabe" description="Vorlese-Knopf bei Jarvis-Antworten anzeigen">
              <button
                onClick={() => { updateSettings({ voiceOutputEnabled: !settings.voiceOutputEnabled }); showSaved(); }}
                className="relative w-11 h-6 rounded-full transition-colors cursor-pointer"
                style={{
                  background: settings.voiceOutputEnabled ? 'var(--color-accent)' : 'var(--color-bg-tertiary)',
                }}
              >
                <span
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform bg-white"
                  style={{
                    transform: settings.voiceOutputEnabled ? 'translateX(20px)' : 'translateX(0)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  }}
                />
              </button>
            </SettingRow>
            <SettingRow label="Antworten automatisch vorlesen" description={settings.voiceOutputEnabled ? 'Jede Antwort von Jarvis direkt vorlesen' : 'Zuerst „Sprachausgabe“ einschalten'}>
              <button
                onClick={() => { updateSettings({ voiceAutoplay: !settings.voiceAutoplay }); showSaved(); }}
                disabled={!settings.voiceOutputEnabled}
                className="relative w-11 h-6 rounded-full transition-colors cursor-pointer"
                style={{
                  background: settings.voiceAutoplay && settings.voiceOutputEnabled ? 'var(--color-accent)' : 'var(--color-bg-tertiary)',
                  opacity: settings.voiceOutputEnabled ? 1 : 0.4,
                  cursor: settings.voiceOutputEnabled ? 'pointer' : 'default',
                }}
              >
                <span
                  className="absolute top-0.5 left-0.5 w-5 h-5 rounded-full transition-transform bg-white"
                  style={{
                    transform: settings.voiceAutoplay && settings.voiceOutputEnabled ? 'translateX(20px)' : 'translateX(0)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
                  }}
                />
              </button>
            </SettingRow>
            <SettingRow
              label="Stimme"
              description={ttsBackend?.available
                ? 'Mit dieser Stimme liest Jarvis seine Antworten vor'
                : systemVoice ? `Wird verwendet: ${systemVoice}` : 'Mit dieser Stimme liest Jarvis seine Antworten vor'}
            >
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: ttsBackend?.available || systemVoice ? 'var(--color-success)' : 'var(--color-text-tertiary)',
                  }}
                />
                {ttsBackend?.available ? (
                  <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                    {`${ttsBackend.backend}${ttsBackend.voice_id ? ` / ${ttsBackend.voice_id}` : ''}`}
                  </span>
                ) : systemVoice ? (
                  <button
                    onClick={() => { void previewVoice(); }}
                    className="text-xs px-3 py-1.5 rounded-lg cursor-pointer"
                    style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  >
                    Probehören
                  </button>
                ) : (
                  <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                    {ttsBackend === null ? 'Wird geprüft...' : 'Keine Stimme gefunden'}
                  </span>
                )}
              </div>
            </SettingRow>
            {!ttsBackend?.available && germanVoices.length > 0 && (
              <div className="py-3" style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
                <div className="text-xs mb-2" style={{ color: 'var(--color-text-tertiary)' }}>
                  Deutsche Stimmen auf diesem Mac – zum Auswählen anklicken:
                </div>
                <div className="flex flex-wrap gap-2">
                  {[{ name: '', label: 'Automatisch (männlich bevorzugt)' }, ...germanVoices.map((v) => ({ name: v.name, label: voiceLabel(v.name) }))].map((v) => {
                    const active = settings.voiceName === v.name;
                    return (
                      <button
                        key={v.name || 'auto'}
                        aria-pressed={active}
                        onClick={() => {
                          updateSettings({ voiceName: v.name });
                          showSaved();
                          describeSystemVoice().then(setSystemVoice).catch(() => {});
                          void previewVoice();
                        }}
                        className="text-xs px-3 py-1.5 rounded-lg cursor-pointer"
                        style={{
                          background: active ? 'var(--color-accent)' : 'var(--color-bg-tertiary)',
                          color: active ? 'var(--color-bg)' : 'var(--color-text)',
                          border: '1px solid var(--color-border)',
                        }}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {!ttsBackend?.available && systemVoice && !macVoices && (
              <SettingRow
                label="Stimmlage"
                description={`${settings.voicePitch.toFixed(1)} – tiefer klingt männlicher, 1.0 = normal`}
              >
                <input
                  type="range"
                  min="0.5"
                  max="1.5"
                  step="0.1"
                  value={settings.voicePitch}
                  aria-label="Stimmlage"
                  onChange={(e) => { updateSettings({ voicePitch: parseFloat(e.target.value) }); showSaved(); }}
                  onMouseUp={() => { void previewVoice(); }}
                  className="w-32 cursor-pointer accent-[var(--color-accent)]"
                />
              </SettingRow>
            )}
            <SettingRow label="Spracherkennung" description="Wandelt deine Sprache in Text um (Whisper, läuft lokal)">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: speechBackendAvailable === true ? 'var(--color-success)'
                      : speechBackendAvailable === false ? 'var(--color-text-tertiary)'
                      : 'var(--color-text-tertiary)',
                  }}
                />
                <span className="text-xs" style={{ color: 'var(--color-text-secondary)' }}>
                  {speechBackendAvailable === null ? 'Wird geprüft...'
                    : speechBackendAvailable ? 'Bereit'
                    : 'Nicht eingerichtet'}
                </span>
              </div>
            </SettingRow>
            {!speechBackendAvailable && speechBackendAvailable !== null && (
              <div className="text-xs mt-2 px-1" style={{ color: 'var(--color-text-tertiary)' }}>
                Die Spracherkennung (Whisper) fehlt. Schreib Claude, damit sie nachinstalliert wird.
              </div>
            )}
          </Section>

          {/* Data */}
          <Section title="Daten">
            <SettingRow label="Gespräche" description={`${conversations.length} lokal gespeichert`}>
              <div className="flex gap-2">
                <button
                  onClick={handleExport}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  style={{ background: 'var(--color-bg-secondary)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-bg-tertiary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-bg-secondary)')}
                >
                  <Download size={12} /> Export
                </button>
                <button
                  onClick={handleImport}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                  style={{ background: 'var(--color-bg-secondary)', color: 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-bg-tertiary)')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-bg-secondary)')}
                >
                  <Upload size={12} /> Import
                </button>
              </div>
            </SettingRow>
            <SettingRow label="Alle Daten löschen" description="Alle Gespräche endgültig löschen">
              <button
                onClick={handleClear}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                style={{
                  color: confirmClear ? 'white' : 'var(--color-error)',
                  background: confirmClear ? 'var(--color-error)' : 'transparent',
                  border: '1px solid var(--color-error)',
                }}
                onMouseEnter={(e) => { if (!confirmClear) e.currentTarget.style.background = 'rgba(220,38,38,0.1)'; }}
                onMouseLeave={(e) => { if (!confirmClear) e.currentTarget.style.background = 'transparent'; }}
              >
                <Trash2 size={12} /> {confirmClear ? 'Click again to confirm' : 'Clear'}
              </button>
            </SettingRow>
          </Section>

          {/* Updates */}
          <Section title="Aktualisierungen">
            {repoDir && (
              <>
                <SettingRow
                  label="Jarvis aktualisieren"
                  description={selfUpdateState === 'building'
                    ? 'Neue Änderungen werden übernommen und Jarvis wird gebaut (1–3 Minuten) ...'
                    : selfUpdateState === 'installing'
                      ? 'Fertig gebaut – Jarvis startet gleich neu ...'
                      : selfUpdateState === 'error'
                        ? 'Das Update hat nicht geklappt. Die bisherige Version läuft weiter.'
                        : 'Übernimmt neue Änderungen (GitHub und .patch-Dateien in Downloads), baut Jarvis neu und startet es.'}
                >
                  <button
                    onClick={() => { void handleSelfUpdate(); }}
                    disabled={selfUpdateState === 'building' || selfUpdateState === 'installing'}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                    style={{ background: 'var(--color-accent)', color: 'var(--color-bg)', border: '1px solid var(--color-border)', cursor: 'pointer' }}
                  >
                    <RefreshCw size={12} className={selfUpdateState === 'building' || selfUpdateState === 'installing' ? 'animate-spin' : ''} />
                    {selfUpdateState === 'building' ? 'Baue ...' : selfUpdateState === 'installing' ? 'Starte neu ...' : 'Jetzt aktualisieren'}
                  </button>
                </SettingRow>
                {selfUpdateLog && (
                  <pre
                    aria-label="Update-Protokoll"
                    className="text-[11px] mt-2 p-3 rounded-lg whitespace-pre-wrap break-words max-h-64 overflow-y-auto"
                    style={{ background: 'var(--color-bg-secondary)', color: selfUpdateState === 'error' ? 'var(--color-error)' : 'var(--color-text-secondary)', border: '1px solid var(--color-border)' }}
                  >
                    {selfUpdateLog}
                  </pre>
                )}
              </>
            )}
            <SettingRow label="Nach Updates suchen" description={updateInfo || 'Schaut auf GitHub nach, ob es eine neuere Jarvis-Version gibt'}>
              <div className="flex items-center gap-2">
                {updateCheckState === 'available' && (
                  <button
                    onClick={() => { void openExternal(JARVIS_RELEASES_PAGE); }}
                    className="text-xs px-3 py-1.5 rounded-lg cursor-pointer"
                    style={{ background: 'var(--color-accent)', color: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
                  >
                    Herunterladen
                  </button>
                )}
                <button
                  onClick={handleCheckNow}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
                  style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)', color: 'var(--color-text)', cursor: 'pointer' }}
                  disabled={updateCheckState === 'checking'}
                >
                  <RefreshCw size={12} className={updateCheckState === 'checking' ? 'animate-spin' : ''} />
                  {updateCheckState === 'checking' ? 'Wird geprüft...' : 'Jetzt prüfen'}
                </button>
              </div>
            </SettingRow>
          </Section>

          {/* About */}
          <Section title="Über Jarvis">
            <div className="text-sm" style={{ color: 'var(--color-text-secondary)' }}>
              <p className="mb-2">
                <span className="font-semibold" style={{ color: 'var(--color-text)' }}>J.A.R.V.I.S.</span> — dein persönlicher KI-Assistent, der lokal auf deinem Gerät läuft.
              </p>
              <p className="text-xs" style={{ color: 'var(--color-text-tertiary)' }}>
                Basiert auf OpenJarvis (Stanford SAIL, Apache-2.0-Lizenz). Jarvis ist eine eigenständige, angepasste Version und kein offizielles OpenJarvis-Produkt.
              </p>
              <div className="flex gap-3 mt-3 text-xs">
                <a
                  href="https://openjarvis.stanford.edu/"
                  onClick={(e) => { e.preventDefault(); void openExternal('https://openjarvis.stanford.edu/'); }}
                  style={{ color: 'var(--color-accent)', cursor: 'pointer' }}
                >
                  OpenJarvis-Projekt
                </a>
                <a
                  href="https://open-jarvis.github.io/OpenJarvis/"
                  onClick={(e) => { e.preventDefault(); void openExternal('https://open-jarvis.github.io/OpenJarvis/'); }}
                  style={{ color: 'var(--color-accent)', cursor: 'pointer' }}
                >
                  OpenJarvis-Dokumentation
                </a>
              </div>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
