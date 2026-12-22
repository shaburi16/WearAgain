import { useState } from 'react';
import { CheckCircle2, History, Package, Users } from 'lucide-react';
import { EmptyState, ErrorState, PageHead, Pagination, Skeleton, StatCard, Tabs } from '../../components/ui/index.jsx';
import DonationCard from '../../components/app/DonationCard.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { number } from '../../lib/format.js';

const FILTERS = [
  { key: 'all', label: 'All closed' },
  { key: 'completed', label: 'Completed' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
];

export default function DonorHistory() {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);

  const { data, error, loading, reload } = useApi(
    () => api.get('/donations', { status: 'history', limit: 30, page: 1, sort: 'newest' }),
    [],
  );
  const { data: sumData } = useApi(() => api.get('/donations/summary'), []);
  const s = sumData?.data;

  const all = data?.data?.donations || [];
  const filtered = filter === 'all' ? all : all.filter((d) => d.status === filter);
  const perPage = 9;
  const pageItems = filtered.slice((page - 1) * perPage, page * perPage);
  const meta = { page, pages: Math.max(1, Math.ceil(filtered.length / perPage)), total: filtered.length };

  const counts = {
    all: all.length,
    completed: all.filter((d) => d.status === 'completed').length,
    rejected: all.filter((d) => d.status === 'rejected').length,
    cancelled: all.filter((d) => d.status === 'cancelled').length,
  };

  return (
    <>
      <PageHead
        eyebrow="History"
        title="Donations that have written their ending."
        sub="Completed donations, along with anything that was rejected or cancelled, and why. Your impact totals only count completed records."
      />

      {s ? (
        <div className="kpi-grid" style={{ marginBottom: 18 }}>
          <StatCard label="Completed donations" value={number(s.completedDonations)} hint="received & confirmed by NGOs" icon={<CheckCircle2 size={19} />} tone="sage" />
          <StatCard label="Pieces given a second life" value={number(s.itemsDonated)} hint="from completed donations" icon={<Package size={19} />} tone="terracotta" />
          <StatCard label="People reached" value={number(s.peopleReached)} hint="through recorded distributions" icon={<Users size={19} />} tone="marigold" />
        </div>
      ) : null}

      <div className="toolbar">
        <Tabs
          tabs={FILTERS.map((f) => ({ ...f, count: counts[f.key] }))}
          value={filter}
          onChange={(k) => {
            setFilter(k);
            setPage(1);
          }}
        />
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} title="We could not load your history" />
      ) : loading ? (
        <div className="grid-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="skeleton--card" style={{ height: 240 }} />
          ))}
        </div>
      ) : pageItems.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<History size={26} />}
            title={filter === 'all' ? 'No closed donations yet' : `No ${filter} donations`}
            text={
              filter === 'all'
                ? 'When a donation is delivered and confirmed by the NGO — or rejected or cancelled — its story is kept here.'
                : 'Try another filter to see earlier donations.'
            }
          />
        </div>
      ) : (
        <>
          <div className="grid-3">
            {pageItems.map((d) => (
              <DonationCard
                key={d.id}
                donation={d}
                to={`/donor/donations/${d.id}`}
                footer={
                  d.status === 'rejected' && d.activeMatch?.rejectionReason ? (
                    <span className="tiny subtle" style={{ display: 'block' }}>Reason: {d.activeMatch.rejectionReason}</span>
                  ) : d.status === 'cancelled' && d.cancellation?.reason ? (
                    <span className="tiny subtle" style={{ display: 'block' }}>Reason: {d.cancellation.reason}</span>
                  ) : null
                }
              />
            ))}
          </div>
          <Pagination meta={meta} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}
    </>
  );
}
