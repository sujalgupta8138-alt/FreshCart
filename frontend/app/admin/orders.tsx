import { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  ScrollView,
  Image,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api, AdminOrder } from '@/src/api';
import { useToast } from '@/src/toast';
import { resolveImageUri } from '@/src/utils/images';

const STATUS_OPTIONS = ['placed', 'confirmed', 'packed', 'out_for_delivery', 'delivered', 'cancelled'] as const;
type Status = (typeof STATUS_OPTIONS)[number];

const STATUS_LABELS: Record<Status, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  packed: 'Packed',
  out_for_delivery: 'Out For Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const STATUS_COLORS: Record<Status, string> = {
  placed: '#F59E0B',
  confirmed: '#3B82F6',
  packed: '#8B5CF6',
  out_for_delivery: '#06B6D4',
  delivered: '#16A34A',
  cancelled: '#EF4444',
};

export default function AdminOrders() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<'all' | Status>('all');
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [updating, setUpdating] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get<AdminOrder[]>('/admin/orders');
      setOrders(data);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Failed to load orders', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, []),
  );

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  const updateStatus = async (orderId: string, status: Status) => {
    setUpdating(true);
    try {
      await api.patch(`/admin/orders/${orderId}`, { status });
      setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, status } : o)));
      if (selected && selected.id === orderId) {
        setSelected({ ...selected, status });
      }
      toast.show(`Marked as ${STATUS_LABELS[status]}`, 'success');
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Update failed', 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="admin-orders-back">
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>All Customer Orders</Text>
          <Text style={styles.subtitle}>{orders.length} total</Text>
        </View>
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        style={styles.chipsScroll}
      >
        <TouchableOpacity
          onPress={() => setFilter('all')}
          style={[styles.chip, filter === 'all' && styles.chipActive]}
          testID="admin-filter-all"
        >
          <Text style={[styles.chipText, filter === 'all' && styles.chipTextActive]}>All</Text>
        </TouchableOpacity>
        {STATUS_OPTIONS.map((s) => (
          <TouchableOpacity
            key={s}
            onPress={() => setFilter(s)}
            style={[styles.chip, filter === s && styles.chipActive]}
            testID={`admin-filter-${s}`}
          >
            <Text style={[styles.chipText, filter === s && styles.chipTextActive]}>{STATUS_LABELS[s]}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(); }}
              tintColor={theme.colors.primary}
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              onPress={() => setSelected(item)}
              testID={`admin-order-${item.id}`}
            >
              <View style={styles.cardHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderId}>#{item.id.slice(0, 8).toUpperCase()}</Text>
                  <Text style={styles.customer}>{item.customer_name}</Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: STATUS_COLORS[item.status as Status] + '20' }]}>
                  <Text style={[styles.statusText, { color: STATUS_COLORS[item.status as Status] }]}>
                    {STATUS_LABELS[item.status as Status] || item.status}
                  </Text>
                </View>
              </View>
              <Text style={styles.addr} numberOfLines={1}>
                {item.address.address_line}, {item.address.city}
              </Text>
              <View style={styles.cardFoot}>
                <Text style={styles.method}>
                  {item.payment_method === 'cod' ? 'COD' : 'Prepaid'} · {item.items.length} items
                </Text>
                <Text style={styles.amount}>₹{item.total.toFixed(0)}</Text>
              </View>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="receipt-outline" size={48} color={theme.colors.textMuted} />
              <Text style={styles.emptyText}>No orders yet</Text>
            </View>
          }
        />
      )}

      {/* Detail modal */}
      <Modal
        visible={!!selected}
        transparent
        animationType="slide"
        onRequestClose={() => setSelected(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.grabber} />

            {selected && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalTitle}>Order #{selected.id.slice(0, 8).toUpperCase()}</Text>
                    <Text style={styles.modalDate}>
                      {new Date(selected.created_at).toLocaleString('en-IN')}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setSelected(null)} testID="admin-modal-close">
                    <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
                  </TouchableOpacity>
                </View>

                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>Customer</Text>
                  <Text style={styles.detailValue}>{selected.customer_name}</Text>
                  <Text style={styles.detailSub}>{selected.customer_email}</Text>
                </View>

                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>Deliver to</Text>
                  <Text style={styles.detailValue}>
                    {selected.address.full_name} · {selected.address.phone}
                  </Text>
                  <Text style={styles.detailSub}>
                    {selected.address.address_line}, {selected.address.city}, {selected.address.state} - {selected.address.pincode}
                  </Text>
                </View>

                <View style={styles.detailBlock}>
                  <Text style={styles.detailLabel}>Items ({selected.items.length})</Text>
                  {selected.items.map((it, i) => (
                    <View key={i} style={styles.itemRow}>
                      <Image source={{ uri: resolveImageUri(it.image) }} style={styles.itemImg} resizeMode="contain" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{it.name}</Text>
                        <Text style={styles.itemMeta}>
                          {it.quantity} × ₹{it.price} = ₹{it.line_total.toFixed(0)}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>

                <View style={styles.detailBlock}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailSub}>Subtotal</Text>
                    <Text style={styles.detailValue}>₹{selected.subtotal.toFixed(0)}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailSub}>Delivery</Text>
                    <Text style={styles.detailValue}>
                      {selected.delivery_fee === 0 ? 'FREE' : `₹${selected.delivery_fee}`}
                    </Text>
                  </View>
                  <View style={[styles.detailRow, { borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: 8, marginTop: 4 }]}>
                    <Text style={[styles.detailLabel, { fontSize: 15, color: theme.colors.textPrimary }]}>Total</Text>
                    <Text style={styles.totalValue}>₹{selected.total.toFixed(0)}</Text>
                  </View>
                  <Text style={[styles.detailSub, { marginTop: 6 }]}>
                    Payment: {selected.payment_method === 'cod' ? 'Cash on Delivery' : selected.payment_method === 'upi' ? 'UPI Online (9027520939@ybl)' : 'Razorpay'} · {selected.payment_status}
                    {selected.upi_ref_id ? ` · Ref: ${selected.upi_ref_id}` : ''}
                  </Text>
                </View>

                <Text style={[styles.detailLabel, { marginTop: 4 }]}>Update status</Text>
                <View style={styles.statusGrid}>
                  {STATUS_OPTIONS.map((s) => {
                    const active = selected.status === s;
                    return (
                      <TouchableOpacity
                        key={s}
                        onPress={() => updateStatus(selected.id, s)}
                        disabled={updating || active}
                        style={[
                          styles.statusBtn,
                          {
                            backgroundColor: active ? STATUS_COLORS[s] : STATUS_COLORS[s] + '15',
                            opacity: updating && !active ? 0.5 : 1,
                          },
                        ]}
                        testID={`update-status-${s}`}
                      >
                        <Text
                          style={[
                            styles.statusBtnText,
                            { color: active ? theme.colors.white : STATUS_COLORS[s] },
                          ]}
                        >
                          {STATUS_LABELS[s]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 20, paddingBottom: 12, gap: 12,
  },
  backBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary },
  subtitle: { fontSize: 12, color: theme.colors.textSecondary },
  chipsScroll: { flexGrow: 0, marginBottom: 4 },
  chipsRow: { gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  chip: {
    paddingHorizontal: 14, height: 36, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    borderWidth: 1, borderColor: theme.colors.border,
    justifyContent: 'center', alignItems: 'center',
    flexShrink: 0,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  chipTextActive: { color: theme.colors.white },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 14, padding: 14,
    marginBottom: 10,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  orderId: { fontSize: 14, fontWeight: '800', color: theme.colors.textPrimary },
  customer: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4, textTransform: 'uppercase' },
  addr: { fontSize: 12, color: theme.colors.textSecondary },
  cardFoot: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginTop: 10, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: theme.colors.border,
  },
  method: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary },
  empty: { alignItems: 'center', marginTop: 60 },
  emptyText: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, maxHeight: '92%',
  },
  grabber: { alignSelf: 'center', width: 44, height: 4, backgroundColor: theme.colors.border, borderRadius: 2, marginBottom: 12 },
  modalHead: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  modalDate: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  detailBlock: {
    padding: 12, borderRadius: 12,
    backgroundColor: theme.colors.background,
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 11, color: theme.colors.textSecondary,
    fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6,
    marginBottom: 6,
  },
  detailValue: { fontSize: 14, color: theme.colors.textPrimary, fontWeight: '700' },
  detailSub: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2, lineHeight: 18 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  totalValue: { fontSize: 18, fontWeight: '800', color: theme.colors.primary },
  itemRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 6, gap: 10,
  },
  itemImg: {
    width: 40, height: 40, borderRadius: 8,
    backgroundColor: theme.colors.surfaceSecondary,
  },
  itemName: { fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary },
  itemMeta: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  statusBtn: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10 },
  statusBtnText: { fontSize: 13, fontWeight: '800' },
});
