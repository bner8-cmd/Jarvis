import { X } from 'lucide-react';
import { ArcReactor } from '../ArcReactor';
import { useLiveStore, LIVE_LABELS } from '../../lib/live';
import { useAppStore } from '../../lib/store';
import { stripThinkTags } from '../../lib/message-text';

/**
 * Jarvis live conversation screen: a large arc reactor that reacts to your
 * voice while listening and pulses while Jarvis speaks.
 */
export function LiveOverlay() {
  const mode = useLiveStore((s) => s.mode);
  const wanted = useLiveStore((s) => s.wanted);
  const level = useLiveStore((s) => s.level);
  const hearing = useLiveStore((s) => s.hearing);
  const error = useLiveStore((s) => s.error);
  const stop = useLiveStore((s) => s.stop);
  const messages = useAppStore((s) => s.messages);
  const streamContent = useAppStore((s) => s.streamState.content);

  if (!wanted && mode === 'off') return null;

  const last = [...messages].reverse().find((m) => m.role === 'assistant');
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const answer = stripThinkTags(mode === 'thinking' && streamContent ? streamContent : last?.content ?? '');
  const scale = mode === 'listening' ? 1 + level * 0.45 : 1;

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col items-center justify-center px-6"
      style={{ background: 'color-mix(in srgb, var(--color-bg) 88%, transparent)', backdropFilter: 'blur(6px)' }}
      role="dialog"
      aria-label="Gesprächsmodus"
    >
      <div
        className={`jarvis-live-reactor ${mode === 'speaking' ? 'is-speaking' : ''} ${mode === 'thinking' || mode === 'transcribing' ? 'is-thinking' : ''}`}
        style={{ transform: `scale(${scale.toFixed(3)})` }}
      >
        <ArcReactor size={220} />
      </div>

      <div className="jarvis-hud-label mt-8 mb-2">
        Gesprächsmodus{hearing && mode === 'listening' ? ' · ich höre dich' : ''}
      </div>
      <div className="text-xl font-semibold jarvis-glow-text mb-4">{LIVE_LABELS[mode] || 'Starte …'}</div>

      {lastUser && mode !== 'listening' && (
        <p className="text-sm text-center max-w-xl mb-2" style={{ color: 'var(--color-text-tertiary)' }}>
          Du: {lastUser.content.length > 160 ? `${lastUser.content.slice(0, 160)} …` : lastUser.content}
        </p>
      )}
      {answer && (mode === 'speaking' || mode === 'thinking') && (
        <p className="text-sm text-center max-w-xl" style={{ color: 'var(--color-text-secondary)' }}>
          {answer.length > 400 ? `${answer.slice(0, 400)} …` : answer}
        </p>
      )}
      {error && (
        <p className="text-sm text-center max-w-xl mt-3" style={{ color: 'var(--color-error)' }}>{error}</p>
      )}

      <button
        onClick={stop}
        className="mt-8 flex items-center gap-2 px-4 py-2 rounded-xl text-sm cursor-pointer"
        style={{ background: 'var(--color-bg-tertiary)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
      >
        <X size={14} /> Gespräch beenden
      </button>
    </div>
  );
}
