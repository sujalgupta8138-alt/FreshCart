import { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  Platform,
  TextInput,
  Image,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { theme } from '@/src/theme';
import { useApp } from '@/src/context';
import { api, Address } from '@/src/api';
import { useToast } from '@/src/toast';
import { storage } from '@/src/utils/storage';

const upiQrAsset = require('@/assets/images/upi-qr.png');

const SELECTED_ADDR_KEY = 'fc_selected_address';

type PayMethod = 'upi' | 'cod' | 'razorpay';

export default function Checkout() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const toast = useToast();
  const { cart, cartTotal, clearCart } = useApp();

  const [address, setAddress] = useState<Address | null>(null);
  const [loadingAddr, setLoadingAddr] = useState(true);
  const [method, setMethod] = useState<PayMethod>('upi');
  const [upiRefId, setUpiRefId] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [rzpHtml, setRzpHtml] = useState<string | null>(null);
  const orderIdRef = useRef<string | null>(null);
  const rzpOrderIdRef = useRef<string | null>(null);

  const items = Object.values(cart);
  const deliveryFee = cartTotal >= 199 || cartTotal === 0 ? 0 : 25;
  const total = cartTotal + deliveryFee;

  const loadAddress = useCallback(async () => {
    try {
      setLoadingAddr(true);
      const selectedId = await storage.getItem<string>(SELECTED_ADDR_KEY, '');
      const { data } = await api.get<Address[]>('/addresses');
      if (!data || data.length === 0) {
        setAddress(null);
      } else {
        const sel =
          (selectedId && typeof selectedId === 'string' && data.find((a) => a.id === selectedId)) ||
          data.find((a) => a.is_default) ||
          data[0];
        setAddress(sel || null);
        if (sel && (!selectedId || selectedId !== sel.id)) {
          await storage.setItem(SELECTED_ADDR_KEY, sel.id);
        }
      }
    } catch (e) {
      console.warn('Error loading addresses:', e);
    } finally {
      setLoadingAddr(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAddress();
    }, [loadAddress])
  );

  const handlePlaceOrder = () => {
    if (placing) return;
    if (items.length === 0) {
      toast.show('Your cart is empty. Add products to order!', 'error');
      router.replace('/(tabs)/home');
      return;
    }
    if (!address) {
      toast.show('Please add or select a delivery address to place your order', 'error');
      router.push('/address');
      return;
    }
    if (method === 'upi') {
      placeUpiOrder();
    } else if (method === 'cod') {
      placeCodOrder();
    } else {
      startRazorpay();
    }
  };

  const handleCopyUpi = async () => {
    const upiId = '9027520939@ybl';
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(upiId);
      }
    } catch {}
    setCopiedUpi(true);
    toast.show('UPI ID copied: 9027520939@ybl', 'success');
    setTimeout(() => setCopiedUpi(false), 2500);
  };

  const handleOpenUpiApp = async () => {
    const upiUrl = `upi://pay?pa=9027520939@ybl&pn=FreshCart&am=${total.toFixed(0)}&cu=INR&tn=FreshCart_Order`;
    try {
      const supported = await Linking.canOpenURL(upiUrl);
      if (supported) {
        await Linking.openURL(upiUrl);
      } else {
        await Linking.openURL(upiUrl).catch(() => {
          toast.show('Please scan QR or copy UPI ID 9027520939@ybl', 'info');
        });
      }
    } catch {
      toast.show('Please scan QR or copy UPI ID 9027520939@ybl', 'info');
    }
  };

  const placeUpiOrder = async () => {
    if (!address) return;
    setPlacing(true);
    try {
      const orderPayload = {
        items: items.map((i) => ({
          product_id: i.product.id,
          name: i.product.name,
          price: i.product.price,
          quantity: i.quantity,
          image: i.product.image,
          line_total: i.product.price * i.quantity,
        })),
        address_id: address.id,
        address: address,
        subtotal: cartTotal,
        delivery_fee: deliveryFee,
        total: total,
        payment_method: 'upi',
        payment_status: 'paid',
        upi_id: '9027520939@ybl',
        upi_ref_id: upiRefId.trim() || undefined,
      };
      const { data: order } = await api.post('/orders', orderPayload);
      clearCart();
      router.replace({
        pathname: '/order-success',
        params: { orderId: order.id, method: 'upi', total: total.toString() },
      });
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Order failed', 'error');
    } finally {
      setPlacing(false);
    }
  };

  const placeCodOrder = async () => {
    if (!address) return;
    setPlacing(true);
    try {
      const orderPayload = {
        items: items.map((i) => ({
          product_id: i.product.id,
          name: i.product.name,
          price: i.product.price,
          quantity: i.quantity,
          image: i.product.image,
          line_total: i.product.price * i.quantity,
        })),
        address_id: address.id,
        address: address,
        subtotal: cartTotal,
        delivery_fee: deliveryFee,
        total: total,
        payment_method: 'cod',
      };
      const { data: order } = await api.post('/orders', orderPayload);
      clearCart();
      router.replace({ pathname: '/order-success', params: { orderId: order.id, method: 'cod' } });
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Order failed', 'error');
    } finally {
      setPlacing(false);
    }
  };

  const startRazorpay = async () => {
    if (!address) return;
    setPlacing(true);
    try {
      // 1. Create local order (pending)
      const orderPayload = {
        items: items.map((i) => ({
          product_id: i.product.id,
          name: i.product.name,
          price: i.product.price,
          quantity: i.quantity,
          image: i.product.image,
          line_total: i.product.price * i.quantity,
        })),
        address_id: address.id,
        address: address,
        subtotal: cartTotal,
        delivery_fee: deliveryFee,
        total: total,
        payment_method: 'razorpay',
      };
      const { data: order } = await api.post('/orders', orderPayload);
      orderIdRef.current = order.id;

      // 2. Create razorpay order
      const { data: rzp } = await api.post('/payments/razorpay/create-order', {
        amount: Math.round(total),
      });
      rzpOrderIdRef.current = rzp.id;

      // 3. Build inline checkout HTML (works both mock and real key)
      const isMock = rzp.mock;
      const keyId = rzp.key_id || 'rzp_test_MOCK';
      const html = buildRzpHtml({
        keyId,
        orderId: rzp.id,
        amount: rzp.amount,
        name: 'FreshCart',
        prefillEmail: '',
        isMock,
      });
      setRzpHtml(html);
    } catch (e: any) {
      toast.show(e?.response?.data?.detail || 'Payment init failed', 'error');
    } finally {
      setPlacing(false);
    }
  };

  const handleWebViewMessage = async (evt: any) => {
    try {
      const msg = JSON.parse(evt.nativeEvent.data);
      setRzpHtml(null);
      if (msg.status === 'success') {
        await api.post('/payments/razorpay/verify', {
          razorpay_order_id: msg.razorpay_order_id || rzpOrderIdRef.current,
          razorpay_payment_id: msg.razorpay_payment_id,
          razorpay_signature: msg.razorpay_signature || 'mock',
          order_id: orderIdRef.current,
        });
        clearCart();
        router.replace({ pathname: '/order-success', params: { orderId: orderIdRef.current!, method: 'razorpay' } });
      } else {
        toast.show('Payment cancelled', 'error');
      }
    } catch (e) {
      console.error(e);
      setRzpHtml(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} testID="checkout-back-btn">
          <Ionicons name="close" size={22} color={theme.colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Checkout</Text>
        <View style={{ width: 42 }} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 200 }} showsVerticalScrollIndicator={false}>
        {/* Address */}
        <Text style={styles.sectionTitle}>Deliver to</Text>
        {loadingAddr ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : address ? (
          <TouchableOpacity
            style={styles.addrCard}
            onPress={() => router.push('/address')}
            testID="change-address-btn"
          >
            <View style={styles.addrHead}>
              <View style={styles.labelPill}>
                <Ionicons name="home" size={12} color={theme.colors.primary} />
                <Text style={styles.labelText}>{address.label}</Text>
              </View>
              <Text style={styles.changeText}>Change</Text>
            </View>
            <Text style={styles.addrName}>{address.full_name} · {address.phone}</Text>
            <Text style={styles.addrLine}>
              {address.address_line}, {address.city}, {address.state} - {address.pincode}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.missingAddrCard}
            onPress={() => router.push('/address')}
            testID="add-address-checkout-btn"
          >
            <View style={styles.missingAddrIconWrap}>
              <Ionicons name="location" size={24} color="#EA580C" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.missingAddrTitle}>Delivery address needed</Text>
              <Text style={styles.missingAddrSub}>Tap to select or add where to deliver</Text>
            </View>
            <View style={styles.missingAddrBadge}>
              <Text style={styles.missingAddrBadgeText}>Add +</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Payment */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Payment method</Text>

        {/* Option 1: Pay via UPI QR (PhonePe / GPay / Paytm) */}
        <TouchableOpacity
          style={[styles.payOpt, method === 'upi' && styles.payOptActive]}
          onPress={() => setMethod('upi')}
          testID="pay-upi-option"
        >
          <View style={[styles.payIcon, { backgroundColor: '#5F259F15' }]}>
            <Ionicons name="qr-code" size={22} color="#5F259F" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.payTitle}>Pay via UPI (Instant Online)</Text>
              <View style={styles.recommendedBadge}>
                <Text style={styles.recommendedBadgeText}>Online</Text>
              </View>
            </View>
            <Text style={styles.paySubtitle}>PhonePe · Google Pay · Paytm · QR Code</Text>
          </View>
          <View style={[styles.radio, method === 'upi' && styles.radioActive]}>
            {method === 'upi' && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>

        {/* UPI QR & Payment Card (Visible when UPI selected) */}
        {method === 'upi' && (
          <View style={styles.upiCard} testID="upi-payment-card">
            <View style={styles.upiCardHeader}>
              <View style={styles.upiBrandRow}>
                <View style={styles.phonepeBadge}>
                  <Text style={styles.phonepeText}>पे PhonePe / UPI</Text>
                </View>
                <View style={styles.amountPill}>
                  <Text style={styles.amountPillLabel}>Amount:</Text>
                  <Text style={styles.amountPillVal}>₹{total.toFixed(0)}</Text>
                </View>
              </View>
              <Text style={styles.upiCardSubtitle}>
                Scan this QR code with any UPI app to complete online payment
              </Text>
            </View>

            {/* QR Code Container */}
            <View style={styles.qrWrapper}>
              <Image
                source={upiQrAsset}
                style={styles.qrImage}
                resizeMode="contain"
              />
              <View style={styles.scanBadge}>
                <Ionicons name="scan-outline" size={14} color="#16A34A" />
                <Text style={styles.scanBadgeText}>Scan &amp; Pay ₹{total.toFixed(0)}</Text>
              </View>
            </View>

            {/* Copyable UPI ID Box */}
            <View style={styles.upiIdRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.upiIdTitle}>UPI ID (VPA)</Text>
                <Text style={styles.upiIdText} selectable>9027520939@ybl</Text>
              </View>
              <TouchableOpacity
                style={[styles.copyBtn, copiedUpi && styles.copyBtnDone]}
                onPress={handleCopyUpi}
                testID="copy-upi-id-btn"
              >
                <Ionicons
                  name={copiedUpi ? 'checkmark-circle' : 'copy-outline'}
                  size={16}
                  color={copiedUpi ? '#16A34A' : theme.colors.primary}
                />
                <Text style={[styles.copyBtnText, copiedUpi && { color: '#16A34A' }]}>
                  {copiedUpi ? 'Copied' : 'Copy UPI ID'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* 1-tap open UPI app button */}
            <TouchableOpacity
              style={styles.openUpiBtn}
              onPress={handleOpenUpiApp}
              testID="open-upi-app-btn"
            >
              <Ionicons name="phone-portrait-outline" size={17} color="#fff" />
              <Text style={styles.openUpiBtnText}>Pay with any UPI App</Text>
              <Ionicons name="arrow-forward" size={16} color="#fff" />
            </TouchableOpacity>

            {/* Optional UTR entry */}
            <View style={styles.utrBox}>
              <Text style={styles.utrLabel}>UPI Reference / UTR Number (optional)</Text>
              <TextInput
                style={styles.utrInput}
                placeholder="12-digit UTR from payment receipt"
                placeholderTextColor={theme.colors.textMuted}
                value={upiRefId}
                onChangeText={setUpiRefId}
                maxLength={30}
                testID="upi-utr-input"
              />
            </View>

            {/* Help text */}
            <View style={styles.upiHelpRow}>
              <Ionicons name="information-circle-outline" size={15} color={theme.colors.textSecondary} />
              <Text style={styles.upiHelpText}>
                After payment, tap &apos;Confirm &amp; Place UPI Order&apos; below.
              </Text>
            </View>
          </View>
        )}

        {/* Option 2: Cash on Delivery */}
        <TouchableOpacity
          style={[styles.payOpt, method === 'cod' && styles.payOptActive]}
          onPress={() => setMethod('cod')}
          testID="pay-cod-option"
        >
          <View style={styles.payIcon}>
            <Ionicons name="cash-outline" size={22} color={theme.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.payTitle}>Cash on Delivery</Text>
            <Text style={styles.paySubtitle}>Pay cash when you receive items</Text>
          </View>
          <View style={[styles.radio, method === 'cod' && styles.radioActive]}>
            {method === 'cod' && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>

        {/* Option 3: Razorpay */}
        <TouchableOpacity
          style={[styles.payOpt, method === 'razorpay' && styles.payOptActive]}
          onPress={() => setMethod('razorpay')}
          testID="pay-razorpay-option"
        >
          <View style={[styles.payIcon, { backgroundColor: '#3B82F615' }]}>
            <Ionicons name="card-outline" size={22} color="#3B82F6" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.payTitle}>Cards / Netbanking / Wallets</Text>
            <Text style={styles.paySubtitle}>Credit/Debit cards, Netbanking via Razorpay</Text>
          </View>
          <View style={[styles.radio, method === 'razorpay' && styles.radioActive]}>
            {method === 'razorpay' && <View style={styles.radioDot} />}
          </View>
        </TouchableOpacity>

        {/* Bill */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Bill summary</Text>
        <View style={styles.billCard}>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Items ({items.length})</Text>
            <Text style={styles.billValue}>₹{cartTotal.toFixed(0)}</Text>
          </View>
          <View style={styles.billRow}>
            <Text style={styles.billLabel}>Delivery</Text>
            <Text style={styles.billValue}>{deliveryFee === 0 ? 'FREE' : `₹${deliveryFee}`}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.billRow}>
            <Text style={styles.totalLabel}>To pay</Text>
            <Text style={styles.totalValue}>₹{total.toFixed(0)}</Text>
          </View>
        </View>
      </ScrollView>

      {/* Sticky place order */}
      <View style={[styles.stickyBar, { paddingBottom: insets.bottom + 12, paddingTop: 12 }]}>
        <TouchableOpacity
          style={[
            styles.placeBtn,
            !address && styles.placeBtnWarning,
            placing && { opacity: 0.6 },
          ]}
          onPress={handlePlaceOrder}
          disabled={placing}
          testID="place-order-btn"
        >
          {placing ? (
            <ActivityIndicator color={theme.colors.white} />
          ) : !address ? (
            <>
              <Ionicons name="location-outline" size={20} color={theme.colors.white} />
              <Text style={styles.placeBtnText}>Add Address to Place Order · ₹{total.toFixed(0)}</Text>
              <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />
            </>
          ) : (
            <>
              <Text style={styles.placeBtnText}>
                {method === 'upi'
                  ? `Confirm & Place UPI Order · ₹${total.toFixed(0)}`
                  : method === 'cod'
                  ? `Place Order · ₹${total.toFixed(0)}`
                  : `Pay ₹${total.toFixed(0)}`}
              </Text>
              <Ionicons name="arrow-forward" size={18} color={theme.colors.white} />
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Razorpay WebView Modal */}
      <Modal visible={!!rzpHtml} animationType="slide" onRequestClose={() => setRzpHtml(null)}>
        <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: '#fff' }}>
          <View style={styles.modalHead}>
            <Text style={styles.modalHeadText}>Complete payment</Text>
            <TouchableOpacity onPress={() => setRzpHtml(null)} testID="close-rzp-btn">
              <Ionicons name="close" size={24} color={theme.colors.textPrimary} />
            </TouchableOpacity>
          </View>
          {rzpHtml && (
            <WebView
              originWhitelist={['*']}
              source={{ html: rzpHtml }}
              onMessage={handleWebViewMessage}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

function buildRzpHtml(opts: {
  keyId: string;
  orderId: string;
  amount: number;
  name: string;
  prefillEmail: string;
  isMock: boolean;
}): string {
  if (opts.isMock) {
    // Simulated payment (no real Razorpay key configured)
    return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; margin:0; background:#F8FAFC; }
  .wrap { padding: 24px; }
  .card { background:#fff; border-radius:16px; padding:24px; box-shadow:0 4px 20px rgba(0,0,0,0.08); }
  h1 { font-size:20px; color:#0F172A; margin:0 0 4px; }
  p { color:#64748B; margin:0 0 20px; font-size:14px; }
  .amt { font-size:32px; font-weight:800; color:#16A34A; margin:20px 0; }
  button { width:100%; height:52px; border:0; border-radius:12px; font-weight:700; font-size:15px; cursor:pointer; margin-top:8px; }
  .pay { background:#16A34A; color:#fff; }
  .cancel { background:#f1f5f9; color:#0F172A; }
  .badge { display:inline-block; background:#FEF3C7; color:#B45309; padding:4px 10px; border-radius:8px; font-size:11px; font-weight:700; margin-bottom:12px; }
</style></head><body>
<div class="wrap"><div class="card">
  <span class="badge">DEMO MODE</span>
  <h1>Complete Payment</h1>
  <p>Razorpay keys not configured. This is a simulated payment for demo.</p>
  <div class="amt">₹${(opts.amount / 100).toFixed(0)}</div>
  <button class="pay" onclick="window.ReactNativeWebView.postMessage(JSON.stringify({status:'success', razorpay_payment_id:'pay_mock_'+Date.now(), razorpay_order_id:'${opts.orderId}'}))">Pay ₹${(opts.amount / 100).toFixed(0)} (Simulated)</button>
  <button class="cancel" onclick="window.ReactNativeWebView.postMessage(JSON.stringify({status:'cancelled'}))">Cancel</button>
</div></div>
</body></html>`;
  }
  return `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"/>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<style>body{font-family:sans-serif;padding:24px;text-align:center;background:#F8FAFC;}</style>
</head><body>
<h3>Opening Razorpay…</h3>
<script>
  var options = {
    key: '${opts.keyId}',
    amount: ${opts.amount},
    currency: 'INR',
    name: '${opts.name}',
    order_id: '${opts.orderId}',
    handler: function(response) {
      window.ReactNativeWebView.postMessage(JSON.stringify({status:'success', ...response}));
    },
    modal: { ondismiss: function() {
      window.ReactNativeWebView.postMessage(JSON.stringify({status:'cancelled'}));
    }},
    theme: { color: '#16A34A' }
  };
  var rzp = new Razorpay(options);
  rzp.open();
</script></body></html>`;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 8 },
  backBtn: {
    width: 42, height: 42, borderRadius: 12,
    backgroundColor: theme.colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: theme.colors.border,
  },
  title: { fontSize: 18, fontWeight: '800', color: theme.colors.textPrimary },
  sectionTitle: {
    fontSize: 13,
    color: theme.colors.textSecondary,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  addrCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  addrHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  labelPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: theme.colors.primaryLight,
    paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8,
  },
  labelText: { color: theme.colors.primary, fontSize: 11, fontWeight: '700' },
  changeText: { color: theme.colors.primary, fontSize: 12, fontWeight: '700' },
  addrName: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  addrLine: { fontSize: 13, color: theme.colors.textSecondary, marginTop: 4 },
  addAddrBtn: {
    flexDirection: 'row', gap: 10, padding: 16, alignItems: 'center',
    borderRadius: 14, borderWidth: 1.5, borderColor: theme.colors.primary, borderStyle: 'dashed',
    justifyContent: 'center',
  },
  addAddrText: { color: theme.colors.primary, fontWeight: '700', fontSize: 14 },
  payOpt: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: theme.colors.surface, borderRadius: 14, padding: 14,
    marginBottom: 10, borderWidth: 1.5, borderColor: theme.colors.border,
  },
  payOptActive: { borderColor: theme.colors.primary },
  payIcon: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center', alignItems: 'center',
  },
  payTitle: { fontSize: 14, fontWeight: '700', color: theme.colors.textPrimary },
  paySubtitle: { fontSize: 12, color: theme.colors.textSecondary, marginTop: 2 },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: theme.colors.border,
    justifyContent: 'center', alignItems: 'center',
  },
  radioActive: { borderColor: theme.colors.primary },
  radioDot: {
    width: 12, height: 12, borderRadius: 6, backgroundColor: theme.colors.primary,
  },
  billCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 14, padding: 14,
    borderWidth: 1, borderColor: theme.colors.border,
  },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  billLabel: { fontSize: 13, color: theme.colors.textSecondary },
  billValue: { fontSize: 13, fontWeight: '700', color: theme.colors.textPrimary },
  divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: 6 },
  totalLabel: { fontSize: 15, fontWeight: '800', color: theme.colors.textPrimary },
  totalValue: { fontSize: 18, fontWeight: '800', color: theme.colors.primary },
  stickyBar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 20,
    borderTopWidth: 1, borderTopColor: theme.colors.border,
    ...theme.shadow.float,
  },
  placeBtn: {
    height: 54,
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  placeBtnWarning: {
    backgroundColor: '#EA580C',
  },
  placeBtnText: { color: theme.colors.white, fontSize: 15, fontWeight: '800' },
  missingAddrCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FDBA74',
    backgroundColor: '#FFF7ED',
  },
  missingAddrIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#FFEDD5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  missingAddrTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#9A3412',
  },
  missingAddrSub: {
    fontSize: 12,
    color: '#C2410C',
    marginTop: 2,
  },
  missingAddrBadge: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  missingAddrBadgeText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  modalHead: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: theme.colors.border,
  },
  modalHeadText: { fontSize: 16, fontWeight: '800', color: theme.colors.textPrimary },
  recommendedBadge: {
    backgroundColor: '#16A34A15',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#16A34A30',
  },
  recommendedBadgeText: {
    color: '#16A34A',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  upiCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#5F259F30',
    ...theme.shadow.sm,
  },
  upiCardHeader: {
    marginBottom: 12,
  },
  upiBrandRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  phonepeBadge: {
    backgroundColor: '#5F259F',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  phonepeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  amountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16A34A15',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  amountPillLabel: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  amountPillVal: {
    fontSize: 15,
    color: '#16A34A',
    fontWeight: '900',
  },
  upiCardSubtitle: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  qrWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 12,
  },
  qrImage: {
    width: 220,
    height: 230,
    borderRadius: 10,
  },
  scanBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  scanBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16A34A',
  },
  upiIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F1F5F9',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: 10,
  },
  upiIdTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  upiIdText: {
    fontSize: 15,
    fontWeight: '800',
    color: theme.colors.textPrimary,
    marginTop: 2,
    letterSpacing: 0.5,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  copyBtnDone: {
    borderColor: '#16A34A',
    backgroundColor: '#DCFCE7',
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  openUpiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#5F259F',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 10,
    ...theme.shadow.sm,
  },
  openUpiBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  utrBox: {
    marginBottom: 8,
  },
  utrLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.textSecondary,
    marginBottom: 5,
  },
  utrInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: theme.colors.textPrimary,
  },
  upiHelpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  upiHelpText: {
    fontSize: 11,
    color: theme.colors.textSecondary,
    flex: 1,
    lineHeight: 15,
  },
});
