import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { LogBox, StatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useIconFonts } from '@/src/hooks/use-icon-fonts';
import { AppProvider, useApp } from '@/src/context';
import { ToastProvider } from '@/src/toast';

LogBox.ignoreAllLogs(true);
SplashScreen.preventAutoHideAsync();

function AuthGate() {
  const { user, loading } = useApp();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    // Only protect sensitive routes if not authenticated; never force redirect away from login page
    const inAuthGroup = segments[0] === '(auth)';
    const isProtectedRoute = segments[0] === 'checkout' || segments[0] === 'address' || segments[0] === 'admin';
    if (!user && isProtectedRoute && !inAuthGroup) {
      router.replace('/(auth)/login');
    }
  }, [user, loading, segments]);

  return null;
}

export default function RootLayout() {
  const [loaded, error] = useIconFonts();

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <ToastProvider>
            <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
            <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
              <AuthGate />
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F8FAFC', maxWidth: 640, width: '100%', alignSelf: 'center' } }}>
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="category/[id]" />
                <Stack.Screen name="address" />
                <Stack.Screen name="checkout" />
                <Stack.Screen name="order-success" />
                <Stack.Screen name="orders" />
                <Stack.Screen name="admin" />
                <Stack.Screen name="change-password" />
              </Stack>
            </View>
          </ToastProvider>
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
