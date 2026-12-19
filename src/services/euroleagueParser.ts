import { CompetitionId, GameFixture } from '../types';
import { normalizeMatchText } from '../utils/teamMatcher';

interface RawEuroleagueTeam {
  code?: string;
  name?: string;
  abbreviatedName?: string;
  alias?: string;
}

interface RawEuroleagueGame {
  gameCode?: number | string;
  id?: string;
  date?: string;
  utcDate?: string;
  round?: number | string;
  roundName?: string;
  venue?: {
    name?: string;
  } | string;
  home?: RawEuroleagueTeam;
  away?: RawEuroleagueTeam;
  local?: RawEuroleagueTeam;
  road?: RawEuroleagueTeam;
}

/**
 * Normalizes known European club names to display proper Lithuanian diacritics.
 */
function prettifyEuropeanTeamName(rawName: string): string {
  const norm = normalizeMatchText(rawName);
  if (norm.includes('zalgiris')) return 'Žalgiris Kaunas';
  if (norm.includes('lietkabelis')) return '7bet-Lietkabelis Panevėžys';
  if (norm.includes('wolves')) return 'Wolves Twinsbet Vilnius';
  if (norm.includes('rytas')) return 'Rytas Vilnius';
  if (norm.includes('fenerbahce')) return 'Fenerbahçe Beko';
  return rawName.trim();
}

export function getActiveEuroleagueSeasonYear(now: Date = new Date()): number {
  // Basketball season starts in September/October (month index >= 8)
  return now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
}

export function parseEuroleagueGamesPayload(
  payload: unknown,
  competition: Extract<CompetitionId, 'EUROLEAGUE' | 'EUROCUP'>
): GameFixture[] {
  if (!payload || typeof payload !== 'object') return [];

  const root = payload as { data?: unknown[]; games?: unknown[] };
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray(root.data)
      ? root.data
      : Array.isArray(root.games)
        ? root.games
        : [];

  const fixtures: GameFixture[] = [];

  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const game = item as RawEuroleagueGame;

    const rawDate = game.utcDate ?? game.date;
    if (!rawDate) continue;
    const parsedDate = new Date(rawDate);
    if (Number.isNaN(parsedDate.getTime())) continue;

    const homeObj = game.home ?? game.local;
    const awayObj = game.away ?? game.road;
    const rawHomeName = homeObj?.name ?? homeObj?.abbreviatedName;
    const rawAwayName = awayObj?.name ?? awayObj?.abbreviatedName;

    if (!rawHomeName || !rawAwayName) continue;

    const homeTeam = prettifyEuropeanTeamName(rawHomeName);
    const awayTeam = prettifyEuropeanTeamName(rawAwayName);
    const homeAbbr = (homeObj?.code ?? homeObj?.alias)?.toUpperCase();
    const awayAbbr = (awayObj?.code ?? awayObj?.alias)?.toUpperCase();
    const venue =
      typeof game.venue === 'string' ? game.venue : game.venue?.name;
    const round =
      game.roundName ?? (game.round !== undefined ? `Round ${game.round}` : undefined);

    fixtures.push({
      id: `${competition.toLowerCase()}-${game.gameCode ?? game.id ?? parsedDate.toISOString()}-${homeAbbr ?? homeTeam}-${awayAbbr ?? awayTeam}`.toLowerCase(),
      competition,
      homeTeam,
      awayTeam,
      homeAbbr,
      awayAbbr,
      tipOffIso: parsedDate.toISOString(),
      venue,
      round,
      source: competition === 'EUROLEAGUE' ? 'euroleague-feed' : 'eurocup-feed',
      sourceName:
        competition === 'EUROLEAGUE' ? 'EuroLeague Public Feed' : 'EuroCup Public Feed',
      matchedTeamIds: [],
      matchedKeywords: [],
      rawSummary: `${homeTeam} vs ${awayTeam}`,
    });
  }

  return fixtures;
}

export async function fetchEuroleagueCompetitionSchedule(
  competition: Extract<CompetitionId, 'EUROLEAGUE' | 'EUROCUP'>,
  timeoutMs: number = 10000
): Promise<GameFixture[]> {
  const compCode = competition === 'EUROLEAGUE' ? 'E' : 'U';
  const seasonYear = getActiveEuroleagueSeasonYear();
  const seasonCode = `${compCode}${seasonYear}`;

  const endpoints = [
    `https://feeds.incrowdsports.com/provider/euroleague-feeds/v2/competitions/${compCode}/seasons/${seasonCode}/games?limit=400`,
    `https://api-live.euroleague.net/v2/competitions/${compCode}/seasons/${seasonCode}/games`,
  ];

  let lastError: Error | null = null;

  for (const url of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'TipOffBasketballApp/1.0',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${competition} feed`);
      }

      const json: unknown = await response.json();
      const parsed = parseEuroleagueGamesPayload(json, competition);
      if (parsed.length > 0) {
        return parsed;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastError) {
    throw lastError;
  }
  return [];
}
