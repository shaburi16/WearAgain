import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, Eye, EyeOff, HeartHandshake, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import { Alert, Button, Field, Input, PasswordInput } from '../../components/ui/index.jsx';
import { useAuth, roleHome } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';

const DEMO_ACCOUNTS = [
  { role: 'Donor', email: 'asha@example.com', password: 'Donor@1234', hint: 'Asha Kulkarni · Pune' },
  { role: 'NGO', email: 'priya@sevasansar.org', password: 'Ngo@12345', hint: 'Seva Sansar Foundation' },
  { role: 'Admin', email: 'admin@wearagain.app', password: 'Admin@1234', hint: 'Platform administrator' },
];

export function AuthAside({ title, points }) {
  return (
    <aside className="auth__aside">
      <div className="auth__aside-art" aria-hidden="true">
        <svg viewBox="0 0 360 420" style={{ width: '100%', maxWidth: 360 }}>
          <circle cx="270" cy="96" r="74" fill="#E9A93B" opacity="0.9" />
          <circle cx="270" cy="96" r="46" fill="#14201B" />
          <path d="M60 200 H 250" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 9" opacity="0.45" />
          <g transform="translate(150 88)">
            <path d="M0 0 V 26" stroke="#F5EFE4" strokeWidth="3" strokeLinecap="round" />
            <path d="M-16 26 C -8 34 8 34 16 26" stroke="#F5EFE4" strokeWidth="3.4" fill="none" strokeLinecap="round" />
            <path d="M-6 32 L -44 46 L -66 136 L -48 140 L -38 92 L -42 276 C -22 282 22 282 42 276 L 38 92 L 48 140 L 66 136 L 44 46 L 6 32 Z" fill="#E8613C" />
            <path d="M-5 32 L 0 62 L -22 50 L -44 46 L -13 31 Z" fill="#C94E2C" />
            <path d="M5 32 L 0 62 L 22 50 L 44 46 L 13 31 Z" fill="#C94E2C" />
            <line x1="0" y1="62" x2="0" y2="272" stroke="#14201B" strokeWidth="2" opacity="0.4" />
            {[96, 126, 156, 186, 216, 246].map((y) => (
              <circle key={y} cx="10" cy={y} r="3.6" fill="#F5EFE4" />
            ))}
            <path d="M-34 62 C -30 68 -22 70 -15 68" stroke="#F5EFE4" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeDasharray="1 5" opacity="0.8" />
            <path d="M34 62 C 30 68 22 70 15 68" stroke="#F5EFE4" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeDasharray="1 5" opacity="0.8" />
            <path d="M-36 262 C -14 268 14 268 36 262" fill="none" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" opacity="0.8" />
          </g>
          <rect x="54" y="330" width="174" height="34" rx="12" fill="#F5EFE4" />
          <rect x="72" y="300" width="150" height="34" rx="12" fill="#7E9480" />
          <rect x="88" y="272" width="118" height="32" rx="12" fill="#E9A93B" />
          <path d="M64 340 H 218 M 82 311 H 212 M 98 283 H 196" stroke="#14201B" strokeWidth="2" strokeDasharray="2 7" opacity="0.32" />
          <path d="M30 400 H 330" stroke="#F5EFE4" strokeWidth="2" strokeDasharray="1 10" strokeLinecap="round" opacity="0.4" />
        </svg>
      </div>
      <div className="auth__quote">
        <p>{title || 'Every piece you pass on is a small promise that it will be worn again.'}</p>
        <span>The second life edit</span>
      </div>
      {points?.length ? (
        <div className="auth__points">
          {points.map((p) => (
            <div key={p} className="auth__point">
              <Sparkles size={15} /> <span>{p}</span>
            </div>
          ))}
        </div>
      ) : null}
    </aside>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const from = location.state?.from;

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    if (!email.trim() || !password) {
      setFieldErrors({ email: !email.trim() ? 'Enter your email address' : undefined, password: !password ? 'Enter your password' : undefined });
      return;
    }
    setLoading(true);
    try {
      const user = await login(email.trim(), password);
      toast.success(`Signed in as ${user.name.split(' ')[0]}.`);
      const dest = from && (from.startsWith(roleHome(user)) || (user.role === 'ngo' && from.startsWith('/ngo'))) ? from : roleHome(user);
      navigate(dest, { replace: true });
    } catch (err) {
      setError(err.message || 'We could not sign you in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__main">
        <div className="auth__top">
          <Logo />
          <Link to="/" className="auth__back">
            <ArrowLeft size={15} /> Back to home
          </Link>
        </div>

        <div className="auth__form-wrap">
          <span className="eyebrow">Welcome back</span>
          <h1 className="display auth__title">
            Sign in to your <em>WearAgain</em> account.
          </h1>
          <p className="auth__sub">Donors, NGO partners and administrators all sign in here. We will take you to the right workspace.</p>

          <form className="auth__form" onSubmit={submit} noValidate>
            {error ? (
              <Alert tone="error" icon={<Lock size={17} />}>
                {error}
              </Alert>
            ) : null}
            <Field label="Email address" htmlFor="login-email" error={fieldErrors.email}>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                error={fieldErrors.email}
                onChange={(e) => setEmail(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Password" htmlFor="login-password" error={fieldErrors.password}>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                placeholder="Your password"
                value={password}
                error={fieldErrors.password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: -4 }}>
              <span />
              <Link to="/forgot-password" className="link" style={{ fontSize: '0.84rem' }}>
                Forgot password?
              </Link>
            </div>
            <Button type="submit" variant="primary" size="lg" block loading={loading} loadingText="Signing in…" iconRight={<ArrowRight size={17} />}>
              Sign in
            </Button>
          </form>

          <div className="demo-creds">
            <div className="demo-creds__head">
              <span>Try a demo account</span>
              <span className="demo-pill">Sample data</span>
            </div>
            <div className="demo-creds__list">
              {DEMO_ACCOUNTS.map((a) => (
                <button
                  key={a.role}
                  type="button"
                  className="chip chip--button"
                  title={`${a.hint} — ${a.email}`}
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(a.password);
                    setError('');
                  }}
                >
                  {a.role}
                </button>
              ))}
            </div>
            <p className="demo-creds__note">
              These accounts exist only when the server was seeded with demo data. Click a role to fill its credentials, then press Sign in. Admin accounts are never created through this site.
            </p>
          </div>

          <p className="auth__foot">
            New to WearAgain?{' '}
            <Link to="/register" className="link">
              Create a donor account
            </Link>{' '}
            or{' '}
            <Link to="/register/ngo" className="link">
              apply as an NGO
            </Link>
            .
          </p>
        </div>
      </div>

      <AuthAside
        title="Every piece you pass on is a small promise that it will be worn again."
        points={[
          'Track each donation from pickup to distribution.',
          'See the exact rule-based score behind every NGO match.',
          'NGOs are verified by a human before they receive anything.',
        ]}
      />
    </div>
  );
}
