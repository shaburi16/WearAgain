const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toDate(value) {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(value, { year = true, month = 'short' } = {}) {
  const d = toDate(value);
  if (!d) return '—';
  const day = d.getDate();
  const mon = month === 'long' ? d.toLocaleString('en-IN', { month: 'long' }) : MONTHS[d.getMonth()];
  return `${day} ${mon}${year ? ` ${d.getFullYear()}` : ''}`;
}

export function formatDateTime(value) {
  const d = toDate(value);
  if (!d) return '—';
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${formatDate(d)} · ${h}:${m} ${ampm}`;
}

export function timeAgo(value) {
  const d = toDate(value);
  if (!d) return '—';
  const diff = Date.now() - d.getTime();
  const abs = Math.abs(diff);
  const future = diff < 0;
  const min = 60 * 1000;
  const hr = 60 * min;
  const day = 24 * hr;
  let text;
  if (abs < min) text = 'just now';
  else if (abs < hr) text = `${Math.round(abs / min)} min`;
  else if (abs < day) text = `${Math.round(abs / hr)} hr`;
  else if (abs < 30 * day) text = `${Math.round(abs / day)} day${Math.round(abs / day) === 1 ? '' : 's'}`;
  else text = formatDate(d, { year: d.getFullYear() !== new Date().getFullYear() });
  if (text === 'just now') return text;
  return future ? `in ${text}` : `${text} ago`;
}

/** The API stores calendar dates as UTC midnight; format them in UTC so they never shift a day. */
export function formatCalendarDate(value) {
  const d = toDate(value);
  if (!d) return '—';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatShortCalendarDate(value) {
  const d = toDate(value);
  if (!d) return '—';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function isoDate(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDays(days, from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + days);
  return d;
}

export function number(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value) || 0);
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${number(count)} ${Number(count) === 1 ? singular : plural}`;
}

export function initialsOf(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function scoreBand(score) {
  if (score >= 80) return { key: 'excellent', label: 'Excellent match' };
  if (score >= 65) return { key: 'strong', label: 'Strong match' };
  if (score >= 55) return { key: 'good', label: 'Good match' };
  if (score >= 25) return { key: 'fair', label: 'Possible match' };
  return { key: 'low', label: 'Weak match' };
}

export function titleCase(str = '') {
  return String(str)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function truncate(str = '', len = 120) {
  if (str.length <= len) return str;
  return `${str.slice(0, len - 1).trimEnd()}…`;
}

/** Date input min/max values for a pickup lead window. */
export function pickupDateBounds({ minLead = 1, maxLead = 30 } = {}) {
  return { min: isoDate(addDays(Math.max(0, minLead))), max: isoDate(addDays(maxLead)) };
}
