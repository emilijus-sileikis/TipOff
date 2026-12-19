export type CompetitionId = 'LKL' | 'EUROLEAGUE' | 'EUROCUP' | 'BCL' | 'FIBA';

export interface TeamOption {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string;
  primaryCompetition: CompetitionId;
  competitions: CompetitionId[];
  aliases: string[];
  accentColor: string;
  country: string;
}

export interface GameFixture {
  id: string;
  competition: CompetitionId;
  homeTeam: string;
  awayTeam: string;
  homeAbbr?: string;
  awayAbbr?: string;
  /** ISO 8601 UTC timestamp for tip-off */
  tipOffIso: string;
  /** Optional ISO 8601 UTC end time */
  endIso?: string;
  venue?: string;
  round?: string;
  broadcast?: string;
  source:
    | 'lkl'
    | 'euroleague-feed'
    | 'eurocup-feed'
    | 'bcl-official'
    | 'fiba-official'
    | 'ics';
  sourceName: string;
  matchedTeamIds: string[];
  matchedKeywords: string[];
  rawSummary?: string;
}

export interface FeedConfig {
  id: string;
  name: string;
  url: string;
  competition: CompetitionId;
  enabled: boolean;
  isBuiltIn: boolean;
  notes?: string;
}

export interface NotificationSettings {
  morningEnabled: boolean;
  morningHour: number;
  morningMinute: number;
  preGameEnabled: boolean;
  preGameMinutes: number;
}

export interface DataSourceSettings {
  enableLklScraper: boolean;
  enableEuroLeagueFeed: boolean;
  enableEuroCupFeed: boolean;
  enableBclFeed: boolean;
  enableFibaFeed: boolean;
}

export interface FeedFetchStatus {
  sourceId: string;
  sourceName: string;
  ok: boolean;
  gamesFound: number;
  error?: string;
}

export interface CachedSchedule {
  games: GameFixture[];
  lastSyncedAt: string | null;
  sourceStatuses: FeedFetchStatus[];
}

/**
 * Maps each selected team ID to the competitions the user wants to track & receive alerts for.
 * Example: { zalgiris: ['EUROLEAGUE'], rytas: ['LKL', 'BCL'] }
 */
export type TeamCompetitionPrefs = Record<string, CompetitionId[]>;

export interface AppPersistedState {
  selectedTeamIds: string[];
  teamCompetitions: TeamCompetitionPrefs;
  customKeywords: string[];
  feeds: FeedConfig[];
  notificationSettings: NotificationSettings;
  dataSourceSettings: DataSourceSettings;
  cachedSchedule: CachedSchedule;
}
