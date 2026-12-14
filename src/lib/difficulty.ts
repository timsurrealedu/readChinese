export function estimateReadMinutes(hanziCount: number): string {
  const mins = Math.max(1, Math.round(hanziCount / 120));
  return `${mins} min`;
}

export function getDifficulty(pctUnknown: number): {
  label: string;
  bars: 1 | 2 | 3;
  colorVar: string;
} {
  if (pctUnknown === 0) {
    return { label: "Easy", bars: 1, colorVar: "var(--status-ok)" };
  }
  if (pctUnknown <= 10) {
    return { label: "Just right", bars: 2, colorVar: "var(--accent)" };
  }
  if (pctUnknown <= 25) {
    return { label: "Stretch", bars: 3, colorVar: "var(--status-warn)" };
  }
  return { label: "Hard", bars: 3, colorVar: "var(--status-err)" };
}
