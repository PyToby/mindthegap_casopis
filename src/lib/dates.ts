export const DAY_MS = 86_400_000;
export const ISSUE_START = '2026-11-30';
export const PRAGUE_TZ = 'Europe/Prague';

const WEEKDAYS_CS = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];

function pragueParts(date: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: PRAGUE_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) parts[p.type] = p.value;
  return parts;
}

/** Convert a Prague local date-time string ("YYYY-MM-DDTHH:MM") to a UTC Date. */
export function pragueLocalToDate(local: string): Date {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return new Date(local);
  const [, y, mo, d, h = '00', mi = '00'] = m;
  const asUtc = Date.UTC(+y, +mo - 1, +d, +h, +mi);
  // Prague offset at that instant (ms difference between Prague wall clock and UTC).
  const probe = new Date(asUtc);
  const p = pragueParts(probe);
  const pragueAsUtc = Date.UTC(
    +p.year,
    +p.month - 1,
    +p.day,
    +p.hour,
    +p.minute,
    +p.second,
  );
  const offset = pragueAsUtc - probe.getTime();
  return new Date(asUtc - offset);
}

/** Format a UTC Date as Prague local ISO "YYYY-MM-DDTHH:MM". */
export function toPragueIso(date: Date): string {
  const p = pragueParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function pragueNowIso(): string {
  return toPragueIso(new Date());
}

export function pragueToday(): string {
  return toPragueIso(new Date()).slice(0, 10);
}

/** Midnight UTC for a "YYYY-MM-DD" day key. */
export function midnight(day: string): number {
  return Date.parse(day.slice(0, 10) + 'T00:00:00Z');
}

export function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function monday(day: string): string {
  const m = midnight(day);
  const wd = (new Date(m).getUTCDay() + 6) % 7;
  return isoDay(m - wd * DAY_MS);
}

export function addDays(day: string, n: number): string {
  return isoDay(midnight(day) + n * DAY_MS);
}

export function weekNo(day: string): number {
  const mon = monday(day);
  const year = isoDay(midnight(mon) + 3 * DAY_MS).slice(0, 4);
  const ref = midnight(monday(`${year}-01-04`));
  return 1 + Math.round((midnight(mon) - ref) / (7 * DAY_MS));
}

export function fmtDate(day: string): string {
  return day.slice(0, 10).split('-').reverse().join('. ');
}

export function weekdayCs(day: string): string {
  const wd = new Date(midnight(day)).getUTCDay();
  return WEEKDAYS_CS[(wd + 6) % 7];
}
