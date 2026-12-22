import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Building2, FileCheck2, FileText, Info, Plus, ShieldCheck, Trash2, Upload, Users } from 'lucide-react';
import Logo from '../../components/Logo.jsx';
import { Alert, Button, Field, Input, ProgressSteps, Select, Textarea } from '../../components/ui/index.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { CITIES, CONDITIONS, DOC_TYPE_OPTIONS, FOCUS_AREA_OPTIONS, REG_TYPES, SIZE_OPTIONS, URGENCY_LEVELS } from '../../lib/constants.js';
import { validateEmail, validatePassword, validatePhone } from '../../lib/validation.js';
import { fileSize } from '../../lib/ui.js';

const STEPS = ['Organisation', 'Contact & login', 'Needs & documents'];

const EMPTY_REQ = { category: '', itemType: '', sizesText: '', quantityNeeded: '25', urgency: 'medium', description: '' };

export default function RegisterNgo() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: catData } = useApi(() => api.get('/public/categories'), []);
  const categories = (catData?.data?.categories || []).filter((c) => c.active !== false && c.isActive !== false).map((c) => (typeof c === 'string' ? c : c.name));

  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [tried, setTried] = useState(false);
  const [form, setForm] = useState({
    orgName: '',
    regNumber: '',
    regType: 'Trust',
    foundedYear: '',
    website: '',
    description: '',
    addressLine1: '',
    addressLine2: '',
    city: '',
    state: '',
    pincode: '',
    contactPerson: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
    focusAreas: ['Clothing access'],
    serviceAreas: [],
    requirements: [{ ...EMPTY_REQ }],
    docs: [],
  });

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const toggleList = (key, value) =>
    setForm((f) => ({
      ...f,
      [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value],
    }));

  const setReq = (index, key, value) =>
    setForm((f) => ({ ...f, requirements: f.requirements.map((r, i) => (i === index ? { ...r, [key]: value } : r)) }));

  const addReq = () => setForm((f) => ({ ...f, requirements: [...f.requirements, { ...EMPTY_REQ }] }));
  const removeReq = (index) => setForm((f) => ({ ...f, requirements: f.requirements.filter((_, i) => i !== index) }));

  const onPickFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setForm((f) => ({
      ...f,
      docs: [...f.docs, ...files.map((file) => ({ file, type: 'registration_certificate', key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}` }))],
    }));
    e.target.value = '';
  };
  const setDocType = (key, type) => setForm((f) => ({ ...f, docs: f.docs.map((d) => (d.key === key ? { ...d, type } : d)) }));
  const removeDoc = (key) => setForm((f) => ({ ...f, docs: f.docs.filter((d) => d.key !== key) }));

  const stepErrors = useMemo(() => {
    const errs = {};
    if (step === 0) {
      if (form.orgName.trim().length < 3) errs.orgName = 'Enter your registered organisation name';
      if (form.regNumber.trim().length < 3) errs.regNumber = 'Registration / trust number is required';
      if (!form.regType) errs.regType = 'Choose a registration type';
      if (form.description.trim().length < 40) errs.description = `Tell us a little more (at least 40 characters — ${form.description.trim().length} so far)`;
      if (form.addressLine1.trim().length < 4) errs.addressLine1 = 'Enter the registered office address';
      if (form.city.trim().length < 2) errs.city = 'Enter the city';
      if (form.pincode && !/^[0-9]{4,8}$/.test(form.pincode.trim())) errs.pincode = 'Enter a valid PIN code';
    }
    if (step === 1) {
      if (form.contactPerson.trim().length < 2) errs.contactPerson = 'Enter the contact person’s name';
      if (validateEmail(form.email)) errs.email = validateEmail(form.email);
      if (validatePhone(form.phone, { required: true })) errs.phone = validatePhone(form.phone, { required: true });
      const pw = validatePassword(form.password);
      if (pw) errs.password = pw;
      if (form.confirm !== form.password) errs.confirm = 'Passwords do not match';
      if (form.focusAreas.length === 0) errs.focusAreas = 'Select at least one focus area';
      if (form.serviceAreas.length === 0) errs.serviceAreas = 'Select at least one city you serve';
    }
    if (step === 2) {
      if (form.requirements.length === 0) errs.requirements = 'Add at least one clothing requirement';
      form.requirements.forEach((r, i) => {
        if (!r.category) errs[`req.${i}.category`] = 'Choose a category';
        if (!Number(r.quantityNeeded) || Number(r.quantityNeeded) < 1) errs[`req.${i}.quantityNeeded`] = 'Enter quantity';
      });
      if (form.docs.length === 0) errs.docs = 'Upload at least one verification document';
    }
    return errs;
  }, [step, form]);

  const next = () => {
    setTried(true);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length) return;
    setTried(false);
    setError('');
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = () => {
    setTried(false);
    setErrors({});
    setError('');
    setStep((s) => Math.max(0, s - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = stepErrors;
    setTried(true);
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const fd = new FormData();
    const fields = {
      orgName: form.orgName.trim(),
      regNumber: form.regNumber.trim(),
      regType: form.regType,
      contactPerson: form.contactPerson.trim(),
      email: form.email.trim(),
      password: form.password,
      phone: form.phone.trim(),
      website: form.website.trim(),
      foundedYear: form.foundedYear ? String(form.foundedYear) : '',
      description: form.description.trim(),
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
    };
    Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
    fd.append('focusAreas', JSON.stringify(form.focusAreas));
    fd.append('serviceAreas', JSON.stringify(form.serviceAreas));
    fd.append(
      'requirements',
      JSON.stringify(
        form.requirements.map((r) => ({
          category: r.category,
          itemType: r.itemType.trim(),
          sizes: r.sizesText.split(',').map((s) => s.trim()).filter(Boolean),
          quantityNeeded: Number(r.quantityNeeded) || 0,
          urgency: r.urgency,
          description: r.description.trim(),
        })),
      ),
    );
    fd.append('docTypes', JSON.stringify(form.docs.map((d) => d.type)));
    form.docs.forEach((d) => fd.append('documents', d.file, d.file.name));

    setLoading(true);
    setError('');
    try {
      const res = await api.post('/auth/register-ngo', fd);
      setUser(res.data.user);
      toast.success('Application submitted. Our team will review your documents shortly.');
      navigate('/ngo/overview', { replace: true });
    } catch (err) {
      setError(err.message || 'We could not submit your application.');
      if (err.fieldErrors) {
        setErrors(err.fieldErrors);
        const reqError = Object.keys(err.fieldErrors).find((k) => k.startsWith('requirements'));
        if (reqError) setStep(2);
      }
    } finally {
      setLoading(false);
    }
  };

  const showErr = (key) => (tried ? errors[key] : errors[key]);
  const cityOptions = useMemo(() => {
    const list = [...CITIES];
    if (form.city && !list.some((c) => c.city.toLowerCase() === form.city.toLowerCase())) list.push({ city: form.city, state: form.state || '' });
    return list;
  }, [form.city, form.state]);

  return (
    <div className="auth auth--wide">
      <div className="auth__main">
        <div className="auth__top">
          <Logo />
          <Link to="/register" className="auth__back">
            <ArrowLeft size={15} /> Back to donor sign-up
          </Link>
        </div>

        <div className="auth__form-wrap auth__form-wrap--wide">
          <span className="eyebrow">NGO partnership application</span>
          <h1 className="display auth__title" style={{ maxWidth: '22ch' }}>
            Bring your organisation <em>onto WearAgain.</em>
          </h1>
          <p className="auth__sub">
            Tell us about your work and what clothing you currently need. Every NGO is reviewed by a human administrator — you will be able to receive donations once your documents are verified.
          </p>

          <div style={{ marginTop: 26 }}>
            <ProgressSteps steps={STEPS} current={step} />
          </div>

          <form className="auth__form" onSubmit={submit} noValidate style={{ marginTop: 22 }}>
            {error ? (
              <Alert tone="error" icon={<Info size={17} />}>
                {error}
              </Alert>
            ) : null}

            {step === 0 ? (
              <>
                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <span className="ngo-form-section__num">1</span> Organisation details
                  </div>
                  <div className="form-grid">
                    <Field label="Registered organisation name" htmlFor="ngo-name" error={showErr('orgName')} style={{ gridColumn: '1 / -1' }}>
                      <Input id="ngo-name" placeholder="e.g. Seva Sansar Foundation" value={form.orgName} error={showErr('orgName')} onChange={set('orgName')} autoFocus />
                    </Field>
                    <Field label="Registration / trust number" htmlFor="ngo-reg" error={showErr('regNumber')}>
                      <Input id="ngo-reg" placeholder="e.g. MH/2018/0042" value={form.regNumber} error={showErr('regNumber')} onChange={set('regNumber')} />
                    </Field>
                    <Field label="Registration type" htmlFor="ngo-regtype" error={showErr('regType')}>
                      <Select id="ngo-regtype" value={form.regType} error={showErr('regType')} onChange={set('regType')}>
                        {REG_TYPES.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Year founded" htmlFor="ngo-founded" optional error={showErr('foundedYear')}>
                      <Input id="ngo-founded" type="number" min="1900" max={new Date().getFullYear()} placeholder="e.g. 2016" value={form.foundedYear} error={showErr('foundedYear')} onChange={set('foundedYear')} />
                    </Field>
                    <Field label="Website" htmlFor="ngo-web" optional hint="We will add https:// if missing">
                      <Input id="ngo-web" placeholder="yourngo.org" value={form.website} onChange={set('website')} />
                    </Field>
                    <Field label="What does your organisation do?" htmlFor="ngo-desc" error={showErr('description')} hint={`${form.description.trim().length} characters — minimum 40`} style={{ gridColumn: '1 / -1' }}>
                      <Textarea
                        id="ngo-desc"
                        rows={4}
                        maxLength={3000}
                        placeholder="Describe your mission, the communities you serve and how donated clothing reaches them."
                        value={form.description}
                        error={showErr('description')}
                        onChange={set('description')}
                      />
                    </Field>
                  </div>
                </div>

                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <Building2 size={20} /> Registered office address
                  </div>
                  <div className="form-grid">
                    <Field label="Address line 1" htmlFor="ngo-addr1" error={showErr('addressLine1')} style={{ gridColumn: '1 / -1' }}>
                      <Input id="ngo-addr1" placeholder="Building, street, area" value={form.addressLine1} error={showErr('addressLine1')} onChange={set('addressLine1')} />
                    </Field>
                    <Field label="Address line 2" htmlFor="ngo-addr2" optional style={{ gridColumn: '1 / -1' }}>
                      <Input id="ngo-addr2" placeholder="Landmark, locality" value={form.addressLine2} onChange={set('addressLine2')} />
                    </Field>
                    <Field label="City" htmlFor="ngo-city" error={showErr('city')}>
                      <Select
                        id="ngo-city"
                        value={form.city}
                        error={showErr('city')}
                        onChange={(e) => {
                          const v = e.target.value;
                          const match = CITIES.find((c) => c.city === v);
                          setForm((f) => ({ ...f, city: v, state: match?.state || f.state }));
                        }}
                      >
                        <option value="">Select city</option>
                        {cityOptions.map((c) => (
                          <option key={c.city} value={c.city}>
                            {c.city}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="State" htmlFor="ngo-state" optional>
                      <Input id="ngo-state" placeholder="e.g. Maharashtra" value={form.state} onChange={set('state')} />
                    </Field>
                    <Field label="PIN code" htmlFor="ngo-pin" optional error={showErr('pincode')}>
                      <Input id="ngo-pin" inputMode="numeric" placeholder="e.g. 411001" value={form.pincode} error={showErr('pincode')} onChange={set('pincode')} />
                    </Field>
                  </div>
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <span className="ngo-form-section__num">2</span> Primary contact &amp; sign-in
                  </div>
                  <div className="form-grid">
                    <Field label="Contact person" htmlFor="ngo-contact" error={showErr('contactPerson')}>
                      <Input id="ngo-contact" autoComplete="name" placeholder="Full name of the main contact" value={form.contactPerson} error={showErr('contactPerson')} onChange={set('contactPerson')} autoFocus />
                    </Field>
                    <Field label="Phone number" htmlFor="ngo-phone" error={showErr('phone')}>
                      <Input id="ngo-phone" type="tel" autoComplete="tel" placeholder="+91 98xxx xxxxx" value={form.phone} error={showErr('phone')} onChange={set('phone')} />
                    </Field>
                    <Field label="Work email" htmlFor="ngo-email" error={showErr('email')} hint="This will be your sign-in email">
                      <Input id="ngo-email" type="email" autoComplete="email" placeholder="contact@yourngo.org" value={form.email} error={showErr('email')} onChange={set('email')} />
                    </Field>
                    <Field label="Password" htmlFor="ngo-password" error={showErr('password')} hint="Min. 8 characters with a letter and a number">
                      <Input id="ngo-password" type="password" autoComplete="new-password" value={form.password} error={showErr('password')} onChange={set('password')} />
                    </Field>
                    <Field label="Confirm password" htmlFor="ngo-confirm" error={showErr('confirm')}>
                      <Input id="ngo-confirm" type="password" autoComplete="new-password" value={form.confirm} error={showErr('confirm')} onChange={set('confirm')} />
                    </Field>
                  </div>
                </div>

                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <Users size={20} /> Focus areas
                  </div>
                  <p className="ngo-form-section__sub">Pick the areas that best describe your work (shown on your public profile).</p>
                  <div className="check-grid" role="group" aria-label="Focus areas">
                    {FOCUS_AREA_OPTIONS.map((area) => (
                      <button key={area} type="button" className={`check-chip ${form.focusAreas.includes(area) ? 'check-chip--on' : ''}`} aria-pressed={form.focusAreas.includes(area)} onClick={() => toggleList('focusAreas', area)}>
                        {form.focusAreas.includes(area) ? '✓ ' : ''}
                        {area}
                      </button>
                    ))}
                  </div>
                  {showErr('focusAreas') ? <span className="field__error" role="alert">{errors.focusAreas}</span> : null}
                </div>

                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">Cities you serve</div>
                  <p className="ngo-form-section__sub">Donations are matched by location, so only list cities where you can collect or receive clothing.</p>
                  <div className="check-grid" role="group" aria-label="Service areas">
                    {CITIES.map((c) => {
                      const on = form.serviceAreas.includes(c.city);
                      return (
                        <button key={c.city} type="button" className={`check-chip ${on ? 'check-chip--on' : ''}`} aria-pressed={on} onClick={() => toggleList('serviceAreas', c.city)}>
                          {on ? '✓ ' : ''}
                          {c.city}
                        </button>
                      );
                    })}
                  </div>
                  {showErr('serviceAreas') ? <span className="field__error" role="alert">{errors.serviceAreas}</span> : null}
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <span className="ngo-form-section__num">3</span> What clothing do you need right now?
                  </div>
                  <p className="ngo-form-section__sub">
                    These requirements drive our rule-based matching. Be specific about category, item and sizes. You can add more or pause them later from your dashboard.
                  </p>
                  {showErr('requirements') ? <span className="field__error" role="alert" style={{ marginBottom: 10, display: 'block' }}>{errors.requirements}</span> : null}
                  <div className="stack-lg" style={{ gap: 12 }}>
                    {form.requirements.map((r, i) => {
                      const cat = r.category || categories[0] || "Women's Clothing";
                      const sizes = SIZE_OPTIONS[cat] || SIZE_OPTIONS.Other;
                      return (
                        <div key={i} className="req-editor">
                          <div className="row" style={{ justifyContent: 'space-between' }}>
                            <strong style={{ fontSize: '0.86rem' }}>Requirement {i + 1}</strong>
                            {form.requirements.length > 1 ? (
                              <button type="button" className="btn btn--ghost btn--sm" onClick={() => removeReq(i)} aria-label={`Remove requirement ${i + 1}`}>
                                <Trash2 size={14} /> Remove
                              </button>
                            ) : null}
                          </div>
                          <div className="form-grid">
                            <Field label="Category" error={errors[`req.${i}.category`] || (tried && errors[`requirements.${i}.category`])}>
                              <Select value={r.category} error={errors[`req.${i}.category`] || (tried && errors[`requirements.${i}.category`])} onChange={(e) => setReq(i, 'category', e.target.value)}>
                                <option value="">Select category</option>
                                {categories.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="Item type" optional hint="e.g. Kurta, Winter jacket, School shoes">
                              <Input placeholder="Any item type" value={r.itemType} onChange={(e) => setReq(i, 'itemType', e.target.value)} />
                            </Field>
                            <Field label="Quantity needed" error={errors[`req.${i}.quantityNeeded`]}>
                              <Input type="number" min="1" value={r.quantityNeeded} error={errors[`req.${i}.quantityNeeded`]} onChange={(e) => setReq(i, 'quantityNeeded', e.target.value)} />
                            </Field>
                            <Field label="Urgency">
                              <Select value={r.urgency} onChange={(e) => setReq(i, 'urgency', e.target.value)}>
                                {URGENCY_LEVELS.map((u) => (
                                  <option key={u.value} value={u.value}>
                                    {u.label} — {u.hint}
                                  </option>
                                ))}
                              </Select>
                            </Field>
                            <Field label="Sizes needed" optional hint="Comma-separated, e.g. M, L, XL" style={{ gridColumn: '1 / -1' }}>
                              <Input placeholder="Any size" value={r.sizesText} onChange={(e) => setReq(i, 'sizesText', e.target.value)} />
                              <div className="check-grid" style={{ marginTop: 8 }}>
                                {sizes.map((s) => {
                                  const list = r.sizesText.split(',').map((x) => x.trim()).filter(Boolean);
                                  const on = list.includes(s);
                                  return (
                                    <button
                                      key={s}
                                      type="button"
                                      className={`check-chip ${on ? 'check-chip--on' : ''}`}
                                      style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                                      onClick={() => {
                                        const nextList = on ? list.filter((x) => x !== s) : [...list, s];
                                        setReq(i, 'sizesText', nextList.join(', '));
                                      }}
                                    >
                                      {s}
                                    </button>
                                  );
                                })}
                              </div>
                            </Field>
                            <Field label="Note for donors / matching" optional style={{ gridColumn: '1 / -1' }}>
                              <Input placeholder="e.g. Winter wear for children aged 5–12" value={r.description} onChange={(e) => setReq(i, 'description', e.target.value)} />
                            </Field>
                          </div>
                          {cat && CONDITIONS ? null : null}
                        </div>
                      );
                    })}
                  </div>
                  <Button type="button" variant="outline" size="sm" icon={<Plus size={15} />} onClick={addReq} style={{ marginTop: 12 }} disabled={form.requirements.length >= 12}>
                    Add another requirement
                  </Button>
                </div>

                <div className="ngo-form-section">
                  <div className="ngo-form-section__title">
                    <FileCheck2 size={20} /> Verification documents
                  </div>
                  <p className="ngo-form-section__sub">
                    Upload at least one document — your registration certificate is a good start. Accepted formats: PDF, JPG, PNG or WebP, up to 8&nbsp;MB each. Documents are stored privately and are only visible to our admin reviewers.
                  </p>
                  {showErr('docs') ? <span className="field__error" role="alert" style={{ marginBottom: 10, display: 'block' }}>{errors.docs}</span> : null}

                  <label className="upload-add" style={{ width: '100%', flexDirection: 'row', gap: 10, height: 'auto', padding: '16px 18px', cursor: 'pointer' }}>
                    <Upload size={20} />
                    <span style={{ fontWeight: 700 }}>Choose files to upload</span>
                    <input type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp" hidden onChange={onPickFiles} />
                  </label>

                  {form.docs.length ? (
                    <div className="doc-list" style={{ marginTop: 12 }}>
                      {form.docs.map((d) => (
                        <div key={d.key} className="doc-row">
                          <FileText size={17} style={{ flex: 'none', color: 'var(--terracotta)' }} />
                          <div className="grow" style={{ minWidth: 0 }}>
                            <div className="doc-row__name">{d.file.name}</div>
                            <div className="tiny subtle">{fileSize(d.file.size)}</div>
                          </div>
                          <Select aria-label={`Document type for ${d.file.name}`} value={d.type} onChange={(e) => setDocType(d.key, e.target.value)} style={{ width: 'auto', maxWidth: 210, minHeight: 36, padding: '6px 10px', fontSize: '0.78rem' }}>
                            {DOC_TYPE_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </Select>
                          <button type="button" className="icon-btn" onClick={() => removeDoc(d.key)} aria-label={`Remove ${d.file.name}`}>
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="tiny subtle" style={{ marginTop: 10 }}>No documents added yet (max 5).</p>
                  )}
                </div>
              </>
            ) : null}

            <div className="row" style={{ justifyContent: 'space-between', marginTop: 18, gap: 10, flexWrap: 'wrap' }}>
              {step > 0 ? (
                <Button type="button" variant="outline" icon={<ArrowLeft size={16} />} onClick={back} disabled={loading}>
                  Back
                </Button>
              ) : (
                <span />
              )}
              {step < STEPS.length - 1 ? (
                <Button type="button" variant="primary" iconRight={<ArrowRight size={16} />} onClick={next}>
                  Continue
                </Button>
              ) : (
                <Button type="submit" variant="primary" size="lg" loading={loading} loadingText="Submitting application…" icon={<ShieldCheck size={17} />}>
                  Submit application for review
                </Button>
              )}
            </div>
          </form>

          <p className="auth__foot">
            Already a partner?{' '}
            <Link to="/login" className="link">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
