/**
 * Timezone-safe YYYY-MM-DD date utilities.
 * Uses pure calendar arithmetic to avoid UTC/local midnight shifts.
 */

export function todayISO(timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to local clock
  }
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function currentTimeHHMM(timeZone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(new Date());
    const h = parts.find((p) => p.type === 'hour')?.value;
    const m = parts.find((p) => p.type === 'minute')?.value;
    if (h && m) return `${h}:${m}`;
  } catch {
    // ignore
  }
  const now = new Date();
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function pad(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

export function parseISODate(iso: string): { y: number; m: number; d: number } {
  const [yStr, mStr, dStr] = iso.slice(0, 10).split('-');
  return {
    y: Number(yStr) || 2026,
    m: Number(mStr) || 1,
    d: Number(dStr) || 1,
  };
}

export function toISODate(y: number, m: number, d: number): string {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseISODate(iso);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return toISODate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function addMonths(iso: string, months: number, clampDay?: number): string {
  const { y, m, d } = parseISODate(iso);
  const targetTotal = y * 12 + (m - 1) + months;
  const ty = Math.floor(targetTotal / 12);
  const tm = (targetTotal % 12) + 1;
  const maxD = daysInMonth(ty, tm);
  const td = Math.min(clampDay ?? d, maxD);
  return toISODate(ty, tm, td);
}

export function diffDays(fromISO: string, toISO: string): number {
  const a = parseISODate(fromISO);
  const b = parseISODate(toISO);
  const t1 = Date.UTC(a.y, a.m - 1, a.d);
  const t2 = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((t2 - t1) / 86400000);
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function startOfMonth(ym: string): string {
  return `${ym.slice(0, 7)}-01`;
}

export function endOfMonth(ym: string): string {
  const [y, m] = ym.slice(0, 7).split('-').map(Number);
  return toISODate(y, m, daysInMonth(y, m));
}

export function shiftMonthKey(ym: string, delta: number): string {
  const [y, m] = ym.slice(0, 7).split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  return `${ty}-${pad(tm)}`;
}

export function dueDateForMonth(ym: string, dayOfMonth: number): string {
  const [y, m] = ym.slice(0, 7).split('-').map(Number);
  const clamped = Math.min(Math.max(1, dayOfMonth), daysInMonth(y, m));
  return toISODate(y, m, clamped);
}

/**
 * If payday (e.g. 28th) falls on Saturday or Sunday, shifts to the preceding Friday.
 */
export function paydayForMonth(ym: string, dayOfMonth = 28): string {
  const raw = dueDateForMonth(ym, dayOfMonth);
  const { y, m, d } = parseISODate(raw);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun, 6=Sat
  if (dow === 6) return addDays(raw, -1);
  if (dow === 0) return addDays(raw, -2);
  return raw;
}

export function nextOccurrenceFromDay(fromISO: string, dayOfMonth: number): string {
  const { y, m, d } = parseISODate(fromISO);
  const thisMonthDay = Math.min(Math.max(1, dayOfMonth), daysInMonth(y, m));
  if (thisMonthDay >= d) return toISODate(y, m, thisMonthDay);
  const nextYm = shiftMonthKey(`${y}-${pad(m)}`, 1);
  return dueDateForMonth(nextYm, dayOfMonth);
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatShortDate(iso?: string): string {
  if (!iso) return 'Not entered';
  const { m, d } = parseISODate(iso);
  return `${d} ${SHORT_MONTHS[(m - 1) % 12]}`;
}

export function formatDateWithYear(iso?: string): string {
  if (!iso) return 'Not entered';
  const { y, m, d } = parseISODate(iso);
  return `${d} ${SHORT_MONTHS[(m - 1) % 12]} ${y}`;
}

export function formatMonthYear(ymOrIso: string): string {
  const [y, m] = ymOrIso.slice(0, 7).split('-').map(Number);
  return `${SHORT_MONTHS[((m || 1) - 1) % 12]} ${y}`;
}

export function formatFullMonthYear(ymOrIso: string): string {
  const [y, m] = ymOrIso.slice(0, 7).split('-').map(Number);
  return `${FULL_MONTHS[((m || 1) - 1) % 12]} ${y}`;
}

export function formatTime12(hhmm?: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 || 12;
  return `${h12}:${pad(m)} ${suffix}`;
}

export function formatRelativeDay(iso: string, today: string): string {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff <= 6) return `In ${diff} days`;
  if (diff < -1) return `${Math.abs(diff)}d overdue`;
  return formatShortDate(iso);
}

export function formatTimestampLocal(isoTimestamp: string, timeZone = 'Asia/Kolkata'): string {
  try {
    const dt = new Date(isoTimestamp);
    if (Number.isNaN(dt.getTime())) return isoTimestamp;
    return new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return isoTimestamp;
  }
}

export function daysSince(isoTimestamp: string): number {
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return 0;
  return Math.floor((Date.now() - dt.getTime()) / 86400000);
}

/**
 * Generates a 7-column calendar grid (Mon-Sun) for a given YYYY-MM month key.
 */
export function buildCalendarGrid(ym: string): { date: string; inMonth: boolean }[] {
  const [y, m] = ym.slice(0, 7).split('-').map(Number);
  const firstDow = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=Sun..6=Sat
  const offset = (firstDow + 6) % 7; // Mon=0..Sun=6
  const totalDays = daysInMonth(y, m);
  const start = addDays(toISODate(y, m, 1), -offset);
  const totalCells = Math.ceil((offset + totalDays) / 7) * 7;
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < totalCells; i++) {
    const d = addDays(start, i);
    cells.push({ date: d, inMonth: d.slice(0, 7) === ym.slice(0, 7) });
  }
  return cells;
}
