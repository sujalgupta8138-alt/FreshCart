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
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api } from '@/src/api';
import { useToast } from '@/src/toast';

type Step = 'email' | 'reset';

export default function ForgotPassword() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; role?: string }>();
  const toast = useToast();

  const isOwner = params.role === 'owner' || params.email === 'sujalgupta8138@gmail.com';
  const accentColor = isOwner ? '#4F46E5' : theme.colors.primary;

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(params.email || (isOwner ? 'sujalgupta8138@gmail.com' : ''));
  const [otp, setOtp] = useState('');
  const [receivedOtp, setReceivedOtp] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const sendOtp = async () => {
    if (!email.trim() || !email.includes('@')) {
      return toast.show('Please enter a valid email address', 'error');
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: email.trim().toLowerCase() });
      const code = data?.otp || data?.dev_otp;
      if (code) {
        setReceivedOtp(code);
        setOtp(code); // Pre-fill directly into input for seamless testing
      }
      if (data?.email_sent === false) {
        setEmailNotice(data?.email_error || 'SendGrid account email quota exceeded');
        toast.show(`Email quota exceeded: your OTP code is ${code}`, 'info');
      } else {
        toast.show(`Verification code sent! (OTP: ${code})`, 'success');
      }
      setStep('reset');
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Failed to send OTP', 'error');
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (otp.trim().length !== 6) {
      return toast.show('Please enter the 6-digit OTP code', 'error');
    }
    if (newPassword.length < 6) {
      return toast.show('New password must be at least 6 characters', 'error');
    }
    if (newPassword !== confirmPassword) {
      return toast.show('Passwords do not match', 'error');
    }
    setLoading(true);
    try {
      await api.post('/auth/reset-password', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      toast.show('✓ Password reset successfully! Please sign in with your new password.', 'success');
      setTimeout(() => {
        router.replace({
          pathname: '/(auth)/login',
          params: { email: email.trim().toLowerCase(), role: isOwner ? 'owner' : 'customer' },
        });
      }, 1200);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Password reset failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity onPress={() => router.back()} style={styles.back} testID="forgot-back-button">
          <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>

        {isOwner && (
          <View style={styles.ownerBadge}>
            <Ionicons name="storefront" size={14} color="#4F46E5" />
            <Text style={styles.ownerBadgeText}>Shop Owner Password Reset</Text>
          </View>
        )}

        <Text style={styles.title}>
          {step === 'email' ? 'Forgot Password?' : 'Reset Password'}
        </Text>
        <Text style={styles.subtitle}>
          {step === 'email'
            ? 'Enter your registered email and we will send you a 6-digit verification OTP'
            : `We generated a 6-digit verification code for ${email}`}
        </Text>

        {step === 'email' ? (
          <View style={styles.form}>
            <Text style={styles.inputLabel}>
              {isOwner ? 'Shop Owner Email' : 'Registered Email Address'}
            </Text>
            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={20} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.input}
                placeholder="Enter email address"
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                testID="forgot-email-input"
              />
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: accentColor }, loading && { opacity: 0.7 }]}
              onPress={sendOtp}
              disabled={loading}
              testID="send-otp-button"
            >
              {loading ? (
                <ActivityIndicator color={theme.colors.white} />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.primaryBtnText}>Send Verification OTP</Text>
                  <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.replace('/(auth)/login')}
              style={styles.linkBtn}
            >
              <Text style={[styles.linkText, { color: accentColor }]}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            {/* On-screen Verification Code Display */}
            {receivedOtp && (
              <View style={styles.otpNoticeCard}>
                <View style={styles.otpNoticeHeader}>
                  <Ionicons name="key" size={20} color="#16A34A" />
                  <Text style={styles.otpNoticeTitle}>Verification Code (OTP)</Text>
                </View>
                <View style={styles.otpCodeContainer}>
                  <Text style={styles.otpNoticeCode}>{receivedOtp}</Text>
                </View>
                <Text style={styles.otpNoticeDesc}>
                  {emailNotice
                    ? `⚠️ Note: SendGrid email service credit quota has been exceeded (${emailNotice}). Your 6-digit OTP code is shown above and has been pre-filled below for instant verification.`
                    : 'Your 6-digit OTP code has been generated and pre-filled below.'}
                </Text>
              </View>
            )}

            <Text style={styles.inputLabel}>Enter 6-Digit OTP</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="key-outline" size={20} color={theme.colors.textSecondary} />
              <TextInput
                style={[styles.input, { letterSpacing: 4, fontWeight: '700', fontSize: 18 }]}
                placeholder="123456"
                placeholderTextColor={theme.colors.textMuted}
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={setOtp}
                testID="otp-input"
              />
            </View>

            <Text style={styles.inputLabel}>New Password (min 6 characters)</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.input}
                placeholder="Enter new password"
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry={!showPassword}
                value={newPassword}
                onChangeText={setNewPassword}
                testID="new-password-input"
              />
              <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={theme.colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Confirm New Password</Text>
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
              <TextInput
                style={styles.input}
                placeholder="Re-enter new password"
                placeholderTextColor={theme.colors.textMuted}
                secureTextEntry={!showPassword}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                testID="confirm-new-password-input"
              />
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: accentColor }, loading && { opacity: 0.7 }]}
              onPress={resetPassword}
              disabled={loading}
              testID="reset-password-button"
            >
              {loading ? (
                <ActivityIndicator color={theme.colors.white} />
              ) : (
                <Text style={styles.primaryBtnText}>Reset Password & Sign In</Text>
              )}
            </TouchableOpacity>

            <View style={styles.otpActions}>
              <TouchableOpacity onPress={sendOtp} disabled={loading} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: accentColor }]}>Resend OTP Code</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setStep('email')} style={styles.linkBtn}>
                <Text style={[styles.linkText, { color: theme.colors.textSecondary }]}>Change Email</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 24, maxWidth: 540, width: '100%', alignSelf: 'center' },
  back: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  ownerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EEF2FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    alignSelf: 'flex-start',
    marginTop: 18,
  },
  ownerBadgeText: { fontSize: 12, fontWeight: '700', color: '#4F46E5' },
  title: { fontSize: 28, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 18 },
  subtitle: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 6, marginBottom: 24, lineHeight: 20 },
  form: { flex: 1 },
  otpNoticeCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    alignItems: 'center',
    ...theme.shadow.subtle,
  },
  otpNoticeHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  otpNoticeTitle: { fontSize: 13, fontWeight: '700', color: '#166534' },
  otpCodeContainer: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 22,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    marginVertical: 6,
  },
  otpNoticeCode: { fontSize: 32, fontWeight: '900', letterSpacing: 8, color: '#15803D' },
  otpNoticeDesc: { fontSize: 12, color: '#166534', textAlign: 'center', marginTop: 4, lineHeight: 18 },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.textPrimary,
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 54,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  input: { flex: 1, marginLeft: 12, fontSize: 15, color: theme.colors.textPrimary },
  primaryBtn: {
    borderRadius: 14,
    height: 56,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
    ...theme.shadow.subtle,
  },
  primaryBtnText: { color: theme.colors.white, fontSize: 16, fontWeight: '700' },
  otpActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 20,
    paddingHorizontal: 8,
  },
  linkBtn: { alignSelf: 'center', marginTop: 20 },
  linkText: { fontSize: 14, fontWeight: '600' },
});
