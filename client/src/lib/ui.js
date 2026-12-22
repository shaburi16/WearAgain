import { CalendarDays, MapPin, Package, Shirt } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '../components/ui/index.jsx';

const CATEGORY_META = {
  "Men's Clothing": { short: 'M', tone: 'sky' },
  "Women's Clothing": { short: 'W', tone: 'terracotta' },
  "Children's Clothing": { short: 'K', tone: 'marigold' },
  'Winter Wear': { short: 'WW', tone: 'plum' },
  Footwear: { short: 'F', tone: 'terracotta' },
  Accessories: { short: 'A', tone: 'marigold' },
  Other: { short: 'O', tone: '' },
};

export function categoryMeta(category = '') {
  if (CATEGORY_META[category]) return CATEGORY_META[category];
  return { short: String(category).slice(0, 2).toUpperCase() || 'IT', tone: '' };
}

export function fileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** 3-letter uppercase day/month tag, e.g. "22 DEC". */
export function dateTag(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`;
}

export { CalendarDays, MapPin, Package, Shirt };
