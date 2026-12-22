import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import { Alert, Button, Field, Input } from '../../components/ui/index.jsx';
import { AuthAside } from './Login.jsx';
import { api } from '../../lib/api.js';
import { validatePassword, passwordStrength } from '../../lib/validation.js';
import { useToast } from '../../context/ToastContext.jsx';

const STRENGTH_LABELS = ['Too weak', 'Weak', 'Okay', 'Good', 'Strong'];

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const strength = passwordStrength(form.password);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    const pw = validatePassword(form.password);
    if (pw) next.password = pw;
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match';
    setErrors(next);
    setError('');
    if (Object.keys(next).length) return;
    if (!token) {
      setError('This reset link is missing its token. Request a new link to continue.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password: form.password });
      setDone(true);
      toast.success('Your password has been updated.');
    } catch (err) {
      setError(err.message || 'This reset link may have expired. Please request a new one.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__main">
        <div className="auth__top">
          <Logo />
          <Link to="/login" className="auth__back">
            <ArrowLeft size={15} /> Back to sign in
          </Link>
        </div>

        <div className="auth__form-wrap">
          {done ? (
            <>
              <span className="eyebrow">All set</span>
              <h1 className="display auth__title">
                Password <em>updated.</em>
              </h1>
              <p className="auth__sub">Your new password is active. You can sign in now — for security, any other reset links have been invalidated.</p>
              <div className="auth__form">
                <Button variant="primary" size="lg" block onClick={() => navigate('/login', { replace: true })} iconRight={<ArrowRight size={17} />}>
                  Go to sign in
                </Button>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">Choose a new password</span>
              <h1 className="display auth__title">
                A fresh <em>thread.</em>
              </h1>
              <p className="auth__sub">Pick something at least 8 characters long with a letter and a number. You will use it the next time you sign in.</p>

              {!token ? (
                <Alert tone="warn" icon={<KeyRound size={17} />} title="No reset token found" className="mt-4">
                  Open the reset link from your email (or from the previous step) to continue.{' '}
                  <Link to="/forgot-password" className="link">
                    Request a new link
                  </Link>
                  .
                </Alert>
              ) : null}

              <form className="auth__form" onSubmit={submit} noValidate>
                {error ? (
                  <Alert tone="error" icon={<KeyRound size={17} />}>
                    {error}
                    {error.toLowerCase().includes('expired') || error.toLowerCase().includes('invalid') ? (
                      <>
                        {' '}
                        <Link to="/forgot-password" className="link">
                          Request a new link
                        </Link>
                        .
                      </>
                    ) : null}
                  </Alert>
                ) : null}
                <Field label="New password" htmlFor="rp-password" error={errors.password}>
                  <Input
                    id="rp-password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="At least 8 characters"
                    value={form.password}
                    error={errors.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    autoFocus
                  />
                </Field>
                {form.password ? (
                  <div>
                    <div className="row" style={{ gap: 5 }} aria-hidden="true">
                      {[0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          style={{
                            height: 5,
                            flex: 1,
                            borderRadius: 999,
                            background: i < strength ? (strength <= 1 ? 'var(--rose)' : strength === 2 ? 'var(--marigold)' : 'var(--sage-deep)') : 'rgba(20,32,27,0.1)',
                            transition: 'background 0.2s',
                          }}
                        />
                      ))}
                    </div>
                    <span className="tiny subtle" style={{ display: 'block', marginTop: 5 }}>
                      Password strength: {STRENGTH_LABELS[strength]}
                    </span>
                  </div>
                ) : null}
                <Field label="Confirm new password" htmlFor="rp-confirm" error={errors.confirm}>
                  <Input
                    id="rp-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat your new password"
                    value={form.confirm}
                    error={errors.confirm}
                    onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))}
                  />
                </Field>
                <Button type="submit" variant="primary" size="lg" block loading={loading} loadingText="Updating password…" iconRight={<ArrowRight size={17} />} disabled={!token}>
                  Update password
                </Button>
              </form>

              <p className="auth__foot">
                <Link to="/forgot-password" className="link">
                  Need a new reset link?
                </Link>
              </p>
              <p className="tiny subtle" style={{ textAlign: 'center', marginTop: 10, lineHeight: 1.55 }}>
                <CheckCircle2 size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> Reset links can only be used once.
              </p>
            </>
          )}
        </div>
      </div>

      <AuthAside
        title="A good password is like a good seam — strong, simple and yours alone."
        points={['Your password is hashed with bcrypt; nobody at WearAgain can read it.', 'Reset links work once and expire quickly.', 'You will be signed out of any other sessions.']}
      />
    </div>
  );
}
