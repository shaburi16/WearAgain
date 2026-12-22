import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Heart, Instagram, Linkedin, Mail, Menu, Phone, X } from 'lucide-react';
import Logo, { LogoMark } from '../Logo.jsx';
import ChatWidget from '../ChatWidget.jsx';
import { useAuth, roleHome } from '../../context/AuthContext.jsx';
import { useLenis } from '../../lib/useLenis.js';
import { api } from '../../lib/api.js';
import { Button } from '../ui/index.jsx';

const NAV_LINKS = [
  { label: 'Home', to: '/', end: true },
  { label: 'How It Works', hash: '#how-it-works' },
  { label: 'About Us', hash: '#about' },
  { label: 'Our Impact', hash: '#impact' },
  { label: 'NGOs', to: '/ngos' },
];

export default function PublicLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const lenisRef = useLenis();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  // Scroll to hash targets on the home page (works with or without Lenis).
  useEffect(() => {
    if (!location.hash) return undefined;
    const id = location.hash;
    const timer = setTimeout(() => {
      const el = document.querySelector(id);
      if (!el) return;
      if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: -84 });
      else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, location.pathname === '/' ? 90 : 260);
    return () => clearTimeout(timer);
  }, [location.pathname, location.hash, lenisRef]);

  const goToHash = (e, hash) => {
    e.preventDefault();
    setMenuOpen(false);
    if (location.pathname === '/' && !location.hash) {
      const el = document.querySelector(hash);
      if (el) {
        if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: -84 });
        else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        window.history.replaceState(null, '', `/${hash}`);
        return;
      }
    }
    if (location.pathname === '/' && location.hash === hash) {
      const el = document.querySelector(hash);
      if (el) {
        if (lenisRef.current) lenisRef.current.scrollTo(el, { offset: -84 });
        else el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    navigate(`/${hash}`);
  };

  return (
    <div className="landing">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className={`nav ${scrolled || location.pathname !== '/' ? 'nav--solid' : ''}`}>
        <div className="container nav__inner">
          <Logo />

          <nav className="nav__links" aria-label="Primary">
            {NAV_LINKS.map((item) =>
              item.to ? (
                <NavLink key={item.label} to={item.to} end={item.end} className={({ isActive }) => `nav__link ${isActive ? 'nav__link--active' : ''}`}>
                  {item.label}
                </NavLink>
              ) : (
                <a key={item.label} href={`/${item.hash}`} className="nav__link" onClick={(e) => goToHash(e, item.hash)}>
                  {item.label}
                </a>
              ),
            )}
          </nav>

          <div className="nav__actions">
            {user ? (
              <Button to={roleHome(user)} variant="dark" size="sm" iconRight={<ArrowRight size={15} />}>
                My dashboard
              </Button>
            ) : (
              <>
                <Link to="/login" className="nav__login">
                  Login
                </Link>
                <Button to="/register" variant="primary" size="sm" iconRight={<ArrowRight size={15} />}>
                  Get Started
                </Button>
              </>
            )}
            <button type="button" className="icon-btn nav__burger" onClick={() => setMenuOpen((o) => !o)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div className="mobile-nav" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
            <div className="mobile-nav__sheet">
              {NAV_LINKS.map((item, i) =>
                item.to ? (
                  <motion.div key={item.label} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
                    <Link to={item.to} className="mobile-nav__link" onClick={() => setMenuOpen(false)}>
                      {item.label}
                      <ArrowUpRight size={18} />
                    </Link>
                  </motion.div>
                ) : (
                  <motion.div key={item.label} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i }}>
                    <a href={`/${item.hash}`} className="mobile-nav__link" onClick={(e) => goToHash(e, item.hash)}>
                      {item.label}
                      <ArrowUpRight size={18} />
                    </a>
                  </motion.div>
                ),
              )}
              <div className="mobile-nav__cta">
                {user ? (
                  <Button to={roleHome(user)} variant="dark" block onClick={() => setMenuOpen(false)}>
                    Go to my dashboard
                  </Button>
                ) : (
                  <>
                    <Button to="/login" variant="outline" block onClick={() => setMenuOpen(false)}>
                      Login
                    </Button>
                    <Button to="/register" variant="primary" block onClick={() => setMenuOpen(false)}>
                      Get Started — it&apos;s free
                    </Button>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <main id="main">
        <Outlet />
      </main>

      <Footer />
      <ChatWidget />
    </div>
  );
}

function Footer() {
  const { user } = useAuth();
  const [settings, setSettings] = useState(null);
  const year = new Date().getFullYear();

  useEffect(() => {
    let alive = true;
    api
      .get('/public/settings')
      .then((res) => alive && setSettings(res.data.settings))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const socials = settings?.socials || {};

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo light />
            <p className="footer__pitch">
              Give your clothes a second life. WearAgain connects thoughtful donors with verified NGOs — then shows you exactly where every piece goes.
            </p>
            <div className="footer__contacts">
              {settings?.supportEmail ? (
                <a href={`mailto:${settings.supportEmail}`} className="footer__contact">
                  <Mail size={15} /> {settings.supportEmail}
                </a>
              ) : null}
              {settings?.supportPhone ? (
                <a href={`tel:${String(settings.supportPhone).replace(/\s+/g, '')}`} className="footer__contact">
                  <Phone size={15} /> {settings.supportPhone}
                </a>
              ) : null}
            </div>
            {socials.instagram || socials.linkedin || socials.x ? (
              <div className="row" style={{ gap: 8 }}>
                {socials.instagram ? (
                  <a className="footer__social" href={socials.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
                    <Instagram size={17} />
                  </a>
                ) : null}
                {socials.linkedin ? (
                  <a className="footer__social" href={socials.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                    <Linkedin size={17} />
                  </a>
                ) : null}
                {socials.x ? (
                  <a className="footer__social" href={socials.x} target="_blank" rel="noreferrer" aria-label="X">
                    <span style={{ fontWeight: 800, fontSize: 14 }}>X</span>
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="footer__cols">
            <div className="footer__col">
              <h4>Donors</h4>
              <Link to={user ? '/donor/donate' : '/register'}>Donate clothes</Link>
              <Link to={user ? '/donor/donations' : '/login'}>Track a donation</Link>
              <Link to="/#how-it-works">How it works</Link>
              <Link to="/#impact">Our impact</Link>
            </div>
            <div className="footer__col">
              <h4>NGOs</h4>
              <Link to="/register/ngo">Apply for verification</Link>
              <Link to="/ngos">Browse partners</Link>
              <Link to="/#ngos">Why partner with us</Link>
              <Link to={user ? '/ngo/overview' : '/login'}>NGO sign in</Link>
            </div>
            <div className="footer__col">
              <h4>Get started</h4>
              <Link to="/register">Create a donor account</Link>
              <Link to="/login">Sign in</Link>
              <Link to="/#about">About WearAgain</Link>
              <Link to={user ? `/${user.role}/help` : '/#about'}>Help &amp; FAQs</Link>
            </div>
          </div>
        </div>

        <div className="footer__giant" aria-hidden="true">
          <span>Second</span>
          <span className="footer__giant-italic">life</span>
          <span>edit.</span>
        </div>

        <div className="footer__bottom">
          <span>
            © {year} {settings?.platformName || 'WearAgain'}. Made with <Heart size={13} style={{ display: 'inline', verticalAlign: '-2px', color: 'var(--terracotta)' }} /> for circular wardrobes.
          </span>
          <span className="footer__note">
            <LogoMark size={20} tone="light" /> Matching is transparent &amp; rule-based — never a black box.
          </span>
        </div>
      </div>
    </footer>
  );
}
