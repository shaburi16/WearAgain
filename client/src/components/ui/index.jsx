import { forwardRef, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Inbox,
  Loader2,
  RefreshCw,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useBodyLock, useEscape } from '../../lib/hooks.js';
import { initialsOf, titleCase } from '../../lib/format.js';

/* ---------------------------------- Button --------------------------------- */

const BTN_VARIANTS = {
  primary: 'btn--primary',
  dark: 'btn--dark',
  outline: 'btn--outline',
  ghost: 'btn--ghost',
  soft: 'btn--soft',
  light: 'btn--light',
  'on-dark-outline': 'btn--on-dark-outline',
  danger: 'btn--danger',
  'danger-soft': 'btn--danger-soft',
  success: 'btn--success',
};

export const Button = forwardRef(function Button(
  { variant = 'dark', size, block, icon, iconRight, loading, loadingText, to, href, className = '', children, disabled, type = 'button', ...rest },
  ref,
) {
  const cls = ['btn', BTN_VARIANTS[variant] || BTN_VARIANTS.dark, size ? `btn--${size}` : '', block ? 'btn--block' : '', !children ? 'btn--icon' : '', className]
    .filter(Boolean)
    .join(' ');
  const content = (
    <>
      {loading ? <Loader2 size={16} className="spin-icon" aria-hidden="true" /> : icon || null}
      {loading && loadingText ? loadingText : children}
      {!loading && iconRight ? iconRight : null}
    </>
  );
  if (to) {
    return (
      <Link ref={ref} to={to} className={cls} {...rest}>
        {content}
      </Link>
    );
  }
  if (href) {
    return (
      <a ref={ref} href={href} className={cls} {...rest}>
        {content}
      </a>
    );
  }
  return (
    <button ref={ref} type={type} className={cls} disabled={disabled || loading} {...rest}>
      {content}
    </button>
  );
});

/* ---------------------------------- Fields --------------------------------- */

export function Field({ label, hint, error, optional, htmlFor, children, className = '', style }) {
  return (
    <div className={`field ${className}`} style={style}>
      {label ? (
        <label className="field__label" htmlFor={htmlFor}>
          <span>{label}</span>
          {optional ? <small>Optional</small> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <span className="field__error" role="alert">
          <AlertCircle size={13} /> {error}
        </span>
      ) : hint ? (
        <span className="field__hint">{hint}</span>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input({ error, className = '', ...rest }, ref) {
  return <input ref={ref} className={`input ${className}`} aria-invalid={error ? 'true' : undefined} {...rest} />;
});

export const Textarea = forwardRef(function Textarea({ error, className = '', ...rest }, ref) {
  return <textarea ref={ref} className={`textarea ${className}`} aria-invalid={error ? 'true' : undefined} {...rest} />;
});

export const Select = forwardRef(function Select({ error, className = '', children, ...rest }, ref) {
  return (
    <select ref={ref} className={`select ${className}`} aria-invalid={error ? 'true' : undefined} {...rest}>
      {children}
    </select>
  );
});

export function PasswordInput({ error, className = '', ...rest }) {
  const [show, setShow] = useState(false);
  return (
    <div className="input-affix">
      <input type={show ? 'text' : 'password'} className={`input ${className}`} aria-invalid={error ? 'true' : undefined} {...rest} />
      <button type="button" className="input-affix__btn tiny" style={{ width: 'auto', padding: '0 8px', fontWeight: 700 }} onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}

export function Switch({ checked, onChange, label, disabled, id: idProp }) {
  const auto = useId();
  const id = idProp || auto;
  return (
    <label className="switch" htmlFor={id}>
      <input id={id} type="checkbox" checked={Boolean(checked)} onChange={(e) => onChange?.(e.target.checked)} disabled={disabled} />
      <span className="switch__track" aria-hidden="true" />
      {label ? <span>{label}</span> : null}
    </label>
  );
}

/* ---------------------------------- Badges --------------------------------- */

const STATUS_TONES = {
  draft: 'muted',
  submitted: 'sky',
  under_review: 'marigold',
  matched: 'plum',
  pickup_scheduled: 'terracotta',
  picked_up: 'terracotta',
  in_transit: 'terracotta',
  delivered: 'sage',
  completed: 'sage',
  rejected: 'rose',
  cancelled: 'muted',
  pending: 'marigold',
  verified: 'sage',
  suspended: 'rose',
  open: 'sky',
  in_review: 'marigold',
  resolved: 'sage',
  closed: 'muted',
  recommended: 'muted',
  awaiting_acceptance: 'marigold',
  info_requested: 'sky',
  accepted: 'sage',
  overridden: 'plum',
  withdrawn: 'muted',
  expired: 'muted',
  issue: 'rose',
  rescheduled: 'marigold',
  scheduled: 'sky',
  active: 'sage',
  paused: 'muted',
  low: 'muted',
  medium: 'sky',
  high: 'marigold',
  critical: 'rose',
};

export function Badge({ tone = 'sage', children, icon, className = '', ...rest }) {
  return (
    <span className={`badge ${tone ? `badge--${tone}` : ''} ${className}`} {...rest}>
      {icon}
      {children}
    </span>
  );
}

export function StatusBadge({ status, label, className = '' }) {
  const tone = STATUS_TONES[status] || 'muted';
  return (
    <Badge tone={tone} className={className}>
      {label || titleCase(status || '')}
    </Badge>
  );
}

export function DemoPill({ children = 'Demo data', dark, tone }) {
  return <span className={`demo-pill ${dark ? 'demo-pill--dark' : ''} ${tone === 'marigold' ? 'demo-pill--marigold' : ''}`}>{children}</span>;
}

/* ---------------------------------- Avatar --------------------------------- */

const AVATAR_TONES = ['', 'avatar--terracotta', 'avatar--marigold', 'avatar--dark'];

export function Avatar({ name = '', src, size, tone, className = '' }) {
  const toneCls = tone !== undefined ? tone : AVATAR_TONES[(name || 'W').charCodeAt(0) % AVATAR_TONES.length];
  return (
    <span className={`avatar ${size ? `avatar--${size}` : ''} ${toneCls} ${className}`} aria-hidden="true">
      {src ? <img src={src} alt="" /> : initialsOf(name || 'W')}
    </span>
  );
}

/* ------------------------------- Feedback UI ------------------------------- */

export function Spinner({ size, light }) {
  return <span className={`spinner ${size === 'lg' ? 'spinner--lg' : ''} ${light ? 'spinner--light' : ''}`} role="status" aria-label="Loading" />;
}

export function PageLoader({ label = 'Loading…', full }) {
  return (
    <div className={`page-loader ${full ? 'page-loader--full' : ''}`}>
      <Spinner size="lg" />
      <span>{label}</span>
    </div>
  );
}

export function Skeleton({ height, width, radius, className = '', style }) {
  return <div className={`skeleton ${className}`} style={{ height, width, borderRadius: radius, ...style }} aria-hidden="true" />;
}

export function SkeletonCards({ count = 4, height = 140, columns = 3 }) {
  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} className="skeleton-grid">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="skeleton--card" style={{ height }} />
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, text, action, compact }) {
  return (
    <div className="empty" style={compact ? { padding: '26px 16px' } : undefined}>
      <span className="empty__icon">{icon || <Inbox size={26} />}</span>
      <div className="empty__title">{title}</div>
      {text ? <p className="empty__text">{text}</p> : null}
      {action ? <div style={{ marginTop: 8 }}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry, title = 'We could not load this' }) {
  const message = error?.message || 'Something went wrong while loading this section.';
  return (
    <div className="error-state" role="alert">
      <span className="empty__icon" style={{ background: 'var(--rose-soft)', color: 'var(--rose)' }}>
        <TriangleAlert size={26} />
      </span>
      <div className="error-state__title">{title}</div>
      <p>{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function Alert({ tone, icon, title, children, className = '' }) {
  return (
    <div className={`alert ${tone ? `alert--${tone}` : ''} ${className}`} role={tone === 'error' ? 'alert' : undefined}>
      {icon || null}
      <div className="grow">
        {title ? <strong>{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}

/* ----------------------------------- Tabs ---------------------------------- */

export function Tabs({ tabs, value, onChange, variant, className = '' }) {
  return (
    <div className={`tabs ${variant === 'pills' ? 'tabs--pills' : ''} ${className}`} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={value === t.key}
          className={`tab ${value === t.key ? 'tab--active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.icon}
          {t.label}
          {t.count !== undefined && t.count !== null ? <span className="tab__count">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange, className = '' }) {
  return (
    <div className={`segmented ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" className={`segmented__item ${value === o.value ? 'segmented__item--active' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* -------------------------------- Pagination ------------------------------- */

function pageWindow(page, pages) {
  const out = [];
  const from = Math.max(1, Math.min(page - 1, pages - 2));
  const to = Math.min(pages, Math.max(page + 1, 3));
  for (let i = from; i <= to; i += 1) out.push(i);
  return out;
}

export function Pagination({ meta, onPage }) {
  if (!meta || !meta.pages || meta.pages <= 1) return null;
  const { page, pages, total } = meta;
  const nums = pageWindow(page, pages);
  return (
    <div className="pagination">
      <span>
        Page {page} of {pages}
        {total !== undefined ? ` · ${total} total` : ''}
      </span>
      <div className="pagination__pages">
        <button type="button" className="pagination__btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft size={16} />
        </button>
        {nums[0] > 1 ? (
          <>
            <button type="button" className="pagination__btn" onClick={() => onPage(1)}>
              1
            </button>
            {nums[0] > 2 ? <span className="subtle">…</span> : null}
          </>
        ) : null}
        {nums.map((n) => (
          <button key={n} type="button" className={`pagination__btn ${n === page ? 'pagination__btn--active' : ''}`} onClick={() => onPage(n)} aria-current={n === page ? 'page' : undefined}>
            {n}
          </button>
        ))}
        {nums[nums.length - 1] < pages ? (
          <>
            {nums[nums.length - 1] < pages - 1 ? <span className="subtle">…</span> : null}
            <button type="button" className="pagination__btn" onClick={() => onPage(pages)}>
              {pages}
            </button>
          </>
        ) : null}
        <button type="button" className="pagination__btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}

/* ---------------------------------- Modal ---------------------------------- */

export function Modal({ open, onClose, title, subtitle, children, footer, size, closeOnBackdrop = true }) {
  useBodyLock(open);
  useEscape(() => onClose?.(), open);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => {
            if (closeOnBackdrop && e.target === e.currentTarget) onClose?.();
          }}
        >
          <motion.div
            className={`modal ${size ? `modal--${size}` : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Dialog'}
            initial={{ opacity: 0, y: 26, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          >
            <div className="modal__head">
              <div className="grow">
                {title ? <h2 className="modal__title">{title}</h2> : null}
                {subtitle ? <p className="modal__sub">{subtitle}</p> : null}
              </div>
              <button type="button" className="modal__close" onClick={onClose} aria-label="Close dialog">
                <X size={18} />
              </button>
            </div>
            <div className="modal__body">{children}</div>
            {footer ? <div className="modal__foot">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'danger', loading, children }) {
  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message ? <p style={{ color: 'var(--text-2)', fontSize: '0.9rem', lineHeight: 1.6 }}>{message}</p> : null}
      {children}
    </Modal>
  );
}

/* -------------------------------- StatCard --------------------------------- */

export function StatCard({ label, value, hint, icon, tone, dark, className = '' }) {
  return (
    <div className={`stat-card ${dark ? 'stat-card--dark' : ''} ${className}`}>
      <div className="stat-card__top">
        <span className="stat-card__label">{label}</span>
        {icon ? <span className={`stat-card__icon ${tone ? `stat-card__icon--${tone}` : ''}`}>{icon}</span> : null}
      </div>
      <div className="stat-card__value">{value}</div>
      {hint ? <div className="stat-card__hint">{hint}</div> : null}
    </div>
  );
}

/* -------------------------------- ScoreRing -------------------------------- */

function bandColor(score) {
  if (score >= 80) return '#3f7a52';
  if (score >= 65) return '#5f7562';
  if (score >= 55) return '#c98a1e';
  if (score >= 25) return '#e8613c';
  return '#8b958f';
}

export function ScoreRing({ score = 0, size = 72, stroke = 7, showOf = true }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, Number(score) || 0));
  const color = bandColor(pct);
  return (
    <span className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle className="score-ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * pct) / 100} style={{ transition: 'stroke-dashoffset 0.8s var(--ease-out)' }} />
      </svg>
      <span className="score-ring__value">
        <span className="score-ring__num" style={{ fontSize: size * 0.3 }}>
          {Math.round(pct)}
        </span>
        {showOf ? <span className="score-ring__of">/ 100</span> : null}
      </span>
    </span>
  );
}

/* ------------------------------ ProgressSteps ------------------------------ */

export function ProgressSteps({ steps, current }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'active' : '';
        return (
          <li key={s} className={`steps__item ${state ? `steps__item--${state}` : ''}`} aria-current={i === current ? 'step' : undefined}>
            <span className="steps__dot">{i < current ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
            <span className="steps__label">{s}</span>
            {i < steps.length - 1 ? <span className="steps__line" aria-hidden="true" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

/* -------------------------------- CopyButton ------------------------------- */

export function CopyButton({ text, label = 'Copy', size = 'xs', variant = 'ghost', className = '' }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        /* ignore */
      }
      ta.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Button type="button" variant={variant} size={size} icon={copied ? <Check size={13} /> : <Copy size={13} />} onClick={copy} className={className}>
      {copied ? 'Copied' : label}
    </Button>
  );
}

/* --------------------------------- Misc bits -------------------------------- */

export function Card({ children, className = '', pad = true, ...rest }) {
  return (
    <section className={`card ${pad ? 'card--pad' : ''} ${className}`} {...rest}>
      {children}
    </section>
  );
}

export function CardHead({ title, sub, action }) {
  return (
    <div className="card__head">
      <div className="grow">
        <h3 className="card__title">{title}</h3>
        {sub ? <p className="card__sub">{sub}</p> : null}
      </div>
      {action ? <div className="row" style={{ flex: 'none' }}>{action}</div> : null}
    </div>
  );
}

export function PageHead({ eyebrow, title, sub, actions, children }) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        {eyebrow ? <div className="eyebrow eyebrow--plain">{eyebrow}</div> : null}
        <h1 className="page-head__title display">{title}</h1>
        {sub ? <p className="page-head__sub">{sub}</p> : null}
        {children}
      </div>
      {actions ? <div className="page-head__actions">{actions}</div> : null}
    </header>
  );
}

export function UploadTile({ url, onRemove, removing }) {
  return (
    <div className="upload-tile">
      <img src={url} alt="Uploaded clothing" />
      {onRemove ? (
        <button type="button" className="upload-tile__remove" onClick={onRemove} aria-label="Remove image" disabled={removing}>
          <X size={13} />
        </button>
      ) : null}
    </div>
  );
}

export function AddImageTile({ onClick, label = 'Add photo', disabled, accept = 'image/*' }) {
  return (
    <button type="button" className="upload-add" onClick={onClick} disabled={disabled} aria-label={label}>
      <Camera size={20} />
      <span>{label}</span>
      <input type="file" accept={accept} hidden tabIndex={-1} />
    </button>
  );
}

export function SpinnerIcon({ size = 16 }) {
  return <Loader2 size={size} className="spin-icon" aria-hidden="true" />;
}
