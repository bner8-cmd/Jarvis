/**
 * Jarvis Arc-Reactor emblem — animated HUD logo used across the app.
 * Pure SVG + CSS (see .jarvis-reactor rules in styles/jarvis-hud.css),
 * so it scales cleanly and follows the theme accent colour.
 */
import { useId } from 'react';

interface ArcReactorProps {
  size?: number;
  /** Disable rotation/pulse (e.g. for tiny icons). */
  still?: boolean;
  className?: string;
}

export function ArcReactor({ size = 96, still = false, className = '' }: ArcReactorProps) {
  const segments = Array.from({ length: 10 }, (_, i) => i * 36);
  const coreId = `jr-core-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={`jarvis-reactor ${still ? 'is-still' : ''} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={coreId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="35%" stopColor="#bff6ff" />
          <stop offset="70%" stopColor="var(--color-accent)" />
          <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Outer HUD ring with ticks */}
      <g className="jr-spin-slow">
        <circle cx="100" cy="100" r="94" fill="none" stroke="var(--color-accent)" strokeOpacity="0.35" strokeWidth="1.5" />
        {Array.from({ length: 60 }, (_, i) => (
          <line
            key={i}
            x1="100"
            y1="6"
            x2="100"
            y2={i % 5 === 0 ? 16 : 11}
            stroke="var(--color-accent)"
            strokeOpacity={i % 5 === 0 ? 0.8 : 0.35}
            strokeWidth={i % 5 === 0 ? 2 : 1}
            transform={`rotate(${i * 6} 100 100)`}
          />
        ))}
      </g>

      {/* Broken arc ring, counter-rotating */}
      <g className="jr-spin-rev">
        <circle
          cx="100"
          cy="100"
          r="78"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="3"
          strokeDasharray="60 18 12 18"
          strokeLinecap="round"
          strokeOpacity="0.75"
        />
      </g>

      {/* Coil segments */}
      <g>
        {segments.map((deg) => (
          <rect
            key={deg}
            x="92"
            y="34"
            width="16"
            height="24"
            rx="3"
            fill="var(--color-accent)"
            fillOpacity="0.22"
            stroke="var(--color-accent)"
            strokeWidth="1.5"
            transform={`rotate(${deg} 100 100)`}
          />
        ))}
        <circle cx="100" cy="100" r="62" fill="none" stroke="var(--color-accent)" strokeOpacity="0.5" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="40" fill="none" stroke="var(--color-accent)" strokeWidth="2.5" />
      </g>

      {/* Glowing core */}
      <circle className="jr-pulse" cx="100" cy="100" r="34" fill={`url(#${coreId})`} />
      <polygon
        points="100,76 121,112 79,112"
        fill="none"
        stroke="#e9fdff"
        strokeWidth="2.5"
        strokeLinejoin="round"
        opacity="0.9"
      />
    </svg>
  );
}

/** "JARVIS" wordmark next to a small reactor. */
export function JarvisWordmark({ size = 26 }: { size?: number }) {
  return (
    <div className="flex items-center gap-2 select-none">
      <ArcReactor size={size} still />
      <span className="jarvis-wordmark">J.A.R.V.I.S.</span>
    </div>
  );
}
