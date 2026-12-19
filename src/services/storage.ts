import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_ICS_FEEDS,
  DEFAULT_SELECTED_TEAM_IDS,
  TEAM_CATALOG,
} from '../constants/teams';
import {
  AppPersistedState,
  CachedSchedule,
  DataSourceSettings,
  FeedConfig,
  NotificationSettings,
  TeamCompetitionPrefs,
} from '../types';

const STORAGE_KEYS = {
  SELECTED_TEAMS: '@tipoff/selected_team_ids_v1',
  TEAM_COMPETITIONS: '@tipoff/team_competitions_v1',
  CUSTOM_KEYWORDS: '@tipoff/custom_keywords_v1',
  FEEDS: '@tipoff/ics_feeds_v1',
  NOTIFICATION_SETTINGS: '@tipoff/notification_settings_v1',
  DATA_SOURCE_SETTINGS: '@tipoff/data_source_settings_v1',
  CACHED_SCHEDULE: '@tipoff/cached_schedule_v1',
} as const;

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  morningEnabled: true,
  morningHour: 9,
  morningMinute: 0,
  preGameEnabled: true,
  preGameMinutes: 60,
};

export const DEFAULT_DATA_SOURCE_SETTINGS: DataSourceSettings = {
  enableLklScraper: true,
  enableEuroLeagueFeed: true,
  enableEuroCupFeed: true,
  enableBclFeed: true,
  enableFibaFeed: true,
};

export const DEFAULT_CACHED_SCHEDULE: CachedSchedule = {
  games: [],
  lastSyncedAt: null,
  sourceStatuses: [],
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson<T>(key: string, value: T): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export async function loadSelectedTeamIds(): Promise<string[]> {
  const ids = await readJson<string[] | null>(STORAGE_KEYS.SELECTED_TEAMS, null);
  if (!Array.isArray(ids)) return DEFAULT_SELECTED_TEAM_IDS;

  // Drop any removed/obsolete team IDs (e.g. Wolves Twinsbet)
  const validIds = new Set(TEAM_CATALOG.map((t) => t.id));
  const cleaned = ids.filter((id) => validIds.has(id));
  if (cleaned.length !== ids.length) {
    await saveSelectedTeamIds(cleaned);
  }
  return cleaned;
}

export async function saveSelectedTeamIds(teamIds: string[]): Promise<void> {
  await writeJson(STORAGE_KEYS.SELECTED_TEAMS, teamIds);
}

export async function loadTeamCompetitions(): Promise<TeamCompetitionPrefs> {
  const stored = await readJson<TeamCompetitionPrefs>(
    STORAGE_KEYS.TEAM_COMPETITIONS,
    {}
  );
  return stored && typeof stored === 'object' ? stored : {};
}

export async function saveTeamCompetitions(
  prefs: TeamCompetitionPrefs
): Promise<void> {
  await writeJson(STORAGE_KEYS.TEAM_COMPETITIONS, prefs);
}

export async function loadCustomKeywords(): Promise<string[]> {
  const keywords = await readJson<string[]>(STORAGE_KEYS.CUSTOM_KEYWORDS, []);
  return Array.isArray(keywords) ? keywords : [];
}

export async function saveCustomKeywords(keywords: string[]): Promise<void> {
  await writeJson(STORAGE_KEYS.CUSTOM_KEYWORDS, keywords);
}

const LEGACY_BROKEN_CALOVO_URLS = new Set([
  'https://calovo.de/cal/euroleague.ics',
  'https://calovo.de/cal/fiba-champions-league.ics',
  'https://calovo.de/cal/fiba-fixtures.ics',
]);

export async function loadFeeds(): Promise<FeedConfig[]> {
  const feeds = await readJson<FeedConfig[] | null>(STORAGE_KEYS.FEEDS, null);
  if (!Array.isArray(feeds)) return DEFAULT_ICS_FEEDS;
  const cleaned = feeds.filter(
    (f) => !(f.isBuiltIn && LEGACY_BROKEN_CALOVO_URLS.has(f.url.trim()))
  );
  if (cleaned.length !== feeds.length) {
    await saveFeeds(cleaned);
  }
  return cleaned;
}

export async function saveFeeds(feeds: FeedConfig[]): Promise<void> {
  await writeJson(STORAGE_KEYS.FEEDS, feeds);
}

export async function loadNotificationSettings(): Promise<NotificationSettings> {
  const stored = await readJson<Partial<NotificationSettings>>(
    STORAGE_KEYS.NOTIFICATION_SETTINGS,
    {}
  );
  return {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    ...stored,
  };
}

export async function saveNotificationSettings(
  settings: NotificationSettings
): Promise<void> {
  await writeJson(STORAGE_KEYS.NOTIFICATION_SETTINGS, settings);
}

export async function loadDataSourceSettings(): Promise<DataSourceSettings> {
  const stored = await readJson<Partial<DataSourceSettings>>(
    STORAGE_KEYS.DATA_SOURCE_SETTINGS,
    {}
  );
  return {
    enableLklScraper:
      stored.enableLklScraper ?? DEFAULT_DATA_SOURCE_SETTINGS.enableLklScraper,
    enableEuroLeagueFeed:
      stored.enableEuroLeagueFeed ??
      DEFAULT_DATA_SOURCE_SETTINGS.enableEuroLeagueFeed,
    enableEuroCupFeed:
      stored.enableEuroCupFeed ?? DEFAULT_DATA_SOURCE_SETTINGS.enableEuroCupFeed,
    enableBclFeed:
      stored.enableBclFeed ?? DEFAULT_DATA_SOURCE_SETTINGS.enableBclFeed,
    enableFibaFeed:
      stored.enableFibaFeed ?? DEFAULT_DATA_SOURCE_SETTINGS.enableFibaFeed,
  };
}

export async function saveDataSourceSettings(
  settings: DataSourceSettings
): Promise<void> {
  await writeJson(STORAGE_KEYS.DATA_SOURCE_SETTINGS, settings);
}

export async function loadCachedSchedule(): Promise<CachedSchedule> {
  const stored = await readJson<Partial<CachedSchedule>>(
    STORAGE_KEYS.CACHED_SCHEDULE,
    {}
  );
  // Strip any previously cached demo fixtures from v1.0.0
  const games = Array.isArray(stored.games)
    ? stored.games.filter((g) => (g.source as string) !== 'demo')
    : [];
  return {
    games,
    lastSyncedAt: stored.lastSyncedAt ?? null,
    sourceStatuses: Array.isArray(stored.sourceStatuses)
      ? stored.sourceStatuses
      : [],
  };
}

export async function saveCachedSchedule(schedule: CachedSchedule): Promise<void> {
  await writeJson(STORAGE_KEYS.CACHED_SCHEDULE, schedule);
}

export async function loadAllPersistedState(): Promise<AppPersistedState> {
  const [
    selectedTeamIds,
    teamCompetitions,
    customKeywords,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
  ] = await Promise.all([
    loadSelectedTeamIds(),
    loadTeamCompetitions(),
    loadCustomKeywords(),
    loadFeeds(),
    loadNotificationSettings(),
    loadDataSourceSettings(),
    loadCachedSchedule(),
  ]);

  return {
    selectedTeamIds,
    teamCompetitions,
    customKeywords,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
  };
}
