import { LKL_ABBREVIATION_MAP } from '../constants/teams';
import { CompetitionId, FeedConfig, GameFixture } from '../types';
import { convertZonedDateTimeToUtcIso } from '../utils/dateUtils';

/**
 * Normalizes public calendar feed URLs, converting webcal:// and webcals:// to https://.
 */
export function normalizeIcsUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (/^webcals?:\/\//i.test(trimmed)) {
    return trimmed.replace(/^webcals?:\/\//i, 'https://');
  }
  return trimmed;
}

export function isValidFeedUrl(rawUrl: string): boolean {
  const normalized = normalizeIcsUrl(rawUrl);
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(normalized);
}

/**
 * Unfolds RFC 5545 folded lines (CRLF/LF followed by a single space or tab).
 */
function unfoldIcsLines(icsText: string): string[] {
  return icsText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses an iCalendar DTSTART/DTEND line into a UTC ISO string.
 * Supports:
 * - UTC timestamps: 20261220T180000Z
 * - TZID timestamps: DTSTART;TZID=Europe/Vilnius:20261220T190000
 * - Floating timestamps: 20261220T190000 (interpreted in local device timezone)
 * - All-day dates: VALUE=DATE:20261220 (defaults to 18:00 local time)
 */
export function parseIcsTimestamp(propertyParams: string, rawValue: string): string | null {
  const val = rawValue.trim();

  // Full date-time: YYYYMMDDTHHMMSS(Z?)
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (dtMatch) {
    const year = parseInt(dtMatch[1], 10);
    const month = parseInt(dtMatch[2], 10);
    const day = parseInt(dtMatch[3], 10);
    const hour = parseInt(dtMatch[4], 10);
    const minute = parseInt(dtMatch[5], 10);
    const second = dtMatch[6] ? parseInt(dtMatch[6], 10) : 0;
    const isUtc = Boolean(dtMatch[7]);

    if (isUtc) {
      return new Date(Date.UTC(year, month - 1, day, hour, minute, second)).toISOString();
    }

    const tzMatch = propertyParams.match(/TZID=([^;:]+)/i);
    if (tzMatch) {
      const tzid = tzMatch[1].replace(/^"|"$/g, '').trim();
      return convertZonedDateTimeToUtcIso(year, month, day, hour, minute, second, tzid);
    }

    // Floating time -> local device timezone
    return new Date(year, month - 1, day, hour, minute, second).toISOString();
  }

  // Date-only: YYYYMMDD
  const dateMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dateMatch) {
    const year = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const day = parseInt(dateMatch[3], 10);
    return new Date(year, month - 1, day, 18, 0, 0).toISOString();
  }

  return null;
}

function expandKnownAbbreviation(name: string): string {
  const cleaned = name.trim();
  const upper = cleaned.toUpperCase();
  return LKL_ABBREVIATION_MAP[upper] ?? cleaned;
}

/**
 * Strips common competition/round prefixes from calendar summaries before splitting home/away.
 */
function stripSummaryPrefix(summary: string): string {
  return summary
    .replace(/^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\s]+/gu, '')
    .replace(
      /^(?:Turkish Airlines\s+)?(?:EuroLeague|BKT\s+EuroCup|EuroCup|Basketball Champions League|BCL|Betsafe-LKL|LKL|FIBA\s+EuroBasket|EuroBasket|FIBA\s+World Cup(?:\s+Qualifiers)?|FIBA)\s*[:|\-–—]\s*/i,
      ''
    )
    .replace(/^Round\s+\d+\s*[:|\-–—]\s*/i, '')
    .replace(/\s*\((?:LKL|EuroLeague|EuroCup|BCL|FIBA|Friendly|Qualifier)[^)]*\)\s*$/i, '')
    .trim();
}

export function extractTeamsFromSummary(summary: string): {
  homeTeam: string;
  awayTeam: string;
} {
  const cleaned = stripSummaryPrefix(summary);

  // Away @ Home format (North American / some FIBA calendars)
  const atMatch = cleaned.match(/^(.+?)\s+@\s+(.+)$/);
  if (atMatch) {
    return {
      homeTeam: expandKnownAbbreviation(atMatch[2]),
      awayTeam: expandKnownAbbreviation(atMatch[1]),
    };
  }

  // Standard Home vs / v / - / – / — Away
  const separators = [
    /\s+vs\.?\s+/i,
    /\s+v\.?\s+/i,
    /\s+[-–—]\s+/,
    /\s+:\s+/,
  ];

  for (const sep of separators) {
    const parts = cleaned.split(sep).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return {
        homeTeam: expandKnownAbbreviation(parts[0]),
        awayTeam: expandKnownAbbreviation(parts[1]),
      };
    }
  }

  return {
    homeTeam: expandKnownAbbreviation(cleaned || summary.trim()),
    awayTeam: 'TBD',
  };
}

function detectCompetition(
  summary: string,
  description: string,
  fallback: CompetitionId
): CompetitionId {
  const hay = `${summary} ${description}`.toLowerCase();
  if (/\beuroleague\b/.test(hay)) return 'EUROLEAGUE';
  if (/\beurocup\b/.test(hay)) return 'EUROCUP';
  if (/\bchampions league\b|\bbcl\b/.test(hay)) return 'BCL';
  if (/\blkl\b|\bbetsafe-lkl\b/.test(hay)) return 'LKL';
  if (/\bfiba\b|\beurobasket\b|\bworld cup\b|\bnational team\b|\bqualifiers\b/.test(hay)) {
    return 'FIBA';
  }
  return fallback;
}

/**
 * Pure RFC 5545 .ics parser returning normalized GameFixture[].
 */
export function parseIcsContent(icsText: string, feed: FeedConfig): GameFixture[] {
  if (!icsText || !icsText.includes('BEGIN:VEVENT')) {
    return [];
  }

  const lines = unfoldIcsLines(icsText);
  const fixtures: GameFixture[] = [];

  let inEvent = false;
  let uid = '';
  let summary = '';
  let description = '';
  let location = '';
  let dtStartIso: string | null = null;
  let dtEndIso: string | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      description = '';
      location = '';
      dtStartIso = null;
      dtEndIso = null;
      continue;
    }

    if (line === 'END:VEVENT') {
      if (inEvent && summary && dtStartIso) {
        const { homeTeam, awayTeam } = extractTeamsFromSummary(summary);
        const competition = detectCompetition(summary, description, feed.competition);
        const stableId = uid
          ? `ics-${feed.id}-${uid}`
          : `ics-${feed.id}-${dtStartIso}-${homeTeam}-${awayTeam}`.toLowerCase();

        fixtures.push({
          id: stableId,
          competition,
          homeTeam,
          awayTeam,
          tipOffIso: dtStartIso,
          endIso: dtEndIso ?? undefined,
          venue: location || undefined,
          round: description ? description.slice(0, 80) : undefined,
          source: 'ics',
          sourceName: feed.name,
          matchedTeamIds: [],
          matchedKeywords: [],
          rawSummary: summary,
        });
      }
      inEvent = false;
      continue;
    }

    if (!inEvent) continue;

    const colonIndex = line.indexOf(':');
    if (colonIndex === -1) continue;

    const left = line.slice(0, colonIndex);
    const value = line.slice(colonIndex + 1);
    const semiIndex = left.indexOf(';');
    const propName = (semiIndex === -1 ? left : left.slice(0, semiIndex)).toUpperCase();
    const propParams = semiIndex === -1 ? '' : left.slice(semiIndex + 1);

    switch (propName) {
      case 'UID':
        uid = value.trim();
        break;
      case 'SUMMARY':
        summary = unescapeIcsText(value);
        break;
      case 'DESCRIPTION':
        description = unescapeIcsText(value);
        break;
      case 'LOCATION':
        location = unescapeIcsText(value);
        break;
      case 'DTSTART':
        dtStartIso = parseIcsTimestamp(propParams, value);
        break;
      case 'DTEND':
        dtEndIso = parseIcsTimestamp(propParams, value);
        break;
      default:
        break;
    }
  }

  return fixtures;
}

export async function fetchAndParseIcsFeed(
  feed: FeedConfig,
  timeoutMs: number = 10000
): Promise<GameFixture[]> {
  const url = normalizeIcsUrl(feed.url);
  if (!isValidFeedUrl(url)) {
    throw new Error(`Invalid feed URL: ${feed.url}`);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/calendar, text/plain, */*',
        'User-Agent': 'TipOffBasketballApp/1.0',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${feed.name}`);
    }

    const body = await response.text();
    if (!body.includes('VCALENDAR') && !body.includes('VEVENT')) {
      throw new Error('Response is not a valid .ics calendar feed');
    }

    return parseIcsContent(body, feed);
  } finally {
    clearTimeout(timer);
  }
}
