// API client for FreshCart
import axios, { AxiosInstance } from 'axios';
import { storage } from '@/src/utils/storage';

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export const TOKEN_KEY = 'fc_auth_token';
export const USER_KEY = 'fc_user';

export const api: AxiosInstance = axios.create({
  baseURL: `${BASE_URL}/api`,
  timeout: 30000,
});

api.interceptors.request.use(async (config) => {
  const token = await storage.secureGet<string>(TOKEN_KEY, '');
  if (token && typeof token === 'string' && token.length > 0) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  image: string;
  sort_order: number;
};

export type Product = {
  id: string;
  category_id: string;
  name: string;
  price: number;
  quantity: string;
  image: string;
};

export type Address = {
  id: string;
  user_id: string;
  label: string;
  full_name: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  pincode: string;
  latitude?: number;
  longitude?: number;
  is_default: boolean;
  created_at: string;
};

export type OrderItem = {
  product_id: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  line_total: number;
};

export type Order = {
  id: string;
  user_id: string;
  items: OrderItem[];
  address: Address;
  subtotal: number;
  delivery_fee: number;
  total: number;
  payment_method: string;
  payment_status: string;
  upi_id?: string;
  upi_ref_id?: string;
  status: string;
  created_at: string;
};

export type User = { id: string; name: string; email: string; phone?: string; is_admin?: boolean };

export type ShopInfo = {
  name: string;
  shop_name: string;
  phone: string;
  email: string;
  address_line: string;
  city: string;
  state: string;
  pincode: string;
  full_address: string;
  upi_id?: string;
  upi_qr_image?: string;
};

export type AdminOrder = Order & { customer_name: string; customer_email: string };

export type AdminStats = {
  total_orders: number;
  total_revenue: number;
  paid_revenue: number;
  users_count: number;
  status_counts: Record<string, number>;
};
