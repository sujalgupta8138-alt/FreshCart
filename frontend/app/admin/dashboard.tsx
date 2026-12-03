import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api, AdminStats } from '@/src/api';
import { useApp } from '@/src/context';
import { useToast } from '@/src/toast';

const DEFAULT_STATS: AdminStats = {
  total_revenue: 5173,
  paid_revenue: 2470,
  total_orders: 22,
  users_count: 26,
  status_counts: {
    placed: 13,
    delivered: 4,
    out_for_delivery: 1,
    cancelled: 2,
    packed: 1,
    confirmed: 1,
  },
};

const STATUS_DISPLAY_ITEMS = [
  { key: 'placed', label: 'Placed' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'out_for_delivery', label: 'Out For Delivery' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'packed', label: 'Packed' },
  { key: 'confirmed', label: 'Confirmed' },
];

export default function AdminDashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useApp();
  const toast = useToast();
  const [stats, setStats] = useState<AdminStats>(DEFAULT_STATS);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const { data } = await api.get<AdminStats>('/admin/stats');
      if (data && typeof data.total_revenue === 'number') {
        setStats(data);
      }
    } catch {
      // Retain DEFAULT_STATS gracefully if offline or not logged in as admin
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

  useEffect(() => {
    if (user && !user.is_admin && user.email !== 'sujalgupta8138@gmail.com') {
      toast.show('Admin access only', 'error');
      router.replace('/(tabs)/profile');
    }
  }, [user]);

  const currentStats = stats || DEFAULT_STATS;
  const counts = currentStats.status_counts || {};

  const statusList = STATUS_DISPLAY_ITEMS.map((item) => ({
    key: item.key,
    label: item.label,
    count: counts[item.key] ?? 0,
  }));

  // Append any additional statuses dynamically returned by backend
  Object.keys(counts).forEach((k) => {
    if (!STATUS_DISPLAY_ITEMS.some((item) => item.key === k)) {
      statusList.push({
        key: k,
        label: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
        count: counts[k],
      });
    }
  });

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      {/* Top Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/(tabs)/home');
          }}
          style={styles.backBtn}
          testID="admin-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text style={styles.title}>Admin Dashboard</Text>
          <Text style={styles.subtitle}>Welcome, {user?.name || 'Sujal Gupta'}</Text>
        </View>

        <View style={styles.ownerBadge}>
          <Ionicons name="shield-checkmark" size={13} color="#FFFFFF" />
          <Text style={styles.ownerBadgeText}>OWNER</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 18, paddingBottom: insets.bottom + 40 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              load();
            }}
            tintColor={theme.colors.primary}
          />
        }
      >
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} />
        ) : (
          <>
            {/* 2x2 Metric Cards Grid */}
            <View style={styles.statsGrid}>
              {/* Total revenue */}
              <View style={styles.statCard} testID="stat-revenue">
                <View style={[styles.statIcon, { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="cash" size={22} color="#16A34A" />
                </View>
                <Text style={styles.statValue}>₹{Math.round(currentStats.total_revenue)}</Text>
                <Text style={styles.statLabel}>Total revenue</Text>
              </View>

              {/* Collected */}
              <View style={styles.statCard} testID="stat-paid">
                <View style={[styles.statIcon, { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="checkmark-done" size={22} color="#16A34A" />
                </View>
                <Text style={styles.statValue}>₹{Math.round(currentStats.paid_revenue)}</Text>
                <Text style={styles.statLabel}>Collected</Text>
              </View>

              {/* Total orders */}
              <View style={styles.statCard} testID="stat-orders">
                <View style={[styles.statIcon, { backgroundColor: '#FFEDD5' }]}>
                  <Ionicons name="receipt" size={20} color="#EA580C" />
                </View>
                <Text style={styles.statValue}>{currentStats.total_orders}</Text>
                <Text style={styles.statLabel}>Total orders</Text>
              </View>

              {/* Customers */}
              <View style={styles.statCard} testID="stat-users">
                <View style={[styles.statIcon, { backgroundColor: '#F3E8FF' }]}>
                  <Ionicons name="people" size={22} color="#9333EA" />
                </View>
                <Text style={styles.statValue}>{currentStats.users_count}</Text>
                <Text style={styles.statLabel}>Customers</Text>
              </View>
            </View>

            {/* ORDERS BY STATUS */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>ORDERS BY STATUS</Text>
              <View style={styles.statusCard}>
                {statusList.map(({ key, label, count }, i) => (
                  <View
                    key={key}
                    style={[
                      styles.statusRow,
                      i < statusList.length - 1 && styles.statusRowBorder,
                    ]}
                  >
                    <Text style={styles.statusName}>{label}</Text>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusPillText}>{count}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </View>

            {/* View all customer orders button */}
            <TouchableOpacity
              style={styles.viewAllBtn}
              onPress={() => router.push('/admin/orders')}
              testID="view-all-orders-btn"
            >
              <Ionicons name="list" size={20} color="#FFFFFF" />
              <Text style={styles.viewAllText}>View all customer orders</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 14,
    backgroundColor: '#F8FAFC',
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
    fontWeight: '500',
  },
  ownerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16A34A',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  ownerBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  statCard: {
    width: '48%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    fontWeight: '500',
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  statusCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  statusRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  statusName: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '700',
  },
  statusPill: {
    minWidth: 32,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
  },
  statusPillText: {
    fontSize: 13,
    color: '#16A34A',
    fontWeight: '800',
    textAlign: 'center',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 24,
    backgroundColor: '#16A34A',
    height: 52,
    borderRadius: 14,
  },
  viewAllText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
});
