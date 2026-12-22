import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CircleHelp, Mail, MessageSquareText, Plus, Send, Sparkles } from 'lucide-react';
import { Alert, Button, EmptyState, ErrorState, Field, Input, PageHead, Select, Skeleton, StatusBadge, Textarea } from '../ui/index.jsx';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/hooks.js';
import { formatDate } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';

const FAQS = {
  donor: [
    {
      q: 'How does WearAgain decide which NGO gets my donation?',
      a: 'A rule-based engine compares your items with every verified NGO’s open requirements using seven criteria — clothing category (30 points), item type match (10), size (8), condition (7), need & urgency (15), remaining capacity (10) and location (20). If the best score reaches the platform threshold (55 by default), the donation is automatically assigned to that NGO. If not, our team reviews it and assigns it manually. You can open “NGO matches” on any donation to see every score breakdown.',
    },
    {
      q: 'What do the AI scan suggestions actually do?',
      a: 'When you upload a photo in the donate flow, WearAgain sends it to Google Gemini (if configured) to suggest a category, item type, colour, condition and a few observations. These are only suggestions — you review, edit or replace every field before saving. If Gemini is not configured you will see a clearly-labelled demo scanner that guesses from the filename, or you can simply type the details yourself. AI never makes the final quality decision.',
    },
    {
      q: 'Can I edit or cancel a donation?',
      a: 'Drafts can be edited or deleted until you submit them. Once submitted, items are locked so NGOs see consistent details. You can still cancel a donation while it is Submitted, Under Review or Matched — as long as the NGO has not yet accepted it or scheduled a pickup. After acceptance, contact support and we will help coordinate with the NGO.',
    },
    {
      q: 'The NGO asked me a question. What happens next?',
      a: 'Open the donation from your dashboard. You will see the NGO’s question in an alert, and you can reply directly. Your reply goes back to the NGO, who then confirms the pickup date and slot. You will receive a notification when they accept.',
    },
    {
      q: 'How do pickups work?',
      a: 'When an NGO accepts, they choose a pickup date and a three-hour time slot (10 AM – 1 PM, 1 PM – 4 PM or 4 PM – 7 PM). The NGO may reschedule — you will be notified with the new date and any note. Keep your items packed and ready at the pickup address with the instructions you provided.',
    },
    {
      q: 'When do I see where my clothes ended up?',
      a: 'After pickup, the NGO marks the donation delivered to their centre and then completed. When they record a distribution — what was given out, to which beneficiary group and how many people were reached — that record appears on your donation page and in your impact totals.',
    },
    {
      q: 'What do the statuses mean?',
      a: 'Submitted → Under Review → Matched → Pickup Scheduled → Picked Up → In Transit → Delivered → Completed. A donation can also be Rejected or Cancelled. Every change is recorded in the timeline on your donation page with a timestamp.',
    },
    {
      q: 'How is demo data handled?',
      a: 'If the platform was seeded for demonstration, sample donations, NGOs and users are marked with a “Demo” pill throughout the interface and counted separately on the admin overview. Real records you create are never marked as demo.',
    },
  ],
  ngo: [
    {
      q: 'How long does verification take?',
      a: 'Applications are reviewed by a human administrator. You can check your status on your Overview page at any time. Make sure your registration certificate, address proof and a description of your work are clear — reviewers may ask for another document if something is missing.',
    },
    {
      q: 'How are donations matched to my organisation?',
      a: 'Matching is rule-based, never AI. The engine scores every verified NGO against the donor’s items using seven criteria: clothing category (30 points), item type match (10), size (8), condition (7), need & urgency of your open requirements (15), remaining capacity (10) and location (20). Organisations whose active requirements cover more of the items score higher. A score of 55 or more (platform default) auto-assigns the donation to you.',
    },
    {
      q: 'What happens when I decline a matched donation?',
      a: 'Declined donations are automatically re-matched to the next best verified NGO, so nothing goes to waste. Please give a short, honest reason — it is shown to the donor and recorded in the audit trail.',
    },
    {
      q: 'What if I need more information from the donor?',
      a: 'Use “Ask a question” on the incoming donation. The donor is notified, and once they reply the donation moves back to Awaiting acceptance. You can then accept with a pickup date and slot.',
    },
    {
      q: 'How do pickups and deliveries work?',
      a: 'When you accept, you choose the date and time slot. After collecting the items, mark the pickup complete with the quantity collected. An in-transit record is created; then mark it dispatched and delivered with who received it at your centre. Finally confirm receipt to complete the donation.',
    },
    {
      q: 'How do I record a distribution?',
      a: 'Go to Distributions and add a record: items, date, beneficiary group and count, location and optional notes. You can link a distribution to a specific completed donation. Records can be edited or deleted, and they update the impact numbers shown on your public profile.',
    },
    {
      q: 'Why can’t I receive donations yet?',
      a: 'Only verified NGOs can access incoming donations, pickups and distributions. If your application is pending, rejected (“needs attention”) or suspended, you can still edit your profile, upload new documents and read notifications. A rejected application returns to pending automatically when you upload new documents.',
    },
  ],
};

const CATEGORY_LABELS = { support: 'Support', bug: 'Bug report', feedback: 'Feedback', complaint: 'Complaint' };

export default function HelpCenter({ audience = 'donor' }) {
  const toast = useToast();
  const [open, setOpen] = useState(0);
  const [form, setForm] = useState({ subject: '', category: 'support', message: '' });
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);

  const faqs = FAQS[audience] || FAQS.donor;
  const { data, loading, error, reload } = useApi(() => api.get('/feedback/me', { limit: 10 }), []);
  const myFeedback = data?.data?.feedback || [];

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.subject.trim().length < 3) errs.subject = 'Give your request a short subject';
    if (form.message.trim().length < 10) errs.message = 'Please add a little more detail (at least 10 characters)';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSending(true);
    try {
      await api.post('/feedback', { subject: form.subject.trim(), category: form.category, message: form.message.trim() });
      toast.success('Your message has been sent to the WearAgain team.');
      setForm({ subject: '', category: 'support', message: '' });
      reload();
    } catch (err) {
      if (err.fieldErrors) setErrors(err.fieldErrors);
      toast.error(err.message || 'We could not send your message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHead
        eyebrow="Help & feedback"
        title="How can we help?"
        sub={
          audience === 'ngo'
            ? 'Answers to the questions NGO partners ask most, plus a direct line to the WearAgain team. The assistant in the corner can also look up your organisation’s live records.'
            : 'Answers to the questions donors ask most, plus a direct line to the WearAgain team. The assistant in the corner can also look up your donations.'
        }
      />

      <div className="detail-layout">
        <div className="stack-lg">
          <div className="card card--pad">
            <div className="card__head">
              <div className="grow">
                <h2 className="card__title display">Frequently asked questions</h2>
                <p className="card__sub">Honest answers about matching, AI, pickups and impact tracking.</p>
              </div>
              <span className="list-row__icon">
                <BookOpen size={19} />
              </span>
            </div>
            <div className="faq">
              {faqs.map((f, i) => {
                const isOpen = open === i;
                return (
                  <div key={f.q} className={`faq__item ${isOpen ? 'faq__item--open' : ''}`}>
                    <button type="button" className="faq__q" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen}>
                      <span>{f.q}</span>
                      <Plus size={18} />
                    </button>
                    {isOpen ? <div className="faq__a">{f.a}</div> : null}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card card--pad">
            <div className="card__head">
              <div className="grow">
                <h2 className="card__title display">Your previous messages</h2>
                <p className="card__sub">Feedback and support requests you have sent to the platform team.</p>
              </div>
            </div>
            {error ? (
              <ErrorState error={error} onRetry={reload} title="We could not load your messages" />
            ) : loading ? (
              <div className="stack-lg" style={{ gap: 10 }}>
                <Skeleton height={54} />
                <Skeleton height={54} />
              </div>
            ) : myFeedback.length === 0 ? (
              <EmptyState compact icon={<MessageSquareText size={24} />} title="No messages yet" text="Use the form on the right to report a problem, ask a question or share feedback." />
            ) : (
              <div className="list-rows">
                {myFeedback.map((f) => (
                  <div key={f.id} className="list-row" style={{ alignItems: 'flex-start', padding: '13px 2px' }}>
                    <span className="list-row__icon">
                      <MessageSquareText size={17} />
                    </span>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div className="row row--wrap" style={{ gap: 6, justifyContent: 'space-between' }}>
                        <span className="list-row__title">{f.subject}</span>
                        <StatusBadge status={f.status} />
                      </div>
                      <div className="list-row__sub">
                        {CATEGORY_LABELS[f.category] || f.category} · sent {formatDate(f.createdAt)}
                      </div>
                      <p className="tiny subtle" style={{ marginTop: 5, lineHeight: 1.55 }}>{f.message}</p>
                      {f.adminResponse ? (
                        <div className="alert alert--success" style={{ marginTop: 8, padding: '9px 11px', fontSize: '0.8rem' }}>
                          <Mail size={14} />
                          <span>
                            <strong>WearAgain team:</strong> {f.adminResponse}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <aside className="stack-lg">
          <div className="card card--pad">
            <div className="card__head">
              <div className="grow">
                <h2 className="card__title display">Send us a message</h2>
                <p className="card__sub">We usually reply within one working day. Your message goes straight to the admin feedback queue.</p>
              </div>
            </div>
            <form onSubmit={submit} noValidate className="stack-lg" style={{ gap: 13 }}>
              <Field label="Subject" htmlFor="fb-subject" error={errors.subject}>
                <Input id="fb-subject" placeholder="e.g. Pickup reschedule question" value={form.subject} error={errors.subject} maxLength={140} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} />
              </Field>
              <Field label="What is this about?" htmlFor="fb-category">
                <Select id="fb-category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                  <option value="support">General support</option>
                  <option value="feedback">Feedback or suggestion</option>
                  <option value="bug">Report a bug</option>
                  <option value="complaint">Complaint</option>
                </Select>
              </Field>
              <Field label="Message" htmlFor="fb-message" error={errors.message} hint={`${form.message.trim().length} / 2000 characters`}>
                <Textarea id="fb-message" rows={5} maxLength={2000} placeholder="Tell us what happened and what you need help with…" value={form.message} error={errors.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} />
              </Field>
              <Button type="submit" variant="primary" block loading={sending} loadingText="Sending…" icon={<Send size={15} />}>
                Send message
              </Button>
            </form>
          </div>

          <div className="card card--pad" style={{ background: 'var(--sage-soft)', borderColor: 'transparent' }}>
            <div className="row" style={{ gap: 10, alignItems: 'flex-start' }}>
              <span className="list-row__icon" style={{ background: 'var(--paper)' }}>
                <Sparkles size={18} />
              </span>
              <div>
                <strong style={{ display: 'block', fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 560 }}>Ask The Threadline</strong>
                <p className="tiny" style={{ color: 'var(--text-2)', lineHeight: 1.6, marginTop: 4 }}>
                  The assistant in the bottom-right corner answers from WearAgain’s built-in guide and, when you are signed in, your live {audience === 'ngo' ? 'organisation' : 'donation'} records. It never invents a status. If Gemini is not configured it will tell you it is running in demo-guide mode.
                </p>
              </div>
            </div>
          </div>

          <Alert icon={<CircleHelp size={16} />}>
            Still stuck? Email{' '}
            <a href="mailto:hello@wearagain.app" className="link">
              hello@wearagain.app
            </a>{' '}
            and the team will get back to you.
          </Alert>
        </aside>
      </div>
    </>
  );
}
