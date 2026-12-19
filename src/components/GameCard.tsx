import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getTeamById } from '../constants/teams';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { GameFixture } from '../types';
import { formatLocalTime24h, formatRelativeCountdown } from '../utils/dateUtils';
import { normalizeMatchText } from '../utils/teamMatcher';
import { CompetitionBadge } from './CompetitionBadge';

interface GameCardProps {
  game: GameFixture;
  variant?: 'today' | 'upcoming';
}

function isSideFollowed(sideName: string, matchedTeamIds: string[], matchedKeywords: string[]): boolean {
  const normSide = normalizeMatchText(sideName);
  for (const id of matchedTeamIds) {
    const team = getTeamById(id);
    if (!team) continue;
    const candidates = [team.name, team.shortName, ...team.aliases];
    if (
      candidates.some((alias) => {
        const normAlias = normalizeMatchText(alias);
        return normAlias.length >= 4 && normSide.includes(normAlias);
      })
    ) {
      return true;
    }
  }
  for (const kw of matchedKeywords) {
    const normKw = normalizeMatchText(kw);
    if (normKw && normSide.includes(normKw)) return true;
  }
  return false;
}

export function GameCard({ game, variant = 'upcoming' }: GameCardProps) {
  const isToday = variant === 'today';
  const tipOffTime = formatLocalTime24h(game.tipOffIso);
  const countdown = formatRelativeCountdown(game.tipOffIso);

  const homeFollowed = isSideFollowed(
    game.homeTeam,
    game.matchedTeamIds,
    game.matchedKeywords
  );
  const awayFollowed = isSideFollowed(
    game.awayTeam,
    game.matchedTeamIds,
    game.matchedKeywords
  );

  return (
    <View style={[styles.card, isToday && styles.cardToday]}>
      {/* Top row: competition badge + countdown / round */}
      <View style={styles.topRow}>
        <View style={styles.topLeft}>
          <CompetitionBadge competition={game.competition} />
          {game.source === 'demo' && (
            <View style={styles.demoTag}>
              <Text style={styles.demoTagText}>DEMO</Text>
            </View>
          )}
        </View>

        <View style={[styles.timeChip, isToday && styles.timeChipToday]}>
          <Ionicons
            name="time-outline"
            size={13}
            color={isToday ? COLORS.accent : COLORS.textSecondary}
          />
          <Text style={[styles.timeText, isToday && styles.timeTextToday]}>
            {tipOffTime}
          </Text>
          {isToday && countdown ? (
            <Text style={styles.countdownText}>· {countdown}</Text>
          ) : null}
        </View>
      </View>

      {/* Matchup block */}
      <View style={styles.matchupContainer}>
        <View style={styles.teamRow}>
          <View style={styles.teamNameWrap}>
            <View
              style={[
                styles.teamDot,
                { backgroundColor: homeFollowed ? COLORS.accent : COLORS.border },
              ]}
            />
            <Text
              style={[
                styles.teamName,
                homeFollowed && styles.teamNameFollowed,
              ]}
              numberOfLines={1}
            >
              {game.homeTeam}
            </Text>
          </View>
          <View style={styles.sideMeta}>
            {game.homeAbbr ? (
              <Text style={styles.abbrText}>{game.homeAbbr}</Text>
            ) : null}
            <Text style={styles.homeAwayTag}>HOME</Text>
          </View>
        </View>

        <View style={styles.vsDivider}>
          <View style={styles.vsLine} />
          <Text style={styles.vsText}>VS</Text>
          <View style={styles.vsLine} />
        </View>

        <View style={styles.teamRow}>
          <View style={styles.teamNameWrap}>
            <View
              style={[
                styles.teamDot,
                { backgroundColor: awayFollowed ? COLORS.accent : COLORS.border },
              ]}
            />
            <Text
              style={[
                styles.teamName,
                awayFollowed && styles.teamNameFollowed,
              ]}
              numberOfLines={1}
            >
              {game.awayTeam}
            </Text>
          </View>
          <View style={styles.sideMeta}>
            {game.awayAbbr ? (
              <Text style={styles.abbrText}>{game.awayAbbr}</Text>
            ) : null}
            <Text style={styles.homeAwayTag}>AWAY</Text>
          </View>
        </View>
      </View>

      {/* Footer metadata */}
      {(game.venue || game.round || game.broadcast) && (
        <View style={styles.footerRow}>
          {game.venue ? (
            <View style={styles.metaItem}>
              <Ionicons name="location-outline" size={12} color={COLORS.textMuted} />
              <Text style={styles.metaText} numberOfLines={1}>
                {game.venue}
              </Text>
            </View>
          ) : null}
          {game.round ? (
            <Text style={styles.roundText} numberOfLines={1}>
              {game.round}
            </Text>
          ) : null}
          {game.broadcast ? (
            <View style={styles.metaItem}>
              <Ionicons name="tv-outline" size={12} color={COLORS.textMuted} />
              <Text style={styles.metaText} numberOfLines={1}>
                {game.broadcast}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
  },
  cardToday: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.accentBorder,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
    gap: SPACING.sm,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  demoTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceHighlight,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  demoTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.6,
  },
  timeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceHighlight,
  },
  timeChipToday: {
    backgroundColor: COLORS.accentSoft,
  },
  timeText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  timeTextToday: {
    color: COLORS.accent,
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  matchupContainer: {
    gap: 6,
  },
  teamRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  teamNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  teamDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  teamName: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textSecondary,
    flexShrink: 1,
  },
  teamNameFollowed: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  sideMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  abbrText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  homeAwayTag: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    width: 32,
    textAlign: 'right',
  },
  vsDivider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 16,
  },
  vsLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.border,
  },
  vsText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
  footerRow: {
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.borderSubtle,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: '65%',
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  roundText: {
    fontSize: 12,
    color: COLORS.textMuted,
    flexShrink: 1,
  },
});
