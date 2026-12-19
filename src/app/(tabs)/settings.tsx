import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompetitionBadge } from '../../components/CompetitionBadge';
import { TimePickerModal } from '../../components/TimePickerModal';
import { COMPETITION_FILTER_ORDER } from '../../constants/teams';
import { COLORS, COMPETITION_META, RADIUS, SPACING } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { isValidFeedUrl, normalizeIcsUrl } from '../../services/icsParser';
import { CompetitionId, FeedConfig } from '../../types';
import { formatHourMinute, formatShortDate } from '../../utils/dateUtils';

interface FeedDraft {
  id?: string;
  name: string;
  url: string;
  competition: CompetitionId;
}

export default function SettingsScreen() {
  const {
    syncing,
    feeds,
    notificationSettings,
    dataSourceSettings,
    cachedSchedule,
    scheduledAlertCount,
    notificationPermissionGranted,
    backgroundSyncLabel,
    refreshSchedule,
    updateNotificationSettings,
    updateDataSourceSettings,
    addFeed,
    updateFeed,
    removeFeed,
    resetBuiltInFeeds,
    requestNotificationsPermission,
    triggerTestNotification,
  } = useApp();

  const [timePickerOpen, setTimePickerOpen] = useState(false);
  const [testBanner, setTestBanner] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const [feedModalOpen, setFeedModalOpen] = useState(false);
  const [feedDraft, setFeedDraft] = useState<FeedDraft>({
    name: '',
    url: '',
    competition: 'BCL',
  });

  const handleTestNotification = async () => {
    setTestBanner(null);
    const res = await triggerTestNotification();
    setTestBanner(res);
  };

  const openAddFeedModal = () => {
    setFeedDraft({
      name: '',
      url: '',
      competition: 'BCL',
    });
    setFeedModalOpen(true);
  };

  const openEditFeedModal = (feed: FeedConfig) => {
    setFeedDraft({
      id: feed.id,
      name: feed.name,
      url: feed.url,
      competition: feed.competition,
    });
    setFeedModalOpen(true);
  };

  const handleSaveFeed = async () => {
    const trimmedName = feedDraft.name.trim();
    const normalizedUrl = normalizeIcsUrl(feedDraft.url);

    if (!trimmedName) {
      Alert.alert('Missing Name', 'Enter a short label for this calendar feed.');
      return;
    }
    if (!isValidFeedUrl(normalizedUrl)) {
      Alert.alert(
        'Invalid URL',
        'Feed URL must start with https://, http://, or webcal://.'
      );
      return;
    }

    if (feedDraft.id) {
      await updateFeed(feedDraft.id, {
        name: trimmedName,
        url: normalizedUrl,
        competition: feedDraft.competition,
      });
    } else {
      await addFeed({
        name: trimmedName,
        url: normalizedUrl,
        competition: feedDraft.competition,
        enabled: true,
      });
    }

    setFeedModalOpen(false);
  };

  const confirmDeleteFeed = (feed: FeedConfig) => {
    Alert.alert(
      'Remove Feed?',
      `Delete "${feed.name}" from your calendar sources?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void removeFeed(feed.id),
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Notifications & Settings</Text>
        <Text style={styles.subtitle}>
          100% local Android alerts · Zero backend · Zero API keys
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── 1. LOCAL NOTIFICATIONS CARD ── */}
        <Text style={styles.groupLabel}>LOCAL GAME-DAY NOTIFICATIONS</Text>
        <View style={styles.card}>
          {/* Permission + scheduled count header */}
          <View style={styles.statusRow}>
            <View style={styles.statusLeft}>
              <Ionicons
                name={
                  notificationPermissionGranted
                    ? 'checkmark-circle'
                    : 'notifications-off-outline'
                }
                size={18}
                color={
                  notificationPermissionGranted ? COLORS.liveGreen : COLORS.warning
                }
              />
              <View>
                <Text style={styles.statusTitle}>
                  {notificationPermissionGranted
                    ? 'Android Notifications Enabled'
                    : 'Notifications Permission Needed'}
                </Text>
                <Text style={styles.statusSub}>
                  {scheduledAlertCount} local{' '}
                  {scheduledAlertCount === 1 ? 'alert' : 'alerts'} scheduled
                </Text>
              </View>
            </View>

            {!notificationPermissionGranted && (
              <Pressable
                style={styles.enablePermBtn}
                onPress={() => void requestNotificationsPermission()}
              >
                <Text style={styles.enablePermText}>Enable</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.divider} />

          {/* Morning Game-Day Alert toggle */}
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Morning Game-Day Alert</Text>
              <Text style={styles.settingDesc}>
                Summary of matchups, competition & tip-off times on days your
                teams play
              </Text>
            </View>
            <Switch
              value={notificationSettings.morningEnabled}
              onValueChange={(val) =>
                void updateNotificationSettings({ morningEnabled: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                notificationSettings.morningEnabled
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          {/* Morning Alert Time picker trigger */}
          <Pressable
            style={[
              styles.timeRow,
              !notificationSettings.morningEnabled && styles.rowDisabled,
            ]}
            disabled={!notificationSettings.morningEnabled}
            onPress={() => setTimePickerOpen(true)}
          >
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Alert Time</Text>
              <Text style={styles.settingDesc}>
                Tap to adjust local morning notification time
              </Text>
            </View>
            <View style={styles.timeBadge}>
              <Ionicons name="time-outline" size={15} color={COLORS.accent} />
              <Text style={styles.timeBadgeText}>
                {formatHourMinute(
                  notificationSettings.morningHour,
                  notificationSettings.morningMinute
                )}
              </Text>
            </View>
          </Pressable>

          <View style={styles.divider} />

          {/* Pre-Game Reminder toggle */}
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Pre-Game Reminder</Text>
              <Text style={styles.settingDesc}>
                Fires 60 minutes before tip-off for every upcoming game
              </Text>
            </View>
            <Switch
              value={notificationSettings.preGameEnabled}
              onValueChange={(val) =>
                void updateNotificationSettings({ preGameEnabled: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                notificationSettings.preGameEnabled
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          {/* Test Notification (5s) button */}
          <Pressable
            style={styles.testNotifBtn}
            onPress={() => void handleTestNotification()}
          >
            <Ionicons name="notifications-outline" size={18} color="#090C11" />
            <Text style={styles.testNotifBtnText}>Test Notification (5s)</Text>
          </Pressable>

          {testBanner && (
            <View
              style={[
                styles.testFeedback,
                testBanner.ok ? styles.testFeedbackOk : styles.testFeedbackErr,
              ]}
            >
              <Text
                style={[
                  styles.testFeedbackText,
                  { color: testBanner.ok ? COLORS.liveGreen : COLORS.danger },
                ]}
              >
                {testBanner.message}
              </Text>
            </View>
          )}
        </View>

        {/* ── 2. DATA SOURCES & DEMO MODE ── */}
        <Text style={styles.groupLabel}>DATA SOURCES & OFFLINE MODE</Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Demo / Sample Schedule Mode</Text>
              <Text style={styles.settingDesc}>
                Display realistic LKL, EuroLeague, BCL & Lithuania games offline
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.demoMode}
              onValueChange={(val) =>
                void updateDataSourceSettings({ demoMode: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.demoMode ? COLORS.accent : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Auto-Fallback to Demo</Text>
              <Text style={styles.settingDesc}>
                Show sample fixtures if live feeds return 0 upcoming games
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.autoDemoFallback}
              onValueChange={(val) =>
                void updateDataSourceSettings({ autoDemoFallback: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.autoDemoFallback
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>LKL Built-In Parser (lkl.lt)</Text>
              <Text style={styles.settingDesc}>
                Fetches LKL fixtures & Europe/Vilnius tip-off times directly
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.enableLklScraper}
              onValueChange={(val) =>
                void updateDataSourceSettings({ enableLklScraper: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.enableLklScraper
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>EuroLeague Keyless Feed</Text>
              <Text style={styles.settingDesc}>
                Public EuroLeague JSON schedule (zero API key)
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.enableEuroLeagueFeed}
              onValueChange={(val) =>
                void updateDataSourceSettings({ enableEuroLeagueFeed: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.enableEuroLeagueFeed
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>EuroCup Keyless Feed</Text>
              <Text style={styles.settingDesc}>
                Public BKT EuroCup schedule (Lietkabelis, Wolves, etc.)
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.enableEuroCupFeed}
              onValueChange={(val) =>
                void updateDataSourceSettings({ enableEuroCupFeed: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.enableEuroCupFeed
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>BCL Official Feed</Text>
              <Text style={styles.settingDesc}>
                Basketball Champions League (championsleague.basketball)
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.enableBclFeed}
              onValueChange={(val) =>
                void updateDataSourceSettings({ enableBclFeed: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.enableBclFeed
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.settingRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>FIBA National Teams Feed</Text>
              <Text style={styles.settingDesc}>
                FIBA World Cup Qualifiers & international windows (fiba.basketball)
              </Text>
            </View>
            <Switch
              value={dataSourceSettings.enableFibaFeed}
              onValueChange={(val) =>
                void updateDataSourceSettings({ enableFibaFeed: val })
              }
              trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
              thumbColor={
                dataSourceSettings.enableFibaFeed
                  ? COLORS.accent
                  : COLORS.textMuted
              }
            />
          </View>

          <View style={styles.divider} />

          {/* Background sync info & Sync Now button */}
          <View style={styles.bgRow}>
            <View style={styles.settingInfo}>
              <Text style={styles.settingTitle}>Background Auto-Refresh</Text>
              <Text style={styles.settingDesc}>{backgroundSyncLabel}</Text>
              {cachedSchedule.lastSyncedAt && (
                <Text style={styles.lastSyncMeta}>
                  Last sync: {formatShortDate(cachedSchedule.lastSyncedAt)}
                </Text>
              )}
            </View>

            <Pressable
              style={styles.syncNowBtn}
              onPress={() => void refreshSchedule()}
              disabled={syncing}
            >
              {syncing ? (
                <ActivityIndicator size="small" color={COLORS.accent} />
              ) : (
                <>
                  <Ionicons name="sync" size={15} color={COLORS.accent} />
                  <Text style={styles.syncNowText}>Sync Now</Text>
                </>
              )}
            </Pressable>
          </View>

          {/* Feed diagnostics */}
          {cachedSchedule.sourceStatuses.length > 0 && (
            <View style={styles.diagBox}>
              <Text style={styles.diagHeading}>LAST SYNC REPORT</Text>
              {cachedSchedule.sourceStatuses.map((s) => (
                <View key={s.sourceId} style={styles.diagRow}>
                  <View
                    style={[
                      styles.diagDot,
                      { backgroundColor: s.ok ? COLORS.liveGreen : COLORS.warning },
                    ]}
                  />
                  <Text style={styles.diagName} numberOfLines={1}>
                    {s.sourceName}
                  </Text>
                  <Text style={styles.diagValue} numberOfLines={1}>
                    {s.ok ? `${s.gamesFound} raw` : s.error ?? 'Failed'}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* ── 3. CUSTOM .ICS CALENDAR FEEDS ── */}
        <View style={styles.feedsHeaderRow}>
          <Text style={styles.groupLabel}>CUSTOM CALENDAR FEEDS (.ICS / WEBCAL)</Text>
          {feeds.length > 0 && (
            <Pressable onPress={() => void resetBuiltInFeeds()}>
              <Text style={styles.resetLink}>Reset</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.feedsIntro}>
            All 5 core competitions sync automatically above. Add any optional
            http://, https://, or webcal:// .ics feed (such as Calovo, Sync2Cal,
            or FIBA friendlies calendars) to track extra schedules.
          </Text>

          {feeds.length === 0 ? (
            <Text style={styles.emptyFeedsText}>
              No custom .ics URLs added yet.
            </Text>
          ) : (
            feeds.map((feed, idx) => (
              <View key={feed.id}>
                {idx > 0 && <View style={styles.divider} />}
                <View style={styles.feedItem}>
                  <View style={styles.feedTopRow}>
                    <View style={styles.feedTitleWrap}>
                      <CompetitionBadge competition={feed.competition} compact />
                      <Text style={styles.feedName} numberOfLines={1}>
                        {feed.name}
                      </Text>
                    </View>
                    <Switch
                      value={feed.enabled}
                      onValueChange={(val) =>
                        void updateFeed(feed.id, { enabled: val })
                      }
                      trackColor={{ false: COLORS.border, true: COLORS.accentBorder }}
                      thumbColor={feed.enabled ? COLORS.accent : COLORS.textMuted}
                    />
                  </View>

                  <Text style={styles.feedUrl} numberOfLines={1}>
                    {feed.url}
                  </Text>

                  <View style={styles.feedActionsRow}>
                    <Pressable
                      style={styles.feedActionBtn}
                      onPress={() => openEditFeedModal(feed)}
                    >
                      <Ionicons
                        name="create-outline"
                        size={14}
                        color={COLORS.textSecondary}
                      />
                      <Text style={styles.feedActionText}>Edit URL</Text>
                    </Pressable>

                    <Pressable
                      style={styles.feedActionBtn}
                      onPress={() => confirmDeleteFeed(feed)}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={14}
                        color={COLORS.danger}
                      />
                      <Text style={[styles.feedActionText, { color: COLORS.danger }]}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))
          )}

          <View style={styles.divider} />

          <Pressable style={styles.addFeedBtn} onPress={openAddFeedModal}>
            <Ionicons name="add-circle-outline" size={18} color={COLORS.accent} />
            <Text style={styles.addFeedBtnText}>Add Custom .ics Calendar URL</Text>
          </Pressable>
        </View>
      </ScrollView>

      {/* Time Picker Modal */}
      <TimePickerModal
        visible={timePickerOpen}
        hour={notificationSettings.morningHour}
        minute={notificationSettings.morningMinute}
        onCancel={() => setTimePickerOpen(false)}
        onConfirm={(h, m) => {
          setTimePickerOpen(false);
          void updateNotificationSettings({ morningHour: h, morningMinute: m });
        }}
      />

      {/* Add / Edit .ics Feed Modal */}
      <Modal
        visible={feedModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFeedModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>
              {feedDraft.id ? 'Edit .ics Calendar Feed' : 'Add Custom .ics Feed'}
            </Text>

            <Text style={styles.fieldLabel}>Feed Name</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. Rytas BCL Calendar"
              placeholderTextColor={COLORS.textMuted}
              value={feedDraft.name}
              onChangeText={(name) => setFeedDraft((prev) => ({ ...prev, name }))}
            />

            <Text style={styles.fieldLabel}>
              Calendar URL (https:// or webcal://)
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder="webcal://calovo.de/..."
              placeholderTextColor={COLORS.textMuted}
              value={feedDraft.url}
              onChangeText={(url) => setFeedDraft((prev) => ({ ...prev, url }))}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />

            <Text style={styles.fieldLabel}>Default Competition Badge</Text>
            <View style={styles.compPickerRow}>
              {COMPETITION_FILTER_ORDER.map((comp) => {
                const active = feedDraft.competition === comp;
                const meta = COMPETITION_META[comp];
                return (
                  <Pressable
                    key={comp}
                    style={[
                      styles.compPickChip,
                      active && {
                        backgroundColor: meta.bg,
                        borderColor: meta.border,
                      },
                    ]}
                    onPress={() =>
                      setFeedDraft((prev) => ({ ...prev, competition: comp }))
                    }
                  >
                    <Text
                      style={[
                        styles.compPickText,
                        active && { color: meta.text },
                      ]}
                    >
                      {meta.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setFeedModalOpen(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={styles.modalSaveBtn}
                onPress={() => void handleSaveFeed()}
              >
                <Text style={styles.modalSaveText}>Save & Sync</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 44,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 1,
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  feedsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
  },
  resetLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.accent,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  statusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  enablePermBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.accent,
  },
  enablePermText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#090C11',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.border,
    marginVertical: SPACING.md,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    gap: SPACING.md,
  },
  rowDisabled: {
    opacity: 0.45,
  },
  settingInfo: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  settingDesc: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  lastSyncMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 3,
  },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  timeBadgeText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
  },
  testNotifBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#090C11',
  },
  testFeedback: {
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  testFeedbackOk: {
    backgroundColor: COLORS.liveGreenSoft,
  },
  testFeedbackErr: {
    backgroundColor: COLORS.dangerSoft,
  },
  testFeedbackText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  bgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  syncNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  syncNowText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
  },
  diagBox: {
    marginTop: SPACING.md,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    gap: 6,
  },
  diagHeading: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  diagDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  diagName: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  diagValue: {
    fontSize: 11,
    color: COLORS.textMuted,
    maxWidth: '45%',
  },
  feedsIntro: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  emptyFeedsText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  feedItem: {
    gap: 6,
  },
  feedTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  feedTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  feedName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  feedUrl: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontFamily: 'monospace',
  },
  feedActionsRow: {
    flexDirection: 'row',
    gap: SPACING.lg,
    marginTop: 4,
  },
  feedActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  feedActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  addFeedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentSoft,
  },
  addFeedBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.74)',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  modalSheet: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: SPACING.sm,
    marginBottom: 6,
  },
  modalInput: {
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  compPickerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
    marginBottom: SPACING.xl,
  },
  compPickChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  compPickText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modalActions: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  modalSaveBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#090C11',
  },
});
