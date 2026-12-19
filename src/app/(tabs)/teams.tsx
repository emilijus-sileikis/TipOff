import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CompetitionBadge } from '../../components/CompetitionBadge';
import {
  COMPETITION_FILTER_ORDER,
  MAX_SELECTED_TEAMS,
  TEAM_CATALOG,
} from '../../constants/teams';
import { COLORS, COMPETITION_META, RADIUS, SPACING } from '../../constants/theme';
import { useApp } from '../../context/AppContext';
import { CompetitionId } from '../../types';
import {
  getEnabledCompetitionsForTeam,
  normalizeMatchText,
} from '../../utils/teamMatcher';

export default function TeamsScreen() {
  const {
    selectedTeamIds,
    teamCompetitions,
    customKeywords,
    toggleTeam,
    toggleTeamCompetition,
    addCustomKeyword,
    removeCustomKeyword,
  } = useApp();

  const [activeComp, setActiveComp] = useState<CompetitionId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [keywordInput, setKeywordInput] = useState('');

  const selectedSet = useMemo(() => new Set(selectedTeamIds), [selectedTeamIds]);

  const filteredTeams = useMemo(() => {
    const normSearch = normalizeMatchText(searchQuery);
    return TEAM_CATALOG.filter((team) => {
      const compMatch =
        activeComp === 'ALL' || team.competitions.includes(activeComp);
      if (!compMatch) return false;
      if (!normSearch) return true;
      const haystack = normalizeMatchText(
        [team.name, team.shortName, team.abbreviation, ...team.aliases].join(' ')
      );
      return haystack.includes(normSearch);
    });
  }, [activeComp, searchQuery]);

  const handleToggleTeam = async (teamId: string) => {
    const res = await toggleTeam(teamId);
    if (!res.ok && res.reason) {
      Alert.alert('Team Limit Reached', res.reason);
    }
  };

  const handleToggleComp = async (teamId: string, comp: CompetitionId) => {
    const res = await toggleTeamCompetition(teamId, comp);
    if (!res.ok && res.reason) {
      Alert.alert('Competition Required', res.reason);
    }
  };

  const handleAddKeyword = async () => {
    const cleaned = keywordInput.trim();
    if (!cleaned) return;
    await addCustomKeyword(cleaned);
    setKeywordInput('');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Teams</Text>
          <Text style={styles.subtitle}>
            Follow up to {MAX_SELECTED_TEAMS} teams & choose which leagues alert you
          </Text>
        </View>
        <View style={styles.counterBadge}>
          <Text style={styles.counterText}>
            {selectedTeamIds.length}/{MAX_SELECTED_TEAMS}
          </Text>
        </View>
      </View>

      {/* Slot indicator strip */}
      <View style={styles.slotBar}>
        {Array.from({ length: MAX_SELECTED_TEAMS }).map((_, idx) => (
          <View
            key={idx}
            style={[
              styles.slotSegment,
              idx < selectedTeamIds.length && styles.slotSegmentFilled,
            ]}
          />
        ))}
      </View>

      {/* Search bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={COLORS.textMuted} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search Žalgiris, Rytas, Lithuania, Real Madrid…"
          placeholderTextColor={COLORS.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <Pressable onPress={() => setSearchQuery('')}>
            <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
          </Pressable>
        )}
      </View>

      {/* Competition Filter Pills */}
      <View style={styles.compTabsWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.compTabs}
        >
          <Pressable
            style={[
              styles.compPill,
              activeComp === 'ALL' && styles.compPillActive,
            ]}
            onPress={() => setActiveComp('ALL')}
          >
            <Text
              style={[
                styles.compPillText,
                activeComp === 'ALL' && styles.compPillTextActive,
              ]}
            >
              All
            </Text>
          </Pressable>

          {COMPETITION_FILTER_ORDER.map((comp) => {
            const active = activeComp === comp;
            const meta = COMPETITION_META[comp];
            return (
              <Pressable
                key={comp}
                style={[
                  styles.compPill,
                  active && {
                    backgroundColor: meta.bg,
                    borderColor: meta.border,
                  },
                ]}
                onPress={() => setActiveComp(comp)}
              >
                <Text
                  style={[
                    styles.compPillText,
                    active && { color: meta.text },
                  ]}
                >
                  {meta.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Team catalog list */}
        <Text style={styles.sectionHeading}>
          TEAMS ({filteredTeams.length})
        </Text>

        {filteredTeams.map((team) => {
          const isSelected = selectedSet.has(team.id);
          const atLimit =
            !isSelected && selectedTeamIds.length >= MAX_SELECTED_TEAMS;
          const enabledComps = isSelected
            ? getEnabledCompetitionsForTeam(team, teamCompetitions)
            : team.competitions;
          const hasMultipleComps = team.competitions.length > 1;

          return (
            <View
              key={team.id}
              style={[
                styles.teamCardOuter,
                isSelected && styles.teamCardSelected,
                atLimit && styles.teamCardDisabled,
              ]}
            >
              <Pressable
                style={styles.teamCardMain}
                onPress={() => void handleToggleTeam(team.id)}
              >
                <View
                  style={[
                    styles.colorStripe,
                    { backgroundColor: team.accentColor },
                  ]}
                />

                <View style={styles.abbrBox}>
                  <Text style={styles.abbrLabel}>{team.abbreviation}</Text>
                </View>

                <View style={styles.teamInfo}>
                  <Text style={styles.teamName} numberOfLines={1}>
                    {team.name}
                  </Text>
                  <View style={styles.badgesRow}>
                    {team.competitions.map((comp) => (
                      <CompetitionBadge key={comp} competition={comp} compact />
                    ))}
                  </View>
                </View>

                <View
                  style={[
                    styles.checkCircle,
                    isSelected && styles.checkCircleActive,
                  ]}
                >
                  {isSelected ? (
                    <Ionicons name="checkmark" size={16} color="#090C11" />
                  ) : (
                    <Ionicons name="add" size={16} color={COLORS.textMuted} />
                  )}
                </View>
              </Pressable>

              {/* Per-team competition filter toggles when selected & plays in multiple competitions */}
              {isSelected && hasMultipleComps && (
                <View style={styles.compToggleFooter}>
                  <Text style={styles.compToggleLabel}>Track & alert for:</Text>
                  <View style={styles.compToggleRow}>
                    {team.competitions.map((comp) => {
                      const active = enabledComps.includes(comp);
                      const meta = COMPETITION_META[comp];
                      return (
                        <Pressable
                          key={comp}
                          style={[
                            styles.compToggleChip,
                            active
                              ? {
                                  backgroundColor: meta.bg,
                                  borderColor: meta.border,
                                }
                              : styles.compToggleChipOff,
                          ]}
                          onPress={() => void handleToggleComp(team.id, comp)}
                        >
                          <Ionicons
                            name={active ? 'checkmark-circle' : 'ellipse-outline'}
                            size={14}
                            color={active ? meta.text : COLORS.textMuted}
                          />
                          <Text
                            style={[
                              styles.compToggleText,
                              { color: active ? meta.text : COLORS.textMuted },
                            ]}
                          >
                            {meta.shortLabel}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}
            </View>
          );
        })}

        {/* Custom Keywords Section */}
        <View style={styles.keywordsSection}>
          <Text style={styles.sectionHeading}>CUSTOM CALENDAR KEYWORDS</Text>
          <Text style={styles.keywordsHint}>
            Add any extra team name or phrase to match against custom .ics
            calendar event titles (diacritic-insensitive).
          </Text>

          <View style={styles.keywordInputRow}>
            <TextInput
              style={styles.keywordInput}
              placeholder="e.g. Gargždai, Lietuva U20, Monaco…"
              placeholderTextColor={COLORS.textMuted}
              value={keywordInput}
              onChangeText={setKeywordInput}
              onSubmitEditing={() => void handleAddKeyword()}
              returnKeyType="done"
            />
            <Pressable
              style={[
                styles.addKwBtn,
                !keywordInput.trim() && styles.addKwBtnDisabled,
              ]}
              onPress={() => void handleAddKeyword()}
              disabled={!keywordInput.trim()}
            >
              <Text style={styles.addKwBtnText}>Add</Text>
            </Pressable>
          </View>

          {customKeywords.length > 0 ? (
            <View style={styles.keywordPillsWrap}>
              {customKeywords.map((kw) => (
                <View key={kw} style={styles.keywordPill}>
                  <Text style={styles.keywordPillText}>{kw}</Text>
                  <Pressable
                    onPress={() => void removeCustomKeyword(kw)}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={14} color={COLORS.accent} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.noKeywordsText}>
              No custom keywords added yet.
            </Text>
          )}
        </View>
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
    paddingBottom: SPACING.sm,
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
  counterBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  counterText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  slotBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
  },
  slotSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceHighlight,
  },
  slotSegmentFilled: {
    backgroundColor: COLORS.accent,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.md,
    paddingHorizontal: SPACING.md,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  compTabsWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.borderSubtle,
  },
  compTabs: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    gap: 8,
  },
  compPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  compPillActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  compPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  compPillTextActive: {
    color: COLORS.accent,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 40,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 1,
    marginBottom: SPACING.sm,
  },
  teamCardOuter: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    overflow: 'hidden',
  },
  teamCardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: SPACING.md,
    paddingVertical: 12,
  },
  teamCardSelected: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.accentBorder,
  },
  teamCardDisabled: {
    opacity: 0.52,
  },
  colorStripe: {
    width: 4,
    alignSelf: 'stretch',
    marginRight: SPACING.md,
  },
  abbrBox: {
    width: 44,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceHighlight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  abbrLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: 0.5,
  },
  teamInfo: {
    flex: 1,
    gap: 5,
    marginRight: SPACING.sm,
  },
  teamName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkCircleActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  compToggleFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  compToggleLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  compToggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  compToggleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  compToggleChipOff: {
    backgroundColor: COLORS.surfaceHighlight,
    borderColor: COLORS.border,
    opacity: 0.65,
  },
  compToggleText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  keywordsSection: {
    marginTop: SPACING.xl,
    paddingTop: SPACING.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  keywordsHint: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
    marginBottom: SPACING.md,
  },
  keywordInputRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  keywordInput: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  addKwBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addKwBtnDisabled: {
    opacity: 0.45,
  },
  addKwBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#090C11',
  },
  keywordPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  keywordPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.accentSoft,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  keywordPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  noKeywordsText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
