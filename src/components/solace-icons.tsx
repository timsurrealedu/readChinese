interface IconProps {
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

const baseProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
};

export function IconHorizon({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <path d="M7.5 13.5a4.5 4.5 0 0 1 9 0Z" fill="currentColor" fillOpacity="0.18" stroke="none" />
      <circle cx="12" cy="12" r="8.5" />
      <path d="M5.5 13.5h13" />
      <path d="M8.2 13.5a3.8 3.8 0 0 1 7.6 0" />
    </svg>
  );
}

export function IconBook({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <path d="M4.5 6.5A2.5 2.5 0 0 1 7 4h4.5v15.5H7a2.5 2.5 0 0 0-2.5 2V6.5Z" fill="currentColor" fillOpacity="0.14" stroke="none" />
      <path d="M12 5.5c-1.5-1-3.4-1.5-5.5-1.5A2 2 0 0 0 4.5 6v12a2 2 0 0 1 2-2c2.1 0 4 .5 5.5 1.5" />
      <path d="M12 5.5c1.5-1 3.4-1.5 5.5-1.5a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2c-2.1 0-4 .5-5.5 1.5V5.5Z" />
    </svg>
  );
}

export function IconDaybook({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <rect x="5" y="4" width="14" height="16" rx="4" />
      <rect x="7.5" y="6.5" width="9" height="3.5" rx="1.75" fill="currentColor" fillOpacity="0.18" stroke="none" />
      <path d="M8 13h8" />
      <path d="M8 16h5.5" />
    </svg>
  );
}

export function IconCards({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <rect x="4.5" y="6.5" width="11.5" height="13" rx="3.2" fill="currentColor" fillOpacity="0.16" stroke="none" />
      <rect x="4.5" y="6.5" width="11.5" height="13" rx="3.2" />
      <path d="M9.5 4.5h7a3 3 0 0 1 3 3v9" />
    </svg>
  );
}

export function IconFaders({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <path d="M5 8.75h14" />
      <rect x="7.75" y="6.5" width="4.5" height="4.5" rx="2.25" fill="currentColor" fillOpacity="0.22" />
      <path d="M5 15.25h14" />
      <rect x="12" y="13" width="4.5" height="4.5" rx="2.25" fill="currentColor" fillOpacity="0.22" />
    </svg>
  );
}

export function IconOrbit({ size = 18, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <circle cx="12" cy="12" r="4" fill="currentColor" fillOpacity="0.18" />
      <ellipse cx="12" cy="12" rx="8.75" ry="3.5" transform="rotate(-24 12 12)" />
    </svg>
  );
}

export function IconArrowEast({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <circle cx="6.5" cy="12" r="1.8" fill="currentColor" fillOpacity="0.24" stroke="none" />
      <path d="M7.5 12h10.25" />
      <path d="M13.5 7.75C15.1 9.6 16.7 11 18.25 12c-1.55 1-3.15 2.4-4.75 4.25" />
    </svg>
  );
}

export function IconCheck({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.18" />
      <path d="M8.75 12.25l2.25 2.25 4.5-4.75" />
    </svg>
  );
}

export function IconPlus({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} strokeWidth={1.75} className={className} style={style}>
      <path d="M12 6.5v11" />
      <path d="M6.5 12h11" />
    </svg>
  );
}

export function IconRewind({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.12" stroke="none" />
      <path d="M7.5 9.5A6.25 6.25 0 1 1 6.5 14" />
      <path d="M6.75 6.25V10h3.75" />
    </svg>
  );
}

export function IconUpload({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} className={className} style={style}>
      <path d="M12 15.25V6.75" />
      <path d="M8.5 10.25 12 6.75l3.5 3.5" />
      <rect x="5" y="15.5" width="14" height="3.5" rx="1.75" fill="currentColor" fillOpacity="0.18" />
    </svg>
  );
}

export function IconClose({ size = 16, className, style }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...baseProps} strokeWidth={1.6} className={className} style={style}>
      <path d="M6.75 6.75 17.25 17.25" />
      <path d="M17.25 6.75 6.75 17.25" />
    </svg>
  );
}
