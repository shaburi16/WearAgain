import { Link } from 'react-router-dom';
import { ArrowUpRight, Building2, CalendarDays, MapPin, Package } from 'lucide-react';
import { Badge, DemoPill, StatusBadge } from '../ui/index.jsx';
import { categoryMeta } from '../../lib/ui.js';
import { formatCalendarDate, formatDate, pluralize, timeAgo } from '../../lib/format.js';

/** Compact list of the items in a donation (first 2 + "+n more"). */
export function DonationItemsPreview({ donation, limit = 2 }) {
  const items = donation?.items || [];
  if (!items.length) {
    return (
      <div className="donation-card__items">
        <span className="donation-card__item">Item details are not part of this list view.</span>
      </div>
    );
  }
  const shown = items.slice(0, limit);
  return (
    <div className="donation-card__items">
      {shown.map((it) => {
        const meta = categoryMeta(it.category);
        return (
          <span key={it.id} className="donation-card__item">
            <span className={`item-dot item-dot--${meta.tone}`}>{meta.short}</span>
            <span className="grow">
              <strong>{it.type}</strong> · {it.size} · ×{it.quantity}
            </span>
          </span>
        );
      })}
      {items.length > limit ? <span className="tiny subtle" style={{ paddingLeft: 34 }}>+ {items.length - limit} more item{items.length - limit === 1 ? '' : 's'}</span> : null}
    </div>
  );
}

/**
 * Donation summary card used across donor, NGO and admin lists.
 * `href` makes the whole card a link.
 */
export default function DonationCard({ donation, to, footer, actions, showNgo = true, showDonor = false, highlight, className = '' }) {
  const title = donation.items?.length === 1 ? `${donation.items[0].type} · ${donation.items[0].size}` : `${pluralize(donation.totalQuantity, 'item')} in ${donation.itemCount || donation.items?.length || 1} ${donation.itemCount === 1 ? 'entry' : 'entries'}`;
  const Wrapper = to ? Link : 'div';
  const wrapperProps = to ? { to } : {};
  return (
    <Wrapper className={`donation-card ${highlight ? 'donation-card--highlight' : ''} ${className}`} {...wrapperProps}>
      <div className="donation-card__top">
        <span className="donation-card__code">{donation.code}</span>
        <div className="row" style={{ gap: 6 }}>
          {donation.flagged?.isFlagged ? <Badge tone="rose">Flagged</Badge> : null}
          {donation.isDemo ? <DemoPill>Demo</DemoPill> : null}
          <StatusBadge status={donation.status} label={donation.statusLabel} />
        </div>
      </div>
      <div>
        <div className="donation-card__title">{title}</div>
        <div className="donation-card__meta" style={{ marginTop: 6 }}>
          <span>
            <CalendarDays size={13} /> {timeAgo(donation.submittedAt || donation.createdAt)}
          </span>
          {donation.preferredPickupDate ? (
            <span>
              <MapPin size={13} /> Prefers {formatCalendarDate(donation.preferredPickupDate)}
            </span>
          ) : null}
          <span>
            <Package size={13} /> {pluralize(donation.totalQuantity, 'piece')}
          </span>
        </div>
      </div>
      {donation.items?.length ? <DonationItemsPreview donation={donation} limit={2} /> : null}
      {footer || donation.ngo || showDonor || actions ? (
        <div className="donation-card__foot">
          <div className="grow" style={{ minWidth: 0 }}>
            {showNgo && donation.ngo ? (
              <span className="donation-card__ngo">
                <Building2 size={14} /> {donation.ngo.orgName}
                {donation.ngo.city ? <span className="subtle" style={{ fontWeight: 500 }}> · {donation.ngo.city}</span> : null}
              </span>
            ) : showDonor && donation.donor ? (
              <span className="donation-card__ngo">{donation.donor.name}</span>
            ) : donation.activeMatch?.infoRequest && donation.status === 'matched' ? (
              <span className="donation-card__due">NGO asked a question</span>
            ) : donation.pickupScheduledAt ? (
              <span className="subtle">Pickup {timeAgo(donation.pickupScheduledAt)}</span>
            ) : (
              <span className="subtle">Updated {formatDate(donation.updatedAt)}</span>
            )}
            {donation.declineInfo ? <span className="tiny subtle" style={{ display: 'block' }}>You declined this donation</span> : null}
            {footer}
          </div>
          {actions ? <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{actions}</div> : null}
          {to && !actions ? (
            <span className="row" style={{ gap: 3, color: 'var(--terracotta-deep)', fontWeight: 700, fontSize: '0.8rem' }}>
              View <ArrowUpRight size={14} />
            </span>
          ) : null}
        </div>
      ) : null}
    </Wrapper>
  );
}
