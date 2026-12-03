// Auth + Cart context (single provider for simplicity)
import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { storage } from '@/src/utils/storage';
import { api, TOKEN_KEY, USER_KEY, User, Product } from './api';

type CartItem = { product: Product; quantity: number };

type AppContextValue = {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string, role?: 'customer' | 'owner') => Promise<User>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  // Cart
  cart: Record<string, CartItem>;
  addToCart: (product: Product) => void;
  incrementCart: (productId: string) => void;
  decrementCart: (productId: string) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  cartCount: number;
  cartTotal: number;
};

const AppContext = createContext<AppContextValue | null>(null);

const CART_KEY = 'fc_cart_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState<Record<string, CartItem>>({});

  // Boot: load token/user + cart
  useEffect(() => {
    (async () => {
      try {
        const [savedUser, savedCart] = await Promise.all([
          storage.secureGet<string>(USER_KEY, ''),
          storage.getItem<string>(CART_KEY, ''),
        ]);
        if (savedUser && typeof savedUser === 'string' && savedUser.length > 0) {
          try {
            setUser(JSON.parse(savedUser));
            // Sync with current user profile from backend
            const { data } = await api.get<User>('/auth/me');
            if (data && data.id) {
              setUser(data);
              await storage.secureSet(USER_KEY, JSON.stringify(data));
            }
          } catch (e: any) {
            if (e?.response?.status === 401) {
              await storage.secureRemove(TOKEN_KEY);
              await storage.secureRemove(USER_KEY);
              setUser(null);
            }
          }
        }
        if (savedCart && typeof savedCart === 'string' && savedCart.length > 0) {
          try {
            const parsed = JSON.parse(savedCart);
            const cleanCart: Record<string, CartItem> = {};
            for (const [k, v] of Object.entries(parsed)) {
              if (k && k !== 'undefined' && k !== 'null' && (v as any)?.product) {
                cleanCart[k] = v as CartItem;
              }
            }
            setCart(cleanCart);
          } catch {}
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Persist cart
  useEffect(() => {
    storage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  const persistAuth = async (token: string, user: User) => {
    await storage.secureSet(TOKEN_KEY, token);
    await storage.secureSet(USER_KEY, JSON.stringify(user));
    setUser(user);
  };

  const signIn = useCallback(async (email: string, password: string, role?: 'customer' | 'owner'): Promise<User> => {
    const { data } = await api.post('/auth/login', { email, password, role });
    await persistAuth(data.token, data.user);
    return data.user as User;
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const { data } = await api.post('/auth/signup', { name, email, password });
    await persistAuth(data.token, data.user);
  }, []);

  const signOut = useCallback(async () => {
    await storage.secureRemove(TOKEN_KEY);
    await storage.secureRemove(USER_KEY);
    setUser(null);
    setCart({});
  }, []);

  const addToCart = useCallback((product: Product) => {
    const id = product.id || `${product.category_id}-${product.name}`;
    if (!id || id === 'undefined') return;
    setCart((prev) => {
      const existing = prev[id];
      const nextQty = existing ? existing.quantity + 1 : 1;
      return { ...prev, [id]: { product: { ...product, id }, quantity: nextQty } };
    });
  }, []);

  const incrementCart = useCallback((productId: string) => {
    if (!productId || productId === 'undefined') return;
    setCart((prev) => {
      const existing = prev[productId];
      if (!existing) return prev;
      return { ...prev, [productId]: { ...existing, quantity: existing.quantity + 1 } };
    });
  }, []);

  const decrementCart = useCallback((productId: string) => {
    if (!productId || productId === 'undefined') return;
    setCart((prev) => {
      const existing = prev[productId];
      if (!existing) return prev;
      if (existing.quantity <= 1) {
        const { [productId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [productId]: { ...existing, quantity: existing.quantity - 1 } };
    });
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => {
      const { [productId]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const clearCart = useCallback(() => setCart({}), []);

  const cartCount = Object.values(cart).reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = Object.values(cart).reduce(
    (sum, i) => sum + i.product.price * i.quantity,
    0,
  );

  return (
    <AppContext.Provider
      value={{
        user,
        loading,
        signIn,
        signUp,
        signOut,
        cart,
        addToCart,
        incrementCart,
        decrementCart,
        removeFromCart,
        clearCart,
        cartCount,
        cartTotal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
