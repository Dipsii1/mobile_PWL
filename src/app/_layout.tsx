import '@/global.css';

import { MaterialSymbols_400Regular } from '@expo-google-fonts/material-symbols/400Regular';
import { MaterialSymbols_400Regular_Filled } from '@expo-google-fonts/material-symbols/400Regular_Filled';
import { useFonts } from '@expo-google-fonts/material-symbols/useFonts';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { LogBox } from 'react-native';

import { DialogProvider } from '@/components/tixo/dialog';
import { T } from '@/constants/tixo';
import { AuthProvider, useAuth } from '@/context/auth-context';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

SplashScreen.preventAutoHideAsync();
// shortcut: warning dari react-native-css-interop (NativeWind), hapus saat NativeWind berhenti memakai ImageBackground.
LogBox.ignoreLogs(['ImageBackground is deprecated']);

const TixoTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: T.bg, card: T.card, primary: T.accent },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    MaterialSymbols: MaterialSymbols_400Regular,
    MaterialSymbolsFilled: MaterialSymbols_400Regular_Filled,
  });
  const ready = fontsLoaded || fontError != null;

  if (!ready) return null;

  return (
    <AuthProvider>
      <ThemeProvider value={TixoTheme}>
        <DialogProvider>
          <RootNavigator />
        </DialogProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

function RootNavigator() {
  const { token, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading) SplashScreen.hideAsync();
  }, [isLoading]);

  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data ?? {};
      const id = data.reference_id == null ? '' : String(data.reference_id);
      if (/^\d+$/.test(id) && data.reference_type === 'event') {
        router.navigate({ pathname: '/event/[id]', params: { id } });
      } else if (/^\d+$/.test(id) && data.reference_type === 'order') {
        router.navigate({ pathname: '/order/[id]', params: { id } });
      } else if (/^\d+$/.test(id) && data.reference_type === 'ticket') {
        router.navigate({ pathname: '/ticket/[id]', params: { id } });
      } else {
        router.navigate('/notifications');
      }
    });
    return () => subscription.remove();
  }, []);

  // Splash tetap tampil selama sesi dipulihkan dari penyimpanan.
  if (isLoading) return null;



  const signedIn = token != null;

  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade_from_bottom' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="verify-email" options={{ animation: 'slide_from_right' }} />
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="auth" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="forgot-password" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="reset-password" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="explore" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="event/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="checkout/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="payment/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="edit-profile" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="ticket/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="order/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
    </Stack>
  );
}
