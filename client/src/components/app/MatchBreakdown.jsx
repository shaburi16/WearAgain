import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, CheckCircle2, MapPin, Sparkles, XCircle } from 'lucide-react';
import { Badge, ScoreRing, StatusBadge } from '../ui/index.jsx';
import { scoreBand } from '../../lib/format.js';

/** Horizontal bars showing how each rule-based criterion contributed to the score. */
export function BreakdownBars({ breakdown = [] }) {
  if (!breakdown.length) return null;
  return (
    <div className="breakbars" role="list" aria-label="Match score breakdown">
      {breakdown.map((b) => {
        const pct = b.weight ? Math.max(0, Math.min(100, (b.earned / b.weight) * 100)) : 0;
        const cls = pct === 0 ? 'breakbar__fill--zero' : pct < 55 ? 'breakbar__fill--low' : '';
        return (
          <div key={b.criterion || b.label} className="breakbar" role="listitem" title={b.reason || ''}>
            <span className="breakbar__label">{b.label}</span>
            <span className="breakbar__track">
              <span className={`breakbar__fill ${cls}`} style={{ width: `${pct}%` }} />
            </span>
            <span className="breakbar__val">
              {Math.round(b.earned * 10) / 10} <small>/ {b.weight}</small>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Human-readable reasons for a match. */
export function MatchReasons({ reasons = [], limit = 6 }) {
  if (!reasons.length) return null;
  return (
    <ul className="reasons">
      {reasons.slice(0, limit).map((r, i) => (
        <li key={i}>
          <CheckCircle2 size={14} /> <span>{r}</span>
        </li>
      ))}
    </ul>
  );
}

const METHOD_LABELS = {
  auto: 'Auto-assigned by rules',
  manual: 'Assigned by admin',
  admin: 'Assigned by admin',
  override: 'Admin override',
  fallback: 'Fallback after decline',
};

/**
 * A score-explained NGO match card.
 * Pass either:
 *  - `recommendation` ({ ngo, score, breakdown, reasons, matchedQty, coveragePct }) — a live recommendation, or
 *  - `match` (a saved DonationMatch) with optional `donation`.
 */
export function MatchCard({ recommendation, match, rank, top, footer, href, donationCode }) {
  const isRec = Boolean(recommendation);
  const ngo = isRec ? recommendation.ngo : match?.ngo || {
    orgName: match?.snapshot?.ngoName || 'NGO',
    city: match?.snapshot?.city || '',
    state: match?.snapshot?.state || '',
  };
  const score = isRec ? recommendation.score : match?.score || 0;
  const breakdown = isRec ? recommendation.breakdown : match?.breakdown;
  const reasons = isRec ? recommendation.reasons : match?.reasons;
  const band = scoreBand(score);
  const id = ngo.id || match?.ngoId;
  const linkTo = href || (ngo.slug ? `/ngos/${ngo.slug}` : null);

  return (
    <article className={`match-card ${top ? 'match-card--top' : ''}`}>
      <div className="match-card__head">
        <ScoreRing score={score} size={68} />
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row row--wrap" style={{ gap: 6, marginBottom: 4 }}>
            {top ? (
              <Badge tone="terracotta" icon={<Sparkles size={12} />}>
                Best match
              </Badge>
            ) : rank ? (
              <Badge tone="outline">#{rank}</Badge>
            ) : null}
            <Badge tone={score >= 80 ? 'sage' : score >= 55 ? 'marigold' : 'muted'}>{band.label}</Badge>
            {!isRec && match?.status ? <StatusBadge status={match.status} /> : null}
          </div>
          <h3 className="match-card__name">{ngo.orgName}</h3>
          <div className="match-card__loc">
            <MapPin size={13} /> {[ngo.city, ngo.state].filter(Boolean).join(', ') || 'Location not listed'}
          </div>
        </div>
      </div>

      {isRec && recommendation.matchedQty !== undefined ? (
        <p className="tiny subtle" style={{ lineHeight: 1.55 }}>
          Their open requirements cover <strong style={{ color: 'var(--ink)' }}>{recommendation.matchedQty}</strong> of your items
          {recommendation.distanceKm != null ? ` · about ${Math.round(recommendation.distanceKm)} km from your pickup address` : ''}.
        </p>
      ) : null}

      {!isRec && match?.method ? (
        <div className="row row--wrap" style={{ gap: 6 }}>
          <Badge tone={match.method === 'auto' ? 'sage' : 'plum'}>{METHOD_LABELS[match.method] || match.method}</Badge>
          {match.overrideNote ? <span className="tiny subtle">“{match.overrideNote}”</span> : null}
        </div>
      ) : null}

      {!isRec && match?.status === 'rejected' && match.rejectionReason ? (
        <div className="alert alert--error" style={{ padding: '10px 12px', fontSize: '0.8rem' }}>
          <XCircle size={15} />
          <span>
            <strong>Declined:</strong> {match.rejectionReason}
          </span>
        </div>
      ) : null}

      {breakdown?.length ? (
        <details className="match-card__detail" open={top && isRec ? true : undefined}>
          <summary>Why this score? See all 7 criteria</summary>
          <div className="match-card__detail-body">
            <BreakdownBars breakdown={breakdown} />
            <MatchReasons reasons={reasons} />
            <p className="tiny subtle" style={{ marginTop: 10, lineHeight: 1.5 }}>
              Rule-based scoring, versioned and fully explainable. Not AI.
            </p>
          </div>
        </details>
      ) : null}

      {footer ? <div style={{ marginTop: 'auto' }}>{footer}</div> : null}
      {linkTo && !footer ? (
        <Link to={linkTo} className="row" style={{ gap: 4, fontSize: '0.8rem', fontWeight: 700, color: 'var(--terracotta-deep)', marginTop: 'auto' }}>
          <Building2 size={14} /> View NGO profile <ArrowUpRight size={13} />
        </Link>
      ) : null}
      {donationCode ? <span className="tiny subtle">For donation {donationCode}</span> : null}
    </article>
  );
}

export default MatchCard;
