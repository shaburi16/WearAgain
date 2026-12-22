import { Link } from 'react-router-dom';

export function LogoMark({ size = 38, tone = 'ink' }) {
  const bg = tone === 'light' ? '#F5EFE4' : tone === 'terracotta' ? '#E8613C' : '#14201B';
  const fg = tone === 'light' ? '#14201B' : '#F5EFE4';
  const accent = tone === 'terracotta' ? '#F5EFE4' : '#E8613C';
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" style={{ flex: 'none' }}>
      <rect width="48" height="48" rx="14" fill={bg} />
      {/* hanger loop */}
      <path d="M24 12.5c-2.6 0-4.5 1.9-4.5 4.2 0 1.7 1 2.9 2.5 3.5" fill="none" stroke={fg} strokeWidth="2.6" strokeLinecap="round" />
      {/* shoulders */}
      <path d="M9.5 31.5 22 22.2c1.2-.9 2.8-.9 4 0l12.5 9.3c1.6 1.2.8 3.8-1.2 3.8H10.7c-2 0-2.8-2.6-1.2-3.8Z" fill="none" stroke={fg} strokeWidth="2.6" strokeLinejoin="round" />
      {/* stitch */}
      <path d="M17 32.5h14" stroke={accent} strokeWidth="2.6" strokeLinecap="round" strokeDasharray="1.5 5" />
    </svg>
  );
}

export default function Logo({ light, to = '/', size = 38, compact }) {
  return (
    <Link to={to} className="logo" aria-label="WearAgain home" style={{ color: light ? 'var(--cream)' : 'var(--ink)' }}>
      <LogoMark size={size} tone={light ? 'light' : 'ink'} />
      {!compact ? (
        <span className="logo__word">
          Wear<span className="logo__italic">Again</span>
          <span className="logo__dot" aria-hidden="true" />
        </span>
      ) : null}
    </Link>
  );
}
