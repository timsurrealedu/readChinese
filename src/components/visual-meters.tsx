import { getDifficulty } from "@/lib/difficulty";

export function DifficultyBars({ pctUnknown }: { pctUnknown: number }) {
  const { label, bars, colorVar } = getDifficulty(pctUnknown);
  const heights = [6, 9, 12];

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--fg-1)" }}>
      <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
        {heights.map((h, i) => (
          <span
            key={i}
            className="w-[3px] rounded-full"
            style={{
              height: `${h}px`,
              backgroundColor: i < bars ? colorVar : "var(--bg-well)",
            }}
          />
        ))}
      </span>
      <span>{label}</span>
    </span>
  );
}

export function GoalRing({ current, target }: { current: number; target: number }) {
  const pct = target > 0 ? Math.min(current / target, 1) : 0;
  const radius = 13;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - pct);
  const done = target > 0 && current >= target;

  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      className="shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        stroke="var(--bg-well)"
        strokeWidth="3.5"
      />
      <circle
        cx="18"
        cy="18"
        r={radius}
        fill="none"
        stroke={done ? "var(--status-ok)" : "var(--accent)"}
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 18 18)"
      />
      {done && (
        <path
          d="M14.5 18.25l2.25 2.25 4.75-4.75"
          fill="none"
          stroke="var(--status-ok)"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

export function MasteryDots({ level, max = 5 }: { level: number; max?: number }) {
  const filled = Math.max(0, Math.min(level, max));
  return (
    <span
      className="inline-flex items-center gap-1"
      aria-label={`Mastery ${filled} of ${max}`}
      title={`Mastery ${filled} of ${max}`}
    >
      {Array.from({ length: max }).map((_, i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full"
          style={{
            backgroundColor: i < filled ? "var(--accent)" : "var(--bg-well)",
          }}
        />
      ))}
    </span>
  );
}
