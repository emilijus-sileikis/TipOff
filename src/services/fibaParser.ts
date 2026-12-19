import { CompetitionId, GameFixture } from '../types';
import { normalizeMatchText } from '../utils/teamMatcher';

const BCL_SCHEDULE_URL = 'https://www.championsleague.basketball/en/games';
const FIBA_NATIONAL_URLS = [
  'https://www.fiba.basketball/en/events/fiba-basketball-world-cup-2027-european-qualifiers/games',
];

interface RawFibaTeam {
  code?: string;
  officialName?: string;
  shortName?: string;
}

interface RawFibaGame {
  gameId?: number | string;
  gameName?: string;
  teamA?: RawFibaTeam;
  teamB?: RawFibaTeam;
  venueName?: string;
  hostCity?: string;
  hostCountry?: string;
  gameDateTime?: string;
  gameDateTimeUTC?: string;
  hasTimeGameDateTime?: boolean;
  isPostponed?: boolean;
  groupPairingCode?: string;
  roundCode?: string;
}

function prettifyFibaTeamName(
  rawName: string,
  competition: Extract<CompetitionId, 'BCL' | 'FIBA'>
): string {
  const trimmed = rawName.trim();
  const norm = normalizeMatchText(trimmed);

  if (competition === 'BCL') {
    if (norm.includes('rytas')) return 'Rytas Vilnius';
    if (norm.includes('juventus') && norm.includes('utena')) {
      return 'Uniclub Bet-Juventus Utena';
    }
    if (norm.includes('unicaja')) return 'Unicaja Málaga';
    if (norm.includes('tenerife')) return 'La Laguna Tenerife';
    if (norm.includes('galatasaray')) return 'Galatasaray Ekmas';
    if (norm === 'aek' || norm.includes('aek betsson')) return 'AEK Athens';
    return trimmed;
  }

  // National teams: keep clean country name
  if (norm === 'lithuania') return 'Lithuania National Team';
  if (norm === 'latvia') return 'Latvia National Team';
  if (norm === 'serbia') return 'Serbia National Team';
  if (norm === 'greece') return 'Greece National Team';
  if (norm === 'spain') return 'Spain National Team';
  if (norm === 'france') return 'France National Team';
  if (norm === 'germany') return 'Germany National Team';
  if (norm === 'usa' || norm === 'united states') return 'USA National Team';
  return trimmed;
}

function parseFibaUtcIso(rawUtc?: string, rawLocal?: string): string | null {
  const candidate = (rawUtc || rawLocal || '').trim();
  if (!candidate) return null;

  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(candidate);
  const normalized = hasZone ? candidate : `${candidate}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Extracts official FIBA game JSON objects embedded in server-rendered
 * championsleague.basketball and fiba.basketball schedule pages.
 */
export function parseFibaEmbeddedGames(
  html: string,
  competition: Extract<CompetitionId, 'BCL' | 'FIBA'>,
  sourceName: string
): GameFixture[] {
  if (!html) return [];

  // Next.js App Router RSC chunks escape double quotes as \"
  const unescaped = html.replace(/\\"/g, '"');
  const fixtures: GameFixture[] = [];
  const seenIds = new Set<string>();

  let pos = 0;
  const marker = '{"gameId":';

  while (true) {
    const idx = unescaped.indexOf(marker, pos);
    if (idx === -1) break;

    let depth = 0;
    let inStr = false;
    let escaped = false;
    let end = -1;
    const limit = Math.min(unescaped.length, idx + 8000);

    for (let i = idx; i < limit; i++) {
      const ch = unescaped[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        continue;
      }
      if (inStr) continue;

      if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          end = i + 1;
          break;
        }
      }
    }

    pos = end !== -1 ? end : idx + marker.length;
    if (end === -1) continue;

    try {
      const raw = JSON.parse(unescaped.slice(idx, end)) as RawFibaGame;
      if (!raw.gameId || !raw.teamA || !raw.teamB) continue;

      const gameKey = String(raw.gameId);
      if (seenIds.has(gameKey)) continue;

      const rawHome = raw.teamA.officialName ?? raw.teamA.shortName;
      const rawAway = raw.teamB.officialName ?? raw.teamB.shortName;
      if (!rawHome || !rawAway) continue;

      const tipOffIso = parseFibaUtcIso(raw.gameDateTimeUTC, raw.gameDateTime);
      if (!tipOffIso) continue;

      seenIds.add(gameKey);

      const homeTeam = prettifyFibaTeamName(rawHome, competition);
      const awayTeam = prettifyFibaTeamName(rawAway, competition);
      const venueParts = [raw.venueName, raw.hostCity]
        .map((v) => v?.trim())
        .filter(Boolean);
      const venue = venueParts.length > 0 ? venueParts.join(', ') : undefined;

      fixtures.push({
        id: `${competition.toLowerCase()}-fiba-${gameKey}`,
        competition,
        homeTeam,
        awayTeam,
        homeAbbr: raw.teamA.code?.toUpperCase(),
        awayAbbr: raw.teamB.code?.toUpperCase(),
        tipOffIso,
        venue,
        round:
          competition === 'BCL'
            ? 'Basketball Champions League'
            : 'FIBA World Cup Qualifiers',
        source: competition === 'BCL' ? 'bcl-official' : 'fiba-official',
        sourceName,
        matchedTeamIds: [],
        matchedKeywords: [],
        rawSummary: `${homeTeam} vs ${awayTeam}`,
      });
    } catch {
      // Skip malformed partial JSON fragment
    }
  }

  return fixtures;
}

async function fetchFibaPage(
  url: string,
  competition: Extract<CompetitionId, 'BCL' | 'FIBA'>,
  sourceName: string,
  timeoutMs: number = 12000
): Promise<GameFixture[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${sourceName}`);
    }

    const html = await response.text();
    return parseFibaEmbeddedGames(html, competition, sourceName);
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBclSchedule(
  timeoutMs: number = 12000
): Promise<GameFixture[]> {
  return fetchFibaPage(
    BCL_SCHEDULE_URL,
    'BCL',
    'BCL (championsleague.basketball)',
    timeoutMs
  );
}

export async function fetchFibaNationalTeamsSchedule(
  timeoutMs: number = 12000
): Promise<GameFixture[]> {
  const results = await Promise.allSettled(
    FIBA_NATIONAL_URLS.map((url) =>
      fetchFibaPage(url, 'FIBA', 'FIBA (fiba.basketball)', timeoutMs)
    )
  );

  const combined: GameFixture[] = [];
  let firstError: Error | null = null;

  for (const res of results) {
    if (res.status === 'fulfilled') {
      combined.push(...res.value);
    } else if (!firstError) {
      firstError =
        res.reason instanceof Error
          ? res.reason
          : new Error(String(res.reason));
    }
  }

  if (combined.length === 0 && firstError) {
    throw firstError;
  }

  return combined;
}
