import { LKL_ABBREVIATION_MAP } from '../constants/teams';
import { GameFixture } from '../types';
import { convertZonedDateTimeToUtcIso } from '../utils/dateUtils';
import { normalizeMatchText } from '../utils/teamMatcher';

const LKL_ENDPOINTS = [
  'https://lkl.lt/tvarkarastis',
  'https://lkl.lt/en/schedule',
  'https://lkl.lt/',
];

const LITHUANIAN_AND_ENGLISH_MONTHS: Record<string, number> = {
  // English
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
  // Lithuanian (nominative + genitive forms used on lkl.lt, ASCII-folded)
  saus: 1, sausis: 1, sausio: 1,
  vas: 2, vasaris: 2, vasario: 2,
  kov: 3, kovas: 3, kovo: 3,
  bal: 4, balandis: 4, balandzio: 4,
  geg: 5, geguze: 5, geguzes: 5,
  birz: 6, birzelis: 6, birzelio: 6,
  liep: 7, liepa: 7, liepos: 7,
  rugp: 8, rugpjutis: 8, rugpjucio: 8,
  rugs: 9, rugsejis: 9, rugsejo: 9,
  spal: 10, spalis: 10, spalio: 10,
  lapk: 11, lapkritis: 11, lapkricio: 11,
  gruod: 12, gruodis: 12, gruodzio: 12,
};

interface KnownLklTeam {
  abbr: string;
  fullName: string;
  tokens: string[];
}

const KNOWN_LKL_TEAMS: KnownLklTeam[] = [
  { abbr: 'ŽAL', fullName: 'Žalgiris Kaunas', tokens: ['zalgiris', 'zal'] },
  { abbr: 'RYT', fullName: 'Rytas Vilnius', tokens: ['rytas', 'ryt'] },
  { abbr: 'WOL', fullName: 'Wolves Twinsbet Vilnius', tokens: ['wolves', 'wol'] },
  { abbr: 'LIE', fullName: '7bet-Lietkabelis Panevėžys', tokens: ['lietkabelis', 'lie', 'lkb'] },
  { abbr: 'NEP', fullName: 'Neptūnas Klaipėda', tokens: ['neptunas', 'nep'] },
  { abbr: 'JUV', fullName: 'Uniclub Bet-Juventus Utena', tokens: ['juventus', 'juv'] },
  { abbr: 'ŠIA', fullName: 'Šiauliai', tokens: ['siauliai', 'sia'] },
  { abbr: 'NEV', fullName: 'Nevėžis-Optibet Kėdainiai', tokens: ['nevezis', 'nev'] },
  { abbr: 'JON', fullName: 'CBet Jonava', tokens: ['jonava', 'jon'] },
  { abbr: 'GAR', fullName: 'Gargždai', tokens: ['gargzdai', 'gar'] },
  { abbr: 'MAŽ', fullName: 'M Basket-Delamode Mažeikiai', tokens: ['mazeikiai', 'm basket', 'maz', 'mbm'] },
];

export function resolveLklTeamName(raw: string): { name: string; abbr?: string } {
  const trimmed = raw.trim();
  const upper = trimmed.toUpperCase();
  if (LKL_ABBREVIATION_MAP[upper]) {
    const match = KNOWN_LKL_TEAMS.find((t) => t.fullName === LKL_ABBREVIATION_MAP[upper]);
    return { name: LKL_ABBREVIATION_MAP[upper], abbr: match?.abbr ?? upper };
  }

  const norm = normalizeMatchText(trimmed);
  for (const team of KNOWN_LKL_TEAMS) {
    if (team.tokens.some((tok) => (tok.length <= 3 ? norm === tok : norm.includes(tok)))) {
      return { name: team.fullName, abbr: team.abbr };
    }
  }

  return { name: trimmed };
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&ndash;|&mdash;/gi, '-')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(parseInt(num, 10)));
}

function stripHtmlTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, '\n')
      .replace(/<style[\s\S]*?<\/style>/gi, '\n')
      .replace(/<\/(?:div|tr|li|p|h[1-6]|section|article|td|span|a)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  );
}

/**
 * Extracts a YYYY-MM-DD date from either ISO date, DD.MM.YYYY, "Gruodžio 20", or "Dec 20".
 */
function parseDateHint(
  line: string,
  referenceDate: Date
): { year: number; month: number; day: number } | null {
  // 2026-12-20 or 2026.12.20 or 2026/12/20
  const isoMatch = line.match(/\b(20\d{2})[-./](\d{1,2})[-./](\d{1,2})\b/);
  if (isoMatch) {
    return {
      year: parseInt(isoMatch[1], 10),
      month: parseInt(isoMatch[2], 10),
      day: parseInt(isoMatch[3], 10),
    };
  }

  // 20.12.2026
  const dmyMatch = line.match(/\b(\d{1,2})\.(\d{1,2})\.(20\d{2})\b/);
  if (dmyMatch) {
    return {
      year: parseInt(dmyMatch[3], 10),
      month: parseInt(dmyMatch[2], 10),
      day: parseInt(dmyMatch[1], 10),
    };
  }

  // Month name + day (e.g., "December 20", "Gruodžio 20", "20 Dec")
  const norm = normalizeMatchText(line);
  const tokens = norm.split(' ');
  for (let i = 0; i < tokens.length; i++) {
    const monthNum = LITHUANIAN_AND_ENGLISH_MONTHS[tokens[i]];
    if (!monthNum) continue;

    const nextNum = i + 1 < tokens.length ? parseInt(tokens[i + 1], 10) : NaN;
    const prevNum = i > 0 ? parseInt(tokens[i - 1], 10) : NaN;
    const day =
      !Number.isNaN(nextNum) && nextNum >= 1 && nextNum <= 31
        ? nextNum
        : !Number.isNaN(prevNum) && prevNum >= 1 && prevNum <= 31
          ? prevNum
          : NaN;

    if (!Number.isNaN(day)) {
      let year = referenceDate.getFullYear();
      const refMonth = referenceDate.getMonth() + 1;
      // Handle December -> January rollover
      if (refMonth >= 11 && monthNum <= 2) year += 1;
      if (refMonth <= 2 && monthNum >= 11) year -= 1;
      return { year, month: monthNum, day };
    }
  }

  return null;
}

/**
 * Strategy 1: Parse embedded JSON fixture objects if lkl.lt exposes structured JSON in scripts.
 */
function extractFixturesFromEmbeddedJson(html: string): GameFixture[] {
  const fixtures: GameFixture[] = [];

  // Match JSON objects containing home/away team fields + date/time
  const jsonBlockRegex =
    /\{[^{}]*"(?:home_team|homeTeam|team1)"\s*:\s*"([^"]+)"[^{}]*"(?:away_team|awayTeam|team2)"\s*:\s*"([^"]+)"[^{}]*"(?:match_date|date|start_time|startDate)"\s*:\s*"([^"]+)"[^{}]*\}/gi;

  let match: RegExpExecArray | null;
  while ((match = jsonBlockRegex.exec(html)) !== null) {
    const home = resolveLklTeamName(match[1]);
    const away = resolveLklTeamName(match[2]);
    const rawDate = match[3].trim();

    let tipOffIso: string | null = null;
    if (/Z$|[+-]\d{2}:?\d{2}$/.test(rawDate)) {
      const parsed = new Date(rawDate);
      if (!Number.isNaN(parsed.getTime())) tipOffIso = parsed.toISOString();
    } else {
      const m = rawDate.match(/(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
      if (m) {
        tipOffIso = convertZonedDateTimeToUtcIso(
          parseInt(m[1], 10),
          parseInt(m[2], 10),
          parseInt(m[3], 10),
          parseInt(m[4], 10),
          parseInt(m[5], 10),
          0,
          'Europe/Vilnius'
        );
      }
    }

    if (tipOffIso && home.name !== away.name) {
      fixtures.push({
        id: `lkl-${tipOffIso}-${home.abbr ?? home.name}-${away.abbr ?? away.name}`.toLowerCase(),
        competition: 'LKL',
        homeTeam: home.name,
        awayTeam: away.name,
        homeAbbr: home.abbr,
        awayAbbr: away.abbr,
        tipOffIso,
        source: 'lkl',
        sourceName: 'lkl.lt',
        matchedTeamIds: [],
        matchedKeywords: [],
        rawSummary: `${home.name} vs ${away.name}`,
      });
    }
  }

  return fixtures;
}

/**
 * Finds all recognized LKL teams appearing in order inside a chunk of text.
 */
function findLklTeamsInText(text: string): KnownLklTeam[] {
  const norm = normalizeMatchText(text);
  if (!norm) return [];

  const hits: { index: number; team: KnownLklTeam }[] = [];
  for (const team of KNOWN_LKL_TEAMS) {
    let bestIndex = -1;
    for (const token of team.tokens) {
      const regex =
        token.length <= 3
          ? new RegExp(`(?:^|\\s|-)${token}(?:$|\\s|-)`, 'i')
          : new RegExp(token, 'i');
      const m = regex.exec(norm);
      if (m && (bestIndex === -1 || m.index < bestIndex)) {
        bestIndex = m.index;
      }
    }
    if (bestIndex !== -1) {
      hits.push({ index: bestIndex, team });
    }
  }

  hits.sort((a, b) => a.index - b.index);
  return hits.map((h) => h.team);
}

/**
 * Pure HTML parser for lkl.lt schedule pages.
 * Extracts upcoming fixture dates, Europe/Vilnius tip-off times, and team abbreviations/names.
 */
export function parseLklHtml(
  html: string,
  referenceDate: Date = new Date()
): GameFixture[] {
  if (!html) return [];

  // Strategy 1: Embedded structured JSON
  const jsonFixtures = extractFixturesFromEmbeddedJson(html);
  if (jsonFixtures.length > 0) {
    return jsonFixtures;
  }

  // Strategy 2: Clean text-stream scan grouped by date headers & match rows
  const plainLines = stripHtmlTags(html)
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const fixtures: GameFixture[] = [];
  const seenKeys = new Set<string>();

  let currentDate: { year: number; month: number; day: number } | null = null;
  let pendingTime: { hour: number; minute: number } | null = null;
  let pendingTeams: KnownLklTeam[] = [];
  let pendingVenue: string | undefined;

  const flushMatchIfReady = () => {
    if (!currentDate || !pendingTime || pendingTeams.length < 2) return;
    const home = pendingTeams[0];
    const away = pendingTeams[1];
    if (home.abbr === away.abbr) return;

    const tipOffIso = convertZonedDateTimeToUtcIso(
      currentDate.year,
      currentDate.month,
      currentDate.day,
      pendingTime.hour,
      pendingTime.minute,
      0,
      'Europe/Vilnius'
    );

    const dedupeKey = `${tipOffIso}|${home.abbr}|${away.abbr}`;
    if (!seenKeys.has(dedupeKey)) {
      seenKeys.add(dedupeKey);
      fixtures.push({
        id: `lkl-${currentDate.year}${String(currentDate.month).padStart(2, '0')}${String(currentDate.day).padStart(2, '0')}-${home.abbr}-${away.abbr}`.toLowerCase(),
        competition: 'LKL',
        homeTeam: home.fullName,
        awayTeam: away.fullName,
        homeAbbr: home.abbr,
        awayAbbr: away.abbr,
        tipOffIso,
        venue: pendingVenue,
        source: 'lkl',
        sourceName: 'lkl.lt',
        matchedTeamIds: [],
        matchedKeywords: [],
        rawSummary: `${home.fullName} vs ${away.fullName}`,
      });
    }

    pendingTime = null;
    pendingTeams = [];
    pendingVenue = undefined;
  };

  for (const line of plainLines) {
    // Check if this line carries a date header
    const parsedDate = parseDateHint(line, referenceDate);
    if (parsedDate) {
      flushMatchIfReady();
      currentDate = parsedDate;
      pendingTime = null;
      pendingTeams = [];
      pendingVenue = undefined;
    }

    // Check for tip-off time HH:MM (ignore finished scores like "85 - 78")
    const timeMatch = line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (timeMatch) {
      // If we already had a complete match buffered, flush before starting next
      if (pendingTeams.length >= 2 && pendingTime) {
        flushMatchIfReady();
      }
      pendingTime = {
        hour: parseInt(timeMatch[1], 10),
        minute: parseInt(timeMatch[2], 10),
      };
    }

    // Check for arena / venue hint
    if (/\barena\b|\bsport(?:o|s)\s+(?:rūmai|rumai|salė|sale|centras)\b/i.test(line) && line.length < 80) {
      pendingVenue = line;
    }

    // Check for LKL teams on this line
    const teamsFound = findLklTeamsInText(line);
    for (const t of teamsFound) {
      if (!pendingTeams.some((existing) => existing.abbr === t.abbr)) {
        pendingTeams.push(t);
      }
      if (pendingTeams.length === 2 && currentDate && pendingTime) {
        flushMatchIfReady();
      }
    }
  }

  flushMatchIfReady();
  return fixtures;
}

export async function fetchLklSchedule(timeoutMs: number = 10000): Promise<GameFixture[]> {
  let lastError: Error | null = null;

  for (const url of LKL_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'lt-LT,lt;q=0.9,en-US;q=0.8,en;q=0.7',
          'User-Agent':
            'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} from ${url}`);
      }

      const html = await response.text();
      const parsed = parseLklHtml(html);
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
