import { UPCOMING_WINDOW_DAYS } from '../constants/teams';
import {
  CachedSchedule,
  DataSourceSettings,
  FeedConfig,
  FeedFetchStatus,
  GameFixture,
} from '../types';
import { getLocalDateKey, isWithinUpcomingWindow } from '../utils/dateUtils';
import { applyTeamMatching, normalizeMatchText } from '../utils/teamMatcher';
import { buildDemoSchedule } from './demoSchedule';
import { fetchEuroleagueCompetitionSchedule } from './euroleagueParser';
import { fetchBclSchedule, fetchFibaNationalTeamsSchedule } from './fibaParser';
import { fetchAndParseIcsFeed } from './icsParser';
import { fetchLklSchedule } from './lklParser';
import { saveCachedSchedule } from './storage';

export interface FetchScheduleParams {
  selectedTeamIds: string[];
  customKeywords: string[];
  feeds: FeedConfig[];
  dataSourceSettings: DataSourceSettings;
}

/**
 * Deduplicates games that appear in multiple feeds (e.g. EuroLeague JSON + EuroLeague .ics)
 * on the same local date between the same pair of teams, preferring richer metadata.
 */
function deduplicateFixtures(fixtures: GameFixture[]): GameFixture[] {
  const map = new Map<string, GameFixture>();

  const sourcePriority: Record<GameFixture['source'], number> = {
    'euroleague-feed': 4,
    'eurocup-feed': 4,
    'bcl-official': 4,
    'fiba-official': 4,
    lkl: 3,
    ics: 2,
    demo: 1,
  };

  for (const fixture of fixtures) {
    const dateKey = getLocalDateKey(fixture.tipOffIso);
    const pair = [
      normalizeMatchText(fixture.homeTeam).split(' ')[0] ?? '',
      normalizeMatchText(fixture.awayTeam).split(' ')[0] ?? '',
    ]
      .sort()
      .join('|');
    const dedupeKey = `${dateKey}|${fixture.competition}|${pair}`;

    const existing = map.get(dedupeKey);
    if (!existing) {
      map.set(dedupeKey, fixture);
      continue;
    }

    const existingScore =
      sourcePriority[existing.source] + (existing.venue ? 1 : 0) + (existing.round ? 1 : 0);
    const incomingScore =
      sourcePriority[fixture.source] + (fixture.venue ? 1 : 0) + (fixture.round ? 1 : 0);

    if (incomingScore > existingScore) {
      map.set(dedupeKey, {
        ...fixture,
        venue: fixture.venue ?? existing.venue,
        round: fixture.round ?? existing.round,
        broadcast: fixture.broadcast ?? existing.broadcast,
      });
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => new Date(a.tipOffIso).getTime() - new Date(b.tipOffIso).getTime()
  );
}

/**
 * Modular keyless schedule fetcher:
 * 1. Fetches enabled live sources in parallel (LKL scraper, EuroLeague/EuroCup keyless JSON feeds, public/custom .ics feeds).
 * 2. Filters to the next 14 days and matches selected teams + custom keywords.
 * 3. Falls back cleanly to Demo Schedule if Demo Mode is enabled OR if live feeds return 0 upcoming games (when autoDemoFallback is enabled).
 * 4. Caches results in AsyncStorage for instant offline startup.
 */
export async function syncSchedules(params: FetchScheduleParams): Promise<CachedSchedule> {
  const { selectedTeamIds, customKeywords, feeds, dataSourceSettings } = params;
  const now = new Date();
  const syncedAt = now.toISOString();

  // Manual Demo Mode — immediate offline sample fixtures
  if (dataSourceSettings.demoMode) {
    const demoGames = buildDemoSchedule(selectedTeamIds, customKeywords, now);
    const schedule: CachedSchedule = {
      games: demoGames,
      lastSyncedAt: syncedAt,
      usingDemoData: true,
      demoReason: 'manual',
      sourceStatuses: [
        {
          sourceId: 'demo',
          sourceName: 'Demo / Sample Schedule',
          ok: true,
          gamesFound: demoGames.length,
        },
      ],
    };
    await saveCachedSchedule(schedule);
    return schedule;
  }

  // Build parallel fetch tasks
  const tasks: {
    sourceId: string;
    sourceName: string;
    run: () => Promise<GameFixture[]>;
  }[] = [];

  if (dataSourceSettings.enableLklScraper) {
    tasks.push({
      sourceId: 'lkl-scraper',
      sourceName: 'LKL (lkl.lt)',
      run: () => fetchLklSchedule(),
    });
  }

  if (dataSourceSettings.enableEuroLeagueFeed) {
    tasks.push({
      sourceId: 'euroleague-json',
      sourceName: 'EuroLeague Public Feed',
      run: () => fetchEuroleagueCompetitionSchedule('EUROLEAGUE'),
    });
  }

  if (dataSourceSettings.enableEuroCupFeed) {
    tasks.push({
      sourceId: 'eurocup-json',
      sourceName: 'EuroCup Public Feed',
      run: () => fetchEuroleagueCompetitionSchedule('EUROCUP'),
    });
  }

  if (dataSourceSettings.enableBclFeed) {
    tasks.push({
      sourceId: 'bcl-official',
      sourceName: 'BCL (championsleague.basketball)',
      run: () => fetchBclSchedule(),
    });
  }

  if (dataSourceSettings.enableFibaFeed) {
    tasks.push({
      sourceId: 'fiba-official',
      sourceName: 'FIBA National Teams (fiba.basketball)',
      run: () => fetchFibaNationalTeamsSchedule(),
    });
  }

  for (const feed of feeds) {
    if (!feed.enabled || !feed.url.trim()) continue;
    tasks.push({
      sourceId: feed.id,
      sourceName: feed.name,
      run: () => fetchAndParseIcsFeed(feed),
    });
  }

  const results = await Promise.allSettled(tasks.map((t) => t.run()));

  const sourceStatuses: FeedFetchStatus[] = [];
  const rawFixtures: GameFixture[] = [];

  results.forEach((result, idx) => {
    const task = tasks[idx];
    if (result.status === 'fulfilled') {
      rawFixtures.push(...result.value);
      sourceStatuses.push({
        sourceId: task.sourceId,
        sourceName: task.sourceName,
        ok: true,
        gamesFound: result.value.length,
      });
    } else {
      const reason =
        result.reason instanceof Error
          ? result.reason.message
          : 'Network or parse error';
      sourceStatuses.push({
        sourceId: task.sourceId,
        sourceName: task.sourceName,
        ok: false,
        gamesFound: 0,
        error: reason,
      });
    }
  });

  // Filter to upcoming 14-day window + selected teams / custom keywords
  const upcomingFiltered = rawFixtures
    .filter((f) => isWithinUpcomingWindow(f.tipOffIso, UPCOMING_WINDOW_DAYS, now))
    .map((f) => applyTeamMatching(f, selectedTeamIds, customKeywords))
    .filter((f): f is GameFixture => f !== null);

  const dedupedLiveGames = deduplicateFixtures(upcomingFiltered);

  // If live feeds returned 0 games (e.g., offline first launch, off-season, or feed URL changed)
  // and autoDemoFallback is enabled, supply Demo Schedule so the app stays usable immediately.
  if (dedupedLiveGames.length === 0 && dataSourceSettings.autoDemoFallback) {
    const demoGames = buildDemoSchedule(selectedTeamIds, customKeywords, now);
    const schedule: CachedSchedule = {
      games: demoGames,
      lastSyncedAt: syncedAt,
      usingDemoData: true,
      demoReason: 'fallback',
      sourceStatuses,
    };
    await saveCachedSchedule(schedule);
    return schedule;
  }

  const schedule: CachedSchedule = {
    games: dedupedLiveGames,
    lastSyncedAt: syncedAt,
    usingDemoData: false,
    sourceStatuses,
  };
  await saveCachedSchedule(schedule);
  return schedule;
}
