import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEFAULT_ICS_FEEDS, MAX_SELECTED_TEAMS } from '../constants/teams';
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
  scheduleTestNotification5s,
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
} from '../services/storage';
import {
  CachedSchedule,
  DataSourceSettings,
  FeedConfig,
  NotificationSettings,
} from '../types';

interface AppContextValue {
  hydrated: boolean;
  syncing: boolean;
  selectedTeamIds: string[];
  customKeywords: string[];
  feeds: FeedConfig[];
  notificationSettings: NotificationSettings;
  dataSourceSettings: DataSourceSettings;
  cachedSchedule: CachedSchedule;
  scheduledAlertCount: number;
  notificationPermissionGranted: boolean;
  backgroundSyncLabel: string;

  refreshSchedule: () => Promise<void>;
  toggleTeam: (teamId: string) => Promise<{ ok: boolean; reason?: string }>;
  addCustomKeyword: (keyword: string) => Promise<void>;
  removeCustomKeyword: (keyword: string) => Promise<void>;
  updateNotificationSettings: (patch: Partial<NotificationSettings>) => Promise<void>;
  updateDataSourceSettings: (patch: Partial<DataSourceSettings>) => Promise<void>;
  addFeed: (feed: Omit<FeedConfig, 'id' | 'isBuiltIn'>) => Promise<void>;
  updateFeed: (id: string, patch: Partial<FeedConfig>) => Promise<void>;
  removeFeed: (id: string) => Promise<void>;
  resetBuiltInFeeds: () => Promise<void>;
  requestNotificationsPermission: () => Promise<boolean>;
  triggerTestNotification: () => Promise<{ ok: boolean; message: string }>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [hydrated, setHydrated] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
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

  // Keep latest values in refs to avoid stale closures during async sync cascades
  const stateRef = useRef({
    selectedTeamIds,
    customKeywords,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
  });

  useEffect(() => {
    stateRef.current = {
      selectedTeamIds,
      customKeywords,
      feeds,
      notificationSettings,
      dataSourceSettings,
      cachedSchedule,
    };
  }, [
    selectedTeamIds,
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
      customKeywords?: string[];
      feeds?: FeedConfig[];
      dataSourceSettings?: DataSourceSettings;
      notificationSettings?: NotificationSettings;
    }) => {
      const current = stateRef.current;
      const nextTeams = overrides?.selectedTeamIds ?? current.selectedTeamIds;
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

  // Initial hydration on app mount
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

      // If no cached games yet or cache is older than 6 hours, sync immediately
      const lastSyncMs = persisted.cachedSchedule.lastSyncedAt
        ? new Date(persisted.cachedSchedule.lastSyncedAt).getTime()
        : 0;
      const isStale = Date.now() - lastSyncMs > 6 * 60 * 60 * 1000;

      if (persisted.cachedSchedule.games.length === 0 || isStale) {
        await runSync({
          selectedTeamIds: persisted.selectedTeamIds,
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

  const refreshSchedule = useCallback(async () => {
    await runSync();
  }, [runSync]);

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

      setSelectedTeamIds(next);
      await saveSelectedTeamIds(next);
      void runSync({ selectedTeamIds: next });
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

  const triggerTestNotification = useCallback(async () => {
    const res = await scheduleTestNotification5s();
    if (res.ok) {
      setNotificationPermissionGranted(true);
    }
    return res;
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      hydrated,
      syncing,
      selectedTeamIds,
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
      addCustomKeyword,
      removeCustomKeyword,
      updateNotificationSettings,
      updateDataSourceSettings,
      addFeed,
      updateFeed,
      removeFeed,
      resetBuiltInFeeds,
      requestNotificationsPermission,
      triggerTestNotification,
    }),
    [
      hydrated,
      syncing,
      selectedTeamIds,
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
      addCustomKeyword,
      removeCustomKeyword,
      updateNotificationSettings,
      updateDataSourceSettings,
      addFeed,
      updateFeed,
      removeFeed,
      resetBuiltInFeeds,
      requestNotificationsPermission,
      triggerTestNotification,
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
