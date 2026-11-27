import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

/** False until the two values in .env.local are filled in. */
export const supabaseConfigured = url.startsWith('https://') && !url.includes('YOUR-PROJECT-ID') && key.length > 20;

export const supabase = createClient(supabaseConfigured ? url : 'https://placeholder.supabase.co', key || 'placeholder', {
  auth: {
    // Phones keep the login in AsyncStorage; the browser uses localStorage automatically.
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Only refresh the login token while the app is open (saves battery on phones).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
