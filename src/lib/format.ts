import { createHash } from 'node:crypto';

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** 2026-12-07 -> 07-12-2026 */
export function fmtDate(date: Date): string {
  const [y, m, d] = isoDate(date).split('-');
  return `${d}-${m}-${y}`;
}

/** 2026-12-07 -> 12-2026 */
export function fmtMonth(date: Date): string {
  const [y, m] = isoDate(date).split('-');
  return `${m}-${y}`;
}

export function monthName(date: Date): string {
  return MONTHS[date.getUTCMonth()];
}

/** deterministic short hash for the log graph, derived from the entry id */
export function shortHash(id: string): string {
  return createHash('sha1').update(id).digest('hex').slice(0, 7);
}

export function plain(text: string): string {
  return text.replace(/[`*_]/g, '');
}

/** escape HTML, then render `inline code` spans */
export function inline(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

export function plural(n: number, one = 'commit', many = 'commits'): string {
  return `${n} ${n === 1 ? one : many}`;
}
