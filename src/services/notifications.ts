import { isRunningInExpoGo } from 'expo';
import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  getAllScheduledNotificationsAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
} from 'expo-notifications';
import { Platform } from 'react-native';
import { COMPETITION_META } from '../constants/theme';
import { GameFixture, NotificationSettings } from '../types';
import { formatLocalTime24h, getLocalDateKey } from '../utils/dateUtils';

export const CHANNEL_GAME_DAY = 'game-day-alerts';
export const CHANNEL_PRE_GAME = 'pre-game-reminders';

let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  handlerConfigured = true;

  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function setupAndroidNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || isRunningInExpoGo()) return;

  try {
    // Omit `sound` so Android uses the system default notification sound with valid AudioAttributes
    await setNotificationChannelAsync(CHANNEL_GAME_DAY, {
      name: 'Game-Day Morning Alerts',
      description: 'Morning schedule summary on days when your followed teams play.',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 150, 250],
      lightColor: '#F97316',
      enableVibrate: true,
    });

    await setNotificationChannelAsync(CHANNEL_PRE_GAME, {
      name: 'Pre-Game Tip-Off Reminders',
      description: 'Alerts sent 60 minutes before tip-off.',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 300, 150, 300],
      lightColor: '#F97316',
      enableVibrate: true,
    });
  } catch {
    // Non-fatal fallback if channel creation is unavailable in current runtime
  }
}

export async function getNotificationPermissionStatus(): Promise<{
  granted: boolean;
  status: string;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, status: 'web-unsupported' };
  }
  const current = await getPermissionsAsync();
  return {
    granted: current.granted,
    status: current.status,
  };
}

export async function ensureNotificationPermissions(): Promise<{
  granted: boolean;
  status: string;
}> {
  if (Platform.OS === 'web') {
    return { granted: false, status: 'web-unsupported' };
  }

  configureNotificationHandler();
  await setupAndroidNotificationChannels();

  const existing = await getPermissionsAsync();
  if (existing.granted) {
    return { granted: true, status: existing.status };
  }

  const requested = await requestPermissionsAsync();
  return {
    granted: requested.granted,
    status: requested.status,
  };
}

export interface RescheduleSummary {
  permissionGranted: boolean;
  morningCount: number;
  preGameCount: number;
  totalScheduled: number;
}

/**
 * Cancels all previously scheduled local notifications and schedules fresh ones
 * for upcoming games:
 * 1. Morning Game-Day Alert (grouped by game day at user's chosen local time).
 * 2. Optional Pre-Game Reminder (e.g., 60 minutes before each tip-off).
 */
export async function rescheduleGameNotifications(
  games: GameFixture[],
  settings: NotificationSettings,
  requestIfNeeded: boolean = false
): Promise<RescheduleSummary> {
  if (Platform.OS === 'web') {
    return {
      permissionGranted: false,
      morningCount: 0,
      preGameCount: 0,
      totalScheduled: 0,
    };
  }

  configureNotificationHandler();
  await setupAndroidNotificationChannels();

  const perm = requestIfNeeded
    ? await ensureNotificationPermissions()
    : await getNotificationPermissionStatus();

  if (!perm.granted) {
    return {
      permissionGranted: false,
      morningCount: 0,
      preGameCount: 0,
      totalScheduled: 0,
    };
  }

  // Always clear stale notifications before rescheduling fresh ones
  await cancelAllScheduledNotificationsAsync();

  const nowMs = Date.now();
  const minLeadMs = 5000;
  const upcomingGames = games
    .filter((g) => new Date(g.tipOffIso).getTime() > nowMs)
    .sort((a, b) => new Date(a.tipOffIso).getTime() - new Date(b.tipOffIso).getTime());

  let morningCount = 0;
  let preGameCount = 0;

  // 1. Morning Game-Day Alerts grouped by local calendar day
  if (settings.morningEnabled && upcomingGames.length > 0) {
    const gamesByDay = new Map<string, GameFixture[]>();
    for (const game of upcomingGames) {
      const key = getLocalDateKey(game.tipOffIso);
      const list = gamesByDay.get(key) ?? [];
      list.push(game);
      gamesByDay.set(key, list);
    }

    for (const [dateKey, dayGames] of gamesByDay.entries()) {
      const [yearStr, monthStr, dayStr] = dateKey.split('-');
      const triggerDate = new Date(
        parseInt(yearStr, 10),
        parseInt(monthStr, 10) - 1,
        parseInt(dayStr, 10),
        settings.morningHour,
        settings.morningMinute,
        0,
        0
      );

      if (triggerDate.getTime() <= nowMs + minLeadMs) {
        continue;
      }

      const title =
        dayGames.length === 1
          ? `Game Day · ${COMPETITION_META[dayGames[0].competition].shortLabel}`
          : `Game Day · ${dayGames.length} basketball games today`;

      const lines = dayGames.map((g) => {
        const comp = COMPETITION_META[g.competition].shortLabel;
        const time = formatLocalTime24h(g.tipOffIso);
        return `[${comp}] ${g.homeTeam} vs ${g.awayTeam} — ${time}`;
      });

      await scheduleNotificationAsync({
        content: {
          title,
          body: lines.join('\n'),
          sound: 'default',
          data: {
            kind: 'morning-digest',
            dateKey,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          ...(isRunningInExpoGo() ? {} : { channelId: CHANNEL_GAME_DAY }),
        },
      });
      morningCount += 1;
    }
  }

  // 2. Optional Pre-Game Tip-Off Reminders (default 60 min before tip-off)
  if (settings.preGameEnabled && upcomingGames.length > 0) {
    const leadMs = Math.max(5, settings.preGameMinutes) * 60 * 1000;

    for (const game of upcomingGames) {
      const tipOffMs = new Date(game.tipOffIso).getTime();
      const reminderDate = new Date(tipOffMs - leadMs);

      if (reminderDate.getTime() <= nowMs + minLeadMs) {
        continue;
      }

      const compLabel = COMPETITION_META[game.competition].shortLabel;
      const tipTime = formatLocalTime24h(game.tipOffIso);
      const venueSuffix = game.venue ? ` · ${game.venue}` : '';

      await scheduleNotificationAsync({
        content: {
          title: `Tip-off in ${settings.preGameMinutes} min · ${compLabel}`,
          body: `${game.homeTeam} vs ${game.awayTeam} at ${tipTime}${venueSuffix}`,
          sound: 'default',
          data: {
            kind: 'pre-game',
            gameId: game.id,
          },
        },
        trigger: {
          type: SchedulableTriggerInputTypes.DATE,
          date: reminderDate,
          ...(isRunningInExpoGo() ? {} : { channelId: CHANNEL_PRE_GAME }),
        },
      });
      preGameCount += 1;
    }
  }

  return {
    permissionGranted: true,
    morningCount,
    preGameCount,
    totalScheduled: morningCount + preGameCount,
  };
}

/**
 * Schedules a 5-second local test notification to verify Android channels & permissions
 * immediately after installing the APK.
 */
export async function scheduleTestNotification5s(): Promise<{
  ok: boolean;
  message: string;
}> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      message: 'Local push notifications require Android or iOS (not web).',
    };
  }

  const perm = await ensureNotificationPermissions();
  if (!perm.granted) {
    return {
      ok: false,
      message:
        'Notification permission denied. Please enable notifications for TipOff in Android Settings.',
    };
  }

  await scheduleNotificationAsync({
    content: {
      title: 'TipOff Test Alert · Ready for Game Day',
      body: '[EuroLeague] Žalgiris Kaunas vs Real Madrid — 19:00 · Notifications are working!',
      sound: 'default',
      data: { kind: 'test' },
    },
    trigger: {
      type: SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      repeats: false,
      ...(isRunningInExpoGo() ? {} : { channelId: CHANNEL_GAME_DAY }),
    },
  });

  return {
    ok: true,
    message: 'Test alert scheduled! It will appear in 5 seconds.',
  };
}

export async function getScheduledNotificationCount(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const list = await getAllScheduledNotificationsAsync();
    return list.length;
  } catch {
    return 0;
  }
}
