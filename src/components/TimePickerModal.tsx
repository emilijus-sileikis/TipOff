import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../constants/theme';
import { formatHourMinute, pad2 } from '../utils/dateUtils';

interface TimePickerModalProps {
  visible: boolean;
  hour: number;
  minute: number;
  onCancel: () => void;
  onConfirm: (hour: number, minute: number) => void;
}

const PRESETS = [
  { label: '07:30', h: 7, m: 30 },
  { label: '08:00', h: 8, m: 0 },
  { label: '09:00', h: 9, m: 0 },
  { label: '10:00', h: 10, m: 0 },
  { label: '12:00', h: 12, m: 0 },
];

function TimePickerContent({
  initialHour,
  initialMinute,
  onCancel,
  onConfirm,
}: {
  initialHour: number;
  initialMinute: number;
  onCancel: () => void;
  onConfirm: (hour: number, minute: number) => void;
}) {
  const [draftHour, setDraftHour] = useState(initialHour);
  const [draftMinute, setDraftMinute] = useState(initialMinute);

  const stepHour = (delta: number) => {
    setDraftHour((prev) => (prev + delta + 24) % 24);
  };

  const stepMinute = (delta: number) => {
    setDraftMinute((prev) => (prev + delta + 60) % 60);
  };

  return (
    <View style={styles.sheet}>
      <View style={styles.header}>
        <Text style={styles.title}>Morning Alert Time</Text>
        <Text style={styles.subtitle}>
          Local 24-hour clock on game days
        </Text>
      </View>

      {/* Hour / Minute steppers */}
      <View style={styles.stepperRow}>
        <View style={styles.column}>
          <Pressable
            style={styles.arrowBtn}
            onPress={() => stepHour(1)}
            accessibilityLabel="Increase hour"
          >
            <Ionicons name="chevron-up" size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.digit}>{pad2(draftHour)}</Text>
          <Pressable
            style={styles.arrowBtn}
            onPress={() => stepHour(-1)}
            accessibilityLabel="Decrease hour"
          >
            <Ionicons name="chevron-down" size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.unitLabel}>HOUR</Text>
        </View>

        <Text style={styles.colon}>:</Text>

        <View style={styles.column}>
          <Pressable
            style={styles.arrowBtn}
            onPress={() => stepMinute(5)}
            accessibilityLabel="Increase minute"
          >
            <Ionicons name="chevron-up" size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.digit}>{pad2(draftMinute)}</Text>
          <Pressable
            style={styles.arrowBtn}
            onPress={() => stepMinute(-5)}
            accessibilityLabel="Decrease minute"
          >
            <Ionicons name="chevron-down" size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.unitLabel}>MIN</Text>
        </View>
      </View>

      {/* Quick presets */}
      <View style={styles.presetsRow}>
        {PRESETS.map((p) => {
          const active = draftHour === p.h && draftMinute === p.m;
          return (
            <Pressable
              key={p.label}
              onPress={() => {
                setDraftHour(p.h);
                setDraftMinute(p.m);
              }}
              style={[styles.presetChip, active && styles.presetChipActive]}
            >
              <Text
                style={[
                  styles.presetText,
                  active && styles.presetTextActive,
                ]}
              >
                {p.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Actions */}
      <View style={styles.actions}>
        <Pressable style={styles.cancelBtn} onPress={onCancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          style={styles.confirmBtn}
          onPress={() => onConfirm(draftHour, draftMinute)}
        >
          <Text style={styles.confirmText}>
            Save {formatHourMinute(draftHour, draftMinute)}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function TimePickerModal({
  visible,
  hour,
  minute,
  onCancel,
  onConfirm,
}: TimePickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.backdrop}>
        {visible && (
          <TimePickerContent
            initialHour={hour}
            initialMinute={minute}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xl,
  },
  header: {
    marginBottom: SPACING.lg,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
    marginVertical: SPACING.sm,
  },
  column: {
    alignItems: 'center',
    gap: 6,
  },
  arrowBtn: {
    width: 64,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceHighlight,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: {
    fontSize: 40,
    fontWeight: '800',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
    paddingVertical: 4,
  },
  colon: {
    fontSize: 36,
    fontWeight: '800',
    color: COLORS.accent,
    marginBottom: 18,
  },
  unitLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 1,
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: SPACING.lg,
    marginBottom: SPACING.xl,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  presetChipActive: {
    backgroundColor: COLORS.accentSoft,
    borderColor: COLORS.accent,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    color: COLORS.accent,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  confirmBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
  },
  confirmText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#090C11',
  },
});
