import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api } from '@/src/api';
import { useToast } from '@/src/toast';

export default function ChangePassword() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!oldPassword || !newPassword) return toast.show('Fill all fields', 'error');
    if (newPassword.length < 6) return toast.show('New password must be at least 6 characters', 'error');
    if (newPassword !== confirmPassword) return toast.show('Passwords do not match', 'error');
    if (oldPassword === newPassword) return toast.show('New password must differ from current', 'error');

    setLoading(true);
    try {
      await api.post('/auth/change-password', {
        old_password: oldPassword,
        new_password: newPassword,
      });
      toast.show('Password changed successfully', 'success');
      router.back();
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Update failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="cp-back-btn">
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Change password</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hint}>
          Enter your current password and choose a new one (min 6 characters).
        </Text>

        <View style={styles.inputWrap}>
          <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
          <TextInput
            style={styles.input}
            placeholder="Current password"
            placeholderTextColor={theme.colors.textMuted}
            secureTextEntry
            value={oldPassword}
            onChangeText={setOldPassword}
            testID="cp-old-password"
          />
        </View>
        <View style={styles.inputWrap}>
          <Ionicons name="key-outline" size={20} color={theme.colors.textSecondary} />
          <TextInput
            style={styles.input}
            placeholder="New password"
            placeholderTextColor={theme.colors.textMuted}
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
            testID="cp-new-password"
          />
        </View>
        <View style={styles.inputWrap}>
          <Ionicons name="key-outline" size={20} color={theme.colors.textSecondary} />
          <TextInput
            style={styles.input}
            placeholder="Confirm new password"
            placeholderTextColor={theme.colors.textMuted}
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            testID="cp-confirm-password"
          />
        </View>

        <TouchableOpacity
          style={[styles.saveBtn, loading && { opacity: 0.7 }]}
          onPress={submit}
          disabled={loading}
          testID="cp-submit-btn"
        >
          {loading ? (
            <ActivityIndicator color={theme.colors.white} />
          ) : (
            <Text style={styles.saveBtnText}>Update password</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 12,
  },
  backBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary },
  hint: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 8, marginBottom: 20, lineHeight: 18 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 54,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  input: { flex: 1, marginLeft: 12, fontSize: 15, color: theme.colors.textPrimary },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
    ...theme.shadow.subtle,
  },
  saveBtnText: { color: theme.colors.white, fontSize: 15, fontWeight: '800' },
});
