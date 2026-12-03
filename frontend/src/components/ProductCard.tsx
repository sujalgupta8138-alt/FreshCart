// Reusable ProductCard with ADD button that transitions to +/- stepper
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '@/src/theme';
import { Product } from '@/src/api';
import { useApp } from '@/src/context';
import { resolveImageUri } from '@/src/utils/images';

type Props = { product: Product };

export function ProductCard({ product }: Props) {
  const { cart, addToCart, incrementCart, decrementCart } = useApp();
  const id = product.id || `${product.category_id}-${product.name}`;
  const inCart = id ? cart[id] : undefined;
  const qty = inCart?.quantity ?? 0;

  return (
    <View style={styles.card} testID={`product-card-${id}`}>
      <View style={styles.imageWrap}>
        <Image source={{ uri: resolveImageUri(product.image) }} style={styles.image} resizeMode="contain" />
      </View>
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={styles.qty}>{product.quantity}</Text>
        <View style={styles.priceRow}>
          <Text style={styles.price}>₹{product.price}</Text>
          {qty === 0 ? (
            <TouchableOpacity
              onPress={() => addToCart({ ...product, id })}
              style={styles.addBtn}
              testID={`add-to-cart-${id}`}
            >
              <Text style={styles.addText}>ADD</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.stepper} testID={`stepper-${id}`}>
              <TouchableOpacity
                onPress={() => decrementCart(id)}
                style={styles.stepBtn}
                testID={`decrement-${id}`}
              >
                <Ionicons name="remove" size={16} color={theme.colors.white} />
              </TouchableOpacity>
              <Text style={styles.stepQty}>{qty}</Text>
              <TouchableOpacity
                onPress={() => incrementCart(id)}
                style={styles.stepBtn}
                testID={`increment-${id}`}
              >
                <Ionicons name="add" size={16} color={theme.colors.white} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: 18,
    padding: 10,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    ...theme.shadow.subtle,
  },
  imageWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: theme.colors.surfaceSecondary,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 10,
  },
  image: { width: '100%', height: '100%' },
  body: { gap: 4 },
  name: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.textPrimary,
    lineHeight: 17,
    minHeight: 34,
  },
  qty: { fontSize: 11, color: theme.colors.textSecondary, fontWeight: '500' },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  price: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary },
  addBtn: {
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#F0FDF4',
  },
  addText: { color: theme.colors.primary, fontWeight: '800', fontSize: 12, letterSpacing: 0.5 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 10,
    paddingHorizontal: 4,
    height: 30,
  },
  stepBtn: {
    width: 26,
    height: 26,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepQty: {
    color: theme.colors.white,
    fontSize: 13,
    fontWeight: '800',
    marginHorizontal: 6,
    minWidth: 12,
    textAlign: 'center',
  },
});
