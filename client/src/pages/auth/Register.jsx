import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, Check, HeartHandshake, ShieldCheck, Sparkles } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import { Alert, Button, Field, Input } from '../../components/ui/index.jsx';
import { AuthAside } from './Login.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { validatePassword } from '../../lib/validation.js';

const BENEFITS = [
  'List a donation in minutes — photograph, confirm, submit.',
  'Transparent rule-based matching with a full score breakdown.',
  'Pickup updates and distribution records as they happen.',
];

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (form.name.trim().length < 2) next.name = 'Please enter your full name';
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) next.email = 'Enter a valid email address';
    if (form.phone.trim() && !/^[0-9+\-\s()]{7,20}$/.test(form.phone.trim())) next.phone = 'Enter a valid phone number';
    const pw = validatePassword(form.password);
    if (pw) next.password = pw;
    if (form.confirm !== form.password) next.confirm = 'Passwords do not match';
    setErrors(next);
    setError('');
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const user = await register({
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
      });
      toast.success(`Welcome, ${user.name.split(' ')[0]}! Your donor account is ready.`);
      navigate('/donor/overview', { replace: true });
    } catch (err) {
      setError(err.message || 'We could not create your account.');
      if (err.code === 'EMAIL_TAKEN') setErrors({ email: 'An account with this email already exists' });
      if (err.fieldErrors) setErrors((prev) => ({ ...prev, ...err.fieldErrors }));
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
          <span className="eyebrow">Get started — it&apos;s free</span>
          <h1 className="display auth__title">
            Create your <em>donor</em> account.
          </h1>
          <p className="auth__sub">Give your clothes a second life in three minutes or less. You only need an email address to begin.</p>

          <form className="auth__form" onSubmit={submit} noValidate>
            {error ? (
              <Alert tone="error" icon={<ShieldCheck size={17} />}>
                {error}
              </Alert>
            ) : null}
            <Field label="Full name" htmlFor="reg-name" error={errors.name}>
              <Input id="reg-name" autoComplete="name" placeholder="e.g. Asha Kulkarni" value={form.name} error={errors.name} onChange={set('name')} autoFocus />
            </Field>
            <div className="form-grid">
              <Field label="Email address" htmlFor="reg-email" error={errors.email}>
                <Input id="reg-email" type="email" autoComplete="email" placeholder="you@example.com" value={form.email} error={errors.email} onChange={set('email')} />
              </Field>
              <Field label="Phone number" htmlFor="reg-phone" error={errors.phone} optional hint="Used by the NGO to coordinate pickup">
                <Input id="reg-phone" type="tel" autoComplete="tel" placeholder="+91 98xxx xxxxx" value={form.phone} error={errors.phone} onChange={set('phone')} />
              </Field>
            </div>
            <div className="form-grid">
              <Field label="Password" htmlFor="reg-password" error={errors.password} hint="At least 8 characters with a letter and a number">
                <Input id="reg-password" type="password" autoComplete="new-password" placeholder="Create a password" value={form.password} error={errors.password} onChange={set('password')} />
              </Field>
              <Field label="Confirm password" htmlFor="reg-confirm" error={errors.confirm}>
                <Input id="reg-confirm" type="password" autoComplete="new-password" placeholder="Repeat your password" value={form.confirm} error={errors.confirm} onChange={set('confirm')} />
              </Field>
            </div>
            <Button type="submit" variant="primary" size="lg" block loading={loading} loadingText="Creating your account…" iconRight={<ArrowRight size={17} />}>
              Create donor account
            </Button>
            <p className="tiny subtle" style={{ textAlign: 'center', lineHeight: 1.55 }}>
              By creating an account you agree to our donation guidelines and privacy policy. We never sell your data.
            </p>
          </form>

          <div className="auth__alt">or</div>

          <Link to="/register/ngo" className="role-card role-card--ngo" style={{ display: 'block' }}>
            <div className="row" style={{ gap: 14, alignItems: 'flex-start' }}>
              <span className="role-card__icon" style={{ flex: 'none', marginBottom: 0 }}>
                <Building2 size={20} />
              </span>
              <div>
                <strong>I represent an NGO</strong>
                <span style={{ display: 'block', marginTop: 4 }}>
                  Apply to become a verified partner. Our team reviews your documents before you can receive donations.
                </span>
                <span className="role-card__go">
                  Apply as an NGO <ArrowRight size={14} />
                </span>
              </div>
            </div>
          </Link>

          <p className="auth__foot">
            Already have an account?{' '}
            <Link to="/login" className="link">
              Sign in
            </Link>
          </p>
        </div>
      </div>

      <AuthAside title="A wardrobe clear-out is the beginning of someone else's fresh start." points={BENEFITS} />
    </div>
  );
}
