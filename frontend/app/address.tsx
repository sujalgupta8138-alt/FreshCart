import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { theme } from '@/src/theme';
import { api, Address } from '@/src/api';
import { useToast } from '@/src/toast';
import { storage } from '@/src/utils/storage';

const SELECTED_ADDR_KEY = 'fc_selected_address';

type Draft = Omit<Address, 'id' | 'user_id' | 'created_at'>;

const emptyDraft: Draft = {
  label: 'Home',
  full_name: '',
  phone: '',
  address_line: '',
  city: '',
  state: '',
  pincode: '',
  is_default: false,
};

export default function AddressScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = async () => {
    try {
      const { data } = await api.get<Address[]>('/addresses');
      setAddresses(data);
      const saved = await storage.getItem<string>(SELECTED_ADDR_KEY, '');
      if (saved && typeof saved === 'string' && data.some((a) => a.id === saved)) {
        setSelectedId(saved);
      } else if (data.length > 0) {
        const def = data.find((a) => a.is_default) || data[0];
        setSelectedId(def.id);
      }
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Failed to load', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const selectAddress = async (id: string) => {
    setSelectedId(id);
    await storage.setItem(SELECTED_ADDR_KEY, id);
    toast.show('Delivery address updated', 'success');
    if (router.canGoBack()) {
      setTimeout(() => router.back(), 400);
    }
  };

  const useCurrentLocation = async () => {
    setLocBusy(true);
    try {
      // Check existing permission first (avoid re-prompting unnecessarily)
      let perm = await Location.getForegroundPermissionsAsync();
      if (!perm.granted) {
        if (perm.canAskAgain) {
          perm = await Location.requestForegroundPermissionsAsync();
        }
        if (!perm.granted) {
          if (perm.canAskAgain === false) {
            Alert.alert(
              'Location blocked',
              'To auto-fill your address, enable location access in Settings.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() },
              ],
            );
          } else {
            toast.show('Location permission denied', 'error');
          }
          return;
        }
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let addressLine = '';
      let city = '';
      let state = '';
      let pincode = '';

      // Try native reverse geocoding first (works on iOS & Android native)
      try {
        const places = await Location.reverseGeocodeAsync({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        const place = places?.[0];
        if (place && (place.street || place.name || place.city)) {
          addressLine = [place.name, place.street, place.subregion].filter(Boolean).join(', ');
          city = place.city || place.subregion || '';
          state = place.region || '';
          pincode = place.postalCode || '';
        }
      } catch {}

      // Fallback: query backend reverse-geocoding API (works on Web & desktop)
      if (!addressLine && !city) {
        try {
          const { data } = await api.get<{ address_line: string; city: string; state: string; pincode: string }>(
            '/reverse-geocode',
            { params: { lat: loc.coords.latitude, lon: loc.coords.longitude } }
          );
          if (data) {
            addressLine = data.address_line || '';
            city = data.city || '';
            state = data.state || '';
            pincode = data.pincode || '';
          }
        } catch {}
      }

      setDraft((d) => ({
        ...d,
        address_line: addressLine || `Location (${loc.coords.latitude.toFixed(4)}, ${loc.coords.longitude.toFixed(4)})`,
        city: city || d.city || 'Agra',
        state: state || d.state || 'Uttar Pradesh',
        pincode: pincode || d.pincode,
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      }));
      toast.show('Location filled from GPS', 'success');
    } catch (e) {
      toast.show('Could not fetch location', 'error');
    } finally {
      setLocBusy(false);
    }
  };

  const saveAddress = async () => {
    if (!draft.full_name || !draft.phone || !draft.address_line || !draft.city || !draft.pincode) {
      toast.show('Fill all required fields', 'error');
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post<Address>('/addresses', draft);
      setAddresses((prev) => [...prev, data]);
      setSelectedId(data.id);
      await storage.setItem(SELECTED_ADDR_KEY, data.id);
      setShowModal(false);
      setDraft(emptyDraft);
      toast.show('Address saved and selected', 'success');
      if (router.canGoBack()) {
        setTimeout(() => router.back(), 500);
      }
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteAddress = async (id: string) => {
    try {
      await api.delete(`/addresses/${id}`);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      if (selectedId === id) {
        setSelectedId(null);
        await storage.removeItem(SELECTED_ADDR_KEY);
      }
      toast.show('Address removed', 'info');
    } catch {}
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="addr-back-btn">
          <Ionicons name="arrow-back" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Delivery Addresses</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 40 }}
        showsVerticalScrollIndicator={false}
      >
        <TouchableOpacity style={styles.addBtn} onPress={() => setShowModal(true)} testID="add-address-btn">
          <Ionicons name="add-circle" size={22} color={theme.colors.primary} />
          <Text style={styles.addBtnText}>Add new address</Text>
        </TouchableOpacity>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 30 }} color={theme.colors.primary} />
        ) : addresses.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="location-outline" size={48} color={theme.colors.textMuted} />
            <Text style={styles.emptyText}>No saved addresses yet</Text>
          </View>
        ) : (
          addresses.map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[styles.card, selectedId === a.id && styles.cardActive]}
              onPress={() => selectAddress(a.id)}
              testID={`address-card-${a.id}`}
            >
              <View style={styles.cardHeader}>
                <View style={styles.labelPill}>
                  <Ionicons name={a.label === 'Work' ? 'briefcase' : 'home'} size={12} color={theme.colors.primary} />
                  <Text style={styles.labelText}>{a.label}</Text>
                </View>
                {selectedId === a.id && (
                  <View style={styles.selectedPill}>
                    <Ionicons name="checkmark" size={12} color={theme.colors.white} />
                    <Text style={styles.selectedText}>Selected</Text>
                  </View>
                )}
              </View>
              <Text style={styles.name}>{a.full_name} · {a.phone}</Text>
              <Text style={styles.addrLine}>
                {a.address_line}, {a.city}, {a.state} - {a.pincode}
              </Text>
              <TouchableOpacity
                onPress={() => deleteAddress(a.id)}
                style={styles.deleteBtn}
                testID={`delete-addr-${a.id}`}
              >
                <Ionicons name="trash-outline" size={16} color={theme.colors.error} />
              </TouchableOpacity>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Add Address Modal */}
      <Modal visible={showModal} animationType="slide" transparent onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalSheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.grabber} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New address</Text>
              <TouchableOpacity onPress={() => setShowModal(false)} testID="modal-close-btn">
                <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={styles.gpsBtn}
                onPress={useCurrentLocation}
                disabled={locBusy}
                testID="use-current-location-btn"
              >
                {locBusy ? (
                  <ActivityIndicator size="small" color={theme.colors.primary} />
                ) : (
                  <Ionicons name="locate" size={18} color={theme.colors.primary} />
                )}
                <Text style={styles.gpsBtnText}>Use current location</Text>
              </TouchableOpacity>

              <View style={styles.labelRow}>
                {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                  <TouchableOpacity
                    key={lbl}
                    style={[styles.labelChip, draft.label === lbl && styles.labelChipActive]}
                    onPress={() => setDraft((d) => ({ ...d, label: lbl }))}
                    testID={`label-${lbl}`}
                  >
                    <Text style={[styles.labelChipText, draft.label === lbl && styles.labelChipTextActive]}>{lbl}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Field label="Full name" value={draft.full_name} onChange={(v) => setDraft({ ...draft, full_name: v })} testID="addr-name" />
              <Field label="Phone" value={draft.phone} onChange={(v) => setDraft({ ...draft, phone: v })} keyboardType="phone-pad" testID="addr-phone" />
              <Field label="Address (house, street)" value={draft.address_line} onChange={(v) => setDraft({ ...draft, address_line: v })} testID="addr-line" />
              <View style={styles.rowFields}>
                <View style={{ flex: 1 }}>
                  <Field label="City" value={draft.city} onChange={(v) => setDraft({ ...draft, city: v })} testID="addr-city" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="State" value={draft.state} onChange={(v) => setDraft({ ...draft, state: v })} testID="addr-state" />
                </View>
              </View>
              <Field label="Pincode" value={draft.pincode} onChange={(v) => setDraft({ ...draft, pincode: v })} keyboardType="number-pad" testID="addr-pincode" />

              <TouchableOpacity
                style={[styles.saveBtn, saving && { opacity: 0.7 }]}
                onPress={saveAddress}
                disabled={saving}
                testID="save-address-btn"
              >
                {saving ? (
                  <ActivityIndicator color={theme.colors.white} />
                ) : (
                  <Text style={styles.saveBtnText}>Save address</Text>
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
  keyboardType?: 'default' | 'phone-pad' | 'number-pad';
  testID?: string;
}) {
  return (
    <View style={styles.field}>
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  backBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
  },
  title: { fontSize: 20, fontWeight: '800', color: theme.colors.textPrimary },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    backgroundColor: theme.colors.primaryLight,
    borderRadius: 14,
    marginTop: 8,
  },
  addBtnText: { color: theme.colors.primary, fontWeight: '800', fontSize: 14 },
  empty: { alignItems: 'center', padding: 40 },
  emptyText: { color: theme.colors.textSecondary, marginTop: 10, fontSize: 14 },
  card: {
    backgroundColor: theme.colors.surface,
    padding: 14,
    borderRadius: 14,
    marginTop: 12,
    borderWidth: 1.5,
    borderColor: theme.colors.border,
  },
  cardActive: { borderColor: theme.colors.primary },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  labelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  labelText: { color: theme.colors.primary, fontSize: 11, fontWeight: '700' },
  selectedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  selectedText: { color: theme.colors.white, fontSize: 11, fontWeight: '700' },
  name: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  addrLine: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 4, lineHeight: 18 },
  deleteBtn: { position: 'absolute', bottom: 12, right: 12, padding: 6 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '92%',
  },
  grabber: { alignSelf: 'center', width: 44, height: 4, backgroundColor: theme.colors.border, borderRadius: 2, marginBottom: 12 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
    borderStyle: 'dashed',
    justifyContent: 'center',
    marginBottom: 16,
  },
  gpsBtnText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
  labelRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  labelChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  labelChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  labelChipText: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
  labelChipTextActive: { color: theme.colors.white },
  field: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, color: theme.colors.textSecondary, fontWeight: '600', marginBottom: 6 },
  fieldInput: {
    backgroundColor: theme.colors.surfaceSecondary,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    fontSize: 14,
    color: theme.colors.textPrimary,
  },
  rowFields: { flexDirection: 'row', gap: 12 },
  saveBtn: {
    backgroundColor: theme.colors.primary,
    height: 54,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 12,
  },
  saveBtnText: { color: theme.colors.white, fontSize: 15, fontWeight: '800' },
});
