/**
 * Timezone-safe date/time utilities for TipOff (24-hour clock, local device timezone).
 */

export function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

export function formatHourMinute(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function formatLocalTime24h(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function getLocalDateKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '0000-00-00';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isSameLocalDay(a: Date | string, b: Date | string): boolean {
  return getLocalDateKey(a) === getLocalDateKey(b);
}

export function isTodayLocal(iso: string, now: Date = new Date()): boolean {
  return isSameLocalDay(iso, now);
}

export function isTomorrowLocal(iso: string, now: Date = new Date()): boolean {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return isSameLocalDay(iso, tomorrow);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDateSectionHeader(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Upcoming';
  const base = `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
  if (isTodayLocal(iso, now)) return `Today · ${base}`;
  if (isTomorrowLocal(iso, now)) return `Tomorrow · ${base}`;
  return base;
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${formatLocalTime24h(iso)}`;
}

export function formatRelativeCountdown(iso: string, now: Date = new Date()): string {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return '';
  const diffMs = target - now.getTime();
  const diffMin = Math.round(diffMs / 60000);

  if (diffMin <= 0 && diffMin > -135) {
    return diffMin > -10 ? 'Tip-off now' : 'Live / In progress';
  }
  if (diffMin <= -135) {
    return 'Finished';
  }
  if (diffMin < 60) {
    return `In ${diffMin}m`;
  }
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hours < 24) {
    return mins > 0 ? `In ${hours}h ${mins}m` : `In ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return `In ${days}d`;
}

/**
 * Computes EU DST active state for a UTC date (last Sunday of March 01:00 UTC
 * to last Sunday of October 01:00 UTC). Used as a deterministic fallback for
 * Europe/Vilnius (EET/EEST) and Central European timezones if Intl lacks TZ data.
 */
function isEuDstActiveUtc(year: number, monthIndex0: number, day: number, hourUtc: number): boolean {
  if (monthIndex0 < 2 || monthIndex0 > 9) return false;
  if (monthIndex0 > 2 && monthIndex0 < 9) return true;

  // Last Sunday of month (March = 2, October = 9)
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0));
  const lastSundayDate = lastDay.getUTCDate() - lastDay.getUTCDay();

  if (monthIndex0 === 2) {
    if (day > lastSundayDate) return true;
    if (day < lastSundayDate) return false;
    return hourUtc >= 1;
  }
  // October
  if (day < lastSundayDate) return true;
  if (day > lastSundayDate) return false;
  return hourUtc < 1;
}

function getFallbackTimezoneOffsetMinutes(
  timeZone: string,
  year: number,
  month: number,
  day: number,
  hour: number
): number | null {
  const tz = timeZone.trim().toLowerCase();
  const dst = isEuDstActiveUtc(year, month - 1, day, Math.max(0, hour - 2));

  if (
    tz === 'europe/vilnius' ||
    tz === 'europe/riga' ||
    tz === 'europe/tallinn' ||
    tz === 'europe/helsinki' ||
    tz === 'europe/athens' ||
    tz === 'eet' ||
    tz === 'eest'
  ) {
    return dst ? 180 : 120; // UTC+3 / UTC+2
  }
  if (
    tz === 'europe/berlin' ||
    tz === 'europe/madrid' ||
    tz === 'europe/paris' ||
    tz === 'europe/belgrade' ||
    tz === 'europe/rome' ||
    tz === 'europe/amsterdam' ||
    tz === 'cet' ||
    tz === 'cest'
  ) {
    return dst ? 120 : 60; // UTC+2 / UTC+1
  }
  if (tz === 'europe/london' || tz === 'gmt' || tz === 'utc' || tz === 'etc/utc') {
    if (tz === 'europe/london') return dst ? 60 : 0;
    return 0;
  }
  if (tz === 'europe/istanbul' || tz === 'asia/istanbul') {
    return 180; // Turkey permanent UTC+3
  }
  return null;
}

/**
 * Converts a wall-clock date/time in an IANA timezone (e.g. "Europe/Vilnius")
 * into an exact UTC ISO 8601 string.
 */
export function convertZonedDateTimeToUtcIso(
  year: number,
  month: number, // 1-12
  day: number,
  hour: number,
  minute: number,
  second: number = 0,
  timeZone: string = 'Europe/Vilnius'
): string {
  // First try Intl.DateTimeFormat for exact IANA timezone conversion
  try {
    const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    const parts = formatter.formatToParts(new Date(utcGuess));
    const getPart = (type: string): number => {
      const value = parts.find((p) => p.type === type)?.value;
      return value ? parseInt(value, 10) : 0;
    };

    const zonedHour = getPart('hour') === 24 ? 0 : getPart('hour');
    const asUtc = Date.UTC(
      getPart('year'),
      getPart('month') - 1,
      getPart('day'),
      zonedHour,
      getPart('minute'),
      getPart('second')
    );

    const offsetMs = asUtc - utcGuess;
    const exactUtcMs = utcGuess - offsetMs;
    const result = new Date(exactUtcMs);
    if (!Number.isNaN(result.getTime())) {
      return result.toISOString();
    }
  } catch {
    // Fall through to deterministic offset fallback
  }

  const fallbackOffsetMin = getFallbackTimezoneOffsetMinutes(timeZone, year, month, day, hour);
  if (fallbackOffsetMin !== null) {
    const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - fallbackOffsetMin * 60000;
    return new Date(utcMs).toISOString();
  }

  // Last resort: treat as device local wall-clock time
  return new Date(year, month - 1, day, hour, minute, second).toISOString();
}

export function getStartOfLocalToday(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
}

export function isWithinUpcomingWindow(
  iso: string,
  daysAhead: number = 14,
  now: Date = new Date()
): boolean {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return false;
  const start = getStartOfLocalToday(now).getTime();
  const end = start + (daysAhead + 1) * 24 * 60 * 60 * 1000;
  return ts >= start && ts < end;
}
