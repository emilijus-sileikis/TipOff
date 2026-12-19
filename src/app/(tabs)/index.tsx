import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GameCard } from '../../components/GameCard';
import { COMPETITION_FILTER_ORDER } from '../../constants/teams';
import { COLORS, COMPETITION_META, RADIUS, SPACING } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { CompetitionId, GameFixture } from '../../types';
import {
  formatDateSectionHeader,
  formatLocalTime24h,
  getLocalDateKey,
  isTodayLocal,
} from '../../utils/dateUtils';

export default function GamesScreen() {
  const {
    hydrated,
    syncing,
    cachedSchedule,
    selectedTeamIds,
    customKeywords,
    refreshSchedule,
  } = useApp();

  const [selectedComp, setSelectedComp] = useState<CompetitionId | 'ALL'>('ALL');
  const [cooldownNotice, setCooldownNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const showCooldownNotice = useCallback((message: string) => {
    setCooldownNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setCooldownNotice(null);
    }, 3000);
  }, []);

  const handleRefresh = useCallback(async () => {
    const res = await refreshSchedule({ force: false });
    if (res.skipped && res.retryInSeconds) {
      const mins = Math.ceil(res.retryInSeconds / 60);
      showCooldownNotice(
        `Already up to date · next refresh in ${mins} ${mins === 1 ? 'min' : 'mins'}`
      );
    }
  }, [refreshSchedule, showCooldownNotice]);

  const filteredGames = useMemo(() => {
    if (selectedComp === 'ALL') return cachedSchedule.games;
    return cachedSchedule.games.filter((g) => g.competition === selectedComp);
  }, [cachedSchedule.games, selectedComp]);

  const { todayGames, upcomingGroups } = useMemo(() => {
    const now = new Date();
    const today: GameFixture[] = [];
    const groupedMap = new Map<string, { header: string; games: GameFixture[] }>();

    for (const game of filteredGames) {
      if (isTodayLocal(game.tipOffIso, now)) {
        today.push(game);
      } else {
        const key = getLocalDateKey(game.tipOffIso);
        const existing = groupedMap.get(key);
        if (existing) {
          existing.games.push(game);
        } else {
          groupedMap.set(key, {
            header: formatDateSectionHeader(game.tipOffIso, now),
            games: [game],
          });
        }
      }
    }

    return {
      todayGames: today,
      upcomingGroups: Array.from(groupedMap.entries()).map(([key, value]) => ({
        key,
        ...value,
      })),
    };
  }, [filteredGames]);

  const lastSyncDisplay = cachedSchedule.lastSyncedAt
    ? `Synced ${formatLocalTime24h(cachedSchedule.lastSyncedAt)}`
    : 'Select teams to sync';

  const hasFiltersConfigured =
    selectedTeamIds.length > 0 || customKeywords.length > 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <View style={styles.brandRow}>
            <Image
              source={require('../../../assets/icon.png')}
              style={styles.brandLogo}
              resizeMode="cover"
            />
            <Text style={styles.brandTitle}>TipOff</Text>
          </View>
          <Text style={styles.headerSub}>
            {lastSyncDisplay} · Next 14 days
          </Text>
        </View>

        {hasFiltersConfigured && (
          <Pressable
            style={[styles.refreshBtn, syncing && styles.refreshBtnDisabled]}
            onPress={() => void handleRefresh()}
            disabled={syncing}
            accessibilityLabel="Refresh schedule"
          >
            {syncing ? (
              <ActivityIndicator size="small" color={COLORS.accent} />
            ) : (
              <Ionicons name="refresh" size={20} color={COLORS.textPrimary} />
            )}
          </Pressable>
        )}
      </View>

      {/* Subtle cooldown feedback bar */}
      {cooldownNotice && (
        <View style={styles.cooldownBanner}>
          <Ionicons
            name="checkmark-circle-outline"
            size={15}
            color={COLORS.liveGreen}
          />
          <Text style={styles.cooldownText}>{cooldownNotice}</Text>
        </View>
      )}

      {/* Competition Filter Bar */}
      {hasFiltersConfigured && (
        <View style={styles.filterBarWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterBar}
          >
            <Pressable
              style={[
                styles.filterChip,
                selectedComp === 'ALL' && styles.filterChipActive,
              ]}
              onPress={() => setSelectedComp('ALL')}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedComp === 'ALL' && styles.filterChipTextActive,
                ]}
              >
                All ({cachedSchedule.games.length})
              </Text>
            </Pressable>

            {COMPETITION_FILTER_ORDER.map((comp) => {
              const count = cachedSchedule.games.filter(
                (g) => g.competition === comp
              ).length;
              const active = selectedComp === comp;
              const meta = COMPETITION_META[comp];
              return (
                <Pressable
                  key={comp}
                  style={[
                    styles.filterChip,
                    active && {
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                    },
                  ]}
                  onPress={() => setSelectedComp(comp)}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && { color: meta.text },
                    ]}
                  >
                    {meta.shortLabel}
                    {count > 0 ? ` (${count})` : ''}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Main Feed */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          hasFiltersConfigured ? (
            <RefreshControl
              refreshing={syncing}
              onRefresh={() => void handleRefresh()}
              tintColor={COLORS.accent}
              colors={[COLORS.accent]}
              progressBackgroundColor={COLORS.surfaceElevated}
            />
          ) : undefined
        }
      >
        {!hydrated ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="large" color={COLORS.accent} />
            <Text style={styles.loadingText}>Loading your cached schedule…</Text>
          </View>
        ) : !hasFiltersConfigured ? (
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={38} color={COLORS.accent} />
            <Text style={styles.emptyTitle}>Pick Your Teams</Text>
            <Text style={styles.emptyBody}>
              Select up to 6 teams across LKL, EuroLeague, EuroCup, BCL, and FIBA
              to track their games and get local game-day alerts.
            </Text>
            <Pressable
              style={styles.ctaButton}
              onPress={() => router.push('/teams')}
            >
              <Text style={styles.ctaButtonText}>Choose Teams</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Playing Today Section */}
            <View style={styles.sectionHeaderRow}>
              <View style={styles.sectionTitleGroup}>
                <View style={styles.liveDot} />
                <Text style={styles.sectionTitleToday}>PLAYING TODAY</Text>
              </View>
              <Text style={styles.sectionCount}>
                {todayGames.length} {todayGames.length === 1 ? 'game' : 'games'}
              </Text>
            </View>

            {todayGames.length > 0 ? (
              todayGames.map((game) => (
                <GameCard key={game.id} game={game} variant="today" />
              ))
            ) : (
              <View style={styles.noTodayCard}>
                <Ionicons name="moon-outline" size={18} color={COLORS.textMuted} />
                <Text style={styles.noTodayText}>
                  No followed teams playing today
                  {upcomingGroups.length > 0
                    ? ` · Next tip-off ${upcomingGroups[0].header}`
                    : ''}
                </Text>
              </View>
            )}

            {/* Next 14 Days Chronological Schedule */}
            <View style={[styles.sectionHeaderRow, styles.upcomingSectionTop]}>
              <Text style={styles.sectionTitle}>UPCOMING · NEXT 14 DAYS</Text>
              <Text style={styles.sectionCount}>
                {filteredGames.length - todayGames.length} scheduled
              </Text>
            </View>

            {upcomingGroups.length > 0 ? (
              upcomingGroups.map((group) => (
                <View key={group.key} style={styles.dayGroup}>
                  <Text style={styles.dayHeader}>{group.header}</Text>
                  {group.games.map((game) => (
                    <GameCard key={game.id} game={game} variant="upcoming" />
                  ))}
                </View>
              ))
            ) : todayGames.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="calendar-outline" size={34} color={COLORS.textMuted} />
                <Text style={styles.emptyTitle}>No Upcoming Games</Text>
                <Text style={styles.emptyBody}>
                  {selectedComp !== 'ALL'
                    ? `No ${COMPETITION_META[selectedComp].shortLabel} games in the next 14 days for your selected teams.`
                    : 'No scheduled fixtures in the next 14 days for your selected teams and competitions.'}
                </Text>
                {selectedComp !== 'ALL' && (
                  <Pressable
                    style={styles.secondaryBtn}
                    onPress={() => setSelectedComp('ALL')}
                  >
                    <Text style={styles.secondaryBtnText}>Show All Competitions</Text>
                  </Pressable>
                )}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLogo: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  brandTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  headerSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtnDisabled: {
    opacity: 0.7,
  },
  cooldownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.liveGreenSoft,
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  cooldownText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  filterBarWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
  },
  filterBar: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.accent,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 36,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  upcomingSectionTop: {
    marginTop: SPACING.lg,
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.accent,
  },
  sectionTitleToday: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.accent,
    letterSpacing: 1,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  noTodayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 14,
    marginBottom: SPACING.sm,
  },
  noTodayText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    flex: 1,
  },
  dayGroup: {
    marginBottom: SPACING.md,
  },
  dayHeader: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
    marginTop: 4,
  },
  loadingState: {
    alignItems: 'center',
    paddingVertical: 64,
    gap: SPACING.md,
  },
  loadingText: {
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.lg,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  ctaButton: {
    marginTop: SPACING.sm,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  ctaButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#090C11',
  },
  secondaryBtn: {
    marginTop: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceHighlight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
});
