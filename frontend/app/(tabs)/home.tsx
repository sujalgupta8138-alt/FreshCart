import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { api, Category, Product } from '@/src/api';
import { useApp } from '@/src/context';
import { ProductCard } from '@/src/components/ProductCard';
import { resolveImageUri } from '@/src/utils/images';

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, signOut } = useApp();
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [catsRes, prodsRes] = await Promise.all([
        api.get<Category[]>('/categories'),
        api.get<Product[]>('/products'),
      ]);
      setCategories(catsRes.data);
      // Pick 6 featured products (first from each category + extras)
      const featuredList: Product[] = [];
      catsRes.data.forEach((c) => {
        const first = prodsRes.data.find((p) => p.category_id === c.id);
        if (first) featuredList.push(first);
      });
      setFeatured(featuredList.slice(0, 6));
    } catch (e) {
      console.error('Load failed', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.greeting}>Hi, {user?.name?.split(' ')[0] || 'there'} 👋</Text>
            {user?.is_admin && (
              <View style={styles.ownerBadgeHeader}>
                <Text style={styles.ownerBadgeHeaderText}>SHOP OWNER</Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            style={styles.locationRow}
            onPress={() => router.push('/address')}
            testID="delivery-address-selector"
          >
            <Ionicons name="location" size={16} color={theme.colors.primary} />
            <Text style={styles.locationText}>Deliver to selected address</Text>
            <Ionicons name="chevron-down" size={14} color={theme.colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            onPress={async () => {
              await signOut();
              router.replace('/(auth)/login');
            }}
            style={styles.switchAuthBtn}
            testID="header-switch-login-btn"
          >
            <Ionicons name="log-out-outline" size={15} color={theme.colors.primary} />
            <Text style={styles.switchAuthText}>Switch Login</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/cart')}
            style={styles.cartIcon}
            testID="header-cart-icon"
          >
            <Ionicons name="cart-outline" size={22} color={theme.colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.colors.primary} />}
      >
        {/* Search bar (tappable → categories with focus) */}
        <View style={styles.searchBar}>
          <TouchableOpacity
            style={styles.searchTapArea}
            onPress={() => router.push('/(tabs)/categories')}
            testID="home-search-bar"
          >
            <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
            <Text style={styles.searchPlaceholder}>Search &quot;milk&quot;, &quot;bhujia&quot;, &quot;colgate&quot;…</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.micBtn}
            onPress={() => router.push({ pathname: '/(tabs)/categories', params: { voice: '1' } })}
            testID="home-mic-btn"
          >
            <Ionicons name="mic" size={16} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Hero banner */}
        <View style={styles.hero}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Fresh Groceries</Text>
            <Text style={styles.heroSubtitle}>Delivered in 10 minutes</Text>
            <TouchableOpacity
              style={styles.heroBtn}
              onPress={() => router.push('/(tabs)/categories')}
              testID="hero-shop-now-btn"
            >
              <Text style={styles.heroBtnText}>Shop now</Text>
              <Ionicons name="arrow-forward" size={14} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
          <View style={styles.heroIcon}>
            <Ionicons name="basket" size={72} color="rgba(255,255,255,0.9)" />
          </View>
        </View>

        {/* Categories */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Shop by category</Text>
          </View>
          {loading ? (
            <ActivityIndicator color={theme.colors.primary} style={{ marginVertical: 20 }} />
          ) : (
            <View style={styles.catGrid}>
              {categories.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={styles.catCard}
                  onPress={() => router.push(`/category/${c.id}`)}
                  testID={`category-${c.id}`}
                >
                  <View style={[styles.catImgWrap, { backgroundColor: `${c.color}15` }]}>
                    <Image source={{ uri: resolveImageUri(c.image) }} style={styles.catImg} resizeMode="contain" />
                  </View>
                  <Text style={styles.catName} numberOfLines={2}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Featured products */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Popular right now</Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/categories')} testID="see-all-products">
              <Text style={styles.seeAll}>See all</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.productGrid}>
            {featured.map((p) => (
              <View key={p.id} style={{ width: '48%', marginBottom: 14 }}>
                <ProductCard product={p} />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: theme.colors.background,
    alignItems: 'center',
  },
  greeting: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginTop: 2, gap: 4 },
  locationText: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '500' },
  cartIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: 20,
    marginTop: 4,
    height: 52,
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 10,
  },
  searchTapArea: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, height: '100%' },
  searchPlaceholder: { flex: 1, color: theme.colors.textMuted, fontSize: 14 },
  micBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hero: {
    marginHorizontal: 20,
    marginTop: 20,
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  heroTitle: { fontSize: 22, fontWeight: '800', color: theme.colors.white },
  heroSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  heroBtn: {
    marginTop: 14,
    backgroundColor: theme.colors.white,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  heroBtnText: { color: theme.colors.primary, fontWeight: '800', fontSize: 13 },
  heroIcon: { opacity: 0.9 },
  section: { paddingHorizontal: 20, marginTop: 28 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  seeAll: { color: theme.colors.primary, fontWeight: '700', fontSize: 13 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  catCard: { width: '30%', alignItems: 'center' },
  catImgWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 6,
  },
  catImg: { width: '100%', height: '100%' },
  catName: {
    fontSize: 12,
    color: theme.colors.textPrimary,
    fontWeight: '700',
    textAlign: 'center',
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  ownerBadgeHeader: {
    backgroundColor: '#4F46E5',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  ownerBadgeHeaderText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  switchAuthBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  switchAuthText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
  },
});
