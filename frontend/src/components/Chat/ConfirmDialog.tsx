import { useEffect, useState } from 'react';
import { ShieldQuestion, Check, X } from 'lucide-react';
import { useAppStore } from '../../lib/store';
import { answerConfirmation, fetchPendingConfirmations, type ToolConfirmation } from '../../lib/api';

/**
 * Jarvis asks before risky actions on this computer (deleting, installing,
 * writing files, unknown commands). While a reply is being generated the
 * server is polled for such questions; each is shown with "Ja" / "Nein".
 */
export function ConfirmDialog() {
  const isStreaming = useAppStore((s) => s.streamState.isStreaming);
  const [items, setItems] = useState<ToolConfirmation[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isStreaming) {
      setItems([]);
      return;
    }
    let stopped = false;
    const poll = async () => {
      try {
        const list = await fetchPendingConfirmations();
        if (!stopped) setItems(list);
      } catch {
        // The server is busy; try again on the next tick.
      }
    };
    void poll();
    const timer = window.setInterval(poll, 1000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [isStreaming]);

  const current = items[0];
  if (!current) return null;

  const decide = async (approve: boolean) => {
    setBusy(current.id);
    setError(null);
    try {
      await answerConfirmation(current.id, approve);
      setItems((list) => list.filter((i) => i.id !== current.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="absolute inset-0 z-40 flex items-center justify-center px-6"
      style={{ background: 'color-mix(in srgb, var(--color-bg) 70%, transparent)', backdropFilter: 'blur(4px)' }}
      role="alertdialog"
      aria-label="Jarvis fragt um Erlaubnis"
    >
      <div
        className="w-full max-w-lg rounded-2xl p-5"
        style={{ background: 'var(--color-bg-secondary)', border: '1px solid var(--color-accent)', boxShadow: '0 0 40px color-mix(in srgb, var(--color-accent) 25%, transparent)' }}
      >
        <div className="flex items-center gap-2 mb-3">
          <ShieldQuestion size={18} style={{ color: 'var(--color-accent)' }} />
          <span className="font-semibold">Darf Jarvis das tun?</span>
        </div>
        <p className="text-sm mb-2" style={{ color: 'var(--color-text-secondary)' }}>{current.description}</p>
        {typeof current.arguments.command === 'string' && (
          <pre
            className="text-xs p-3 rounded-lg whitespace-pre-wrap break-all mb-3"
            style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)' }}
          >
            {current.arguments.command}
          </pre>
        )}
        {typeof current.arguments.content === 'string' && (
          <pre
            className="text-xs p-3 rounded-lg whitespace-pre-wrap break-words mb-3 max-h-40 overflow-y-auto"
            style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)' }}
          >
            {current.arguments.content.length > 600 ? `${current.arguments.content.slice(0, 600)} …` : current.arguments.content}
          </pre>
        )}
        {error && <p className="text-xs mb-2" style={{ color: 'var(--color-error)' }}>{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            onClick={() => { void decide(false); }}
            disabled={busy !== null}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm cursor-pointer"
            style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
          >
            <X size={14} /> Nein
          </button>
          <button
            onClick={() => { void decide(true); }}
            disabled={busy !== null}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer"
            style={{ background: 'var(--color-accent)', color: 'var(--color-bg)', border: '1px solid var(--color-accent)' }}
          >
            <Check size={14} /> Ja, ausführen
          </button>
        </div>
        {items.length > 1 && (
          <p className="text-xs mt-3" style={{ color: 'var(--color-text-tertiary)' }}>
            Danach noch {items.length - 1} weitere Frage(n).
          </p>
        )}
      </div>
    </div>
  );
}
