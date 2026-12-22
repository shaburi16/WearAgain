import { Check, Clock, X } from 'lucide-react';
import { formatDateTime } from '../../lib/format.js';

/**
 * Vertical, stitched timeline for a donation.
 * `timeline` is the API shape: { stages: [{ key, label, state: 'done'|'current'|'upcoming'|'stopped', at, note }] }.
 */
export default function TrackingTimeline({ timeline, compact }) {
  const stages = timeline?.stages || [];
  if (!stages.length) return null;
  return (
    <div className="track" role="list" aria-label="Donation progress">
      {stages.map((s, i) => {
        const isLast = i === stages.length - 1;
        const state = s.state || 'upcoming';
        return (
          <div key={s.key} className={`track__stage track__stage--${state}`} role="listitem" aria-current={state === 'current' ? 'step' : undefined}>
            <div className="track__rail">
              <span className="track__dot" aria-hidden="true">
                {state === 'done' ? <Check size={14} strokeWidth={3} /> : state === 'stopped' ? <X size={14} strokeWidth={3} /> : state === 'current' ? <Clock size={13} /> : i + 1}
              </span>
              {!isLast ? <span className="track__line" aria-hidden="true" /> : null}
            </div>
            <div className="track__body">
              <div className="track__label">
                {s.label}
                {state === 'current' ? <span className="track__now"> · now</span> : null}
              </div>
              {s.note && !compact ? <div className="track__note">{s.note}</div> : null}
              {s.at ? <div className="track__at">{formatDateTime(s.at)}</div> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
