import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { useApp } from '@/src/context';
import { resolveImageUri } from '@/src/utils/images';

export default function CartScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    cart,
    incrementCart,
    decrementCart,
    removeFromCart,
    cartTotal,
    cartCount,
  } = useApp();

  const items = Object.values(cart);
  const deliveryFee = cartTotal >= 199 || cartTotal === 0 ? 0 : 25;
  const total = cartTotal + deliveryFee;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Your Cart</Text>
        <Text style={styles.subtitle}>
          {cartCount === 0 ? 'Cart is empty' : `${cartCount} item${cartCount > 1 ? 's' : ''}`}
        </Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons name="cart-outline" size={64} color={theme.colors.textMuted} />
          </View>
          <Text style={styles.emptyTitle}>Cart is empty</Text>
          <Text style={styles.emptyText}>Add items to get started</Text>
          <TouchableOpacity
            style={styles.shopBtn}
            onPress={() => router.push('/(tabs)/categories')}
            testID="start-shopping-btn"
          >
            <Text style={styles.shopBtnText}>Start shopping</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 220 }}
            showsVerticalScrollIndicator={false}
          >
            {items.map(({ product, quantity }) => (
              <View key={product.id} style={styles.row} testID={`cart-row-${product.id}`}>
                <Image source={{ uri: resolveImageUri(product.image) }} style={styles.rowImg} resizeMode="contain" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.rowName} numberOfLines={2}>
                    {product.name}
                  </Text>
                  <Text style={styles.rowQty}>{product.quantity}</Text>
                  <Text style={styles.rowPrice}>₹{product.price * quantity}</Text>
                </View>
                <View style={styles.actionsCol}>
                  <TouchableOpacity
                    onPress={() => removeFromCart(product.id)}
                    testID={`remove-${product.id}`}
                    style={styles.removeBtn}
                  >
                    <Ionicons name="trash-outline" size={16} color={theme.colors.error} />
                  </TouchableOpacity>
                  <View style={styles.stepper}>
                    <TouchableOpacity
                      onPress={() => decrementCart(product.id)}
                      style={styles.stepBtn}
                      testID={`cart-dec-${product.id}`}
                    >
                      <Ionicons name="remove" size={14} color={theme.colors.white} />
                    </TouchableOpacity>
                    <Text style={styles.stepQty}>{quantity}</Text>
                    <TouchableOpacity
                      onPress={() => incrementCart(product.id)}
                      style={styles.stepBtn}
                      testID={`cart-inc-${product.id}`}
                    >
                      <Ionicons name="add" size={14} color={theme.colors.white} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}

            {/* Bill details */}
            <View style={styles.billCard}>
              <Text style={styles.billTitle}>Bill Details</Text>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Subtotal</Text>
                <Text style={styles.billValue}>₹{cartTotal.toFixed(0)}</Text>
              </View>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Delivery fee</Text>
                <Text style={styles.billValue}>{deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}</Text>
              </View>
              {cartTotal < 199 && (
                <Text style={styles.freeHint}>
                  Add ₹{(199 - cartTotal).toFixed(0)} more for free delivery
                </Text>
              )}
              <View style={styles.divider} />
              <View style={styles.billRow}>
                <Text style={styles.totalLabel}>To Pay</Text>
                <Text style={styles.totalValue}>₹{total.toFixed(0)}</Text>
              </View>
            </View>
          </ScrollView>

          {/* Sticky checkout */}
          <View style={[styles.stickyBar, { paddingBottom: insets.bottom + 76, paddingTop: 12 }]}>
            <View style={{ flex: 1 }}>
              <Text style={styles.stickyLabel}>Total</Text>
              <Text style={styles.stickyTotal}>₹{total.toFixed(0)}</Text>
            </View>
            <TouchableOpacity
              style={styles.checkoutBtn}
              onPress={() => router.push('/checkout')}
              testID="proceed-to-checkout-btn"
            >
              <Text style={styles.checkoutText}>Checkout</Text>
              <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 12 },
  title: { fontSize: 26, fontWeight: '800', color: theme.colors.textPrimary },
  subtitle: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 4 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 100 },
  emptyIcon: {
    width: 120, height: 120, borderRadius: 60,
    backgroundColor: theme.colors.surfaceSecondary,
    justifyContent: 'center', alignItems: 'center',
  },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 20 },
  emptyText: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 6 },
  shopBtn: {
    marginTop: 24,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
  },
  shopBtnText: { color: theme.colors.white, fontWeight: '700', fontSize: 15 },
  row: {
    flexDirection: 'row',
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  rowImg: { width: 64, height: 64, borderRadius: 12, backgroundColor: theme.colors.surfaceSecondary },
  rowName: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  rowQty: { fontSize: 11, color: theme.colors.textSecondary, marginTop: 2 },
  rowPrice: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary, marginTop: 6 },
  actionsCol: { alignItems: 'flex-end', justifyContent: 'space-between' },
  removeBtn: { padding: 4 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    height: 30,
  },
  stepBtn: { width: 28, height: 28, justifyContent: 'center', alignItems: 'center' },
  stepQty: { color: theme.colors.white, fontWeight: '800', minWidth: 14, textAlign: 'center' },
  billCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  billTitle: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary, marginBottom: 12 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  billLabel: { fontSize: 13, color: theme.colors.textSecondary },
  billValue: { fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary },
  freeHint: {
    fontSize: 12,
    color: theme.colors.warning,
    fontWeight: '600',
    marginBottom: 8,
  },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 8 },
  totalLabel: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary },
  totalValue: { fontSize: 18, fontWeight: '800', color: theme.colors.primary },
  stickyBar: {
    position: 'absolute',
    left: 0, right: 0, bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 20,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    ...theme.shadow.float,
  },
  stickyLabel: { fontSize: 11, color: theme.colors.textSecondary, fontWeight: '600' },
  stickyTotal: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 22,
    height: 50,
    borderRadius: 14,
  },
  checkoutText: { color: theme.colors.white, fontWeight: '800', fontSize: 15 },
});
