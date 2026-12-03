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
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api } from '@/src/api';
import { useToast } from '@/src/toast';

type SignupStep = 'details' | 'otp' | 'password' | 'success';

export default function SignupScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();

  const [step, setStep] = useState<SignupStep>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [receivedOtp, setReceivedOtp] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Step 1: Send OTP to Email
  const handleSendOtp = async () => {
    if (!name.trim()) {
      toast.show('Please enter your full name', 'error');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      toast.show('Please enter a valid email address', 'error');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post('/auth/send-signup-otp', {
        email: email.trim().toLowerCase(),
        name: name.trim(),
      });
      const code = data?.otp || data?.dev_otp;
      if (code) {
        setReceivedOtp(code);
        setOtp(code); // Pre-fill directly into input for seamless testing
      }
      if (data?.email_sent === false) {
        setEmailNotice(data?.email_error || 'SendGrid account email quota exceeded');
        toast.show(`Email quota exceeded: OTP is ${code}`, 'info');
      } else {
        toast.show(`Verification code sent! (OTP: ${code})`, 'success');
      }
      setStep('otp');
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Failed to send verification code', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async () => {
    if (otp.trim().length !== 6) {
      toast.show('Please enter the 6-digit OTP code', 'error');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/verify-signup-otp', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      toast.show('✓ Email verified! Please set your password.', 'success');
      setStep('password');
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Invalid or expired OTP', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Set Password and Create Account
  const handleCreateAccount = async () => {
    if (password.length < 6) {
      toast.show('Password must be at least 6 characters', 'error');
      return;
    }
    if (password !== confirmPassword) {
      toast.show('Passwords do not match', 'error');
      return;
    }
    setLoading(true);
    try {
      await api.post('/auth/signup', {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        otp: otp.trim(),
      });
      toast.show('Account created successfully! Please sign in.', 'success');
      setStep('success');
      setTimeout(() => {
        router.replace({
          pathname: '/(auth)/login',
          params: { email: email.trim().toLowerCase() },
        });
      }, 1800);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Signup failed', 'error');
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
        <TouchableOpacity onPress={() => router.back()} style={styles.back} testID="signup-back-button">
          <Ionicons name="arrow-back" size={24} color={theme.colors.textPrimary} />
        </TouchableOpacity>

        {/* Step Indicator */}
        <View style={styles.progressContainer}>
          <View style={[styles.progressStep, styles.progressActive]}>
            <Text style={styles.progressStepText}>1. Email</Text>
          </View>
          <View style={[styles.progressLine, (step === 'otp' || step === 'password' || step === 'success') && styles.progressLineActive]} />
          <View style={[styles.progressStep, (step === 'otp' || step === 'password' || step === 'success') && styles.progressActive]}>
            <Text style={[styles.progressStepText, (step === 'otp' || step === 'password' || step === 'success') && styles.progressStepTextActive]}>2. Verify</Text>
          </View>
          <View style={[styles.progressLine, (step === 'password' || step === 'success') && styles.progressLineActive]} />
          <View style={[styles.progressStep, (step === 'password' || step === 'success') && styles.progressActive]}>
            <Text style={[styles.progressStepText, (step === 'password' || step === 'success') && styles.progressStepTextActive]}>3. Password</Text>
          </View>
        </View>

        {/* STEP 1: Details */}
        {step === 'details' && (
          <View>
            <View style={{ marginTop: 12 }}>
              <Text style={styles.title}>Create account</Text>
              <Text style={styles.subtitle}>Enter your details to receive an email verification OTP</Text>
            </View>

            <View style={styles.form}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={20} color={theme.colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Rahul Sharma"
                  placeholderTextColor={theme.colors.textMuted}
                  value={name}
                  onChangeText={setName}
                  testID="signup-name-input"
                />
              </View>

              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="mail-outline" size={20} color={theme.colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. rahul@example.com"
                  placeholderTextColor={theme.colors.textMuted}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                  testID="signup-email-input"
                />
              </View>

              <Text style={styles.inputLabel}>Phone Number (Optional)</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="call-outline" size={20} color={theme.colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor={theme.colors.textMuted}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                  testID="signup-phone-input"
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleSendOtp}
                disabled={loading}
                testID="signup-send-otp-button"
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

              <View style={styles.footer}>
                <Text style={styles.footerText}>Already have an account? </Text>
                <Link href="/(auth)/login" asChild>
                  <TouchableOpacity testID="go-to-login-link">
                    <Text style={styles.footerLink}>Sign in</Text>
                  </TouchableOpacity>
                </Link>
              </View>
            </View>
          </View>
        )}

        {/* STEP 2: OTP Verification */}
        {step === 'otp' && (
          <View>
            <View style={{ marginTop: 12 }}>
              <Text style={styles.title}>Verify Email</Text>
              <Text style={styles.subtitle}>
                We generated a 6-digit verification code for <Text style={{ fontWeight: '700', color: theme.colors.textPrimary }}>{email}</Text>
              </Text>
            </View>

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

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleVerifyOtp}
                disabled={loading}
                testID="signup-verify-otp-button"
              >
                {loading ? (
                  <ActivityIndicator color={theme.colors.white} />
                ) : (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Text style={styles.primaryBtnText}>Verify OTP & Continue</Text>
                    <Ionicons name="checkmark-circle" size={18} color={theme.colors.white} />
                  </View>
                )}
              </TouchableOpacity>

              <View style={styles.otpActions}>
                <TouchableOpacity onPress={handleSendOtp} disabled={loading} style={styles.linkBtn}>
                  <Text style={styles.linkText}>Resend OTP Code</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setStep('details')} style={styles.linkBtn}>
                  <Text style={[styles.linkText, { color: theme.colors.textSecondary }]}>Change Email</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* STEP 3: Password */}
        {step === 'password' && (
          <View>
            <View style={{ marginTop: 12 }}>
              <View style={styles.verifiedBadge}>
                <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} />
                <Text style={styles.verifiedBadgeText}>Email verified ({email})</Text>
              </View>
              <Text style={styles.title}>Set Password</Text>
              <Text style={styles.subtitle}>Choose a secure password (at least 6 characters) for signing in</Text>
            </View>

            <View style={styles.form}>
              <Text style={styles.inputLabel}>New Password</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="Min 6 characters"
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  testID="signup-password-input"
                />
                <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={theme.colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Confirm Password</Text>
              <View style={styles.inputWrap}>
                <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="Re-enter password"
                  placeholderTextColor={theme.colors.textMuted}
                  secureTextEntry={!showPassword}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  testID="signup-confirm-password-input"
                />
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
                onPress={handleCreateAccount}
                disabled={loading}
                testID="signup-submit-button"
              >
                {loading ? (
                  <ActivityIndicator color={theme.colors.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>Create Account & Sign In</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* STEP 4: Success Screen */}
        {step === 'success' && (
          <View style={styles.successCard}>
            <View style={styles.successIconWrap}>
              <Ionicons name="checkmark-circle" size={56} color={theme.colors.success} />
            </View>
            <Text style={styles.successTitle}>Account Verified & Created!</Text>
            <Text style={styles.successSubtitle}>
              Your account has been registered for <Text style={{ fontWeight: '700' }}>{email}</Text>. Redirecting to Sign In...
            </Text>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => router.replace({ pathname: '/(auth)/login', params: { email } })}
            >
              <Text style={styles.primaryBtnText}>Sign In Now</Text>
            </TouchableOpacity>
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
  progressContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 8,
    gap: 6,
  },
  progressStep: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  progressActive: {
    backgroundColor: '#16A34A',
  },
  progressStepText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  progressStepTextActive: {
    color: '#FFFFFF',
  },
  progressLine: {
    width: 20,
    height: 2,
    backgroundColor: '#E2E8F0',
  },
  progressLineActive: {
    backgroundColor: '#16A34A',
  },
  title: { fontSize: 26, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 12 },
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
    backgroundColor: theme.colors.primary,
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
  linkBtn: { paddingVertical: 6 },
  linkText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  footerText: { color: theme.colors.textSecondary, fontSize: 14 },
  footerLink: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
    gap: 6,
    marginBottom: 8,
  },
  verifiedBadgeText: { fontSize: 12, fontWeight: '700', color: '#166534' },
  successCard: {
    alignItems: 'center',
    marginTop: 40,
    backgroundColor: theme.colors.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: theme.colors.border,
    ...theme.shadow.subtle,
  },
  successIconWrap: { marginBottom: 16 },
  successTitle: { fontSize: 22, fontWeight: '800', color: theme.colors.textPrimary, textAlign: 'center' },
  successSubtitle: { fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center', marginTop: 8, marginBottom: 24, lineHeight: 20 },
});
