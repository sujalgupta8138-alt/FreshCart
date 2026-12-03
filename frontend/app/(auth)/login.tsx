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
import { Link, useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { useApp } from '@/src/context';
import { useToast } from '@/src/toast';

type LoginRole = 'customer' | 'owner';

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; role?: string }>();
  const { user, signIn, signOut } = useApp();
  const toast = useToast();

  const [role, setRole] = useState<LoginRole>((params.role as LoginRole) || 'customer');
  const [email, setEmail] = useState(params.email || (role === 'owner' ? 'sujalgupta8138@gmail.com' : ''));
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleRoleChange = (selectedRole: LoginRole) => {
    setRole(selectedRole);
    if (selectedRole === 'owner') {
      setEmail('sujalgupta8138@gmail.com');
    } else {
      if (email === 'sujalgupta8138@gmail.com') {
        setEmail('');
      }
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      toast.show('Please enter your email and password', 'error');
      return;
    }
    setLoading(true);
    try {
      const loggedInUser = await signIn(email.trim(), password, role);
      if (loggedInUser.is_admin || role === 'owner') {
        toast.show(`Welcome back, Shop Owner ${loggedInUser.name}!`, 'success');
        router.replace('/admin/dashboard');
      } else {
        toast.show(`Welcome back, ${loggedInUser.name}!`, 'success');
        router.replace('/(tabs)/home');
      }
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Login failed. Please check your credentials.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const isOwner = role === 'owner';
  const roleAccentColor = isOwner ? '#4F46E5' : theme.colors.primary;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 40 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* App Branding */}
        <View style={styles.logoWrap}>
          <View style={[styles.logoCircle, { backgroundColor: roleAccentColor }]} testID="app-logo">
            <Ionicons name={isOwner ? 'storefront' : 'basket'} size={38} color={theme.colors.white} />
          </View>
          <Text style={styles.brand}>FreshCart</Text>
          <Text style={styles.tagline}>
            {isOwner ? 'Shop Owner & Admin Portal' : 'Groceries delivered in 10 minutes'}
          </Text>
        </View>

        {/* Dual Role Selector Tabs */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, !isOwner && styles.tabActiveCustomer]}
            onPress={() => handleRoleChange('customer')}
            testID="role-tab-customer"
          >
            <Ionicons
              name="basket-outline"
              size={18}
              color={!isOwner ? theme.colors.white : theme.colors.textSecondary}
            />
            <Text style={[styles.tabText, !isOwner && styles.tabTextActive]}>
              Customer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, isOwner && styles.tabActiveOwner]}
            onPress={() => handleRoleChange('owner')}
            testID="role-tab-owner"
          >
            <Ionicons
              name="storefront-outline"
              size={18}
              color={isOwner ? theme.colors.white : theme.colors.textSecondary}
            />
            <Text style={[styles.tabText, isOwner && styles.tabTextActive]}>
              Shop Owner
            </Text>
            <View style={[styles.miniBadge, isOwner && { backgroundColor: '#F59E0B' }]}>
              <Text style={styles.miniBadgeText}>ADMIN</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Role Information Banner */}
        <View
          style={[
            styles.roleBanner,
            {
              backgroundColor: isOwner ? '#EEF2FF' : '#F0FDF4',
              borderColor: isOwner ? '#C7D2FE' : '#BBF7D0',
            },
          ]}
        >
          <Ionicons name={isOwner ? 'shield-checkmark' : 'person-circle'} size={20} color={roleAccentColor} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={[styles.roleBannerTitle, { color: roleAccentColor }]}>
              {isOwner ? 'Shop Owner Sign In' : 'Customer Sign In'}
            </Text>
            <Text style={styles.roleBannerDesc}>
              {isOwner
                ? 'Sign in to access your inventory, manage products, view sales & fulfill orders.'
                : 'Sign in to browse 650+ fresh grocery items, manage your cart, and place orders.'}
            </Text>
          </View>
        </View>

        {/* Login Form */}
        <View style={styles.form}>
          <Text style={styles.inputLabel}>
            {isOwner ? 'Shop Owner Email' : 'Email Address'}
          </Text>
          <View style={styles.inputWrap}>
            <Ionicons name="mail-outline" size={20} color={theme.colors.textSecondary} />
            <TextInput
              style={styles.input}
              placeholder={isOwner ? 'sujalgupta8138@gmail.com' : 'Enter your registered email'}
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              testID="login-email-input"
            />
          </View>

          <Text style={styles.inputLabel}>Password</Text>
          <View style={styles.inputWrap}>
            <Ionicons name="lock-closed-outline" size={20} color={theme.colors.textSecondary} />
            <TextInput
              style={styles.input}
              placeholder="Enter password"
              placeholderTextColor={theme.colors.textMuted}
              secureTextEntry={!showPassword}
              value={password}
              onChangeText={setPassword}
              testID="login-password-input"
            />
            <TouchableOpacity
              onPress={() => setShowPassword((s) => !s)}
              testID="toggle-password-visibility"
            >
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={theme.colors.textSecondary}
              />
            </TouchableOpacity>
          </View>

          {/* Forgot Password Link - Available for BOTH Customer and Shop Owner */}
          <TouchableOpacity
            style={styles.forgotBtn}
            onPress={() => {
              router.push({
                pathname: '/(auth)/forgot-password',
                params: { email: email.trim(), role },
              });
            }}
            testID="forgot-password-link"
          >
            <Text style={[styles.forgotText, { color: roleAccentColor }]}>Forgot password?</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.primaryBtn,
              { backgroundColor: roleAccentColor },
              loading && { opacity: 0.7 },
            ]}
            onPress={handleLogin}
            disabled={loading}
            testID="login-submit-button"
          >
            {loading ? (
              <ActivityIndicator color={theme.colors.white} />
            ) : (
              <Text style={styles.primaryBtnText}>
                {isOwner ? 'Sign In as Shop Owner' : 'Sign In as Customer'}
              </Text>
            )}
          </TouchableOpacity>

          {/* Footer Navigation */}
          {!isOwner ? (
            <>
              <View style={styles.footer}>
                <Text style={styles.footerText}>Don&apos;t have an account? </Text>
                <Link href="/(auth)/signup" asChild>
                  <TouchableOpacity testID="go-to-signup-link">
                    <Text style={styles.footerLink}>Create Customer Account</Text>
                  </TouchableOpacity>
                </Link>
              </View>

              <TouchableOpacity
                style={styles.guestBtn}
                onPress={() => router.replace('/(tabs)/home')}
                testID="browse-as-guest-btn"
              >
                <Text style={styles.guestText}>Browse FreshCart Store as Guest →</Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.ownerFooter}>
              <Text style={styles.ownerFooterNote}>
                🔒 Only authorized shop owners can access this portal.
              </Text>
              <TouchableOpacity
                style={styles.switchRoleLink}
                onPress={() => handleRoleChange('customer')}
              >
                <Text style={styles.switchRoleText}>Are you a customer? Click here to shop</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, paddingHorizontal: 24, maxWidth: 540, width: '100%', alignSelf: 'center' },
  logoWrap: { alignItems: 'center', marginBottom: 24 },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadow.card,
  },
  brand: { fontSize: 28, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 12, letterSpacing: -0.5 },
  tagline: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 4 },

  /* Segmented Role Tabs */
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 16,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
  },
  tabActiveCustomer: {
    backgroundColor: '#16A34A',
    ...theme.shadow.subtle,
  },
  tabActiveOwner: {
    backgroundColor: '#4F46E5',
    ...theme.shadow.subtle,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.textSecondary,
  },
  tabTextActive: {
    color: theme.colors.white,
  },
  miniBadge: {
    backgroundColor: 'rgba(0,0,0,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniBadgeText: {
    color: theme.colors.white,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  /* Role Info Card */
  roleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  roleBannerTitle: { fontSize: 13, fontWeight: '700', marginBottom: 2 },
  roleBannerDesc: { fontSize: 12, color: theme.colors.textSecondary, lineHeight: 16 },

  /* Form */
  form: { flex: 1 },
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
    height: 52,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  input: { flex: 1, marginLeft: 12, fontSize: 15, color: theme.colors.textPrimary },
  forgotBtn: { alignSelf: 'flex-end', marginTop: 2, marginBottom: 18 },
  forgotText: { fontSize: 13, fontWeight: '600' },
  primaryBtn: {
    borderRadius: 14,
    height: 54,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    ...theme.shadow.subtle,
  },
  primaryBtnText: { color: theme.colors.white, fontSize: 16, fontWeight: '700' },

  /* Footers */
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: 24 },
  footerText: { color: theme.colors.textSecondary, fontSize: 14 },
  footerLink: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
  guestBtn: { alignItems: 'center', marginTop: 16 },
  guestText: { color: theme.colors.textSecondary, fontSize: 13, fontWeight: '600' },
  ownerFooter: { alignItems: 'center', marginTop: 24 },
  ownerFooterNote: { fontSize: 12, color: theme.colors.textMuted, textAlign: 'center', marginBottom: 8 },
  switchRoleLink: { padding: 4 },
  switchRoleText: { fontSize: 13, color: '#4F46E5', fontWeight: '600' },
});
