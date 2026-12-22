import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Clock,
  FileText,
  Home,
  Info,
  MapPin,
  Package,
  Phone,
  Shirt,
  Sparkles,
  Truck,
  User,
} from 'lucide-react';
import { Badge, DemoPill, EmptyState, StatusBadge } from '../ui/index.jsx';
import { formatCalendarDate, formatDateTime, number, timeAgo } from '../../lib/format.js';
import { categoryMeta } from '../../lib/ui.js';
import { DONATION_STATUS_LABELS } from '../../lib/constants.js';
import { emitNotificationsChanged } from '../layout/DashboardShell.jsx';

/* ------------------------------- Items list ------------------------------- */

export function DonationItems({ items = [], showAi = true }) {
  if (!items.length) {
    return <EmptyState compact icon={<Shirt size={24} />} title="No items recorded" text="Items will appear here once they are added to the donation." />;
  }
  return (
    <div className="grid-2" style={{ '--grid-gap': '12px' }}>
      {items.map((it) => {
        const meta = categoryMeta(it.category);
        return (
          <div key={it.id} className="item-card">
            <div className="item-card__thumb">
              {it.images?.[0]?.url ? <img src={it.images[0].url} alt={`${it.color ? `${it.color} ` : ''}${it.type}`} loading="lazy" /> : meta.short}
            </div>
            <div className="grow" style={{ minWidth: 0 }}>
              <div className="row row--wrap" style={{ gap: 6, justifyContent: 'space-between' }}>
                <div className="item-card__title">{it.type}</div>
                <Badge tone={it.condition === 'Brand New' ? 'sage' : it.condition === 'Needs Review' ? 'marigold' : 'outline'}>{it.condition}</Badge>
              </div>
              <div className="item-card__meta">
                {it.category} · Size {it.size} · Qty {it.quantity}
                {it.color ? ` · ${it.color}` : ''}
              </div>
              {it.description ? <p className="item-card__desc">{it.description}</p> : null}
              {showAi && it.aiScan ? (
                <div className="tiny subtle" style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                  <Sparkles size={12} style={{ color: 'var(--terracotta)' }} />
                  AI suggested ({it.aiScan.provider === 'demo' ? 'demo' : it.aiScan.provider}, {Math.round((it.aiScan.confidence || 0) * 100)}% confidence) ·{' '}
                  {it.aiScan.applied ? 'suggestions applied & edited by you' : 'you entered the final details'}
                </div>
              ) : null}
              {it.images?.length > 1 ? (
                <div className="row" style={{ gap: 6, marginTop: 8 }}>
                  {it.images.slice(1, 4).map((img, idx) => (
                    <span key={idx} style={{ width: 36, height: 36, borderRadius: 9, overflow: 'hidden', display: 'block', background: 'var(--sage-soft)' }}>
                      <img src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------ Pickup panel ------------------------------ */

const PICKUP_TONE = { scheduled: 'sky', rescheduled: 'marigold', completed: 'sage', cancelled: 'muted', missed: 'rose' };

export function PickupPanel({ pickup, title = 'Pickup details' }) {
  if (!pickup) {
    return <EmptyState compact icon={<Truck size={24} />} title="No pickup scheduled yet" text="Once the NGO accepts your donation, the pickup date and time slot will appear here." />;
  }
  const a = pickup.address || {};
  return (
    <div className="stack-lg" style={{ gap: 14 }}>
      <div className="row row--wrap" style={{ justifyContent: 'space-between', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Badge tone={PICKUP_TONE[pickup.status] || 'muted'}>Pickup {pickup.status}</Badge>
          {pickup.rescheduleCount ? <span className="tiny subtle">Rescheduled {pickup.rescheduleCount}×</span> : null}
        </div>
        {pickup.status === 'completed' && pickup.collectedAt ? null : null}
      </div>
      <div className="meta-grid">
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            <CalendarDays size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            Date
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{formatCalendarDate(pickup.scheduledDate)}</strong>
        </div>
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            <Clock size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            Time slot
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{pickup.slot}</strong>
        </div>
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            <Package size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
            Collected
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{pickup.collectedQuantity != null ? `${number(pickup.collectedQuantity)} items` : 'Pending collection'}</strong>
        </div>
      </div>
      {a.line1 ? (
        <div className="pickup-preview__row">
          <MapPin size={16} />
          <span>
            <strong>{a.label || 'Pickup address'}:</strong> {[a.line1, a.line2, a.city, a.state, a.pincode].filter(Boolean).join(', ')}
          </span>
        </div>
      ) : null}
      {pickup.instructions ? (
        <div className="pickup-preview__row">
          <Info size={16} />
          <span>
            <strong>Instructions:</strong> {pickup.instructions}
          </span>
        </div>
      ) : null}
      {pickup.notes ? (
        <div className="pickup-preview__row">
          <FileText size={16} />
          <span>
            <strong>NGO note:</strong> {pickup.notes}
          </span>
        </div>
      ) : null}
      {pickup.history?.length ? (
        <div>
          <div className="tiny subtle" style={{ fontWeight: 750, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>
            Pickup history
          </div>
          <div className="list-rows">
            {pickup.history.map((h, i) => (
              <div key={i} className="list-row" style={{ padding: '9px 2px' }}>
                <span className="list-row__icon" style={{ width: 32, height: 32, borderRadius: 10 }}>
                  <Clock size={14} />
                </span>
                <div className="grow">
                  <div className="list-row__title" style={{ textTransform: 'capitalize', fontSize: '0.83rem' }}>
                    {String(h.status || '').replace(/_/g, ' ')}
                  </div>
                  <div className="list-row__sub">{h.note || '—'}</div>
                </div>
                <span className="tiny subtle" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(h.at)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ----------------------------- Delivery panel ----------------------------- */

const DELIVERY_TONE = { pending: 'muted', in_transit: 'terracotta', delivered: 'sage', issue: 'rose' };
const DELIVERY_LABEL = { pending: 'Awaiting dispatch', in_transit: 'In transit', delivered: 'Delivered to NGO', issue: 'Delivery issue' };

export function DeliveryPanel({ delivery }) {
  if (!delivery) {
    return <EmptyState compact icon={<Home size={24} />} title="No delivery recorded yet" text="The delivery record is created once the NGO collects your donation." />;
  }
  return (
    <div className="stack-lg" style={{ gap: 14 }}>
      <div className="row row--wrap" style={{ gap: 8 }}>
        <Badge tone={DELIVERY_TONE[delivery.status] || 'muted'}>{DELIVERY_LABEL[delivery.status] || delivery.status}</Badge>
        {delivery.dispatchedAt ? <span className="tiny subtle">Dispatched {formatDateTime(delivery.dispatchedAt)}</span> : null}
        {delivery.deliveredAt ? <span className="tiny subtle">Received {formatDateTime(delivery.deliveredAt)}</span> : null}
      </div>
      <div className="meta-grid">
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            Received by
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{delivery.receivedBy || '—'}</strong>
        </div>
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            Quantity received
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{delivery.receivedQuantity != null ? `${number(delivery.receivedQuantity)} items` : 'Pending'}</strong>
        </div>
      </div>
      {delivery.notes ? <p className="tiny subtle" style={{ lineHeight: 1.6 }}>{delivery.notes}</p> : null}
      {delivery.issue ? (
        <div className="alert alert--error" style={{ padding: '10px 12px', fontSize: '0.82rem' }}>
          <AlertTriangle size={15} /> <span>{delivery.issue}</span>
        </div>
      ) : null}
      {delivery.history?.length ? (
        <div className="list-rows">
          {delivery.history.map((h, i) => (
            <div key={i} className="list-row" style={{ padding: '9px 2px' }}>
              <span className="list-row__icon" style={{ width: 32, height: 32, borderRadius: 10 }}>
                <Truck size={14} />
              </span>
              <div className="grow">
                <div className="list-row__title" style={{ textTransform: 'capitalize', fontSize: '0.83rem' }}>
                  {String(h.status || '').replace(/_/g, ' ')}
                </div>
                <div className="list-row__sub">{h.note || '—'}</div>
              </div>
              <span className="tiny subtle" style={{ whiteSpace: 'nowrap' }}>{formatDateTime(h.at)}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------- Distribution records -------------------------- */

export function DistributionList({ distributions = [], showDonation = false }) {
  if (!distributions.length) {
    return (
      <EmptyState
        compact
        icon={<Package size={24} />}
        title="No distribution recorded yet"
        text="When the NGO hands these items to people, the distribution record will appear here so you can see your donation's second life."
      />
    );
  }
  return (
    <div className="list-rows">
      {distributions.map((d) => (
        <div key={d.id} className="list-row" style={{ alignItems: 'flex-start', padding: '14px 2px' }}>
          <span className="list-row__icon">
            <Package size={18} />
          </span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="row row--wrap" style={{ justifyContent: 'space-between', gap: 6 }}>
              <div className="list-row__title">
                {d.beneficiaryGroup}
                {showDonation && d.donationCode ? <span className="subtle" style={{ fontWeight: 500 }}> · {d.donationCode}</span> : null}
              </div>
              <span className="tiny subtle">{formatCalendarDate(d.distributionDate)}</span>
            </div>
            <div className="list-row__sub">
              {number(d.totalQuantity)} items · {number(d.beneficiaryCount)} people · {d.location}
            </div>
            {d.items?.length ? (
              <div className="row row--wrap" style={{ gap: 5, marginTop: 7 }}>
                {d.items.map((it, i) => (
                  <span key={i} className="chip" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>
                    {it.quantity}× {[it.category, it.type, it.size].filter(Boolean).join(' · ')}
                  </span>
                ))}
              </div>
            ) : null}
            {d.notes ? <p className="item-card__desc">{d.notes}</p> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------- Status history ------------------------------ */

export function StatusHistory({ history = [], compact = false }) {
  if (!history.length) {
    return <p className="tiny subtle">No status changes recorded yet.</p>;
  }
  const list = compact ? history.slice(-6).reverse() : [...history].reverse();
  return (
    <div className="list-rows">
      {list.map((h, i) => (
        <div key={`${h.status}-${h.at}-${i}`} className="list-row" style={{ alignItems: 'flex-start', padding: '11px 2px' }}>
          <StatusBadge status={h.status} label={h.statusLabel || DONATION_STATUS_LABELS[h.status]} />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="list-row__sub" style={{ marginTop: 0, color: 'var(--text-2)' }}>{h.note || '—'}</div>
            <div className="tiny subtle" style={{ marginTop: 3 }}>
              {formatDateTime(h.at)} · by {h.byRole || 'system'}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------- Who / where summary tiles ----------------------- */

export function NgoContactTile({ ngo }) {
  if (!ngo) return null;
  return (
    <div className="meta-grid">
      <div className="meta-box">
        <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
          <Building2 size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} /> NGO partner
        </div>
        <strong style={{ fontSize: '0.9rem' }}>{ngo.orgName}</strong>
        {ngo.city ? <div className="tiny subtle">{ngo.city}{ngo.state ? `, ${ngo.state}` : ''}</div> : null}
      </div>
      {ngo.phone ? (
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            <Phone size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} /> Phone
          </div>
          <strong style={{ fontSize: '0.9rem' }}>{ngo.phone}</strong>
        </div>
      ) : null}
      {ngo.email ? (
        <div className="meta-box">
          <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 4 }}>
            <User size={12} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} /> Email
          </div>
          <strong style={{ fontSize: '0.82rem', wordBreak: 'break-all' }}>{ngo.email}</strong>
        </div>
      ) : null}
    </div>
  );
}
