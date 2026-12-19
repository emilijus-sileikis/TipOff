import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COMPETITION_META, RADIUS } from '../constants/theme';
import { CompetitionId } from '../types';

interface CompetitionBadgeProps {
  competition: CompetitionId;
  compact?: boolean;
}

export function CompetitionBadge({ competition, compact = false }: CompetitionBadgeProps) {
  const meta = COMPETITION_META[competition];
  return (
    <View
      style={[
        styles.badge,
        compact && styles.badgeCompact,
        { backgroundColor: meta.bg, borderColor: meta.border },
      ]}
    >
      <Text
        style={[
          styles.label,
          compact && styles.labelCompact,
          { color: meta.text },
        ]}
        numberOfLines={1}
      >
        {meta.shortLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  badgeCompact: {
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  labelCompact: {
    fontSize: 10,
  },
});
