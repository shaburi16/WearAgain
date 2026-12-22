import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Bell,
  BrainCircuit,
  Building2,
  CircleHelp,
  ClipboardList,
  FileText,
  Handshake,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareText,
  Package,
  Settings,
  Shirt,
  ShieldCheck,
  Sparkles,
  Tags,
  Truck,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Logo from '../Logo.jsx';
import ChatWidget from '../ChatWidget.jsx';
import { useAuth, roleHome } from '../../context/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { Avatar, DemoPill } from '../ui/index.jsx';

export const NAV_BY_ROLE = {
  donor: [
    { to: '/donor/overview', label: 'Overview', icon: LayoutDashboard },
    { to: '/donor/donate', label: 'Donate clothes', icon: Shirt },
    { to: '/donor/donations', label: 'My donations', icon: Package },
    { to: '/donor/matches', label: 'NGO matches', icon: Sparkles },
    { to: '/donor/pickups', label: 'Pickups & tracking', icon: Truck },
    { to: '/donor/history', label: 'History', icon: History },
    { to: '/donor/notifications', label: 'Notifications', icon: Bell, badge: 'unread' },
    { to: '/donor/profile', label: 'Profile & addresses', icon: UserRound },
    { to: '/donor/help', label: 'Help & feedback', icon: CircleHelp },
  ],
  ngo: [
    { to: '/ngo/overview', label: 'Overview', icon: LayoutDashboard },
    { to: '/ngo/incoming', label: 'Incoming donations', icon: Inbox },
    { to: '/ngo/matched', label: 'Matched', icon: Handshake },
    { to: '/ngo/accepted', label: 'Accepted', icon: Truck },
    { to: '/ngo/requirements', label: 'Clothing requirements', icon: ClipboardList },
    { to: '/ngo/pickups', label: 'Pickups & deliveries', icon: Package },
    { to: '/ngo/distributions', label: 'Distributions', icon: FileText },
    { to: '/ngo/history', label: 'History', icon: History },
    { to: '/ngo/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/ngo/notifications', label: 'Notifications', icon: Bell, badge: 'unread' },
    { to: '/ngo/profile', label: 'Organisation profile', icon: Building2 },
    { to: '/ngo/help', label: 'Help & feedback', icon: CircleHelp },
  ],
  admin: [
    { to: '/admin/overview', label: 'Overview', icon: LayoutDashboard },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/ngos', label: 'NGO directory', icon: Building2 },
    { to: '/admin/verification', label: 'Verification queue', icon: ShieldCheck, badge: 'pendingNgos' },
    { to: '/admin/donations', label: 'Donations', icon: Package },
    { to: '/admin/matching', label: 'Matching', icon: Sparkles },
    { to: '/admin/pickups', label: 'Pickups & deliveries', icon: Truck },
    { to: '/admin/categories', label: 'Categories', icon: Tags },
    { to: '/admin/ai-activity', label: 'AI activity', icon: BrainCircuit },
    { to: '/admin/reports', label: 'Reports & audit log', icon: BarChart3 },
    { to: '/admin/notifications', label: 'Broadcasts', icon: Megaphone },
    { to: '/admin/feedback', label: 'Feedback', icon: MessageSquareText },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

const ROLE_LABEL = { donor: 'Donor', ngo: 'NGO partner', admin: 'Administrator' };

function useUnreadCount(user) {
  const [count, setCount] = useState(0);
  const location = useLocation();
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const load = () => {
      api
        .get('/notifications/unread-count')
        .then((res) => alive && setCount(res.data.unreadCount || 0))
        .catch(() => {});
    };
    load();
    const onCustom = () => load();
    window.addEventListener('wearagain:notifications', onCustom);
    const timer = setInterval(load, 45000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('wearagain:notifications', onCustom);
    };
  }, [user, location.pathname]);
  return count;
}

export function emitNotificationsChanged() {
  window.dispatchEvent(new Event('wearagain:notifications'));
}

export default function DashboardShell() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const unread = useUnreadCount(user);

  const role = user?.role || 'donor';
  const ngoStatus = user?.ngo?.status;
  const ngoLocked = role === 'ngo' && ngoStatus && ngoStatus !== 'verified';

  const items = useMemo(() => {
    let list = NAV_BY_ROLE[role] || NAV_BY_ROLE.donor;
    if (ngoLocked) list = list.filter((i) => ['/ngo/overview', '/ngo/notifications', '/ngo/profile', '/ngo/help'].includes(i.to));
    return list;
  }, [role, ngoLocked]);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (mobileOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  if (!user) return null;

  // Pending / rejected / suspended NGOs may only reach their application, profile, notifications and help.
  if (ngoLocked) {
    const allowed = ['/ngo/overview', '/ngo/profile', '/ngo/notifications', '/ngo/help'];
    if (!allowed.includes(location.pathname)) return <Navigate to="/ngo/overview" replace />;
  }

  const current = items.find((i) => location.pathname === i.to || location.pathname.startsWith(`${i.to}/`));
  const pendingBadge = role === 'admin' && location.pathname !== '/admin/verification' ? null : null;

  const doLogout = async () => {
    await logout();
    navigate('/');
  };

  const sidebar = (
    <div className="dash__sidebar-inner">
      <div className="dash__brand">
        <Logo to={roleHome(user)} />
        <button type="button" className="icon-btn dash__close" onClick={() => setMobileOpen(false)} aria-label="Close menu">
          <X size={20} />
        </button>
      </div>

      <div className="dash__role-tag">
        <span>{ROLE_LABEL[role]} workspace</span>
        {user.isDemo || user.ngo?.isDemo ? <DemoPill>Demo</DemoPill> : null}
      </div>

      <nav className="side-nav" aria-label={`${ROLE_LABEL[role]} navigation`}>
        {items.map((item) => {
          const Icon = item.icon;
          const badgeCount = item.badge === 'unread' ? unread : null;
          return (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `side-link ${isActive ? 'side-link--active' : ''}`} end={item.to.endsWith('/overview')}>
              <Icon size={18} strokeWidth={1.9} />
              <span className="grow">{item.label}</span>
              {badgeCount ? <span className="side-link__count">{badgeCount > 99 ? '99+' : badgeCount}</span> : null}
              {item.badge === 'pendingNgos' ? pendingBadge : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="dash__side-foot">
        <div className="dash__me">
          <Avatar name={user.name} src={user.avatar?.url || undefined} size="sm" tone="" />
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="dash__me-name">{user.role === 'ngo' && user.ngo ? user.ngo.orgName : user.name}</div>
            <div className="dash__me-sub">{user.email}</div>
          </div>
        </div>
        <button type="button" className="btn btn--ghost btn--sm btn--block" onClick={doLogout} style={{ justifyContent: 'flex-start', marginTop: 8 }}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="dash">
      <aside className="dash__sidebar">{sidebar}</aside>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div className="dash__drawer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onMouseDown={(e) => e.target === e.currentTarget && setMobileOpen(false)}>
            <motion.aside className="dash__sidebar dash__sidebar--open" initial={{ x: -290 }} animate={{ x: 0 }} exit={{ x: -290 }} transition={{ type: 'spring', stiffness: 380, damping: 36 }}>
              {sidebar}
            </motion.aside>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="dash__main">
        <header className="dash__topbar">
          <button type="button" className="icon-btn dash__burger" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
            <Menu size={21} />
          </button>
          <div className="dash__crumb">
            <span className="subtle hide-mobile">{ROLE_LABEL[role]}</span>
            <span className="subtle hide-mobile">/</span>
            <strong>{current?.label || (ngoLocked ? 'Application status' : 'Dashboard')}</strong>
          </div>
          <div className="grow" />
          <Link to={`/${role}/notifications`} className="icon-btn icon-btn--bordered" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
            <Bell size={18} />
            {unread ? <span className="icon-btn__dot">{unread > 9 ? '9+' : unread}</span> : null}
          </Link>
          <div className="dash__user-wrap">
            <button type="button" className="dash__user" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
              <Avatar name={user.name} src={user.avatar?.url || undefined} size="sm" tone="" />
              <span className="dash__user-name hide-mobile">{user.name.split(' ')[0]}</span>
            </button>
            <AnimatePresence>
              {menuOpen ? (
                <>
                  <div className="dash__menu-scrim" onClick={() => setMenuOpen(false)} />
                  <motion.div className="dash__menu" role="menu" initial={{ opacity: 0, y: -8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6, scale: 0.97 }} transition={{ duration: 0.16 }}>
                    <div className="dash__menu-head">
                      <strong>{user.name}</strong>
                      <span className="tiny subtle">{user.email}</span>
                    </div>
                    <Link to={`/${role}/profile`} className="dash__menu-item" role="menuitem">
                      <UserRound size={16} /> {role === 'ngo' ? 'Organisation profile' : 'My profile'}
                    </Link>
                    {role !== 'admin' ? (
                      <Link to={`/${role}/notifications`} className="dash__menu-item" role="menuitem">
                        <Bell size={16} /> Notifications {unread ? <span className="side-link__count">{unread}</span> : null}
                      </Link>
                    ) : null}
                    <Link to={`/${role}/help`} className="dash__menu-item" role="menuitem">
                      <CircleHelp size={16} /> Help &amp; feedback
                    </Link>
                    <button type="button" className="dash__menu-item dash__menu-item--danger" role="menuitem" onClick={doLogout}>
                      <LogOut size={16} /> Sign out
                    </button>
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>
          </div>
        </header>

        <main className="dash__content" key={location.pathname}>
          <Outlet />
        </main>
      </div>

      <ChatWidget />
    </div>
  );
}
