import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellOff, Check, CheckCheck, ChevronRight, Handshake, Megaphone, Package, Sparkles, Trash2, Truck, UserRound } from 'lucide-react';
import { Button, EmptyState, ErrorState, Pagination, Segmented, Skeleton } from '../ui/index.jsx';
import { PageHead } from '../ui/index.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { timeAgo } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { emitNotificationsChanged } from '../layout/DashboardShell.jsx';

function iconFor(type = '') {
  const t = String(type);
  if (t.includes('pickup') || t.includes('delivery')) return <Truck size={17} />;
  if (t.includes('match') || t.includes('ngo')) return <Handshake size={17} />;
  if (t.includes('broadcast') || t.includes('announcement')) return <Megaphone size={17} />;
  if (t.includes('account') || t.includes('welcome')) return <UserRound size={17} />;
  if (t.includes('donation') || t.includes('info') || t.includes('status')) return <Package size={17} />;
  return <Bell size={17} />;
}

export default function NotificationsView({ eyebrow = 'Notifications' }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const { data, error, loading, reload } = useApi(
    () => api.get('/notifications', { page, limit: 12, unread: filter === 'unread' ? 'true' : undefined }),
    [page, filter],
  );
  const notifications = data?.data?.notifications || [];
  const unreadCount = data?.data?.unreadCount || 0;
  const meta = data?.meta;

  const refreshAll = () => {
    reload();
    emitNotificationsChanged();
  };

  const markAll = async () => {
    setMarkingAll(true);
    try {
      await api.patch('/notifications/read-all');
      toast.success('All notifications marked as read.');
      refreshAll();
    } catch (e) {
      toast.error(e.message || 'Could not mark notifications as read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const open = async (n) => {
    try {
      if (!n.isRead) {
        await api.patch(`/notifications/${n.id}/read`);
        emitNotificationsChanged();
      }
    } catch {
      /* opening the link still works even if the read receipt fails */
    }
    if (n.link) {
      navigate(n.link);
    } else {
      reload();
    }
  };

  const markOne = async (e, n) => {
    e.stopPropagation();
    setBusy(n.id);
    try {
      await api.patch(`/notifications/${n.id}/read`);
      refreshAll();
    } catch (err) {
      toast.error(err.message || 'Could not update the notification.');
    } finally {
      setBusy(null);
    }
  };

  const remove = async (e, n) => {
    e.stopPropagation();
    setBusy(n.id);
    try {
      await api.delete(`/notifications/${n.id}`);
      toast.info('Notification removed.');
      refreshAll();
    } catch (err) {
      toast.error(err.message || 'Could not delete the notification.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <PageHead
        eyebrow={eyebrow}
        title="Your notifications"
        sub="Pickup updates, match news, replies from NGOs and platform announcements. Unread items are highlighted."
        actions={
          <Button variant="outline" icon={<CheckCheck size={16} />} onClick={markAll} loading={markingAll} disabled={unreadCount === 0}>
            Mark all as read
          </Button>
        }
      />

      <div className="toolbar" style={{ justifyContent: 'space-between' }}>
        <Segmented
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: `Unread${unreadCount ? ` (${unreadCount})` : ''}` },
          ]}
        />
        <span className="tiny subtle">
          {unreadCount ? `${unreadCount} unread` : 'You are all caught up'}
        </span>
      </div>

      <div className="card card--pad">
        {error ? (
          <ErrorState error={error} onRetry={reload} title="We could not load your notifications" />
        ) : loading ? (
          <div className="stack-lg" style={{ gap: 12 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="row" style={{ gap: 12 }}>
                <Skeleton width={38} height={38} radius={12} />
                <div className="grow">
                  <Skeleton width="45%" height={14} />
                  <Skeleton width="80%" height={12} style={{ marginTop: 8 }} />
                </div>
              </div>
            ))}
          </div>
        ) : notifications.length === 0 ? (
          <EmptyState
            icon={<BellOff size={26} />}
            title={filter === 'unread' ? 'No unread notifications' : 'Nothing here yet'}
            text={
              filter === 'unread'
                ? 'You have read everything. Switch to “All” to look back at earlier updates.'
                : 'When your donations are matched, pickups are scheduled or an NGO replies, you will hear about it here.'
            }
          />
        ) : (
          <div className="list-rows" style={{ gap: 4 }}>
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`notif ${n.isRead ? '' : 'notif--unread'}`}
                role={n.link ? 'button' : undefined}
                tabIndex={n.link ? 0 : undefined}
                onClick={() => open(n)}
                onKeyDown={(e) => {
                  if (n.link && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    open(n);
                  }
                }}
                style={{ cursor: n.link ? 'pointer' : 'default' }}
              >
                <span className="notif__icon" style={{ background: n.isRead ? 'var(--paper-2)' : 'var(--sage-soft)' }}>
                  {iconFor(n.type)}
                </span>
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="notif__title">{n.title}</div>
                  <p className="notif__msg">{n.message}</p>
                  <div className="notif__meta">
                    <span>{timeAgo(n.createdAt)}</span>
                    {n.link ? (
                      <span className="row" style={{ gap: 2, color: 'var(--terracotta-deep)' }}>
                        Open <ChevronRight size={13} />
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="row" style={{ gap: 2, flex: 'none' }}>
                  {!n.isRead ? (
                    <button type="button" className="icon-btn" title="Mark as read" aria-label={`Mark “${n.title}” as read`} disabled={busy === n.id} onClick={(e) => markOne(e, n)}>
                      <Check size={16} />
                    </button>
                  ) : null}
                  <button type="button" className="icon-btn" title="Delete notification" aria-label={`Delete “${n.title}”`} disabled={busy === n.id} onClick={(e) => remove(e, n)}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {!loading && !error ? <Pagination meta={meta} onPage={setPage} /> : null}
      </div>

      <p className="tiny subtle" style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Sparkles size={13} style={{ color: 'var(--terracotta)' }} /> Notifications are generated from real platform events — status changes, pickups and messages.
      </p>
    </>
  );
}
