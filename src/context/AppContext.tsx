import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_ICS_FEEDS,
  getTeamById,
  MAX_SELECTED_TEAMS,
} from '../constants/teams';
import {
  getBackgroundSyncStatusLabel,
  registerDailyBackgroundSync,
} from '../services/backgroundSync';
import {
  configureNotificationHandler,
  ensureNotificationPermissions,
  getNotificationPermissionStatus,
  getScheduledNotificationCount,
  rescheduleGameNotifications,
  setupAndroidNotificationChannels,
} from '../services/notifications';
import { syncSchedules } from '../services/scheduleFetcher';
import {
  DEFAULT_CACHED_SCHEDULE,
  DEFAULT_DATA_SOURCE_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  loadAllPersistedState,
  saveCustomKeywords,
  saveDataSourceSettings,
  saveFeeds,
  saveNotificationSettings,
  saveSelectedTeamIds,
  saveTeamCompetitions,
} from '../services/storage';
import {
  CachedSchedule,
  CompetitionId,
  DataSourceSettings,
  FeedConfig,
  NotificationSettings,
  TeamCompetitionPrefs,
} from '../types';
import { getEnabledCompetitionsForTeam } from '../utils/teamMatcher';

/** Minimum interval between manual pull-to-refresh calls on the Games tab (5 minutes) */
export const PULL_REFRESH_COOLDOWN_MS = 5 * 60 * 1000;

export interface RefreshResult {
  skipped: boolean;
  retryInSeconds?: number;
}

interface AppContextValue {
  hydrated: boolean;
  syncing: boolean;
  selectedTeamIds: string[];
  teamCompetitions: TeamCompetitionPrefs;
  customKeywords: string[];
  feeds: FeedConfig[];
  notificationSettings: NotificationSettings;
  dataSourceSettings: DataSourceSettings;
  cachedSchedule: CachedSchedule;
  scheduledAlertCount: number;
  notificationPermissionGranted: boolean;
  backgroundSyncLabel: string;

  refreshSchedule: (options?: { force?: boolean }) => Promise<RefreshResult>;
  toggleTeam: (teamId: string) => Promise<{ ok: boolean; reason?: string }>;
  toggleTeamCompetition: (
    teamId: string,
    competition: CompetitionId
  ) => Promise<{ ok: boolean; reason?: string }>;
  addCustomKeyword: (keyword: string) => Promise<void>;
  removeCustomKeyword: (keyword: string) => Promise<void>;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => Promise<void>;
  updateDataSourceSettings: (patch: Partial<DataSourceSettings>) => Promise<void>;
  addFeed: (feed: Omit<FeedConfig, 'id' | 'isBuiltIn'>) => Promise<void>;
  updateFeed: (id: string, patch: Partial<FeedConfig>) => Promise<void>;
  removeFeed: (id: string) => Promise<void>;
  resetBuiltInFeeds: () => Promise<void>;
  requestNotificationsPermission: () => Promise<boolean>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [teamCompetitions, setTeamCompetitions] = useState<TeamCompetitionPrefs>({});
  const [customKeywords, setCustomKeywords] = useState<string[]>([]);
  const [feeds, setFeeds] = useState<FeedConfig[]>(DEFAULT_ICS_FEEDS);
  const [notificationSettings, setNotificationSettings] =
    useState<NotificationSettings>(DEFAULT_NOTIFICATION_SETTINGS);
  const [dataSourceSettings, setDataSourceSettings] = useState<DataSourceSettings>(
    DEFAULT_DATA_SOURCE_SETTINGS
  );
  const [cachedSchedule, setCachedSchedule] = useState<CachedSchedule>(
    DEFAULT_CACHED_SCHEDULE
  );

  const [scheduledAlertCount, setScheduledAlertCount] = useState(0);
  const [notificationPermissionGranted, setNotificationPermissionGranted] =
    useState(false);
  const [backgroundSyncLabel, setBackgroundSyncLabel] = useState('Initializing…');

  const stateRef = useRef({
    selectedTeamIds,
    teamCompetitions,
    customKeywords,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
  });

  useEffect(() => {
    stateRef.current = {
      selectedTeamIds,
      teamCompetitions,
      customKeywords,
      feeds,
      notificationSettings,
      dataSourceSettings,
      cachedSchedule,
    };
  }, [
    selectedTeamIds,
    teamCompetitions,
    customKeywords,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
  ]);

  const applyNotificationReschedule = useCallback(
    async (
      games: CachedSchedule['games'],
      notifSettings: NotificationSettings,
      requestPermission: boolean = false
    ) => {
      try {
        const res = await rescheduleGameNotifications(
          games,
          notifSettings,
          requestPermission
        );
        setNotificationPermissionGranted(res.permissionGranted);
        const count = await getScheduledNotificationCount();
        setScheduledAlertCount(count);
      } catch {
        // Non-fatal on unsupported runtimes
      }
    },
    []
  );

  const runSync = useCallback(
    async (overrides?: {
      selectedTeamIds?: string[];
      teamCompetitions?: TeamCompetitionPrefs;
      customKeywords?: string[];
      feeds?: FeedConfig[];
      dataSourceSettings?: DataSourceSettings;
      notificationSettings?: NotificationSettings;
    }) => {
      const current = stateRef.current;
      const nextTeams = overrides?.selectedTeamIds ?? current.selectedTeamIds;
      const nextTeamComps =
        overrides?.teamCompetitions ?? current.teamCompetitions;
      const nextKeywords = overrides?.customKeywords ?? current.customKeywords;
      const nextFeeds = overrides?.feeds ?? current.feeds;
      const nextDataSettings =
        overrides?.dataSourceSettings ?? current.dataSourceSettings;
      const nextNotifSettings =
        overrides?.notificationSettings ?? current.notificationSettings;

      setSyncing(true);
      try {
        const updated = await syncSchedules({
          selectedTeamIds: nextTeams,
          teamCompetitions: nextTeamComps,
          customKeywords: nextKeywords,
          feeds: nextFeeds,
          dataSourceSettings: nextDataSettings,
        });
        setCachedSchedule(updated);
        await applyNotificationReschedule(updated.games, nextNotifSettings, false);
      } finally {
        setSyncing(false);
      }
    },
    [applyNotificationReschedule]
  );

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        configureNotificationHandler();
        await setupAndroidNotificationChannels();
      } catch {
        // Non-fatal in Expo Go or restricted environments
      }

      const persisted = await loadAllPersistedState();
      if (!mounted) return;

      setSelectedTeamIds(persisted.selectedTeamIds);
      setTeamCompetitions(persisted.teamCompetitions);
      setCustomKeywords(persisted.customKeywords);
      setFeeds(persisted.feeds);
      setNotificationSettings(persisted.notificationSettings);
      setDataSourceSettings(persisted.dataSourceSettings);
      setCachedSchedule(persisted.cachedSchedule);
      setHydrated(true);

      try {
        const perm = await getNotificationPermissionStatus();
        if (mounted) setNotificationPermissionGranted(perm.granted);
      } catch {
        // Ignore if unavailable
      }

      try {
        const bgRes = await registerDailyBackgroundSync();
        if (mounted) {
          const label = bgRes.registered
            ? bgRes.label
            : await getBackgroundSyncStatusLabel();
          setBackgroundSyncLabel(label);
        }
      } catch {
        if (mounted) setBackgroundSyncLabel('Requires standalone Android build');
      }

      const hasSelections =
        persisted.selectedTeamIds.length > 0 ||
        persisted.customKeywords.length > 0;

      const lastSyncMs = persisted.cachedSchedule.lastSyncedAt
        ? new Date(persisted.cachedSchedule.lastSyncedAt).getTime()
        : 0;
      const isStale = Date.now() - lastSyncMs > 6 * 60 * 60 * 1000;

      if (hasSelections && (persisted.cachedSchedule.games.length === 0 || isStale)) {
        await runSync({
          selectedTeamIds: persisted.selectedTeamIds,
          teamCompetitions: persisted.teamCompetitions,
          customKeywords: persisted.customKeywords,
          feeds: persisted.feeds,
          dataSourceSettings: persisted.dataSourceSettings,
          notificationSettings: persisted.notificationSettings,
        });
      } else {
        const count = await getScheduledNotificationCount();
        if (mounted) setScheduledAlertCount(count);
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, [runSync]);

  const refreshSchedule = useCallback(
    async (options?: { force?: boolean }): Promise<RefreshResult> => {
      const force = options?.force ?? false;
      const current = stateRef.current;

      if (
        current.selectedTeamIds.length === 0 &&
        current.customKeywords.length === 0
      ) {
        return { skipped: true };
      }

      if (!force && current.cachedSchedule.lastSyncedAt) {
        const elapsedMs =
          Date.now() - new Date(current.cachedSchedule.lastSyncedAt).getTime();
        if (elapsedMs < PULL_REFRESH_COOLDOWN_MS) {
          const retryInSeconds = Math.ceil(
            (PULL_REFRESH_COOLDOWN_MS - elapsedMs) / 1000
          );
          return { skipped: true, retryInSeconds };
        }
      }

      await runSync();
      return { skipped: false };
    },
    [runSync]
  );

  const toggleTeam = useCallback(
    async (teamId: string): Promise<{ ok: boolean; reason?: string }> => {
      const current = stateRef.current.selectedTeamIds;
      const exists = current.includes(teamId);

      if (!exists && current.length >= MAX_SELECTED_TEAMS) {
        return {
          ok: false,
          reason: `You can follow up to ${MAX_SELECTED_TEAMS} teams. Remove one first.`,
        };
      }

      const next = exists
        ? current.filter((id) => id !== teamId)
        : [...current, teamId];

      const nextComps = { ...stateRef.current.teamCompetitions };
      if (!exists) {
        const team = getTeamById(teamId);
        if (team) {
          nextComps[teamId] = [...team.competitions];
        }
      } else {
        delete nextComps[teamId];
      }

      setSelectedTeamIds(next);
      setTeamCompetitions(nextComps);
      await Promise.all([
        saveSelectedTeamIds(next),
        saveTeamCompetitions(nextComps),
      ]);
      void runSync({ selectedTeamIds: next, teamCompetitions: nextComps });
      return { ok: true };
    },
    [runSync]
  );

  const toggleTeamCompetition = useCallback(
    async (
      teamId: string,
      competition: CompetitionId
    ): Promise<{ ok: boolean; reason?: string }> => {
      const team = getTeamById(teamId);
      if (!team || !team.competitions.includes(competition)) {
        return { ok: false };
      }

      const currentEnabled = getEnabledCompetitionsForTeam(
        team,
        stateRef.current.teamCompetitions
      );
      const isEnabled = currentEnabled.includes(competition);

      if (isEnabled && currentEnabled.length <= 1) {
        return {
          ok: false,
          reason: `Keep at least 1 competition enabled for ${team.shortName}, or deselect the team.`,
        };
      }

      const nextList = isEnabled
        ? currentEnabled.filter((c) => c !== competition)
        : [...currentEnabled, competition];

      const nextComps: TeamCompetitionPrefs = {
        ...stateRef.current.teamCompetitions,
        [teamId]: nextList,
      };

      setTeamCompetitions(nextComps);
      await saveTeamCompetitions(nextComps);
      void runSync({ teamCompetitions: nextComps });
      return { ok: true };
    },
    [runSync]
  );

  const addCustomKeyword = useCallback(
    async (rawKeyword: string) => {
      const kw = rawKeyword.trim();
      if (!kw) return;
      const current = stateRef.current.customKeywords;
      if (current.some((k) => k.toLowerCase() === kw.toLowerCase())) return;
      const next = [...current, kw];
      setCustomKeywords(next);
      await saveCustomKeywords(next);
      void runSync({ customKeywords: next });
    },
    [runSync]
  );

  const removeCustomKeyword = useCallback(
    async (keyword: string) => {
      const next = stateRef.current.customKeywords.filter((k) => k !== keyword);
      setCustomKeywords(next);
      await saveCustomKeywords(next);
      void runSync({ customKeywords: next });
    },
    [runSync]
  );

  const updateNotificationSettings = useCallback(
    async (patch: Partial<NotificationSettings>) => {
      const next = { ...stateRef.current.notificationSettings, ...patch };
      setNotificationSettings(next);
      await saveNotificationSettings(next);
      await applyNotificationReschedule(
        stateRef.current.cachedSchedule.games,
        next,
        true
      );
    },
    [applyNotificationReschedule]
  );

  const updateDataSourceSettings = useCallback(
    async (patch: Partial<DataSourceSettings>) => {
      const next = { ...stateRef.current.dataSourceSettings, ...patch };
      setDataSourceSettings(next);
      await saveDataSourceSettings(next);
      await runSync({ dataSourceSettings: next });
    },
    [runSync]
  );

  const addFeed = useCallback(
    async (feedInput: Omit<FeedConfig, 'id' | 'isBuiltIn'>) => {
      const newFeed: FeedConfig = {
        ...feedInput,
        id: `custom-${Date.now()}`,
        isBuiltIn: false,
      };
      const next = [...stateRef.current.feeds, newFeed];
      setFeeds(next);
      await saveFeeds(next);
      await runSync({ feeds: next });
    },
    [runSync]
  );

  const updateFeed = useCallback(
    async (id: string, patch: Partial<FeedConfig>) => {
      const next = stateRef.current.feeds.map((f) =>
        f.id === id ? { ...f, ...patch } : f
      );
      setFeeds(next);
      await saveFeeds(next);
      await runSync({ feeds: next });
    },
    [runSync]
  );

  const removeFeed = useCallback(
    async (id: string) => {
      const next = stateRef.current.feeds.filter((f) => f.id !== id);
      setFeeds(next);
      await saveFeeds(next);
      await runSync({ feeds: next });
    },
    [runSync]
  );

  const resetBuiltInFeeds = useCallback(async () => {
    const customOnly = stateRef.current.feeds.filter((f) => !f.isBuiltIn);
    const next = [...DEFAULT_ICS_FEEDS, ...customOnly];
    setFeeds(next);
    await saveFeeds(next);
    await runSync({ feeds: next });
  }, [runSync]);

  const requestNotificationsPermission = useCallback(async () => {
    const res = await ensureNotificationPermissions();
    setNotificationPermissionGranted(res.granted);
    if (res.granted) {
      await applyNotificationReschedule(
        stateRef.current.cachedSchedule.games,
        stateRef.current.notificationSettings,
        false
      );
    }
    return res.granted;
  }, [applyNotificationReschedule]);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      syncing,
      selectedTeamIds,
      teamCompetitions,
      customKeywords,
      feeds,
      notificationSettings,
      dataSourceSettings,
      cachedSchedule,
      scheduledAlertCount,
      notificationPermissionGranted,
      backgroundSyncLabel,
      refreshSchedule,
      toggleTeam,
      toggleTeamCompetition,
      addCustomKeyword,
      removeCustomKeyword,
      updateNotificationSettings,
      updateDataSourceSettings,
      addFeed,
      updateFeed,
      removeFeed,
      resetBuiltInFeeds,
      requestNotificationsPermission,
    }),
    [
      hydrated,
      syncing,
      selectedTeamIds,
      teamCompetitions,
      customKeywords,
      feeds,
      notificationSettings,
      dataSourceSettings,
      cachedSchedule,
      scheduledAlertCount,
      notificationPermissionGranted,
      backgroundSyncLabel,
      refreshSchedule,
      toggleTeam,
      toggleTeamCompetition,
      addCustomKeyword,
      removeCustomKeyword,
      updateNotificationSettings,
      updateDataSourceSettings,
      addFeed,
      updateFeed,
      removeFeed,
      resetBuiltInFeeds,
      requestNotificationsPermission,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside <AppProvider>');
  }
  return ctx;
}
