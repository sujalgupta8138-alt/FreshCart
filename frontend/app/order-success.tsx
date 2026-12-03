import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api, ShopInfo } from '@/src/api';

export default function OrderSuccess() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { orderId, method } = useLocalSearchParams<{ orderId: string; method: string }>();
  const [shop, setShop] = useState<ShopInfo | null>(null);

  useEffect(() => {
    api.get<ShopInfo>('/shop-info').then((r) => setShop(r.data)).catch(() => {});
  }, []);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={{ paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40, paddingHorizontal: 32, alignItems: 'center' }}
    >
      <View style={styles.iconWrap}>
        <View style={styles.checkCircle}>
          <Ionicons name="checkmark" size={64} color={theme.colors.white} />
        </View>
      </View>
      <Text style={styles.title}>Order Placed!</Text>
      <Text style={styles.subtitle}>
        {method === 'cod'
          ? 'Your order will be delivered soon. Pay with cash on delivery.'
          : method === 'upi'
          ? 'Online payment confirmed via UPI (9027520939@ybl). FreshCart is preparing your order!'
          : 'Payment successful. Your order is on the way.'}
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>Order ID</Text>
        <Text style={styles.cardValue}>#{orderId?.slice(0, 8).toUpperCase()}</Text>
        {method === 'upi' && (
          <View style={styles.upiSuccessPill}>
            <Ionicons name="checkmark-circle" size={15} color="#16A34A" />
            <Text style={styles.upiSuccessPillText}>Paid via UPI (9027520939@ybl)</Text>
          </View>
        )}
      </View>

      {shop && (
        <View style={styles.shopCard} testID="order-success-shop-card">
          <View style={styles.shopHead}>
            <Ionicons name="storefront" size={18} color={theme.colors.primary} />
            <Text style={styles.shopHeadText}>Fulfilled by {shop.shop_name}</Text>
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

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={() => router.replace('/(tabs)/home')}
          testID="back-home-btn"
        >
          <Text style={styles.primaryText}>Continue Shopping</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => router.replace('/orders')}
          testID="view-orders-btn"
        >
          <Text style={styles.secondaryText}>View my orders</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  iconWrap: { marginTop: 20 },
  checkCircle: {
    width: 130, height: 130, borderRadius: 65,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center', alignItems: 'center',
    ...theme.shadow.float,
  },
  title: { fontSize: 30, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 32 },
  subtitle: {
    fontSize: 14, color: theme.colors.textSecondary, textAlign: 'center',
    marginTop: 8, lineHeight: 20,
  },
  card: {
    marginTop: 24,
    backgroundColor: theme.colors.surface,
    padding: 20, borderRadius: 16,
    alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
    minWidth: 220,
  },
  cardLabel: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '600' },
  cardValue: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 4 },
  shopCard: {
    marginTop: 20, width: '100%',
    padding: 16, borderRadius: 16,
    backgroundColor: theme.colors.primaryLight,
    borderWidth: 1, borderColor: theme.colors.primary + '30',
  },
  shopHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  shopHeadText: { fontSize: 12, fontWeight: '800', color: theme.colors.primary, textTransform: 'uppercase', letterSpacing: 0.6 },
  shopName: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 2 },
  shopLine: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 18 },
  shopRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  shopLink: { fontSize: 13, color: theme.colors.textPrimary, fontWeight: '600' },
  actions: { marginTop: 32, width: '100%', gap: 10 },
  primaryBtn: {
    backgroundColor: theme.colors.primary,
    height: 54, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
  },
  primaryText: { color: theme.colors.white, fontWeight: '800', fontSize: 15 },
  secondaryBtn: {
    height: 54, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  secondaryText: { color: theme.colors.textPrimary, fontWeight: '700', fontSize: 14 },
  upiSuccessPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  upiSuccessPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16A34A',
  },
});
