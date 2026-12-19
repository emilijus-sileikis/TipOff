import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { Platform } from 'react-native';
import { COLORS } from '../../constants/theme';
import { useApp } from '../../context/AppContext';

export default function TabsLayout() {
  const { selectedTeamIds } = useApp();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.accent,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: '#0C1017',
          borderTopColor: COLORS.borderSubtle,
          borderTopWidth: 1,
          height: Platform.OS === 'android' ? 64 : 84,
          paddingBottom: Platform.OS === 'android' ? 8 : 24,
          paddingTop: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 0.2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Games',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'basketball' : 'basketball-outline'}
              size={size}
              color={typeof color === 'string' ? color : COLORS.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="teams"
        options={{
          title: 'My Teams',
          tabBarBadge: selectedTeamIds.length > 0 ? selectedTeamIds.length : undefined,
          tabBarBadgeStyle: {
            backgroundColor: COLORS.accent,
            color: '#090C11',
            fontSize: 10,
            fontWeight: '800',
          },
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'shield' : 'shield-outline'}
              size={size}
              color={typeof color === 'string' ? color : COLORS.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? 'notifications' : 'notifications-outline'}
              size={size}
              color={typeof color === 'string' ? color : COLORS.textMuted}
            />
          ),
        }}
      />
    </Tabs>
  );
}
