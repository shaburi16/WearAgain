import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Camera,
  HeartHandshake,
  MapPin,
  Quote,
  RefreshCw,
  Route,
  Scale,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import HeroArt, { StampBadge } from '../../components/landing/HeroArt.jsx';
import CountUp from '../../components/CountUp.jsx';
import { Reveal, Stagger, StaggerItem } from '../../components/Reveal.jsx';
import { Badge, Button, DemoPill, EmptyState, ErrorState, Skeleton } from '../../components/ui/index.jsx';
import { useApi } from '../../lib/hooks.js';
import { api } from '../../lib/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { number } from '../../lib/format.js';

const MARQUEE = ['Less in landfill', 'More on shoulders', 'Verified NGOs only', 'Rule-based matching', 'Doorstep pickup', 'Every piece tracked', 'Dignity, not charity'];

const STEPS = [
  {
    n: '01',
    icon: Camera,
    kicker: 'Tell us what you have',
    title: 'Photograph it. We suggest. You decide.',
    text: 'Snap a photo of the kurta, jacket or school shoes. Gemini can suggest the category, type and condition — and you confirm or correct every field before it is saved. When Gemini is not configured, a clearly-labelled demo scanner makes filename-based guesses instead.',
    note: 'AI never makes the final quality call — you do.',
  },
  {
    n: '02',
    icon: Scale,
    kicker: 'Transparent matching',
    title: 'Seven honest criteria, scored out of 100.',
    text: 'Our rule-based engine compares your items with every verified NGO’s published requirements: category, item type, size, condition, need & urgency, remaining capacity and distance. Nothing is a black box — you can open the full score breakdown for any match.',
    note: 'Rule-based, versioned and explainable. Not AI, and we will never call it AI.',
  },
  {
    n: '03',
    icon: Truck,
    kicker: 'At your doorstep',
    title: 'The NGO accepts and schedules a pickup.',
    text: 'The best-scoring NGO reviews your donation, can ask you a quick question if something needs clarifying, and then accepts with a pickup date and time slot that suits you. If they decline, the donation quietly moves on to the next best match.',
    note: 'Reschedules and updates arrive as notifications.',
  },
  {
    n: '04',
    icon: Route,
    kicker: 'Follow the thread',
    title: 'Track every stage to its new home.',
    text: 'Submitted, matched, picked up, in transit, delivered, completed — your donation page shows the real status at every step. When the NGO records who received the items, you see the distribution record too.',
    note: 'Real database records. No invented statuses, ever.',
  },
];

const VALUES = [
  { icon: HeartHandshake, title: 'Dignity first', text: 'Clothes are sorted, sized and offered through NGOs who know their communities — not dumped in a bin.' },
  { icon: Scale, title: 'No black boxes', text: 'Every match shows its full score breakdown. The chatbot answers from a built-in guide or live records, and says so.' },
  { icon: ShieldCheck, title: 'Proof over promises', text: 'NGOs are verified by a human admin before they can receive a single donation. Impact numbers come from real records.' },
];

function Marquee() {
  const items = [...MARQUEE, ...MARQUEE];
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee__track">
        {items.map((text, i) => (
          <span key={`${text}-${i}`} className="marquee__item">
            {text}
            <span className="marquee__star">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function Hero() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi(() => api.get('/public/stats'), []);
  const stats = data?.data;
  const donateTo = user ? (user.role === 'donor' ? '/donor/donate' : user.role === 'ngo' ? '/ngo/overview' : '/admin/overview') : '/register';

  return (
    <section className="hero">
      <div className="container hero__grid">
        <div className="hero__copy">
          <Reveal>
            <span className="eyebrow">The second life edit · Issue 01</span>
          </Reveal>
          <Reveal delay={0.06}>
            <h1 className="display hero__title">
              Give Your Clothes a <em>Second Life.</em>
            </h1>
          </Reveal>
          <Reveal delay={0.12}>
            <p className="hero__lead">
              Your once-loved shirt still has somewhere to be. WearAgain pairs your wardrobe with verified NGOs through transparent, rule-based matching — then follows every piece from your doorstep to its next chapter.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className="hero__ctas">
              <Button to={donateTo} variant="primary" size="lg" iconRight={<ArrowRight size={18} />}>
                Donate Clothes
              </Button>
              <Button href="#how-it-works" variant="outline" size="lg" icon={<ArrowDown size={17} />}>
                Explore How It Works
              </Button>
            </div>
          </Reveal>
          <Reveal delay={0.24}>
            <p className="hero__micro">
              <span>Free for donors</span>
              <span className="hero__micro-dot" />
              <span>Doorstep pickup</span>
              <span className="hero__micro-dot" />
              <span>Verified NGO partners</span>
            </p>
          </Reveal>

          <Reveal delay={0.3}>
            <div className="hero__stats" aria-live="polite">
              {loading ? (
                <>
                  <Skeleton height={54} width="32%" />
                  <Skeleton height={54} width="32%" />
                  <Skeleton height={54} width="32%" />
                </>
              ) : error ? (
                <div className="hero__stats-error">
                  Impact numbers could not load.{' '}
                  <button type="button" className="link" onClick={reload} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <RefreshCw size={12} /> Retry
                  </button>
                </div>
              ) : stats ? (
                <>
                  <div className="hero__stat">
                    <span className="hero__stat-num">
                      <CountUp value={stats.totalClothesDonated} />
                      <sup>+</sup>
                    </span>
                    <span className="hero__stat-label">clothes given a second life</span>
                  </div>
                  <div className="hero__stat">
                    <span className="hero__stat-num">
                      <CountUp value={stats.peopleReached} />
                      <sup>+</sup>
                    </span>
                    <span className="hero__stat-label">neighbours reached</span>
                  </div>
                  <div className="hero__stat">
                    <span className="hero__stat-num">{number(stats.verifiedNgos)}</span>
                    <span className="hero__stat-label">verified NGO partners</span>
                  </div>
                </>
              ) : null}
            </div>
          </Reveal>
        </div>

        <div className="hero__art-wrap">
          <Reveal delay={0.1} y={34}>
            <div className="hero__art">
              <div className="hero__arch-outline" aria-hidden="true" />
              <div className="hero__arch">
                <HeroArt />
              </div>

              <div className="hero__float hero__float--match">
                <div className="row" style={{ gap: 8 }}>
                  <span className="hero__float-icon">
                    <Sparkles size={15} />
                  </span>
                  <div>
                    <strong>Match score · 92/100</strong>
                    <span className="hero__float-sub">Rule-based · 7 criteria</span>
                  </div>
                </div>
                <div className="hero__bars" aria-hidden="true">
                  {[92, 100, 80, 100, 90, 70, 86].map((w, i) => (
                    <span key={i} style={{ width: `${w}%`, background: i === 0 ? 'var(--terracotta)' : undefined }} />
                  ))}
                </div>
              </div>

              <div className="hero__float hero__float--pickup">
                <span className="hero__float-icon hero__float-icon--sage">
                  <Truck size={15} />
                </span>
                <div>
                  <strong>Pickup confirmed</strong>
                  <span className="hero__float-sub">Tomorrow · 10:00 AM – 1:00 PM</span>
                </div>
              </div>

              <StampBadge size={122} />
            </div>
          </Reveal>
        </div>
      </div>
      <Marquee />
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how-it-works" className="section how">
      <div className="container">
        <div className="section-head">
          <Reveal>
            <span className="eyebrow">How it works</span>
            <h2 className="display section-title">
              From wardrobe to <em>someone&apos;s wardrobe</em> — in four honest steps.
            </h2>
          </Reveal>
          <Reveal delay={0.08}>
            <p className="section-lead">
              Most donation drives lose sight of your bag the moment it leaves your hands. We built WearAgain so you never have to wonder what happened next.
            </p>
          </Reveal>
        </div>

        <Stagger className="steps-grid">
          {STEPS.map((s) => {
            const Icon = s.icon;
            return (
              <StaggerItem key={s.n} className="how-card">
                <div className="how-card__top">
                  <span className="how-card__num">{s.n}</span>
                  <span className="how-card__icon">
                    <Icon size={22} strokeWidth={1.8} />
                  </span>
                </div>
                <span className="how-card__kicker">{s.kicker}</span>
                <h3 className="how-card__title">{s.title}</h3>
                <p className="how-card__text">{s.text}</p>
                <p className="how-card__note">{s.note}</p>
              </StaggerItem>
            );
          })}
        </Stagger>

        <Reveal>
          <div className="how__strip">
            <div className="how__strip-item">
              <span className="how__strip-num">30</span>
              <span>
                <strong>Category weight</strong>
                <small>the biggest factor in every match score</small>
              </span>
            </div>
            <div className="how__strip-item">
              <span className="how__strip-num">20</span>
              <span>
                <strong>Distance weight</strong>
                <small>closer NGOs mean quicker, cleaner handovers</small>
              </span>
            </div>
            <div className="how__strip-item">
              <span className="how__strip-num">55+</span>
              <span>
                <strong>Auto-match threshold</strong>
                <small>below it, a human reviews the donation instead</small>
              </span>
            </div>
            <div className="how__strip-item">
              <span className="how__strip-num">100</span>
              <span>
                <strong>Maximum score</strong>
                <small>and every point is explained on the donation page</small>
              </span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function About() {
  return (
    <section id="about" className="section about">
      <div className="container about__grid">
        <Reveal className="about__visual">
          <div className="about__frame">
            <svg viewBox="0 0 420 480" role="img" aria-label="Folded garments stacked with care" style={{ width: '100%', height: '100%' }}>
              <rect width="420" height="480" fill="#1D2D26" />
              <circle cx="330" cy="90" r="70" fill="#E9A93B" opacity="0.9" />
              <circle cx="330" cy="90" r="46" fill="#14201B" />
              <path d="M60 120 H 260" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 9" opacity="0.5" />
              {/* wardrobe rail */}
              <line x1="52" y1="150" x2="250" y2="150" stroke="#F5EFE4" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M150 150 V 168 M 138 168 C 144 176 156 176 162 168" stroke="#F5EFE4" strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M128 174 L 100 186 L 84 250 L 100 254 L 112 212 L 108 338 C 128 346 172 346 192 338 L 188 212 L 200 254 L 216 250 L 192 186 L 156 174 C 152 190 136 190 128 174 Z" fill="#E8613C" />
              <path d="M116 320 C 132 327 164 327 184 320" fill="none" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.8" />
              {/* folded stack */}
              <rect x="70" y="388" width="280" height="46" rx="14" fill="#F5EFE4" />
              <rect x="90" y="346" width="240" height="44" rx="14" fill="#93A58E" />
              <rect x="112" y="306" width="196" height="42" rx="14" fill="#E9A93B" />
              <path d="M96 398 H 324 M 114 357 H 306 M 134 318 H 286" stroke="#14201B" strokeWidth="2" strokeDasharray="2 7" opacity="0.32" />
              <rect x="300" y="404" width="76" height="30" rx="9" fill="#E8613C" transform="rotate(-8 300 404)" />
              <text x="316" y="424" fill="#F5EFE4" fontSize="13" fontWeight="800" fontFamily="Manrope Variable, sans-serif" transform="rotate(-8 300 404)" letterSpacing="1.4">
                AGAIN
              </text>
              <path d="M40 452 H 380" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="1 10" strokeLinecap="round" opacity="0.4" />
            </svg>
          </div>
          <div className="about__quote">
            <Quote size={22} />
            <p>“The average wardrobe holds clothes worn a handful of times. We think every one of them deserves a longer story.”</p>
          </div>
        </Reveal>

        <div className="about__copy">
          <Reveal>
            <span className="eyebrow eyebrow--light">About us</span>
            <h2 className="display section-title" style={{ color: 'var(--cream)' }}>
              We are the <em>quiet thread</em> between your wardrobe and a neighbour who needs it.
            </h2>
          </Reveal>
          <Reveal delay={0.06}>
            <p className="about__lead">
              WearAgain began with a simple frustration: donating clothes felt like dropping a bag into a void. We wanted to see the handover, know the organisation, and understand why our clothes went where they went.
            </p>
            <p className="about__lead">
              So we built a platform where every donor is matched to a verified NGO through rules you can inspect, and where every NGO is approved by a person before a single shirt reaches them.
            </p>
          </Reveal>
          <div className="about__values">
            {VALUES.map((v, i) => {
              const Icon = v.icon;
              return (
                <Reveal key={v.title} delay={0.08 + i * 0.06}>
                  <div className="about__value">
                    <span className="about__value-icon">
                      <Icon size={19} />
                    </span>
                    <div>
                      <strong>{v.title}</strong>
                      <p>{v.text}</p>
                    </div>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

function Impact() {
  const { data, error, loading, reload } = useApi(() => api.get('/public/stats'), []);
  const s = data?.data;

  return (
    <section id="impact" className="section impact">
      <div className="container">
        <div className="section-head section-head--row">
          <Reveal>
            <span className="eyebrow">Our impact · live from the database</span>
            <h2 className="display section-title">
              Numbers that moved through <em>real hands.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="impact__note">
              <p>Every figure below is computed from the platform’s own records — donations delivered, pieces distributed and neighbours reached. Nothing is typed in by hand.</p>
              {s?.includesDemoData ? (
                <p className="impact__demo">
                  <DemoPill tone="marigold">Includes demo data</DemoPill>
                  <span>This workspace also contains clearly-labelled sample records so the flow can be explored before going live.</span>
                </p>
              ) : null}
            </div>
          </Reveal>
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} title="Impact numbers are taking a breather" />
        ) : (
          <div className="impact__grid">
            {loading || !s
              ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="skeleton--card" style={{ height: 210, borderRadius: 26 }} />)
              : [
                  { label: 'Clothes collected & delivered', value: s.totalClothesDonated, suffix: '+', hint: 'pieces handed over to verified NGOs', tone: 'terracotta' },
                  { label: 'Items distributed', value: s.itemsDistributed, suffix: '', hint: 'recorded in NGO distribution logs', tone: 'ink' },
                  { label: 'Neighbours reached', value: s.peopleReached, suffix: '+', hint: 'people who received clothing', tone: 'paper' },
                  { label: 'Completed donations', value: s.successfulDonations, suffix: '', hint: `across ${s.citiesServed} ${s.citiesServed === 1 ? 'city' : 'cities'} and ${s.totalDonors} donors`, tone: 'sage' },
                ].map((c, i) => (
                  <Reveal key={c.label} delay={i * 0.06}>
                    <div className={`impact-card impact-card--${c.tone}`}>
                      <span className="impact-card__label">{c.label}</span>
                      <span className="impact-card__num">
                        <CountUp value={c.value} suffix={c.suffix} />
                      </span>
                      <span className="impact-card__hint">{c.hint}</span>
                      <span className="impact-card__stitch" aria-hidden="true" />
                    </div>
                  </Reveal>
                ))}
          </div>
        )}

        <Reveal>
          <div className="impact__foot">
            <div className="impact__foot-item">
              <Building2 size={18} />
              <span>
                <strong>{s ? s.verifiedNgos : '—'}</strong> verified NGO partners
              </span>
            </div>
            <div className="impact__foot-item">
              <Users size={18} />
              <span>
                <strong>{s ? s.totalDonors : '—'}</strong> donors who gave clothes a second life
              </span>
            </div>
            <div className="impact__foot-item">
              <MapPin size={18} />
              <span>
                <strong>{s ? s.citiesServed : '—'}</strong> cities with an active partner
              </span>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function FeaturedNgos() {
  const { data, error, loading, reload } = useApi(() => api.get('/public/ngos', { limit: 3 }), []);
  const ngos = data?.data?.ngos || [];

  return (
    <section id="ngos" className="section ngos-section">
      <div className="container">
        <div className="section-head section-head--row">
          <Reveal>
            <span className="eyebrow">Verified partners</span>
            <h2 className="display section-title">
              NGOs doing the <em>quiet, steady work.</em>
            </h2>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="row row--wrap">
              <p className="section-lead" style={{ maxWidth: 420 }}>
                Each partner is verified by our team, publishes what they currently need, and can only receive donations that fit it.
              </p>
              <Button to="/ngos" variant="outline" iconRight={<ArrowRight size={16} />}>
                Meet all partners
              </Button>
            </div>
          </Reveal>
        </div>

        {error ? (
          <ErrorState error={error} onRetry={reload} title="We could not load partner NGOs" />
        ) : loading ? (
          <div className="ngo-grid">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="skeleton--card" style={{ height: 320, borderRadius: 26 }} />
            ))}
          </div>
        ) : ngos.length === 0 ? (
          <div className="card">
            <EmptyState icon={<Building2 size={26} />} title="No verified NGOs yet" text="Partner organisations appear here once an administrator has verified their documents." />
          </div>
        ) : (
          <Stagger className="ngo-grid">
            {ngos.map((n) => (
              <StaggerItem key={n.id}>
                <Link to={`/ngos/${n.slug}`} className="ngo-card">
                  <div className="ngo-card__head">
                    <span className="ngo-card__mark">{n.orgName.slice(0, 2).toUpperCase()}</span>
                    <span className="ngo-card__city">
                      <MapPin size={13} /> {n.city}
                      {n.state ? `, ${n.state}` : ''}
                    </span>
                  </div>
                  <h3 className="ngo-card__name">{n.orgName}</h3>
                  <p className="ngo-card__desc">{n.description}</p>
                  <div className="tag-row">
                    {(n.focusAreas || []).slice(0, 3).map((f) => (
                      <span key={f} className="chip">
                        {f}
                      </span>
                    ))}
                  </div>
                  <div className="ngo-card__foot">
                    <div className="ngo-card__stat">
                      <strong>{n.stats?.peopleReached ?? 0}</strong>
                      <span>people reached</span>
                    </div>
                    <div className="ngo-card__stat">
                      <strong>{n.stats?.completedDonations ?? 0}</strong>
                      <span>completed donations</span>
                    </div>
                    <span className="ngo-card__link">
                      View profile <ArrowUpRight size={15} />
                    </span>
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </div>
    </section>
  );
}

function CtaBand() {
  const { user } = useAuth();
  return (
    <section className="cta-band">
      <div className="container cta-band__inner">
        <Reveal>
          <span className="eyebrow eyebrow--light">Your turn</span>
          <h2 className="display cta-band__title">
            Your wardrobe has <em>more to give.</em>
          </h2>
          <p className="cta-band__lead">List your first donation in under three minutes. We will find the right NGO, and you will see exactly where it lands.</p>
          <div className="cta-band__actions">
            <Button to={user ? (user.role === 'donor' ? '/donor/donate' : user.role === 'ngo' ? '/ngo/overview' : '/admin/overview') : '/register'} variant="light" size="lg" iconRight={<ArrowRight size={18} />}>
              {user ? 'Open my dashboard' : 'Start donating'}
            </Button>
            {!user ? (
              <Button to="/register/ngo" variant="on-dark-outline" size="lg">
                I represent an NGO
              </Button>
            ) : null}
          </div>
        </Reveal>
        <Reveal delay={0.12} className="cta-band__badge">
          <div className="cta-band__card">
            <ScanLine size={26} />
            <strong>Gemini-assisted, human-confirmed.</strong>
            <p>Photo suggestions speed up listing. Your eyes still make the final call on every item.</p>
            <Badge tone="marigold">Rule-based matching · not AI</Badge>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

export default function Landing() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <About />
      <Impact />
      <FeaturedNgos />
      <CtaBand />
    </>
  );
}
