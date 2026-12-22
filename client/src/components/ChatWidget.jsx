import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUp, MessageCircle, RotateCcw, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Badge, DemoPill } from './ui/index.jsx';

const DEFAULT_SUGGESTIONS = ['How do I donate clothes?', 'How does matching work?', 'Where is my donation?', 'Which NGOs can I support?'];
const STORAGE_KEY = 'wearagain_chat_session';

export default function ChatWidget() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const [suggestions, setSuggestions] = useState(DEFAULT_SUGGESTIONS);
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState(null);
  const [restored, setRestored] = useState(false);
  const [error, setError] = useState('');
  const bodyRef = useRef(null);
  const inputRef = useRef(null);

  const storageKey = `${STORAGE_KEY}_${user?.id || 'guest'}`;

  // Which AI provider is actually active? Never pretend.
  useEffect(() => {
    let alive = true;
    api
      .get('/ai/status')
      .then((res) => alive && setMode(res.data))
      .catch(() => alive && setMode({ demo: true, provider: 'demo', label: 'Demo guide' }));
    return () => {
      alive = false;
    };
  }, []);

  // Set up session whenever the widget opens or the signed-in user changes.
  useEffect(() => {
    if (user === undefined) return;
    setMessages([]);
    setSuggestions(DEFAULT_SUGGESTIONS);
    setNotice('');
    setError('');
    setRestored(false);
    let saved = null;
    try {
      saved = window.sessionStorage.getItem(storageKey);
    } catch {
      saved = null;
    }
    if (!saved) {
      setSessionId(null);
      setRestored(true);
      return;
    }
    setSessionId(saved);
    api
      .get(`/ai/chat/${saved}`)
      .then((res) => {
        const hist = (res.data.messages || []).map((m) => ({ role: m.role, content: m.content, at: m.at, isDemo: m.provider === 'demo' }));
        setMessages(hist);
      })
      .catch(() => {
        setSessionId(null);
        try {
          window.sessionStorage.removeItem(storageKey);
        } catch {
          /* ignore */
        }
      })
      .finally(() => setRestored(true));
  }, [storageKey, user]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => inputRef.current?.focus(), 220);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open]);

  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open]);

  const resetChat = () => {
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    setSessionId(null);
    setMessages([]);
    setSuggestions(DEFAULT_SUGGESTIONS);
    setNotice('');
    setError('');
    inputRef.current?.focus();
  };

  const send = useCallback(
    async (raw) => {
      const text = String(raw ?? input).trim();
      if (!text || sending) return;
      setError('');
      setInput('');
      setMessages((list) => [...list, { role: 'user', content: text, at: new Date().toISOString() }]);
      setSending(true);
      try {
        const res = await api.post('/ai/chat', { message: text, sessionId: sessionId || undefined, pageContext: location.pathname });
        const data = res.data;
        setSessionId(data.sessionId);
        try {
          window.sessionStorage.setItem(storageKey, data.sessionId);
        } catch {
          /* ignore */
        }
        setMessages((list) => [...list, { role: 'assistant', content: data.reply, at: new Date().toISOString(), isDemo: data.isDemo, provider: data.provider }]);
        setSuggestions(data.suggestions?.length ? data.suggestions : DEFAULT_SUGGESTIONS);
        setNotice(data.notice || '');
      } catch (e) {
        setError(e.message || 'The assistant could not reply. Please try again.');
      } finally {
        setSending(false);
      }
    },
    [input, sending, sessionId, location.pathname, storageKey],
  );

  const demo = mode?.demo !== false;

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.div
            className="chat-panel"
            role="dialog"
            aria-label="WearAgain assistant"
            initial={{ opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          >
            <div className="chat-panel__head">
              <span className="chat-panel__avatar" aria-hidden="true">
                <Sparkles size={18} />
              </span>
              <div className="grow">
                <strong>The Threadline</strong>
                <div className="row" style={{ gap: 6, marginTop: 3 }}>
                  {demo ? <DemoPill tone="marigold">Demo guide · FAQ + your data</DemoPill> : <Badge tone="sage">{mode?.model || 'Gemini'}</Badge>}
                </div>
              </div>
              <button type="button" className="icon-btn icon-btn--bordered" style={{ width: 34, height: 34 }} onClick={resetChat} title="Start a new conversation" aria-label="Start a new conversation">
                <RotateCcw size={15} />
              </button>
              <button type="button" className="icon-btn icon-btn--bordered" style={{ width: 34, height: 34 }} onClick={() => setOpen(false)} aria-label="Close assistant">
                <X size={16} />
              </button>
            </div>

            <div className="chat-panel__body" ref={bodyRef}>
              {!restored ? (
                <div className="chat-panel__loading">Loading conversation…</div>
              ) : messages.length === 0 ? (
                <div className="chat-panel__intro">
                  <p className="chat-panel__hello">
                    Hello{user ? `, ${user.name.split(' ')[0]}` : ''} — I can explain how WearAgain works and look up <em>your</em> donations.
                  </p>
                  <p className="chat-panel__fine">
                    {demo
                      ? "Gemini isn't configured, so I answer from WearAgain's built-in guide and live database records. I never guess a status."
                      : 'Powered by Gemini with live WearAgain data. I only state statuses that come from the database.'}
                  </p>
                </div>
              ) : (
                messages.map((m, i) => (
                  <div key={`${m.at}-${i}`} className={`chat-msg chat-msg--${m.role}`}>
                    <div className="chat-msg__bubble">{m.content}</div>
                    {m.role === 'assistant' && m.isDemo ? <span className="chat-msg__tag">Built-in guide</span> : null}
                  </div>
                ))
              )}
              {sending ? (
                <div className="chat-msg chat-msg--assistant">
                  <div className="chat-msg__bubble chat-msg__bubble--typing" aria-label="Assistant is typing">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ) : null}
              {error ? <div className="chat-msg__error">{error}</div> : null}
            </div>

            {messages.length > 0 && suggestions?.length ? (
              <div className="chat-panel__suggest">
                {suggestions.slice(0, 3).map((s) => (
                  <button key={s} type="button" className="chip chip--button" onClick={() => send(s)} disabled={sending}>
                    {s}
                  </button>
                ))}
              </div>
            ) : null}

            <form
              className="chat-panel__form"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <input
                ref={inputRef}
                className="input chat-panel__input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about donating, matching, pickups…"
                maxLength={1000}
                aria-label="Message the assistant"
              />
              <button type="submit" className="chat-panel__send" disabled={!input.trim() || sending} aria-label="Send message">
                <ArrowUp size={18} />
              </button>
            </form>
            <div className="chat-panel__foot">
              {notice || (demo ? "Demo assistant: answers come from a built-in guide, not a live language model." : 'Replies are generated by AI using live platform data — always double-check important details.')}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <motion.button
        type="button"
        className={`chat-fab ${open ? 'chat-fab--open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close WearAgain assistant' : 'Ask the WearAgain assistant'}
        aria-expanded={open}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
      >
        {open ? <X size={22} /> : <MessageCircle size={24} />}
        {!open ? <span className="chat-fab__ping" aria-hidden="true" /> : null}
      </motion.button>
    </>
  );
}
