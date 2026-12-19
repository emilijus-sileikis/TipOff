import { isRunningInExpoGo } from 'expo';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { rescheduleGameNotifications } from './notifications';
import { syncSchedules } from './scheduleFetcher';
import { loadAllPersistedState } from './storage';

export const DAILY_SCHEDULE_SYNC_TASK = 'TIPOFF_DAILY_SCHEDULE_SYNC';

/**
 * Must be defined at top-level module scope so Android WorkManager can execute it
 * even when the app is terminated.
 */
if (Platform.OS !== 'web') {
  TaskManager.defineTask(DAILY_SCHEDULE_SYNC_TASK, async () => {
    try {
      const state = await loadAllPersistedState();
      const schedule = await syncSchedules({
        selectedTeamIds: state.selectedTeamIds,
        teamCompetitions: state.teamCompetitions,
        customKeywords: state.customKeywords,
        feeds: state.feeds,
        dataSourceSettings: state.dataSourceSettings,
      });

      await rescheduleGameNotifications(
        schedule.games,
        state.notificationSettings,
        false
      );

      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/**
 * Registers the periodic background schedule sync using Android WorkManager (expo-background-task).
 * minimumInterval is in minutes: 720 minutes = 12 hours (~daily refresh).
 */
export async function registerDailyBackgroundSync(): Promise<{
  registered: boolean;
  label: string;
}> {
  if (Platform.OS === 'web') {
    return { registered: false, label: 'Mobile only (Android WorkManager)' };
  }
  if (isRunningInExpoGo()) {
    return { registered: false, label: 'Active in standalone APK build' };
  }

  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      return { registered: false, label: 'Restricted by OS battery settings' };
    }

    const alreadyRegistered = await TaskManager.isTaskRegisteredAsync(
      DAILY_SCHEDULE_SYNC_TASK
    );

    if (!alreadyRegistered) {
      await BackgroundTask.registerTaskAsync(DAILY_SCHEDULE_SYNC_TASK, {
        minimumInterval: 720, // 12 hours in minutes
      });
    }

    return { registered: true, label: 'Active (Every ~12–24h via WorkManager)' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unavailable in current runtime';
    return { registered: false, label: msg };
  }
}

export async function getBackgroundSyncStatusLabel(): Promise<string> {
  if (Platform.OS === 'web') return 'Mobile only';
  if (isRunningInExpoGo()) return 'Active in standalone APK build';
  try {
    const status = await BackgroundTask.getStatusAsync();
    if (status === BackgroundTask.BackgroundTaskStatus.Restricted) {
      return 'Restricted by battery saver';
    }
    const isRegistered = await TaskManager.isTaskRegisteredAsync(
      DAILY_SCHEDULE_SYNC_TASK
    );
    return isRegistered ? 'Active (WorkManager daily sync)' : 'Not registered';
  } catch {
    return 'Requires Android build';
  }
}
