import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api, Order } from '@/src/api';
import { resolveImageUri } from '@/src/utils/images';

export default function OrdersList() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get<Order[]>('/orders');
        setOrders(data);
      } catch {}
      finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="orders-back-btn">
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>My Orders</Text>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} />
      ) : orders.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="receipt-outline" size={64} color={theme.colors.textMuted} />
          <Text style={styles.emptyTitle}>No orders yet</Text>
          <Text style={styles.emptyText}>Your orders will appear here</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
        >
          {orders.map((o) => (
            <View key={o.id} style={styles.card} testID={`orders-list-${o.id}`}>
              <View style={styles.cardHead}>
                <View>
                  <Text style={styles.orderId}>#{o.id.slice(0, 8).toUpperCase()}</Text>
                  <Text style={styles.orderDate}>
                    {new Date(o.created_at).toLocaleDateString('en-IN', {
                      day: 'numeric', month: 'short', year: 'numeric',
                    })}
                  </Text>
                </View>
                <View style={styles.statusPill}>
                  <Text style={styles.statusText}>{o.status.toUpperCase()}</Text>
                </View>
              </View>

              <View style={styles.itemRow}>
                {o.items.slice(0, 4).map((it, idx) => (
                  <Image key={idx} source={{ uri: resolveImageUri(it.image) }} style={styles.itemImg} resizeMode="contain" />
                ))}
                {o.items.length > 4 && (
                  <View style={[styles.itemImg, styles.moreBox]}>
                    <Text style={styles.moreText}>+{o.items.length - 4}</Text>
                  </View>
                )}
              </View>

              <View style={styles.cardFoot}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons
                    name={o.payment_method === 'upi' ? 'qr-code-outline' : o.payment_method === 'cod' ? 'cash-outline' : 'card-outline'}
                    size={15}
                    color={o.payment_method === 'upi' ? '#16A34A' : theme.colors.textSecondary}
                  />
                  <Text style={[styles.method, o.payment_method === 'upi' && { color: '#16A34A', fontWeight: '700' }]}>
                    {o.payment_method === 'cod' ? 'Cash on Delivery' : o.payment_method === 'upi' ? 'UPI Online (Paid)' : 'Prepaid'}
                  </Text>
                </View>
                <Text style={styles.amount}>₹{o.total.toFixed(0)}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  backBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary },
  empty: { alignItems: 'center', marginTop: 80 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 14 },
  emptyText: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 4 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  orderId: { fontSize: 14, fontWeight: '800', color: theme.colors.textPrimary },
  orderDate: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
  statusPill: {
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8,
  },
  statusText: { fontSize: 10, color: theme.colors.primary, fontWeight: '800', letterSpacing: 0.5 },
  itemRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  itemImg: {
    width: 46, height: 46, borderRadius: 10,
    backgroundColor: theme.colors.surfaceSecondary,
  },
  moreBox: {
    backgroundColor: theme.colors.surfaceSecondary,
    justifyContent: 'center', alignItems: 'center',
  },
  moreText: { fontSize: 12, fontWeight: '800', color: theme.colors.textSecondary },
  cardFoot: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.colors.border,
  },
  method: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '600' },
  amount: { fontSize: 16, fontWeight: '800', color: theme.colors.textPrimary },
});
