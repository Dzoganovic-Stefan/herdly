import { Fraunces_600SemiBold, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StartupErrorBoundary } from '../components/StartupErrorBoundary';
import { DATABASE_NAME, failStartup, initDatabase } from '../db';
import { colors } from '../theme';

// Keep the splash screen visible until the fonts are loaded,
// so the user never sees text flash in the wrong font.
SplashScreen.preventAutoHideAsync();

// Root layout: loads fonts, then renders the (tabs) group below.
// Think of it as the "main window" that wraps every screen.
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    Fraunces_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    // Hide the splash also on error: the app still works with system fonts.
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <>
      <StatusBar style="dark" />
      {/* Opens (and on first run creates) the local database; screens get it
          with useSQLiteContext(). Works fully offline. If it cannot be opened
          or updated, the boundary shows a readable error screen instead of a
          dead splash screen. */}
      <StartupErrorBoundary>
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase} onError={failStartup}>
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
            }}
          />
        </SQLiteProvider>
      </StartupErrorBoundary>
    </>
  );
}
