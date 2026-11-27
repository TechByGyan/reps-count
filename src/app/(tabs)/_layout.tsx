import { Redirect } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { View } from 'react-native';

import { GlassTabBar, TABS, TabButton } from '@/components/GlassTabBar';
import { useAuth } from '@/providers/AuthProvider';
import { colors } from '@/theme';

// Note: expo-router needs the TabTrigger elements written directly here
// (not hidden inside another component) so it can discover the tabs.
export default function TabsLayout() {
  const { profile } = useAuth();
  // First time after sign-up: build the weekly plan before anything else.
  if (profile && !profile.onboarded_at) return <Redirect href="/plan" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs>
        <TabSlot style={{ flex: 1 }} />
        <TabList asChild>
          <GlassTabBar>
            {TABS.map((t) => (
              <TabTrigger key={t.name} name={t.name} href={t.href} asChild>
                <TabButton icon={t.icon} iconActive={t.iconActive} label={t.label} />
              </TabTrigger>
            ))}
          </GlassTabBar>
        </TabList>
      </Tabs>
    </View>
  );
}
