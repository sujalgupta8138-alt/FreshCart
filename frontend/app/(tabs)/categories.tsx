import { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio';
import { theme } from '@/src/theme';
import { api, Category, Product } from '@/src/api';
import { ProductCard } from '@/src/components/ProductCard';
import { useToast } from '@/src/toast';

const ALL_ID = 'all';

export default function CategoriesScreen() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const router = useRouter();
  const params = useLocalSearchParams<{ category_id?: string; voice?: string }>();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCat, setActiveCat] = useState<string>(params.category_id || ALL_ID);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const autoTriggeredRef = useRef(false);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const searchRef = useRef<TextInput>(null);

  useEffect(() => {
    (async () => {
      try {
        const [c, p] = await Promise.all([
          api.get<Category[]>('/categories'),
          api.get<Product[]>('/products'),
        ]);
        setCategories(c.data);
        setProducts(p.data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Auto-start voice recording if navigated with ?voice=1
  useEffect(() => {
    if (params.voice === '1' && !autoTriggeredRef.current && Platform.OS !== 'web') {
      autoTriggeredRef.current = true;
      // Clear param so back-nav doesn't re-trigger
      setTimeout(() => {
        startVoiceSearch();
        router.setParams({ voice: undefined as any });
      }, 300);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.voice]);

  const filtered = products.filter((p) => {
    const inCat = activeCat === ALL_ID || p.category_id === activeCat;
    const q = search.trim().toLowerCase();
    const matchesSearch = !q || p.name.toLowerCase().includes(q);
    return inCat && matchesSearch;
  });

  const startVoiceSearch = async () => {
    if (Platform.OS === 'web') {
      toast.show('Voice search works best on the mobile app', 'info');
      return;
    }
    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        if (perm.canAskAgain === false) {
          Alert.alert(
            'Microphone blocked',
            'To use voice search, enable microphone access in Settings.',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Open Settings', onPress: () => Linking.openSettings() },
            ],
          );
        } else {
          toast.show('Microphone permission required', 'error');
        }
        return;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      toast.show('Listening… tap mic again to stop', 'info');
    } catch (e: any) {
      console.error(e);
      toast.show('Could not start recording', 'error');
    }
  };

  const stopVoiceSearch = async () => {
    try {
      setRecording(false);
      await recorder.stop();
      const uri = recorder.uri;
      if (!uri) {
        toast.show('No audio captured', 'error');
        return;
      }
      setTranscribing(true);
      const form = new FormData();
      const filename = uri.split('/').pop() || 'audio.m4a';
      // Deduce mime from extension
      const ext = filename.split('.').pop()?.toLowerCase() || 'm4a';
      const mimeMap: Record<string, string> = {
        m4a: 'audio/m4a',
        mp3: 'audio/mpeg',
        mp4: 'audio/mp4',
        wav: 'audio/wav',
        webm: 'audio/webm',
      };
      form.append('audio', {
        uri,
        name: filename,
        type: mimeMap[ext] || 'audio/m4a',
      } as any);

      const { data } = await api.post<{ text: string }>('/voice-search', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const text = (data.text || '').trim();
      if (text) {
        setSearch(text);
        toast.show(`Searching "${text}"`, 'success');
      } else {
        toast.show('Could not understand. Try again.', 'error');
      }
    } catch (e: any) {
      console.error(e);
      toast.show(e?.response?.data?.detail || 'Voice search failed', 'error');
    } finally {
      setTranscribing(false);
    }
  };

  const toggleVoice = () => (recording ? stopVoiceSearch() : startVoiceSearch());

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.title}>Shop</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={20} color={theme.colors.textSecondary} />
          <TextInput
            ref={searchRef}
            style={styles.searchInput}
            placeholder="Search products…"
            placeholderTextColor={theme.colors.textMuted}
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            testID="product-search-input"
          />
          {search.length > 0 && (
            <TouchableOpacity onPress={() => setSearch('')} testID="clear-search">
              <Ionicons name="close-circle" size={18} color={theme.colors.textMuted} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={toggleVoice}
            style={[styles.micBtn, recording && styles.micBtnActive]}
            disabled={transcribing}
            testID="voice-search-mic"
          >
            {transcribing ? (
              <ActivityIndicator color={theme.colors.primary} size="small" />
            ) : (
              <Ionicons
                name={recording ? 'stop' : 'mic'}
                size={16}
                color={recording ? theme.colors.white : theme.colors.primary}
              />
            )}
          </TouchableOpacity>
        </View>

        {/* Category chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
          style={styles.chipsScroll}
        >
          <TouchableOpacity
            style={[styles.chip, activeCat === ALL_ID && styles.chipActive]}
            onPress={() => setActiveCat(ALL_ID)}
            testID="chip-all"
          >
            <Text style={[styles.chipText, activeCat === ALL_ID && styles.chipTextActive]}>All</Text>
          </TouchableOpacity>
          {categories.map((c) => (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, activeCat === c.id && styles.chipActive]}
              onPress={() => setActiveCat(c.id)}
              testID={`chip-${c.id}`}
            >
              <Text style={[styles.chipText, activeCat === c.id && styles.chipTextActive]}>{c.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ gap: 12, paddingHorizontal: 20 }}
          contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 100, gap: 14 }}
          renderItem={({ item }) => (
            <View style={{ flex: 1 }}>
              <ProductCard product={item} />
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="search-outline" size={48} color={theme.colors.textMuted} />
              <Text style={styles.emptyText}>No products found</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: theme.colors.background,
  },
  title: { fontSize: 26, fontWeight: '800', color: theme.colors.textPrimary, marginBottom: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    height: 52,
    borderRadius: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: 10,
  },
  searchInput: { flex: 1, color: theme.colors.textPrimary, fontSize: 14 },
  micBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  micBtnActive: { backgroundColor: theme.colors.error },
  chipsScroll: { marginTop: 14, flexGrow: 0 },
  chipsRow: { gap: 8, paddingRight: 20 },
  chip: {
    paddingHorizontal: 16,
    height: 36,
    borderRadius: 12,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 13, fontWeight: '700', color: theme.colors.textSecondary },
  chipTextActive: { color: theme.colors.white },
  empty: { alignItems: 'center', padding: 40 },
  emptyText: { color: theme.colors.textSecondary, marginTop: 8, fontSize: 14 },
});
