import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, MapPin, Search, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { Button, EmptyState, ErrorState, Pagination, Select, Skeleton } from '../../components/ui/index.jsx';
import { Reveal, Stagger, StaggerItem } from '../../components/Reveal.jsx';
import { api } from '../../lib/api.js';
import { useApi, useDebounced } from '../../lib/hooks.js';
import { CITIES } from '../../lib/constants.js';
import { pluralize } from '../../lib/format.js';

export function NgoCard({ ngo }) {
  return (
    <Link to={`/ngos/${ngo.slug}`} className="ngo-card">
      <div className="ngo-card__head">
        <span className="ngo-card__mark">{ngo.orgName.slice(0, 2).toUpperCase()}</span>
        <span className="ngo-card__city">
          <MapPin size={13} /> {ngo.city}
          {ngo.state ? `, ${ngo.state}` : ''}
        </span>
      </div>
      <h3 className="ngo-card__name">{ngo.orgName}</h3>
      <p className="ngo-card__desc">{ngo.description}</p>
      {ngo.requirements?.length ? (
        <div className="tag-row">
          {[...new Set(ngo.requirements.map((r) => r.category))].slice(0, 3).map((c) => (
            <span key={c} className="chip">
              Needs {c.toLowerCase()}
            </span>
          ))}
          {ngo.requirements.length > 3 ? <span className="chip">+{ngo.requirements.length - 3} more</span> : null}
        </div>
      ) : (
        <div className="tag-row">
          {(ngo.focusAreas || []).slice(0, 3).map((f) => (
            <span key={f} className="chip">
              {f}
            </span>
          ))}
        </div>
      )}
      <div className="ngo-card__stats-row">
        <span>{pluralize(ngo.stats?.completedDonations || 0, 'completed donation')}</span>
        <span>{pluralize(ngo.stats?.peopleReached || 0, 'person', 'people')} reached</span>
      </div>
      <div className="ngo-card__foot">
        <div className="ngo-card__stat">
          <strong>{ngo.requirements?.length || 0}</strong>
          <span>open requirements</span>
        </div>
        <div className="ngo-card__stat">
          <strong>{ngo.acceptingDonations === false ? 'Paused' : 'Open'}</strong>
          <span>accepting donations</span>
        </div>
        <span className="ngo-card__link">
          View profile <ArrowUpRight size={15} />
        </span>
      </div>
    </Link>
  );
}

export default function NgoDirectory() {
  const [search, setSearch] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(search, 350);
  const filtersActive = Boolean(search || city || category);

  const { data, error, loading, reload } = useApi(
    () => api.get('/public/ngos', { page, limit: 9, search: debounced || undefined, city: city || undefined, category: category || undefined }),
    [page, debounced, city, category],
  );
  const { data: catData } = useApi(() => api.get('/public/categories'), []);
  const ngos = data?.data?.ngos || [];
  const meta = data?.meta;
  const categories = catData?.data?.categories || [];

  const reset = () => {
    setSearch('');
    setCity('');
    setCategory('');
    setPage(1);
  };

  return (
    <>
      <section className="sub-hero">
        <div className="container">
          <Reveal>
            <span className="eyebrow">Verified NGO partners</span>
            <h1 className="display sub-hero__title">
              Meet the organisations giving clothes a <em>second life.</em>
            </h1>
            <p className="sub-hero__sub">
              Every organisation listed here has been reviewed and verified by the WearAgain team. Browse what each partner currently needs, then list a donation that fits.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="directory">
        <div className="container">
          <Reveal>
            <div className="filters">
              <div className="input-affix">
                <Search size={17} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }} />
                <input
                  className="input"
                  style={{ paddingLeft: 40 }}
                  placeholder="Search by name, city or focus area…"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Search NGOs"
                />
              </div>
              <Select
                aria-label="Filter by city"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All cities</option>
                {CITIES.map((c) => (
                  <option key={c.city} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by clothing category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All clothing categories</option>
                {categories.map((c) => (
                  <option key={c.slug || c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
              {filtersActive ? (
                <Button variant="ghost" size="sm" icon={<X size={15} />} onClick={reset}>
                  Clear filters
                </Button>
              ) : null}
            </div>
          </Reveal>

          <div className="directory__count" aria-live="polite">
            {loading
              ? 'Finding partners…'
              : meta
                ? `${pluralize(meta.total, 'verified partner')}${filtersActive ? ' match your filters' : ' on WearAgain'}`
                : ''}
          </div>

          {error ? (
            <ErrorState error={error} onRetry={reload} title="We could not load the NGO directory" />
          ) : loading ? (
            <div className="ngo-grid">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="skeleton--card" style={{ height: 330, borderRadius: 26 }} />
              ))}
            </div>
          ) : ngos.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={<Building2 size={26} />}
                title={filtersActive ? 'No partners match those filters' : 'No verified NGOs yet'}
                text={
                  filtersActive
                    ? 'Try a different city or category — or clear the filters to see every verified partner.'
                    : 'Partner organisations appear here once an administrator has verified their documents.'
                }
                action={
                  filtersActive ? (
                    <Button variant="outline" icon={<SlidersHorizontal size={15} />} onClick={reset}>
                      Clear filters
                    </Button>
                  ) : (
                    <Button to="/register/ngo" variant="primary">
                      Apply as an NGO
                    </Button>
                  )
                }
              />
            </div>
          ) : (
            <>
              <Stagger className="ngo-grid" gap={0.06}>
                {ngos.map((n) => (
                  <StaggerItem key={n.id}>
                    <NgoCard ngo={n} />
                  </StaggerItem>
                ))}
              </Stagger>
              <Pagination meta={meta} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </>
          )}

          <Reveal>
            <div className="card" style={{ marginTop: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, flexWrap: 'wrap', padding: '26px 28px' }}>
              <div className="row" style={{ gap: 14 }}>
                <span className="list-row__icon">
                  <ShieldCheck size={20} />
                </span>
                <div>
                  <strong style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 560 }}>Run an NGO that redistributes clothing?</strong>
                  <span className="subtle" style={{ fontSize: '0.86rem' }}>
                    Apply for verification, publish your requirements and receive donations that actually fit them.
                  </span>
                </div>
              </div>
              <Button to="/register/ngo" variant="dark" iconRight={<ArrowRight size={16} />}>
                Apply as an NGO
              </Button>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
