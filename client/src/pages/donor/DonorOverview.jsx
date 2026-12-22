import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Handshake,
  HeartHandshake,
  Package,
  Plus,
  Shirt,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { Alert, Button, EmptyState, ErrorState, PageHead, Skeleton, StatCard } from '../../components/ui/index.jsx';
import DonationCard from '../../components/app/DonationCard.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatCalendarDate, number, pluralize } from '../../lib/format.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DonorOverview() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => api.get('/donations/summary'), []);
  const s = data?.data;

  return (
    <>
      <PageHead
        eyebrow="Donor overview"
        title={`${greeting()}, ${user.name.split(' ')[0]}.`}
        sub="Here is what your wardrobe has been up to — every donation, pickup and handover, straight from the platform’s records."
        actions={
          <>
            <Button to="/donor/donations" variant="outline" icon={<Package size={16} />}>
              My donations
            </Button>
            <Button to="/donor/donate" variant="primary" icon={<Plus size={17} />}>
              Donate clothes
            </Button>
          </>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={reload} title="We could not load your overview" />
      ) : loading || !s ? (
        <>
          <div className="kpi-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} height={128} className="skeleton--card" />
            ))}
          </div>
          <div className="grid-2" style={{ marginTop: 18 }}>
            <Skeleton height={290} className="skeleton--card" />
            <Skeleton height={290} className="skeleton--card" />
          </div>
        </>
      ) : (
        <>
          {s.awaitingResponse > 0 ? (
            <Alert tone="dark" icon={<Sparkles size={18} />} title="Matching is under way" className="mb-4" style={{ marginBottom: 18 }}>
              <span style={{ color: 'var(--text-on-dark-2)', fontSize: '0.86rem', lineHeight: 1.6 }}>
                We have saved {pluralize(s.awaitingResponse, 'NGO recommendation')} for your open {s.awaitingResponse === 1 ? 'donation' : 'donations'}. Our team is checking them before an NGO is assigned — you can see the candidates and their scores any time.
              </span>
              <div style={{ marginTop: 10 }}>
                <Button to="/donor/matches" variant="light" size="sm" iconRight={<ArrowRight size={14} />}>
                  View NGO matches
                </Button>
              </div>
            </Alert>
          ) : null}

          <div className="kpi-grid">
            <StatCard label="Items given a second life" value={number(s.itemsDonated)} hint="from completed donations" icon={<Shirt size={19} />} tone="terracotta" />
            <StatCard label="People reached" value={number(s.peopleReached)} hint="via recorded distributions" icon={<Users size={19} />} tone="sage" />
            <StatCard label="In progress" value={number(s.counts.inProgress)} hint="pickup scheduled to delivered" icon={<Truck size={19} />} tone="marigold" />
            <StatCard label="Total donations" value={number(s.counts.total)} hint={`${number(s.counts.completed)} completed · ${number(s.counts.awaitingMatch)} awaiting match`} icon={<Package size={19} />} tone="sky" />
          </div>

          <div className="detail-layout" style={{ marginTop: 18 }}>
            <div className="stack-lg">
              <div className="card card--pad">
                <div className="card__head">
                  <div className="grow">
                    <h2 className="card__title display">Recent donations</h2>
                    <p className="card__sub">Your latest {s.recentDonations.length === 1 ? 'donation' : `${s.recentDonations.length} donations`}, newest first.</p>
                  </div>
                  <Link to="/donor/donations" className="row" style={{ gap: 4, fontSize: '0.82rem', fontWeight: 700, color: 'var(--terracotta-deep)' }}>
                    View all <ArrowUpRight size={14} />
                  </Link>
                </div>
                {s.recentDonations.length === 0 ? (
                  <EmptyState
                    icon={<Shirt size={26} />}
                    title="Your first donation starts here"
                    text="Photograph a few pieces you no longer wear. We will suggest the details and match them with a verified NGO."
                    action={
                      <Button to="/donor/donate" variant="primary" icon={<Plus size={16} />}>
                        Donate clothes
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid-2" style={{ '--grid-gap': '14px' }}>
                    {s.recentDonations.map((d) => (
                      <DonationCard key={d.id} donation={d} to={d.status === 'draft' ? `/donor/donate/${d.id}` : `/donor/donations/${d.id}`} />
                    ))}
                  </div>
                )}
              </div>

              <div className="card card--pad" style={{ background: 'var(--sage-soft)', borderColor: 'transparent' }}>
                <div className="row row--wrap" style={{ gap: 18, justifyContent: 'space-between' }}>
                  <div className="row" style={{ gap: 14, alignItems: 'flex-start', flex: '1 1 320px' }}>
                    <span className="list-row__icon" style={{ background: 'var(--paper)' }}>
                      <Sparkles size={19} />
                    </span>
                    <div>
                      <strong style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 560, letterSpacing: '-0.01em' }}>Curious how NGOs are chosen?</strong>
                      <p className="tiny" style={{ color: 'var(--text-2)', lineHeight: 1.6, marginTop: 4, maxWidth: '56ch' }}>
                        Every match is scored out of 100 across seven published criteria — category, item type, size, condition, need, capacity and location. Open any donation’s matches to see the full breakdown.
                      </p>
                    </div>
                  </div>
                  <Button to="/donor/matches" variant="dark" size="sm" iconRight={<ArrowRight size={14} />}>
                    Explore NGO matches
                  </Button>
                </div>
              </div>
            </div>

            <aside className="stack-lg">
              <div className="card card--pad">
                <div className="card__head">
                  <div className="grow">
                    <h2 className="card__title display">Upcoming pickups</h2>
                    <p className="card__sub">Confirmed by your NGO partner.</p>
                  </div>
                  <Link to="/donor/pickups" className="row" style={{ gap: 4, fontSize: '0.82rem', fontWeight: 700, color: 'var(--terracotta-deep)' }}>
                    All <ArrowUpRight size={14} />
                  </Link>
                </div>
                {s.upcomingPickups.length === 0 ? (
                  <EmptyState
                    compact
                    icon={<Truck size={24} />}
                    title="No pickups scheduled"
                    text="Once an NGO accepts a matched donation, the pickup date and slot will show up here."
                  />
                ) : (
                  <div className="list-rows">
                    {s.upcomingPickups.map((p) => (
                      <Link key={p.id} to={p.donation ? `/donor/donations/${p.donation.id}` : '/donor/pickups'} className="list-row">
                        <span className="list-row__icon">
                          <Truck size={18} />
                        </span>
                        <div className="grow" style={{ minWidth: 0 }}>
                          <div className="list-row__title">{p.ngo?.orgName || 'NGO pickup'}</div>
                          <div className="list-row__sub">
                            {p.donation?.code} · {pluralize(p.donation?.totalQuantity || 0, 'piece')}
                          </div>
                          <div className="row row--wrap" style={{ gap: 5, marginTop: 6 }}>
                            <span className="chip" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>
                              <CalendarDays size={12} /> {formatCalendarDate(p.scheduledDate)}
                            </span>
                            <span className="chip" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>
                              <Clock size={12} /> {p.slot}
                            </span>
                          </div>
                        </div>
                        <ArrowUpRight size={15} style={{ color: 'var(--text-3)', flex: 'none' }} />
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="card card--pad">
                <h2 className="card__title display">Your impact so far</h2>
                <p className="card__sub">Only completed, verified records are counted.</p>
                <div className="mini-metrics" style={{ marginTop: 14, gridTemplateColumns: '1fr 1fr' }}>
                  <div className="mini-metric">
                    <div className="mini-metric__label">Completed donations</div>
                    <div className="mini-metric__value">{number(s.completedDonations)}</div>
                  </div>
                  <div className="mini-metric">
                    <div className="mini-metric__label">Pieces delivered</div>
                    <div className="mini-metric__value">{number(s.itemsDonated)}</div>
                  </div>
                  <div className="mini-metric">
                    <div className="mini-metric__label">People reached</div>
                    <div className="mini-metric__value">{number(s.peopleReached)}</div>
                  </div>
                  <div className="mini-metric">
                    <div className="mini-metric__label">Awaiting match</div>
                    <div className="mini-metric__value">{number(s.counts.awaitingMatch)}</div>
                  </div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <Button to="/donor/history" variant="outline" size="sm" block icon={<CheckCircle2 size={15} />}>
                    See completed donations
                  </Button>
                </div>
              </div>

              <div className="card card--pad" style={{ background: 'var(--ink)', color: 'var(--cream)', borderColor: 'transparent' }}>
                <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
                  <span className="stat-card__icon" style={{ background: 'rgba(233,169,59,0.18)', color: 'var(--marigold)' }}>
                    <HeartHandshake size={19} />
                  </span>
                  <div>
                    <strong style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: '1.2rem', fontWeight: 540, color: 'var(--cream)' }}>Know what happens next</strong>
                    <p style={{ fontSize: '0.82rem', lineHeight: 1.6, color: 'var(--text-on-dark-2)', marginTop: 4 }}>
                      Follow every stage from submission to distribution on the tracking page — no guessing.
                    </p>
                    <div style={{ marginTop: 12 }}>
                      <Button to="/donor/tracking" variant="light" size="sm" icon={<Handshake size={15} />}>
                        Track a donation
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </>
  );
}
