import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { Sora_600SemiBold, Sora_700Bold } from '@expo-google-fonts/sora';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AuthProvider, useAuth } from '@/providers/AuthProvider';
import { PlanProvider } from '@/providers/PlanProvider';
import { ThemeProvider, useAppTheme } from '@/providers/ThemeProvider';
import { colors, theme } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Sora_600SemiBold,
    Sora_700Bold,
    ...Ionicons.font,
  });

  if (!fontsLoaded && !fontError) return null;

  return (
    <ThemeProvider>
      <ThemedApp />
    </ThemeProvider>
  );
}

/** Navigation colours and the status bar follow the chosen theme (Settings → Appearance). */
function ThemedApp() {
  const { name } = useAppTheme();
  const base = theme.dark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    dark: theme.dark,
    colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text, border: colors.divider },
  };
  return (
    <NavThemeProvider value={navTheme}>
      <AuthProvider>
        <StatusBar style={theme.statusBar} />
        <RootNavigator themeName={name} />
      </AuthProvider>
    </NavThemeProvider>
  );
}

function RootNavigator({ themeName }: { themeName: string }) {
  const { loading, session } = useAuth();
  const signedIn = !!session;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  // Keep the splash screen up until we know whether someone is logged in.
  if (loading) return null;

  return (
    // Re-created per user so one account never sees another's cached plan, and per theme so
    // every screen is rebuilt with the new colours.
    <PlanProvider key={`${session?.user.id ?? 'signed-out'}:${themeName}`}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        {/* Only logged-in users can reach the app… */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="plan" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
        {/* …and logged-out users only see the login pop-up. */}
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </PlanProvider>
  );
}
