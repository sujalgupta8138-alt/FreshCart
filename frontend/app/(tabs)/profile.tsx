import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { useApp } from '@/src/context';
import { api, Order, ShopInfo } from '@/src/api';
import { useToast } from '@/src/toast';
import { resolveImageUri } from '@/src/utils/images';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut } = useApp();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const [ordRes, shopRes] = await Promise.all([
        api.get<Order[]>('/orders'),
        api.get<ShopInfo>('/shop-info'),
      ]);
      setOrders(ordRes.data);
      setShop(shopRes.data);
    } catch {}
    finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleLogout = async () => {
    await signOut();
    toast.show('Signed out', 'info');
    router.replace('/(auth)/login');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingBottom: insets.bottom + 100 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
    >
      <View style={{ maxWidth: 640, width: '100%', alignSelf: 'center' }}>
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user?.name?.[0]?.toUpperCase() || 'U'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.name || 'Guest'}</Text>
            <Text style={styles.email}>{user?.email}</Text>
            {user?.phone ? <Text style={styles.phone}>📞 +91 {user.phone}</Text> : null}
          </View>
          {user?.is_admin && (
            <View style={styles.adminBadge} testID="admin-badge">
              <Ionicons name="shield-checkmark" size={14} color={theme.colors.white} />
              <Text style={styles.adminBadgeText}>SHOP OWNER</Text>
            </View>
          )}
        </View>

        {user?.is_admin && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Shop Owner Tools</Text>
            <MenuItem
              icon="stats-chart-outline"
              label="Admin dashboard"
              onPress={() => router.push('/admin/dashboard')}
              testID="menu-admin-dashboard"
            />
            <MenuItem
              icon="cube-outline"
              label="Manage products"
              onPress={() => router.push('/admin/products')}
              testID="menu-admin-products"
            />
            <MenuItem
              icon="list-outline"
              label="All customer orders"
              onPress={() => router.push('/admin/orders')}
              testID="menu-admin-orders"
            />
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account</Text>
          <MenuItem
            icon="location-outline"
            label="Delivery addresses"
            onPress={() => router.push('/address')}
            testID="menu-addresses"
          />
          <MenuItem
            icon="receipt-outline"
            label="My orders"
            badge={orders.length > 0 ? String(orders.length) : undefined}
            onPress={() => router.push('/orders')}
            testID="menu-orders"
          />
          <MenuItem
            icon="lock-closed-outline"
            label="Change password"
            onPress={() => router.push('/change-password')}
            testID="menu-change-password"
          />
        </View>

        {orders.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Recent orders</Text>
            {orders.slice(0, 3).map((o) => (
              <TouchableOpacity
                key={o.id}
                style={styles.orderCard}
                onPress={() => router.push('/orders')}
                testID={`order-card-${o.id}`}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderId}>Order #{o.id.slice(0, 8).toUpperCase()}</Text>
                  <Text style={styles.orderMeta}>
                    {o.items.length} items · ₹{o.total.toFixed(0)}
                  </Text>
                  <Text style={styles.orderStatus}>
                    {o.payment_method === 'cod' ? 'Cash on Delivery' : 'Prepaid'} · {o.status.replace(/_/g, ' ')}
                  </Text>
                </View>
                <View style={styles.imgStack}>
                  {o.items.slice(0, 3).map((it, idx) => (
                    <Image
                      key={idx}
                      source={{ uri: resolveImageUri(it.image) }}
                      style={[styles.orderImg, { marginLeft: idx === 0 ? 0 : -12 }]}
                      resizeMode="contain"
                    />
                  ))}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} testID="logout-button">
          <Ionicons name="log-out-outline" size={20} color={theme.colors.error} />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        {shop && (
          <View style={styles.shopCard} testID="contact-shop-card">
            <View style={styles.shopHead}>
              <Ionicons name="storefront" size={20} color={theme.colors.primary} />
              <Text style={styles.shopHeadText}>Contact {shop.shop_name}</Text>
            </View>
            <Text style={styles.shopName}>{shop.name}</Text>
            <Text style={styles.shopLine}>{shop.full_address}</Text>
            <View style={styles.shopRow}>
              <Ionicons name="call-outline" size={14} color={theme.colors.textSecondary} />
              <Text style={styles.shopLink}>{shop.phone}</Text>
            </View>
            <View style={styles.shopRow}>
              <Ionicons name="mail-outline" size={14} color={theme.colors.textSecondary} />
              <Text style={styles.shopLink}>{shop.email}</Text>
            </View>
          </View>
        )}

        <Text style={styles.appInfo}>FreshCart v1.0</Text>
      </View>
    </ScrollView>
  );
}

function MenuItem({
  icon,
  label,
  onPress,
  badge,
  testID,
}: {
  icon: any;
  label: string;
  onPress: () => void;
  badge?: string;
  testID?: string;
}) {
  return (
    <TouchableOpacity style={styles.menuRow} onPress={onPress} testID={testID}>
      <View style={styles.menuIcon}>
        <Ionicons name={icon} size={20} color={theme.colors.primary} />
      </View>
      <Text style={styles.menuLabel}>{label}</Text>
      {badge && (
        <View style={styles.menuBadge}>
          <Text style={styles.menuBadgeText}>{badge}</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textMuted} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 14,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: theme.colors.white, fontSize: 24, fontWeight: '800' },
  name: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  email: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 2 },
  phone: { fontSize: 13, color: theme.colors.primary, marginTop: 4, fontWeight: '600' },
  section: { marginTop: 20, paddingHorizontal: 20 },
  sectionTitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    padding: 14,
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 12,
  },
  menuIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  menuBadge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuBadgeText: { color: theme.colors.white, fontSize: 11, fontWeight: '700' },
  orderCard: {
    flexDirection: 'row',
    padding: 14,
    backgroundColor: theme.colors.surface,
    borderRadius: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.colors.border,
    alignItems: 'center',
  },
  orderId: { fontSize: 13, fontWeight: '800', color: theme.colors.textPrimary },
  orderMeta: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  orderStatus: { fontSize: 11, color: theme.colors.primary, marginTop: 4, fontWeight: '700', textTransform: 'capitalize' },
  imgStack: { flexDirection: 'row' },
  orderImg: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: theme.colors.surface,
    backgroundColor: theme.colors.surfaceSecondary,
  },
  logoutBtn: {
    marginTop: 28,
    marginHorizontal: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    gap: 8,
  },
  logoutText: { color: theme.colors.error, fontSize: 15, fontWeight: '800' },
  appInfo: { textAlign: 'center', marginTop: 20, color: theme.colors.textMuted, fontSize: 12 },
  adminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  adminBadgeText: { color: theme.colors.white, fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  shopCard: {
    marginTop: 20,
    marginHorizontal: 20,
    padding: 16,
    borderRadius: 16,
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1,
    borderColor: theme.colors.primary + '30',
  },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  shopHeadText: { fontSize: 13, fontWeight: '800', color: theme.colors.primary, textTransform: 'uppercase', letterSpacing: 0.6 },
  shopName: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary },
  shopLine: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 18 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  shopLink: { fontSize: 13, color: theme.colors.textPrimary, fontWeight: '600' },
});
