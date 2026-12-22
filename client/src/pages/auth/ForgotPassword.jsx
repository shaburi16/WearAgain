import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, KeyRound, Mail } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import { Alert, Button, CopyButton, Field, Input } from '../../components/ui/index.jsx';
import { AuthAside } from './Login.jsx';
import { api } from '../../lib/api.js';
import { validateEmail } from '../../lib/validation.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const emailError = validateEmail(email);
    if (emailError) {
      setError(emailError);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setSent(res.data || {});
    } catch (err) {
      setError(err.message || 'We could not process that request.');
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
          {sent ? (
            <>
              <span className="eyebrow">Check your inbox</span>
              <h1 className="display auth__title">
                Reset link <em>on its way.</em>
              </h1>
              <p className="auth__sub">{sent.message || 'If an account exists for that email, we have sent a link to reset your password.'}</p>

              {sent.devResetUrl ? (
                <Alert icon={<KeyRound size={17} />} title="Email delivery is not configured" className="mt-4">
                  <p style={{ fontSize: '0.84rem', lineHeight: 1.6, marginBottom: 10 }}>
                    This is a development environment with no SMTP server, so the reset email could not be delivered. Use the one-time link below — it expires in 30 minutes.
                  </p>
                  <div className="row row--wrap" style={{ gap: 8 }}>
                    <Link to={new URL(sent.devResetUrl, window.location.origin).pathname + new URL(sent.devResetUrl, window.location.origin).search} className="btn btn--primary btn--sm">
                      Open reset page <ArrowRight size={14} />
                    </Link>
                    <CopyButton text={sent.devResetUrl} label="Copy link" variant="outline" size="sm" />
                  </div>
                </Alert>
              ) : null}

              <div className="auth__form">
                <Button variant="outline" block onClick={() => setSent(null)}>
                  Use a different email
                </Button>
                <Button to="/login" variant="ghost" block>
                  Back to sign in
                </Button>
              </div>
            </>
          ) : (
            <>
              <span className="eyebrow">Forgot password</span>
              <h1 className="display auth__title">
                Let&apos;s get you <em>back in.</em>
              </h1>
              <p className="auth__sub">Enter the email address linked to your account and we will send you a secure link to choose a new password.</p>

              <form className="auth__form" onSubmit={submit} noValidate>
                {error ? (
                  <Alert tone="error" icon={<Mail size={17} />}>
                    {error}
                  </Alert>
                ) : null}
                <Field label="Email address" htmlFor="fp-email" error={error && !error.includes(' ') ? error : undefined}>
                  <Input id="fp-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} error={error} onChange={(e) => setEmail(e.target.value)} autoFocus />
                </Field>
                <Button type="submit" variant="primary" size="lg" block loading={loading} loadingText="Sending link…" iconRight={<ArrowRight size={17} />}>
                  Send reset link
                </Button>
              </form>

              <p className="auth__foot">
                Remembered it?{' '}
                <Link to="/login" className="link">
                  Sign in instead
                </Link>
              </p>
              <p className="tiny subtle" style={{ textAlign: 'center', marginTop: 10, lineHeight: 1.55 }}>
                <CheckCircle2 size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> For your security we show the same confirmation whether or not an account exists.
              </p>
            </>
          )}
        </div>
      </div>

      <AuthAside
        title="Lost the key? The door is still right here."
        points={['Reset links expire after 30 minutes.', 'Resetting a password does not affect your donations or matches.', 'NGO and admin accounts use the same reset flow.']}
      />
    </div>
  );
}
