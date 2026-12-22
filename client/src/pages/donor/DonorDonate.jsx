import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  Info,
  Loader2,
  MapPin,
  Plus,
  Save,
  ScanLine,
  Send,
  ShieldCheck,
  Shirt,
  Sparkles,
  Trash2,
  Truck,
  UploadCloud,
} from 'lucide-react';
import {
  Alert,
  Badge,
  Button,
  DemoPill,
  ErrorState,
  Field,
  Input,
  PageHead,
  PageLoader,
  ScoreRing,
  Select,
  Textarea,
  UploadTile,
} from '../../components/ui/index.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { CONDITIONS, CONDITION_HINTS, PICKUP_SLOTS, SIZE_OPTIONS } from '../../lib/constants.js';
import { addDays, formatCalendarDate, isoDate, number, pickupDateBounds } from '../../lib/format.js';
import { fileSize } from '../../lib/ui.js';

let keySeq = 0;
const nextKey = () => `it-${Date.now()}-${(keySeq += 1)}`;

function blankItem() {
  return {
    key: nextKey(),
    category: '',
    type: '',
    size: '',
    quantity: 1,
    condition: '',
    color: '',
    description: '',
    images: [],
    aiScan: null,
    scanInfo: null,
    scanError: '',
    scanning: false,
    uploadingExtra: false,
    uploadPct: 0,
  };
}

const MAX_FILE_MB = 8;
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp'];

export default function DonorDonate() {
  const { draftId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const { user, refresh } = useAuth();
  const isEditing = Boolean(draftId);

  const { data: pubData } = useApi(() => api.get('/public/settings'), []);
  const settings = pubData?.data?.settings;
  const donationCfg = settings?.donation || {};
  const maxItems = donationCfg.maxItemsPerDonation || 12;
  const maxImages = donationCfg.maxImagesPerItem || 3;
  const bounds = pickupDateBounds({ minLead: donationCfg.minPickupLeadDays ?? 1, maxLead: donationCfg.maxPickupLeadDays ?? 30 });

  const [items, setItems] = useState([blankItem()]);
  const [pickup, setPickup] = useState({
    label: 'Home',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSlot, setPreferredSlot] = useState('');
  const [instructions, setInstructions] = useState('');
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(null); // 'draft' | 'submit'
  const [result, setResult] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(isEditing);
  const [draftError, setDraftError] = useState(null);
  const [prefilled, setPrefilled] = useState(false);

  const categories = useMemo(() => (pubData?.data?.settings?.categories || []).map((c) => (typeof c === 'string' ? c : c.name)).filter(Boolean), [pubData]);
  const activeCategories = useMemo(() => {
    const list = pubData?.data?.settings?.categories || [];
    return list.filter((c) => typeof c === 'string' || c.active !== false).map((c) => (typeof c === 'string' ? c : c.name));
  }, [pubData]);

  // Default the pickup date to the earliest allowed day once settings arrive.
  useEffect(() => {
    if (!preferredDate && bounds.min) setPreferredDate(bounds.min);
  }, [bounds.min, preferredDate]);

  // Prefill the address from the donor's default saved address (new donations only).
  useEffect(() => {
    if (isEditing || prefilled || !user) return;
    const def = (user.addresses || []).find((a) => a.isDefault) || (user.addresses || [])[0];
    if (def) {
      setPickup({ label: def.label || 'Home', line1: def.line1 || '', line2: def.line2 || '', city: def.city || '', state: def.state || '', pincode: def.pincode || '' });
      setPrefilled(true);
    }
  }, [isEditing, prefilled, user]);

  // Load an existing draft when editing.
  useEffect(() => {
    if (!isEditing) return undefined;
    let alive = true;
    setLoadingDraft(true);
    api
      .get(`/donations/${draftId}`)
      .then((res) => {
        if (!alive) return;
        const d = res.data.donation;
        if (d.status !== 'draft') {
          toast.info('That donation has already been submitted — opening it instead.');
          navigate(`/donor/donations/${d.id}`, { replace: true });
          return;
        }
        const loadedItems = (d.items || []).map((it) => ({
          key: nextKey(),
          category: it.category || '',
          type: it.type || '',
          size: it.size || '',
          quantity: it.quantity || 1,
          condition: it.condition || '',
          color: it.color || '',
          description: it.description || '',
          images: (it.images || []).map((img) => ({ url: img.url, publicId: '', storage: 'local' })),
          aiScan: null,
          scanInfo: null,
          scanError: '',
          scanning: false,
          uploadingExtra: false,
          uploadPct: 0,
        }));
        setItems(loadedItems.length ? loadedItems : [blankItem()]);
        setPickup({ label: d.pickupAddress?.label || 'Home', line1: d.pickupAddress?.line1 || '', line2: d.pickupAddress?.line2 || '', city: d.pickupAddress?.city || '', state: d.pickupAddress?.state || '', pincode: d.pickupAddress?.pincode || '' });
        setPreferredDate(d.preferredPickupDate ? String(d.preferredPickupDate).slice(0, 10) : '');
        setPreferredSlot(d.preferredPickupSlot || '');
        setInstructions(d.instructions || '');
        setPrefilled(true);
      })
      .catch((e) => alive && setDraftError(e))
      .finally(() => alive && setLoadingDraft(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId]);

  const updateItem = (key, patch) => setItems((list) => list.map((it) => (it.key === key ? { ...it, ...(typeof patch === 'function' ? patch(it) : patch) } : it)));

  const clearItemError = (index, field) => {
    setErrors((prev) => {
      const k = `items.${index}.${field}`;
      if (!prev[k]) return prev;
      const next = { ...prev };
      delete next[k];
      return next;
    });
  };

  /* ------------------------------ AI photo scan ----------------------------- */

  const handleScanFile = async (item, index, file) => {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      updateItem(item.key, { scanError: 'Please choose a JPG, PNG or WebP photo.' });
      return;
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      updateItem(item.key, { scanError: `That photo is ${fileSize(file.size)}. Please choose one under ${MAX_FILE_MB} MB.` });
      return;
    }
    updateItem(item.key, { scanning: true, uploadPct: 0, scanError: '', scanInfo: null });
    const fd = new FormData();
    fd.append('image', file, file.name);
    try {
      const res = await api.upload('/ai/scan-image', fd, { onProgress: (pct) => updateItem(item.key, { uploadPct: pct }) });
      const { image, scan } = res.data;
      const patch = { scanning: false, images: [...item.images, { url: image.url, publicId: image.publicId || '', storage: image.storage || 'local' }] };

      if (scan.status === 'failed' || !scan.result) {
        patch.scanError = scan.error || res.message || 'AI analysis could not read this photo. Your photo is saved — please enter the details manually.';
        patch.scanInfo = null;
        patch.aiScan = null;
        updateItem(item.key, patch);
      } else {
        const r = scan.result;
        const isDemo = Boolean(scan.isDemo);
        // Suggestions are applied for review; the donor stays in control of every field.
        patch.scanInfo = {
          scanId: scan.id,
          provider: scan.provider,
          isDemo,
          confidence: scan.confidence ?? r.confidence ?? 0,
          details: r.details || [],
          suggestedTitle: r.suggestedTitle || '',
        };
        patch.scanError = '';
        patch.aiScan = {
          scanId: scan.id,
          provider: scan.provider,
          category: r.category || '',
          type: r.type || '',
          color: r.color || '',
          condition: r.condition || '',
          confidence: scan.confidence ?? r.confidence ?? 0,
          details: r.details || [],
          applied: true,
        };
        setItems((list) =>
          list.map((it) => {
            if (it.key !== item.key) return it;
            const next = { ...it, ...patch };
            const catOk = activeCategories.includes(r.category) || categories.includes(r.category);
            if (catOk) next.category = r.category;
            if (r.type) next.type = r.type;
            if (r.color) next.color = r.color;
            if (CONDITIONS.includes(r.condition)) next.condition = r.condition;
            // Size choices depend on the category, so keep size only if it still makes sense.
            if (next.size && !(SIZE_OPTIONS[next.category] || []).includes(next.size)) next.size = '';
            return next;
          }),
        );
        setErrors((prev) => {
          const k = `items.${index}`;
          const next = { ...prev };
          delete next[`${k}.category`];
          delete next[`${k}.type`];
          delete next[`${k}.condition`];
          return next;
        });
      }
    } catch (err) {
      updateItem(item.key, { scanning: false, scanError: err.message || 'The scan could not be completed. Your details can still be entered manually.' });
    }
  };

  const handleExtraPhoto = async (item, index, file) => {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      toast.error('Please choose a JPG, PNG or WebP photo.');
      return;
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      toast.error(`That photo is over ${MAX_FILE_MB} MB.`);
      return;
    }
    updateItem(item.key, { uploadingExtra: true });
    const fd = new FormData();
    fd.append('image', file, file.name);
    try {
      const res = await api.upload('/uploads/image', fd);
      updateItem(item.key, (it) => ({
        uploadingExtra: false,
        images: [...it.images, { url: res.data.image.url, publicId: res.data.image.publicId || '', storage: res.data.image.storage || 'local' }],
      }));
    } catch (err) {
      updateItem(item.key, { uploadingExtra: false });
      toast.error(err.message || 'Could not upload that photo.');
    }
  };

  const removeImage = (item, index) => {
    const removed = item.images[index];
    updateItem(item.key, (it) => ({ images: it.images.filter((_, i) => i !== index) }));
    if (index === 0 && item.scanInfo && item.images.length === 1) {
      updateItem(item.key, { scanInfo: null, aiScan: null });
    }
    if (removed && index === 0) {
      // The AI suggestions came from the first photo; without it, treat the scan as unverified.
      updateItem(item.key, { scanInfo: null, aiScan: null });
    }
  };

  const addItem = () => {
    if (items.length >= maxItems) {
      toast.info(`A single donation can include up to ${maxItems} items.`);
      return;
    }
    setItems((list) => [...list, blankItem()]);
  };

  const removeItem = (key) => {
    setItems((list) => (list.length === 1 ? list : list.filter((it) => it.key !== key)));
  };

  /* -------------------------------- Validation ------------------------------- */

  const validate = () => {
    const errs = {};
    if (!items.length) errs.items = 'Add at least one clothing item.';
    items.forEach((it, i) => {
      if (!it.category) errs[`items.${i}.category`] = 'Choose a category';
      if (it.type.trim().length < 2) errs[`items.${i}.type`] = 'What is this item? e.g. Kurta, Jeans, Jacket';
      if (!it.size) errs[`items.${i}.size`] = 'Choose a size';
      if (!Number.isFinite(Number(it.quantity)) || Number(it.quantity) < 1) errs[`items.${i}.quantity`] = 'At least 1';
      if (!CONDITIONS.includes(it.condition)) errs[`items.${i}.condition`] = 'Choose a condition';
    });
    if (pickup.line1.trim().length < 4) errs['pickupAddress.line1'] = 'Enter the pickup address';
    if (pickup.city.trim().length < 2) errs['pickupAddress.city'] = 'Enter the city';
    if (!preferredDate) errs.preferredPickupDate = 'Choose a preferred pickup date';
    else if (preferredDate < bounds.min || preferredDate > bounds.max) {
      errs.preferredPickupDate = `Choose a date between ${formatCalendarDate(bounds.min)} and ${formatCalendarDate(bounds.max)}.`;
    }
    if (!PICKUP_SLOTS.includes(preferredSlot)) errs.preferredPickupSlot = 'Choose a pickup time slot';
    return errs;
  };

  const buildPayload = () => ({
    items: items.map((it) => ({
      category: it.category,
      type: it.type.trim(),
      size: it.size,
      quantity: Math.max(1, parseInt(it.quantity, 10) || 1),
      condition: it.condition,
      color: it.color.trim(),
      description: it.description.trim(),
      images: it.images.map((img) => ({ url: img.url, publicId: img.publicId || '', storage: img.storage || 'local' })),
      aiScan: it.aiScan
        ? {
            scanId: it.aiScan.scanId,
            provider: it.aiScan.provider,
            category: it.aiScan.category,
            type: it.aiScan.type,
            color: it.aiScan.color,
            condition: it.aiScan.condition,
            confidence: it.aiScan.confidence,
            details: it.aiScan.details,
            applied: true,
          }
        : undefined,
    })),
    pickupAddress: {
      label: pickup.label || 'Home',
      line1: pickup.line1.trim(),
      line2: pickup.line2.trim(),
      city: pickup.city.trim(),
      state: pickup.state.trim(),
      pincode: pickup.pincode.trim(),
    },
    preferredPickupDate: preferredDate,
    preferredPickupSlot: preferredSlot,
    instructions: instructions.trim(),
  });

  const scrollToFirstError = (errs) => {
    const first = Object.keys(errs)[0];
    if (!first) return;
    const selector = first.startsWith('items.') ? `[data-err="items.${first.split('.')[1]}"]` : `[data-err="${first}"]`;
    const el = document.querySelector(selector);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleServerError = (err) => {
    setFormError(err.message || 'Something went wrong. Please try again.');
    if (err.fieldErrors && Object.keys(err.fieldErrors).length) {
      setErrors(err.fieldErrors);
      scrollToFirstError(err.fieldErrors);
    }
    toast.error(err.message || 'Something went wrong. Please try again.');
  };

  /* ------------------------------ Save / submit ----------------------------- */

  const saveDraft = async () => {
    setFormError('');
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('A few details still need your attention — we have highlighted them.');
      scrollToFirstError(errs);
      return;
    }
    setSaving('draft');
    try {
      const payload = buildPayload();
      if (isEditing) {
        const res = await api.patch(`/donations/${draftId}`, payload);
        toast.success(res.message || 'Draft updated.');
        refresh();
      } else {
        const res = await api.post('/donations', { ...payload, saveAsDraft: true });
        toast.success('Draft saved. You can finish and submit it whenever you like.');
        refresh();
        navigate(`/donor/donate/${res.data.donation.id}`, { replace: true, state: { savedDraft: true } });
      }
    } catch (err) {
      handleServerError(err);
    } finally {
      setSaving(null);
    }
  };

  const submit = async () => {
    setFormError('');
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error('Please complete the highlighted fields before submitting.');
      scrollToFirstError(errs);
      return;
    }
    setSaving('submit');
    try {
      const payload = buildPayload();
      let res;
      if (isEditing) {
        await api.patch(`/donations/${draftId}`, payload);
        res = await api.post(`/donations/${draftId}/submit`);
      } else {
        res = await api.post('/donations', payload);
      }
      setResult({ ...res.data, message: res.message });
      refresh();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      handleServerError(err);
    } finally {
      setSaving(null);
    }
  };

  /* --------------------------------- Render --------------------------------- */

  if (loadingDraft) return <PageLoader label="Opening your draft…" />;
  if (draftError) {
    return (
      <>
        <PageHead eyebrow="Edit draft" title="We could not open this draft." />
        <ErrorState
          error={draftError}
          onRetry={() => navigate('/donor/donations')}
          title="This draft may have been deleted"
        />
        <div style={{ marginTop: 16 }}>
          <Button to="/donor/donations" variant="outline" icon={<ArrowLeft size={15} />}>
            Back to my donations
          </Button>
        </div>
      </>
    );
  }

  if (result) {
    const d = result.donation;
    const assigned = Boolean(result.assigned);
    const ngoName = result.match?.snapshot?.ngoName || d.ngo?.orgName || null;
    return (
      <>
        <div className="card card--pad done-card" style={{ maxWidth: 780, margin: '12px auto 0' }}>
          <span className="done-card__icon">
            <CheckCircle2 size={34} />
          </span>
          <span className="eyebrow">Donation {d.code}</span>
          <h1 className="done-card__title display">{assigned ? 'Matched — and on its way.' : 'Submitted — and safely in our hands.'}</h1>
          <p className="done-card__text">
            {assigned
              ? `The rule-based engine scored ${ngoName} highest for your items, so your donation has been sent to them for confirmation. They will accept and schedule a pickup, or decline and pass it to the next best NGO.`
              : 'No verified NGO met the automatic match threshold yet (55/100 by default), so our team will review your donation and match it manually. You will be notified as soon as it moves.'}
          </p>

          {assigned && result.match ? (
            <div className="match-card match-card--top" style={{ maxWidth: 620, width: '100%', textAlign: 'left', marginTop: 6 }}>
              <div className="match-card__head">
                <ScoreRing score={result.match.score} size={68} />
                <div className="grow">
                  <div className="row row--wrap" style={{ gap: 6, marginBottom: 4 }}>
                    <Badge tone="terracotta" icon={<Sparkles size={12} />}>
                      Best match · rule-based
                    </Badge>
                    <Badge tone="sage">{d.statusLabel}</Badge>
                  </div>
                  <h2 className="match-card__name">{ngoName}</h2>
                  <div className="match-card__loc">
                    <MapPin size={13} /> {[result.match.snapshot?.city, result.match.snapshot?.state].filter(Boolean).join(', ') || 'Location shared after acceptance'}
                  </div>
                </div>
              </div>
              <p className="tiny subtle" style={{ lineHeight: 1.6 }}>
                {pluralizeItems(d.totalQuantity, d.itemCount)} · preferred pickup {formatCalendarDate(d.preferredPickupDate)}, {d.preferredPickupSlot}
              </p>
            </div>
          ) : (
            <div className="row row--wrap" style={{ gap: 8, justifyContent: 'center' }}>
              <Badge tone="marigold">Manual review queue</Badge>
              <Badge tone="outline">{pluralizeItems(d.totalQuantity, d.itemCount)}</Badge>
              <Badge tone="outline">Preferred {formatCalendarDate(d.preferredPickupDate)}</Badge>
            </div>
          )}

          <div className="row row--wrap" style={{ justifyContent: 'center', gap: 10, marginTop: 10 }}>
            <Button to={`/donor/donations/${d.id}`} variant="primary" iconRight={<ArrowRight size={16} />}>
              View donation &amp; tracking
            </Button>
            <Button to={`/donor/matches?donation=${d.id}`} variant="outline" icon={<Sparkles size={15} />}>
              See NGO match scores
            </Button>
            <Button
              variant="ghost"
              icon={<Plus size={15} />}
              onClick={() => {
                setResult(null);
                setItems([blankItem()]);
                setInstructions('');
                setPickup({ label: 'Home', line1: '', line2: '', city: '', state: '', pincode: '' });
                setPreferredSlot('');
                setPreferredDate(bounds.min);
                setErrors({});
                setPrefilled(false);
                navigate('/donor/donate');
              }}
            >
              Donate more clothes
            </Button>
          </div>
        </div>
      </>
    );
  }

  const totalPieces = items.reduce((sum, it) => sum + (parseInt(it.quantity, 10) || 0), 0);
  const hasAiSuccess = items.some((it) => it.scanInfo);
  const hasAiError = items.some((it) => it.scanError && !it.scanInfo);

  return (
    <>
      <PageHead
        eyebrow={isEditing ? 'Editing draft' : 'New donation'}
        title={isEditing ? 'Finish your draft donation.' : 'What are you passing on?'}
        sub="Add each item and a photo. If Gemini is available it will suggest details — you confirm or correct everything before submitting. Then choose when we can collect."
        actions={
          <Button to="/donor/donations" variant="ghost" icon={<ArrowLeft size={15} />}>
            My donations
          </Button>
        }
      />

      {formError ? (
        <Alert tone="error" icon={<AlertCircle size={17} />} title="Please check the form" className="mb-4" style={{ marginBottom: 16 }}>
          {formError}
        </Alert>
      ) : null}

      <form
        className="donate-grid"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        noValidate
      >
        <div className="stack-lg">
          {/* ------------------------------ Items ------------------------------ */}
          <div className="card card--pad">
            <div className="card__head">
              <div className="grow">
                <h2 className="card__title display">Your items</h2>
                <p className="card__sub">
                  {items.length} {items.length === 1 ? 'entry' : 'entries'} · {number(totalPieces)} {totalPieces === 1 ? 'piece' : 'pieces'} · up to {maxItems} entries per donation.
                </p>
              </div>
              <Badge tone="outline">{isEditing ? 'Draft' : 'Step 1 of 2'}</Badge>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {items.map((it, index) => {
                const sizeOptions = SIZE_OPTIONS[it.category] || SIZE_OPTIONS.Other;
                if (it.size && !sizeOptions.includes(it.size)) sizeOptions.push(it.size);
                const info = it.scanInfo;
                return (
                  <div key={it.key} className="item-editor" data-err={`items.${index}`}>
                    <div className="item-editor__head">
                      <span className="item-editor__num">
                        <span>{index + 1}</span> {it.type.trim() || 'New item'}
                      </span>
                      <div className="row" style={{ gap: 6 }}>
                        {it.images.length ? <Badge tone="sage">{it.images.length}/{maxImages} photo{it.images.length === 1 ? '' : 's'}</Badge> : null}
                        {items.length > 1 ? (
                          <Button type="button" variant="ghost" size="sm" icon={<Trash2 size={14} />} onClick={() => removeItem(it.key)} aria-label={`Remove item ${index + 1}`}>
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    {/* Photo uploader + AI scan */}
                    <div className="row row--wrap" style={{ gap: 10, alignItems: 'flex-start', marginBottom: 14 }}>
                      {it.images.map((img, imgIndex) => (
                        <UploadTile key={`${img.url}-${imgIndex}`} url={img.url} onRemove={() => removeImage(it, imgIndex)} removing={it.scanning} />
                      ))}

                      {it.images.length < maxImages ? (
                        <div>
                          <label
                            className="upload-add"
                            style={{ cursor: it.scanning || it.uploadingExtra ? 'wait' : 'pointer', opacity: it.scanning || it.uploadingExtra ? 0.7 : 1, pointerEvents: it.scanning || it.uploadingExtra ? 'none' : 'auto' }}
                            aria-label={it.images.length === 0 ? `Add a photo of item ${index + 1} and scan it` : `Add another photo of item ${index + 1}`}
                          >
                            {it.scanning || it.uploadingExtra ? <Loader2 size={20} className="spin-icon" /> : it.images.length === 0 ? <Camera size={20} /> : <Plus size={20} />}
                            <span>
                              {it.scanning
                                ? it.uploadPct > 0 && it.uploadPct < 100
                                  ? `Uploading ${it.uploadPct}%…`
                                  : 'Analysing photo…'
                                : it.uploadingExtra
                                  ? 'Uploading…'
                                  : it.images.length === 0
                                    ? 'Add photo & scan'
                                    : 'Add another photo'}
                            </span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              hidden
                              disabled={it.scanning || it.uploadingExtra}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (!file) return;
                                if (it.images.length === 0) handleScanFile(it, index, file);
                                else handleExtraPhoto(it, index, file);
                              }}
                            />
                          </label>
                          <div className="tiny subtle" style={{ marginTop: 6, maxWidth: 132, lineHeight: 1.4, textAlign: 'center' }}>
                            {it.images.length === 0 ? 'JPG, PNG or WebP · up to 8 MB' : 'No extra scan needed'}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {it.scanError ? (
                      <div className="ai-panel ai-panel--error" role="status">
                        <div className="ai-panel__head">
                          <strong className="row" style={{ gap: 7, fontSize: '0.85rem' }}>
                            <AlertCircle size={16} /> Scan not available
                          </strong>
                        </div>
                        <p className="ai-panel__text">{it.scanError}</p>
                        <p className="ai-panel__text" style={{ fontWeight: 650 }}>
                          Your photo has been kept. Please fill in the details below yourself — it takes less than a minute.
                        </p>
                      </div>
                    ) : null}

                    {info ? (
                      <div className={`ai-panel ${info.isDemo ? 'ai-panel--demo' : ''}`} role="status">
                        <div className="ai-panel__head">
                          <strong className="row" style={{ gap: 7, fontSize: '0.85rem' }}>
                            <Sparkles size={16} />
                            {info.isDemo ? 'Demo scanner' : 'Gemini suggestions'} applied
                            {info.isDemo ? <DemoPill tone="marigold">Demo</DemoPill> : <Badge tone="sage">{info.provider}</Badge>}
                          </strong>
                          <Badge tone={info.confidence >= 0.7 ? 'sage' : info.confidence >= 0.4 ? 'marigold' : 'rose'}>
                            {Math.round((info.confidence || 0) * 100)}% confidence
                          </Badge>
                        </div>
                        <p className="ai-panel__text">
                          {info.isDemo
                            ? 'Gemini is not configured, so this is a clearly-labelled demo scan based only on the file name. The fields below were pre-filled with guesses — check and correct every one.'
                            : 'We pre-filled the fields below from the photo. These are suggestions only — please review and edit anything that looks wrong before submitting.'}
                        </p>
                        {info.details?.length ? (
                          <ul className="reasons" style={{ marginTop: 2 }}>
                            {info.details.map((d, i) => (
                              <li key={i}>
                                <Info size={13} /> <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        <p className="tiny subtle" style={{ fontWeight: 650 }}>
                          AI never makes the final quality decision — you do. Your edits are saved as you type.
                        </p>
                      </div>
                    ) : null}

                    {!info && !it.scanError && it.images.length === 0 ? (
                      <div className="ai-panel" style={{ background: 'var(--paper-2)', borderStyle: 'dashed' }}>
                        <div className="ai-panel__head">
                          <strong className="row" style={{ gap: 7, fontSize: '0.85rem' }}>
                            <ScanLine size={16} /> Optional AI assist
                          </strong>
                          <span className="tiny subtle">You can also just type the details</span>
                        </div>
                        <p className="ai-panel__text">
                          Add a clear photo and WearAgain will ask Gemini to suggest the category, type, colour and condition. If AI is unavailable, don&apos;t worry — manual entry always works.
                        </p>
                      </div>
                    ) : null}

                    <div className="form-grid">
                      <Field label="Category" htmlFor={`cat-${it.key}`} error={errors[`items.${index}.category`]}>
                        <Select
                          id={`cat-${it.key}`}
                          value={it.category}
                          error={errors[`items.${index}.category`]}
                          onChange={(e) => {
                            const category = e.target.value;
                            const sizes = SIZE_OPTIONS[category] || [];
                            updateItem(it.key, (prev) => ({ category, size: sizes.includes(prev.size) ? prev.size : '' }));
                            clearItemError(index, 'category');
                          }}
                        >
                          <option value="">Select category</option>
                          {(categories.length ? categories : activeCategories).map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </Field>

                      <Field label="Item type" htmlFor={`type-${it.key}`} error={errors[`items.${index}.type`]} hint="e.g. Kurta, Jeans, Winter jacket, School shoes">
                        <Input
                          id={`type-${it.key}`}
                          value={it.type}
                          error={errors[`items.${index}.type`]}
                          placeholder="What is it?"
                          onChange={(e) => {
                            updateItem(it.key, { type: e.target.value });
                            clearItemError(index, 'type');
                          }}
                        />
                      </Field>

                      <Field label="Size" htmlFor={`size-${it.key}`} error={errors[`items.${index}.size`]}>
                        <Select
                          id={`size-${it.key}`}
                          value={it.size}
                          error={errors[`items.${index}.size`]}
                          onChange={(e) => {
                            updateItem(it.key, { size: e.target.value });
                            clearItemError(index, 'size');
                          }}
                        >
                          <option value="">{it.category ? 'Select size' : 'Choose a category first'}</option>
                          {sizeOptions.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </Select>
                      </Field>

                      <Field label="Quantity" htmlFor={`qty-${it.key}`} error={errors[`items.${index}.quantity`]}>
                        <Input
                          id={`qty-${it.key}`}
                          type="number"
                          min="1"
                          max="500"
                          inputMode="numeric"
                          value={it.quantity}
                          error={errors[`items.${index}.quantity`]}
                          onChange={(e) => {
                            updateItem(it.key, { quantity: e.target.value });
                            clearItemError(index, 'quantity');
                          }}
                        />
                      </Field>

                      <Field label="Condition" htmlFor={`cond-${it.key}`} error={errors[`items.${index}.condition`]} hint={it.condition ? CONDITION_HINTS[it.condition] : 'Be honest — NGOs inspect every piece'}>
                        <Select
                          id={`cond-${it.key}`}
                          value={it.condition}
                          error={errors[`items.${index}.condition`]}
                          onChange={(e) => {
                            updateItem(it.key, { condition: e.target.value });
                            clearItemError(index, 'condition');
                          }}
                        >
                          <option value="">Select condition</option>
                          {CONDITIONS.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </Select>
                      </Field>

                      <Field label="Colour" htmlFor={`color-${it.key}`} optional>
                        <Input id={`color-${it.key}`} value={it.color} placeholder="e.g. Mustard yellow" onChange={(e) => updateItem(it.key, { color: e.target.value })} />
                      </Field>

                      <Field label="Description / notes" htmlFor={`desc-${it.key}`} optional hint="Fabric, fit, minor wear, anything an NGO should know" style={{ gridColumn: '1 / -1' }}>
                        <Textarea id={`desc-${it.key}`} rows={2} maxLength={600} value={it.description} placeholder="e.g. Cotton kurta with side slits, worn twice, no stains." onChange={(e) => updateItem(it.key, { description: e.target.value })} />
                      </Field>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="row row--wrap" style={{ gap: 10, marginTop: 16, justifyContent: 'space-between' }}>
              <Button type="button" variant="outline" icon={<Plus size={16} />} onClick={addItem} disabled={items.length >= maxItems}>
                Add another item
              </Button>
              <span className="tiny subtle">
                {items.length}/{maxItems} entries
              </span>
            </div>
            {errors.items ? (
              <span className="field__error" role="alert" style={{ marginTop: 8 }}>
                <AlertCircle size={13} /> {errors.items}
              </span>
            ) : null}
          </div>

          {/* ------------------------------ Pickup ----------------------------- */}
          <div className="card card--pad" data-err="pickupAddress.line1">
            <div className="card__head">
              <div className="grow">
                <h2 className="card__title display">Pickup details</h2>
                <p className="card__sub">Where should the NGO collect from, and when suits you? You can change the date with the NGO later.</p>
              </div>
              <Badge tone="outline">Step 2 of 2</Badge>
            </div>

            {(user.addresses || []).length ? (
              <div style={{ marginBottom: 16 }}>
                <div className="tiny subtle" style={{ fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
                  Use a saved address
                </div>
                <div className="check-grid">
                  {(user.addresses || []).map((a) => (
                    <button
                      key={a.id || a.line1}
                      type="button"
                      className="check-chip"
                      onClick={() => {
                        setPickup({ label: a.label || 'Home', line1: a.line1 || '', line2: a.line2 || '', city: a.city || '', state: a.state || '', pincode: a.pincode || '' });
                        setErrors((prev) => ({ ...prev, 'pickupAddress.line1': undefined, 'pickupAddress.city': undefined }));
                      }}
                    >
                      <MapPin size={13} /> {a.label || 'Address'}: {a.line1}, {a.city}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="form-grid">
              <Field label="Address label" htmlFor="pk-label" optional>
                <Input id="pk-label" value={pickup.label} placeholder="Home / Office" onChange={(e) => setPickup((p) => ({ ...p, label: e.target.value }))} />
              </Field>
              <Field label="PIN code" htmlFor="pk-pin" optional error={errors['pickupAddress.pincode']}>
                <Input id="pk-pin" value={pickup.pincode} error={errors['pickupAddress.pincode']} placeholder="e.g. 411004" inputMode="numeric" onChange={(e) => setPickup((p) => ({ ...p, pincode: e.target.value }))} />
              </Field>
              <Field label="Address line 1" htmlFor="pk-line1" error={errors['pickupAddress.line1']} style={{ gridColumn: '1 / -1' }}>
                <Input
                  id="pk-line1"
                  value={pickup.line1}
                  error={errors['pickupAddress.line1']}
                  placeholder="Flat / house no., building, street"
                  autoComplete="address-line1"
                  onChange={(e) => {
                    setPickup((p) => ({ ...p, line1: e.target.value }));
                    setErrors((prev) => ({ ...prev, 'pickupAddress.line1': undefined }));
                  }}
                />
              </Field>
              <Field label="Address line 2" htmlFor="pk-line2" optional style={{ gridColumn: '1 / -1' }}>
                <Input id="pk-line2" value={pickup.line2} placeholder="Landmark, locality" autoComplete="address-line2" onChange={(e) => setPickup((p) => ({ ...p, line2: e.target.value }))} />
              </Field>
              <Field label="City" htmlFor="pk-city" error={errors['pickupAddress.city']}>
                <Input
                  id="pk-city"
                  value={pickup.city}
                  error={errors['pickupAddress.city']}
                  placeholder="e.g. Pune"
                  autoComplete="address-level2"
                  onChange={(e) => {
                    setPickup((p) => ({ ...p, city: e.target.value }));
                    setErrors((prev) => ({ ...prev, 'pickupAddress.city': undefined }));
                  }}
                />
              </Field>
              <Field label="State" htmlFor="pk-state" optional>
                <Input id="pk-state" value={pickup.state} placeholder="e.g. Maharashtra" autoComplete="address-level1" onChange={(e) => setPickup((p) => ({ ...p, state: e.target.value }))} />
              </Field>
            </div>

            <div className="form-grid" style={{ marginTop: 15 }}>
              <Field label="Preferred pickup date" htmlFor="pk-date" error={errors.preferredPickupDate} hint={`Between ${formatCalendarDate(bounds.min)} and ${formatCalendarDate(bounds.max)} · ${donationCfg.minPickupLeadDays ?? 1}–${donationCfg.maxPickupLeadDays ?? 30} days from today`}>
                <Input
                  id="pk-date"
                  type="date"
                  value={preferredDate}
                  min={bounds.min}
                  max={bounds.max}
                  error={errors.preferredPickupDate}
                  onChange={(e) => {
                    setPreferredDate(e.target.value);
                    setErrors((prev) => ({ ...prev, preferredPickupDate: undefined }));
                  }}
                />
              </Field>
              <Field label="Preferred time slot" htmlFor="pk-slot" error={errors.preferredPickupSlot}>
                <Select
                  id="pk-slot"
                  value={preferredSlot}
                  error={errors.preferredPickupSlot}
                  onChange={(e) => {
                    setPreferredSlot(e.target.value);
                    setErrors((prev) => ({ ...prev, preferredPickupSlot: undefined }));
                  }}
                >
                  <option value="">Select a time slot</option>
                  {PICKUP_SLOTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Instructions for the pickup team" htmlFor="pk-notes" optional hint="Gate code, availability, where to find the bag…" style={{ gridColumn: '1 / -1' }}>
                <Textarea id="pk-notes" rows={2} maxLength={1000} value={instructions} placeholder="e.g. Ring the bell at Flat 302; please call before arriving." onChange={(e) => setInstructions(e.target.value)} />
              </Field>
            </div>
          </div>
        </div>

        {/* -------------------------------- Aside ------------------------------- */}
        <aside className="donate-aside">
          <div className="card card--pad" style={{ position: 'sticky', top: 78 }}>
            <span className="eyebrow eyebrow--plain">Donation summary</span>
            <h2 className="display" style={{ fontSize: '1.6rem', marginTop: 6, lineHeight: 1.1 }}>
              {totalPieces ? `${number(totalPieces)} ${totalPieces === 1 ? 'piece' : 'pieces'}, ready for a second life.` : 'Your second-life edit starts here.'}
            </h2>

            <div className="pickup-preview" style={{ marginTop: 16 }}>
              <div className="pickup-preview__row">
                <Shirt size={16} />
                <span>
                  <strong>{items.length}</strong> item {items.length === 1 ? 'entry' : 'entries'} · <strong>{number(totalPieces)}</strong> {totalPieces === 1 ? 'piece' : 'pieces'}
                </span>
              </div>
              <div className="pickup-preview__row">
                <Sparkles size={16} />
                <span>
                  {hasAiSuccess
                    ? hasAiError
                      ? 'AI suggestions applied to some items — please review all fields'
                      : 'AI suggestions pre-filled — please review every field'
                    : hasAiError
                      ? 'AI unavailable for a photo — manual entry is fine'
                      : 'Add a photo for AI-assisted suggestions (optional)'}
                </span>
              </div>
              <div className="pickup-preview__row">
                <CalendarDays size={16} />
                <span>
                  {preferredDate && preferredSlot ? (
                    <>
                      <strong>{formatCalendarDate(preferredDate)}</strong> · {preferredSlot}
                    </>
                  ) : (
                    'Choose a preferred pickup date and slot'
                  )}
                </span>
              </div>
              <div className="pickup-preview__row">
                <MapPin size={16} />
                <span>{pickup.line1 ? <>{pickup.line1}, {pickup.city || '—'}</> : 'Pickup address not added yet'}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 18 }}>
              <Button type="submit" variant="primary" size="lg" block loading={saving === 'submit'} loadingText="Submitting…" icon={<Send size={16} />} disabled={Boolean(saving)}>
                Submit donation
              </Button>
              <Button type="button" variant="outline" block loading={saving === 'draft'} loadingText="Saving…" icon={<Save size={16} />} onClick={saveDraft} disabled={Boolean(saving)}>
                Save as draft
              </Button>
            </div>

            <div className="seam" style={{ margin: '18px 0 14px' }} />

            <ul className="reasons">
              <li>
                <CheckCircle2 size={14} /> <span>Submitting runs rule-based matching against every verified NGO.</span>
              </li>
              <li>
                <CheckCircle2 size={14} /> <span>If the best score reaches {donationCfg.autoMatchThreshold ?? 55}/100, the NGO is assigned automatically.</span>
              </li>
              <li>
                <CheckCircle2 size={14} /> <span>Otherwise our team reviews it and matches it manually.</span>
              </li>
              <li>
                <CheckCircle2 size={14} /> <span>You can cancel before an NGO accepts.</span>
              </li>
            </ul>

            <div className="alert" style={{ marginTop: 16, padding: '11px 12px', fontSize: '0.78rem', alignItems: 'flex-start' }}>
              <ShieldCheck size={16} style={{ flex: 'none' }} />
              <span>
                Please send clean, wearable clothes. For guidelines, see{' '}
                <Link to="/donor/help" className="link">
                  Help &amp; feedback
                </Link>
                .
              </span>
            </div>
          </div>
        </aside>
      </form>
    </>
  );
}

function pluralizeItems(qty, entries) {
  const q = Number(qty) || 0;
  const e = Number(entries) || 0;
  return `${q} ${q === 1 ? 'piece' : 'pieces'} in ${e} ${e === 1 ? 'entry' : 'entries'}`;
}
