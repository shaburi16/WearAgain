import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, CalendarCheck2, CheckCircle2, HeartHandshake, MapPin, Package, ShieldCheck, Sparkles, Users } from 'lucide-react';
import { Badge, Button, EmptyState, ErrorState, ProgressSteps, Skeleton } from '../../components/ui/index.jsx';
import { Reveal } from '../../components/Reveal.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { formatCalendarDate, number, pluralize } from '../../lib/format.js';
import { URGENCY_LABELS } from '../../lib/constants.js';

const URGENCY_TONE = { critical: 'rose', high: 'marigold', medium: 'sky', low: 'muted' };

export default function NgoProfile() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => api.get(`/public/ngos/${slug}`), [slug]);
  const ngo = data?.data?.ngo;

  const donateTo = user ? (user.role === 'donor' ? '/donor/donate' : user.role === 'ngo' ? '/ngo/overview' : '/admin/overview') : '/register';

  if (loading) {
    return (
      <section className="ngo-profile">
        <div className="container" style={{ paddingTop: 50 }}>
          <Skeleton height={26} width={140} />
          <Skeleton height={70} width="60%" style={{ marginTop: 18 }} />
          <Skeleton height={110} width="80%" style={{ marginTop: 18 }} />
          <div className="grid-4" style={{ marginTop: 34 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} height={120} className="skeleton--card" />
            ))}
          </div>
        </div>
      </section>
    );
  }

  if (error || !ngo) {
    return (
      <section className="ngo-profile">
        <div className="container" style={{ paddingTop: 50 }}>
          {error?.status === 404 ? (
            <div className="card">
              <EmptyState
                icon={<Building2 size={26} />}
                title="This NGO profile is not available"
                text="The organisation may be awaiting verification, or the link may be incomplete. Browse all verified partners instead."
                action={
                  <Button to="/ngos" variant="primary" icon={<ArrowLeft size={15} />}>
                    Back to all partners
                  </Button>
                }
              />
            </div>
          ) : (
            <ErrorState error={error} onRetry={reload} title="We could not load this NGO profile" />
          )}
        </div>
      </section>
    );
  }

  const stats = ngo.stats || {};
  const requirements = ngo.requirements || [];
  const activeLoad = ngo.activeLoad || 0;
  const maxOpen = ngo.capacity?.maxOpenDonations || 8;

  return (
    <section className="ngo-profile">
      <div className="container">
        <Link to="/ngos" className="auth__back" style={{ marginTop: 10 }}>
          <ArrowLeft size={15} /> All NGO partners
        </Link>

        <div className="ngo-profile__hero">
          <Reveal>
            <div className="row row--wrap" style={{ gap: 8 }}>
              <Badge tone="sage" icon={<ShieldCheck size={13} />}>
                Verified partner
              </Badge>
              {ngo.acceptingDonations === false ? <Badge tone="marigold">Not accepting donations right now</Badge> : null}
              {ngo.verifiedAt ? <span className="tiny subtle">Verified {formatCalendarDate(ngo.verifiedAt)}</span> : null}
            </div>
            <h1 className="display ngo-profile__name">{ngo.orgName}</h1>
            <div className="ngo-profile__meta">
              <span>
                <MapPin size={15} /> {ngo.city}
                {ngo.state ? `, ${ngo.state}` : ''}
              </span>
              {(ngo.serviceAreas || []).length ? (
                <span>
                  <HeartHandshake size={15} /> Serves {ngo.serviceAreas.join(', ')}
                </span>
              ) : null}
            </div>
            <p className="ngo-profile__desc">{ngo.description}</p>
            {(ngo.focusAreas || []).length ? (
              <div className="tag-row" style={{ marginTop: 16 }}>
                {ngo.focusAreas.map((f) => (
                  <span key={f} className="chip">
                    {f}
                  </span>
                ))}
              </div>
            ) : null}
          </Reveal>
          <Reveal delay={0.1}>
            <div className="ngo-profile__mark" aria-hidden="true">
              {ngo.orgName.slice(0, 2).toUpperCase()}
            </div>
          </Reveal>
        </div>

        <div className="grid-4" style={{ marginTop: 34 }}>
          {[
            { label: 'Items given out', value: number(stats.itemsDistributed || 0), icon: <Package size={19} />, hint: 'recorded in distribution logs' },
            { label: 'Neighbours reached', value: number(stats.peopleReached || 0), icon: <Users size={19} />, hint: 'people who received clothing' },
            { label: 'Completed donations', value: number(stats.completedDonations || 0), icon: <CheckCircle2 size={19} />, hint: 'received and confirmed here' },
            { label: 'Open requirements', value: requirements.length, icon: <Sparkles size={19} />, hint: 'what they need right now' },
          ].map((s, i) => (
            <Reveal key={s.label} delay={i * 0.05}>
              <div className="stat-card">
                <div className="stat-card__top">
                  <span className="stat-card__label">{s.label}</span>
                  <span className="stat-card__icon stat-card__icon--sage">{s.icon}</span>
                </div>
                <div className="stat-card__value">{s.value}</div>
                <div className="stat-card__hint">{s.hint}</div>
              </div>
            </Reveal>
          ))}
        </div>

        <div className="detail-layout" style={{ marginTop: 28 }}>
          <div className="stack-lg">
            <div className="card card--pad">
              <div className="card__head">
                <div className="grow">
                  <h2 className="card__title display">What {ngo.orgName.split(' ')[0]} needs right now</h2>
                  <p className="card__sub">These requirements are published by the NGO and are the same ones our rule-based matching engine uses.</p>
                </div>
              </div>
              {requirements.length === 0 ? (
                <EmptyState icon={<Package size={26} />} title="No open requirements listed" text="This partner has not published specific clothing needs at the moment. You can still create a donation and it will be reviewed against all verified NGOs." />
              ) : (
                <div className="grid-2">
                  {requirements.map((r) => {
                    const pct = r.progressPercent || 0;
                    return (
                      <div key={r.id} className="req-card">
                        <div className="req-card__head">
                          <div>
                            <div className="req-card__title">
                              {r.itemType ? `${r.itemType} — ${r.category}` : r.category}
                            </div>
                            <div className="req-card__sub">
                              {number(r.quantityFulfilled || 0)} of {number(r.quantityNeeded)} received · {number(r.quantityRemaining)} still needed
                            </div>
                          </div>
                          <Badge tone={URGENCY_TONE[r.urgency] || 'muted'}>{URGENCY_LABELS[r.urgency] || r.urgency}</Badge>
                        </div>
                        {(r.sizes || []).length ? (
                          <div className="row row--wrap" style={{ gap: 5 }}>
                            {r.sizes.map((s) => (
                              <span key={s} className="chip" style={{ fontSize: '0.72rem', padding: '3px 9px' }}>
                                {s}
                              </span>
                            ))}
                          </div>
                        ) : null}
                        {r.description ? <p className="tiny subtle" style={{ lineHeight: 1.55 }}>{r.description}</p> : null}
                        <div>
                          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Requirement fulfilled">
                            <span className="progress__bar" style={{ width: `${pct}%` }} />
                          </div>
                          <div className="tiny subtle" style={{ marginTop: 5 }}>
                            {pct}% fulfilled
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="card card--pad">
              <div className="card__head">
                <div className="grow">
                  <h2 className="card__title display">How your donation reaches them</h2>
                </div>
              </div>
              <div style={{ marginTop: 6 }}>
                <ProgressSteps steps={['You list items', 'Rule-based match', 'NGO accepts & schedules pickup', 'You get notified at every step']} current={-1} />
              </div>
            </div>
          </div>

          <aside className="stack-lg">
            <div className="card card--pad" style={{ background: 'var(--ink)', color: 'var(--cream)', borderColor: 'transparent' }}>
              <span className="eyebrow" style={{ color: 'var(--marigold)' }}>Donate to their requirements</span>
              <h3 className="display" style={{ fontSize: '1.6rem', color: 'var(--cream)', marginTop: 8, lineHeight: 1.12 }}>
                Have something on their list?
              </h3>
              <p style={{ fontSize: '0.88rem', lineHeight: 1.65, color: 'var(--text-on-dark-2)', marginTop: 10 }}>
                List your clothes with photos and details. WearAgain scores every verified NGO — including this one — against your items and sends the match to the best fit.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 18 }}>
                <Button to={donateTo} variant="primary" block iconRight={<ArrowRight size={16} />}>
                  {user?.role === 'donor' ? 'Donate clothes' : user ? 'Open my dashboard' : 'Get started — it’s free'}
                </Button>
                {!user ? (
                  <Button to="/login" variant="on-dark-outline" block>
                    I already have an account
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="card card--pad">
              <h3 className="card__title" style={{ fontSize: '1.05rem' }}>Current capacity</h3>
              <p className="tiny subtle" style={{ marginTop: 4, lineHeight: 1.55 }}>
                How many donations this partner is currently handling out of its stated limit.
              </p>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 14, marginBottom: 8 }}>
                <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', fontWeight: 560 }}>
                  {activeLoad} <span style={{ fontSize: '0.9rem', color: 'var(--text-3)', fontFamily: 'var(--font-body)', fontWeight: 600 }}>/ {maxOpen} open</span>
                </strong>
                <Badge tone={activeLoad >= maxOpen ? 'rose' : 'sage'}>{activeLoad >= maxOpen ? 'At capacity' : 'Capacity available'}</Badge>
              </div>
              <div className="progress">
                <span className="progress__bar progress__bar--terracotta" style={{ width: `${Math.min(100, Math.round((activeLoad / Math.max(1, maxOpen)) * 100))}%` }} />
              </div>
              {activeLoad >= maxOpen ? (
                <p className="tiny subtle" style={{ marginTop: 10, lineHeight: 1.55 }}>
                  Capacity affects matching scores. If this partner is full, your donation may be matched to another verified NGO.
                </p>
              ) : null}
            </div>

            <div className="card card--pad">
              <h3 className="card__title" style={{ fontSize: '1.05rem' }}>Good to know</h3>
              <ul className="reasons" style={{ marginTop: 10 }}>
                <li>
                  <CheckCircle2 size={15} /> <span>Documents were reviewed by a WearAgain administrator{ngo.verifiedAt ? ` on ${formatCalendarDate(ngo.verifiedAt)}` : ''}.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} /> <span>NGOs cannot see your contact details until you submit a donation matched to them.</span>
                </li>
                <li>
                  <CheckCircle2 size={15} /> <span>Impact numbers on this page come from completed donations and distribution records.</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
