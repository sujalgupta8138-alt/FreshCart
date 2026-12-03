import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { theme } from '@/src/theme';
import { useApp } from '@/src/context';

export default function Index() {
  const router = useRouter();
  const { signOut, loading } = useApp();

  useEffect(() => {
    if (loading) return;
    // Clear any previous auto-cached session and start freshly at the Login Screen
    signOut().finally(() => {
      router.replace('/(auth)/login');
    });
  }, [loading]);

  return (
    <View style={styles.container} testID="splash-screen">
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.background,
  },
});
