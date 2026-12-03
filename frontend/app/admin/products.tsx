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
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { theme } from '@/src/theme';
import { api, Product, Category } from '@/src/api';
import { useToast } from '@/src/toast';
import { resolveImageUri } from '@/src/utils/images';

type Draft = {
  id?: string;
  category_id: string;
  name: string;
  price: string;
  quantity: string;
  image_url: string;         // existing (relative or absolute)
  image_base64?: string;     // new picked (data URL)
};

const emptyDraft: Draft = {
  category_id: '',
  name: '',
  price: '',
  quantity: '',
  image_url: '',
};

export default function AdminProducts() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [pRes, cRes] = await Promise.all([
        api.get<Product[]>('/products'),
        api.get<Category[]>('/categories'),
      ]);
      setProducts(pRes.data);
      setCategories(cRes.data);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Failed to load', 'error');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const filtered = filter === 'all' ? products : products.filter((p) => p.category_id === filter);

  const openAdd = () => {
    const defaultCat = filter !== 'all' ? filter : (categories[0]?.id || '');
    setDraft({ ...emptyDraft, category_id: defaultCat });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setDraft({
      id: p.id,
      category_id: p.category_id,
      name: p.name,
      price: String(p.price),
      quantity: p.quantity,
      image_url: p.image,
    });
    setModalOpen(true);
  };

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      toast.show('Photo permission denied', 'error');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'] as any,
      quality: 0.8,
      base64: true,
      allowsEditing: true,
      aspect: [1, 1],
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (!asset.base64) {
      toast.show('Could not read image', 'error');
      return;
    }
    const mime = asset.mimeType || 'image/jpeg';
    setDraft((d) => ({
      ...d,
      image_base64: `data:${mime};base64,${asset.base64}`,
      image_url: asset.uri,
    }));
  };

  const save = async () => {
    if (!draft.category_id) return toast.show('Pick a category', 'error');
    if (!draft.name.trim()) return toast.show('Enter product name', 'error');
    const priceNum = Number(draft.price);
    if (!Number.isFinite(priceNum) || priceNum <= 0) return toast.show('Enter a valid price', 'error');
    if (!draft.quantity.trim()) return toast.show('Enter quantity (e.g. 2L, 100g)', 'error');
    if (!draft.id && !draft.image_base64) {
      return toast.show('Please pick an image', 'error');
    }

    setSaving(true);
    try {
      const payload: any = {
        category_id: draft.category_id,
        name: draft.name.trim(),
        price: priceNum,
        quantity: draft.quantity.trim(),
      };
      if (draft.image_base64) payload.image_base64 = draft.image_base64;

      if (draft.id) {
        const { data } = await api.patch<Product>(`/admin/products/${draft.id}`, payload);
        setProducts((prev) => prev.map((x) => (x.id === draft.id ? data : x)));
        toast.show('Product updated', 'success');
      } else {
        const { data } = await api.post<Product>('/admin/products', payload);
        setProducts((prev) => [...prev, data]);
        toast.show('Product added', 'success');
      }
      setModalOpen(false);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (p: Product) => {
    setProducts((prev) => prev.filter((x) => x.id !== p.id));
    try {
      await api.delete(`/admin/products/${p.id}`);
      toast.show(`Deleted ${p.name}`, 'info');
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Delete failed', 'error');
      load(); // rollback
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="ap-back-btn">
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Manage Products</Text>
          <Text style={styles.subtitle}>{products.length} products</Text>
        </View>
        <TouchableOpacity onPress={openAdd} style={styles.addBtn} testID="ap-add-btn">
          <Ionicons name="add" size={22} color={theme.colors.white} />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        style={styles.chipsScroll}
      >
        <TouchableOpacity
          onPress={() => setFilter('all')}
          style={[styles.chip, filter === 'all' && styles.chipActive]}
          testID="ap-filter-all"
        >
          <Text style={[styles.chipText, filter === 'all' && styles.chipTextActive]}>All</Text>
        </TouchableOpacity>
        {categories.map((c) => (
          <TouchableOpacity
            key={c.id}
            onPress={() => setFilter(c.id)}
            style={[styles.chip, filter === c.id && styles.chipActive]}
            testID={`ap-filter-${c.id}`}
          >
            <Text style={[styles.chipText, filter === c.id && styles.chipTextActive]}>{c.name}</Text>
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
          renderItem={({ item }) => (
            <View style={styles.row} testID={`ap-row-${item.id}`}>
              <Image source={{ uri: resolveImageUri(item.image) }} style={styles.rowImg} resizeMode="contain" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.rowName} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.rowMeta}>{item.quantity} · ₹{item.price}</Text>
              </View>
              <View style={styles.rowActions}>
                <TouchableOpacity onPress={() => openEdit(item)} style={styles.iconBtn} testID={`ap-edit-${item.id}`}>
                  <Ionicons name="create-outline" size={18} color={theme.colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => remove(item)} style={styles.iconBtn} testID={`ap-delete-${item.id}`}>
                  <Ionicons name="trash-outline" size={18} color={theme.colors.error} />
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={48} color={theme.colors.textMuted} />
              <Text style={styles.emptyText}>No products in this category</Text>
            </View>
          }
        />
      )}

      {/* Add / Edit modal */}
      <Modal visible={modalOpen} animationType="slide" transparent onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.grabber} />
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>{draft.id ? 'Edit product' : 'Add product'}</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)} testID="ap-modal-close">
                <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <TouchableOpacity style={styles.imagePickBtn} onPress={pickImage} testID="ap-pick-image">
                {draft.image_url ? (
                  <Image
                    source={{ uri: draft.image_base64 || resolveImageUri(draft.image_url) }}
                    style={styles.imagePreview}
                    resizeMode="contain"
                  />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={36} color={theme.colors.primary} />
                    <Text style={styles.imagePickText}>Tap to pick product image</Text>
                  </>
                )}
              </TouchableOpacity>
              {draft.image_url && (
                <TouchableOpacity onPress={pickImage} style={styles.changePhotoBtn} testID="ap-change-image">
                  <Ionicons name="refresh" size={14} color={theme.colors.primary} />
                  <Text style={styles.changePhotoText}>Change photo</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.fieldLabel}>Category</Text>
              <View style={styles.catRow}>
                {categories.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.catChip, draft.category_id === c.id && styles.catChipActive]}
                    onPress={() => setDraft({ ...draft, category_id: c.id })}
                    testID={`ap-cat-${c.id}`}
                  >
                    <Text style={[styles.catChipText, draft.category_id === c.id && styles.catChipTextActive]}>
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Field label="Name" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} testID="ap-name" />
              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Field label="Price (₹)" value={draft.price} onChange={(v) => setDraft({ ...draft, price: v })} keyboardType="numeric" testID="ap-price" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Quantity (e.g. 2L)" value={draft.quantity} onChange={(v) => setDraft({ ...draft, quantity: v })} testID="ap-quantity" />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={save}
                disabled={saving}
                testID="ap-save-btn"
              >
                {saving ? (
                  <ActivityIndicator color={theme.colors.white} />
                ) : (
                  <Text style={styles.saveBtnText}>{draft.id ? 'Update product' : 'Add product'}</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  keyboardType,
  testID,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  keyboardType?: 'default' | 'numeric';
  testID?: string;
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChange}
        keyboardType={keyboardType || 'default'}
        placeholderTextColor={theme.colors.textMuted}
        testID={testID}
      />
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
  addBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center', alignItems: 'center',
    ...theme.shadow.subtle,
  },
  chipsScroll: { flexGrow: 0 },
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
  row: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: theme.colors.border,
    marginBottom: 10,
  },
  rowImg: {
    width: 60, height: 60, borderRadius: 10,
    backgroundColor: theme.colors.surfaceSecondary,
  },
  rowName: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  rowMeta: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 4 },
  rowActions: { flexDirection: 'row', gap: 4 },
  iconBtn: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: theme.colors.surfaceSecondary,
    justifyContent: 'center', alignItems: 'center',
  },
  empty: { alignItems: 'center', marginTop: 60 },
  emptyText: { fontSize: 14, color: theme.colors.textSecondary, marginTop: 10 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, maxHeight: '92%',
  },
  grabber: { alignSelf: 'center', width: 44, height: 4, backgroundColor: theme.colors.border, borderRadius: 2, marginBottom: 12 },
  modalHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  imagePickBtn: {
    height: 180,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderStyle: 'dashed',
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  imagePreview: { width: '100%', height: '100%' },
  imagePickText: { color: theme.colors.primary, fontWeight: '700', marginTop: 8 },
  changePhotoBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'center', marginBottom: 12,
  },
  changePhotoText: { color: theme.colors.primary, fontSize: 12, fontWeight: '700' },
  fieldLabel: {
    fontSize: 12, color: theme.colors.textSecondary,
    fontWeight: '600', marginBottom: 6, marginTop: 4,
  },
  fieldInput: {
    backgroundColor: theme.colors.surfaceSecondary,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  catRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: theme.colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  catChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  catChipText: { fontSize: 12, fontWeight: '700', color: theme.colors.textSecondary },
  catChipTextActive: { color: theme.colors.white },
  rowFields: { flexDirection: 'row', gap: 12 },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    height: 54, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    marginTop: 12,
  },
  saveBtnText: { color: theme.colors.white, fontSize: 15, fontWeight: '800' },
});
