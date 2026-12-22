import mongoose from 'mongoose';
import { ApiError } from './errors.js';

/** Convert a date input to a Date at start of day, throwing a validation error otherwise. */
export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function isValidDate(value) {
  if (!value) return false;
  const d = new Date(value);
  return !Number.isNaN(d.getTime());
}

/**
 * Normalise a calendar date to 12:00 UTC so it represents the same calendar day
 * in essentially every timezone when displayed or stored.
 */
export function toCalendarDate(value) {
  const d = new Date(value);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0));
}

/** Whole calendar days from today (UTC) to the given date. Negative = in the past. */
export function calendarDaysFromToday(value) {
  const d = new Date(value);
  const now = new Date();
  const a = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const b = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((a - b) / 86400000);
}

/** Ensure an id param is a valid Mongo ObjectId. */
export function assertObjectId(id, label = 'resource') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw ApiError.notFound(`The requested ${label} was not found.`);
  }
}

export function haversineKm(a, b) {
  if (!a || !b) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Build a MongoDB date-range filter from from/to ISO strings. */
export function dateRange(from, to) {
  const range = {};
  if (from && isValidDate(from)) range.$gte = new Date(from);
  if (to && isValidDate(to)) {
    const end = new Date(to);
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return Object.keys(range).length ? range : null;
}

/** Last N months as [{ key: '2026-01', label: 'Jan', year, month, start, end }] oldest first. */
export function lastNMonths(n = 6, from = new Date()) {
  const months = [];
  const base = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1));
  for (let i = n - 1; i >= 0; i -= 1) {
    const start = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - i, 1));
    const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    months.push({
      key: `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`,
      label: start.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      fullLabel: start.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
      year: start.getUTCFullYear(),
      month: start.getUTCMonth() + 1,
      start,
      end,
    });
  }
  return months;
}

/** Generate a CSV string from rows (array of objects) and columns [{ key, label }]. */
export function toCsv(rows, columns) {
  const esc = (val) => {
    if (val === null || val === undefined) return '';
    const s = String(val);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = columns.map((c) => esc(c.label)).join(',');
  const body = rows.map((row) => columns.map((c) => esc(typeof c.value === 'function' ? c.value(row) : row[c.key])).join(','));
  return [header, ...body].join('\r\n');
}

/** Simple human readable slug. */
export function slugify(value = '') {
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Display label for a status key. */
export function titleCase(value = '') {
  return String(value)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function uniqueBy(arr, keyFn) {
  const seen = new Set();
  return arr.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Round to 1 decimal. */
export function round1(n) {
  return Math.round((Number(n) || 0) * 10) / 10;
}
