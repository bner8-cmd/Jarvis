import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, Copy, Check } from 'lucide-react';
import { explainError } from '../lib/errors';

/**
 * Shows an error the Jarvis way: code + clear German headline, what
 * happened, numbered fix steps, an optional Terminal command, and the raw
 * technical details (collapsed, copyable).
 */
export function ErrorExplainer({ error, compact = false }: { error: unknown; compact?: boolean }) {
  const e = explainError(error);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'cmd' | 'raw' | null>(null);

  const copy = async (text: string, which: 'cmd' | 'raw') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* clipboard not available — the text is still selectable */
    }
  };

  return (
    <div
      role="alert"
      className={`rounded-xl text-left ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'}`}
      style={{
        background: 'color-mix(in srgb, var(--color-error) 9%, transparent)',
        border: '1px solid color-mix(in srgb, var(--color-error) 28%, transparent)',
        color: 'var(--color-text)',
      }}
    >
      <div className="flex items-start gap-2">
        <AlertTriangle size={compact ? 14 : 16} className="shrink-0 mt-0.5" style={{ color: 'var(--color-error)' }} />
        <div className="min-w-0 flex-1">
          <div className="font-semibold" style={{ color: 'var(--color-error)' }}>
            <span className="jarvis-hud-label mr-2" style={{ color: 'var(--color-error)' }}>{e.code}</span>
            {e.title}
          </div>
          <p className="mt-1" style={{ color: 'var(--color-text-secondary)' }}>{e.what}</p>

          <div className="mt-2 font-medium">So behebst du es:</div>
          <ol className="mt-1 list-decimal pl-5 space-y-0.5" style={{ color: 'var(--color-text-secondary)' }}>
            {e.fix.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>

          {e.command && (
            <div className="mt-2 flex items-start gap-2">
              <code
                className="flex-1 rounded-md px-2 py-1.5 text-xs"
                style={{
                  background: 'var(--color-code-bg)',
                  border: '1px solid var(--color-border)',
                  wordBreak: 'break-all',
                  userSelect: 'all',
                }}
              >
                {e.command}
              </code>
              <button
                type="button"
                onClick={() => void copy(e.command!, 'cmd')}
                className="shrink-0 rounded-md px-2 py-1.5 text-xs flex items-center gap-1 cursor-pointer"
                style={{ border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)' }}
              >
                {copied === 'cmd' ? <Check size={12} /> : <Copy size={12} />}
                {copied === 'cmd' ? 'Kopiert' : 'Kopieren'}
              </button>
            </div>
          )}

          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className="flex items-center gap-1 text-xs cursor-pointer"
              style={{ color: 'var(--color-text-tertiary)' }}
            >
              {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
              Technische Details
            </button>
            <button
              type="button"
              onClick={() => void copy(`${e.code} ${e.title}\n\n${e.raw}`, 'raw')}
              className="flex items-center gap-1 text-xs cursor-pointer"
              style={{ color: 'var(--color-text-tertiary)' }}
            >
              {copied === 'raw' ? <Check size={12} /> : <Copy size={12} />}
              {copied === 'raw' ? 'Kopiert' : 'Details kopieren'}
            </button>
          </div>
          {open && (
            <pre
              className="mt-1 max-h-48 overflow-auto rounded-md px-2 py-1.5 text-[11px] whitespace-pre-wrap"
              style={{
                background: 'var(--color-code-bg)',
                border: '1px solid var(--color-border)',
                color: 'var(--color-text-tertiary)',
                wordBreak: 'break-word',
              }}
            >
              {e.raw}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
