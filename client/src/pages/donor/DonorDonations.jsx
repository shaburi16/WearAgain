import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FilePenLine, Package, Plus, Search, Send, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, ErrorState, Input, PageHead, Pagination, Select, Skeleton, Tabs } from '../../components/ui/index.jsx';
import DonationCard from '../../components/app/DonationCard.jsx';
import { api } from '../../lib/api.js';
import { useApi, useDebounced } from '../../lib/hooks.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { pluralize } from '../../lib/format.js';

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'draft', label: 'Drafts' },
  { key: 'history', label: 'Completed & closed' },
];

export default function DonorDonations() {
  const navigate = useNavigate();
  const toast = useToast();
  const { refresh } = useAuth();
  const [tab, setTab] = useState('all');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const debounced = useDebounced(search, 350);
  const [busy, setBusy] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const { data, error, loading, reload } = useApi(
    () =>
      api.get('/donations', {
        page,
        limit: 9,
        status: tab === 'all' ? undefined : tab,
        search: debounced || undefined,
        sort,
      }),
    [page, tab, debounced, sort],
  );
  const donations = data?.data?.donations || [];
  const counts = data?.data?.counts || { all: 0, active: 0, draft: 0, completed: 0 };
  const meta = data?.meta;

  const tabs = TABS.map((t) => ({
    ...t,
    count: t.key === 'all' ? counts.all : t.key === 'active' ? counts.active : t.key === 'draft' ? counts.draft : counts.completed,
  }));

  const changeTab = (key) => {
    setTab(key);
    setPage(1);
  };

  const submitDraft = async (d) => {
    setBusy(d.id);
    try {
      const res = await api.post(`/donations/${d.id}/submit`);
      toast.success(res.message || 'Draft submitted.');
      reload();
      refresh();
      navigate(`/donor/donations/${d.id}`, { state: { justSubmitted: true } });
    } catch (err) {
      toast.error(err.message || 'This draft could not be submitted. Open it to fix the highlighted issue.');
    } finally {
      setBusy(null);
    }
  };

  const deleteDraft = async () => {
    const d = confirm;
    if (!d) return;
    setBusy(d.id);
    try {
      await api.delete(`/donations/${d.id}`);
      toast.success(`Draft ${d.code} deleted.`);
      setConfirm(null);
      reload();
      refresh();
    } catch (err) {
      toast.error(err.message || 'Could not delete the draft.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHead
        eyebrow="My donations"
        title="Everything you have given."
        sub="Track active donations, finish drafts and look back at everything that has found a new home."
        actions={
          <Button to="/donor/donate" variant="primary" icon={<Plus size={17} />}>
            Donate clothes
          </Button>
        }
      />

      <div className="toolbar" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Tabs tabs={tabs} value={tab} onChange={changeTab} />
      </div>
      <div className="toolbar">
        <div className="input-affix">
          <Search size={17} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-3)', pointerEvents: 'none' }} />
          <Input
            style={{ paddingLeft: 40 }}
            placeholder="Search by code, item type, category or colour…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Search donations"
          />
        </div>
        <Select
          aria-label="Sort donations"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="quantity">Most items</option>
        </Select>
      </div>

      {error ? (
        <ErrorState error={error} onRetry={reload} title="We could not load your donations" />
      ) : loading ? (
        <div className="grid-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="skeleton--card" style={{ height: 270 }} />
          ))}
        </div>
      ) : donations.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Package size={26} />}
            title={debounced ? 'No donations match your search' : tab === 'draft' ? 'No drafts saved' : tab === 'active' ? 'No active donations' : tab === 'history' ? 'No completed or closed donations yet' : 'No donations yet'}
            text={
              debounced
                ? 'Try a different code, item type or colour.'
                : tab === 'draft'
                  ? 'Start a donation and choose “Save as draft” if you need more time to photograph your items.'
                  : tab === 'active'
                    ? 'When you submit a donation it will appear here while it is being matched, collected and delivered.'
                    : tab === 'history'
                      ? 'Completed donations — and anything rejected or cancelled — will be listed here.'
                      : 'Your first donation takes about three minutes. Photograph your items and we will handle the rest.'
            }
            action={
              !debounced && (tab === 'all' || tab === 'active' || tab === 'draft') ? (
                <Button to="/donor/donate" variant="primary" icon={<Plus size={16} />}>
                  Donate clothes
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <div aria-live="polite" className="tiny subtle" style={{ marginBottom: 12 }}>
            {meta ? `${pluralize(meta.total, 'donation')} found` : ''}
          </div>
          <div className="grid-3">
            {donations.map((d) => (
              <DonationCard
                key={d.id}
                donation={d}
                to={d.status === 'draft' ? `/donor/donate/${d.id}` : `/donor/donations/${d.id}`}
                actions={
                  d.status === 'draft' ? (
                    <>
                      <Button
                        size="sm"
                        variant="dark"
                        icon={<Send size={13} />}
                        loading={busy === d.id}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          submitDraft(d);
                        }}
                      >
                        Submit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<FilePenLine size={13} />}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          navigate(`/donor/donate/${d.id}`);
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 size={13} />}
                        aria-label={`Delete draft ${d.code}`}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setConfirm(d);
                        }}
                      />
                    </>
                  ) : null
                }
              />
            ))}
          </div>
          <Pagination meta={meta} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => (busy ? null : setConfirm(null))}
        onConfirm={deleteDraft}
        title={`Delete draft ${confirm?.code || ''}?`}
        message="The draft and its item details will be permanently removed. This cannot be undone."
        confirmLabel="Delete draft"
        cancelLabel="Keep draft"
        loading={busy === confirm?.id}
      />
    </>
  );
}
