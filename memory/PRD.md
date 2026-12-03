# FreshCart — Grocery Mobile App

## Overview
Native mobile grocery ordering app for the Indian market (INR / ₹).
Users sign up, browse 5 categories, add items to a cart, pick a delivery address,
and checkout with Razorpay or Cash-on-Delivery.

## Tech Stack
- **Frontend:** Expo Router (React Native), TypeScript, Ionicons, Reanimated, SafeAreaContext
- **Backend:** FastAPI, Motor (async MongoDB), passlib (bcrypt), python-jose (JWT)
- **Integrations:**
  - JWT auth (custom, email + password)
  - OpenAI Whisper via `emergentintegrations` (Emergent LLM Key) → voice search
  - SendGrid for password-reset OTP (dev fallback: log OTP to backend)
  - Razorpay for online payments (currently in MOCK mode — no keys)
  - `expo-location` for GPS pin on address, `expo-audio` for mic recording

## Screens
| Route | Purpose |
|---|---|
| `/(auth)/login` | Email/password sign-in |
| `/(auth)/signup` | Create account |
| `/(auth)/forgot-password` | Send OTP → reset password |
| `/(tabs)/home` | Category grid + featured products + delivery address |
| `/(tabs)/categories` | Horizontal chip filter, text + mic search, product grid |
| `/(tabs)/cart` | Cart items, bill, checkout |
| `/(tabs)/profile` | User info, orders count, menu, logout |
| `/category/[id]` | Category detail with product grid |
| `/address` | List / add / GPS-fill / delete delivery addresses |
| `/checkout` | Address preview, payment method, place order |
| `/order-success` | Confirmation screen |
| `/orders` | Full order history |

## Data Model (MongoDB collections)
- `users` — id, name, email, password_hash, otp?, otp_expires_at?
- `categories` — id, name, icon, color, image, sort_order
- `products` — id, category_id, name, price, quantity, image
- `addresses` — id, user_id, label, full_name, phone, address_line, city, state, pincode, lat/lng, is_default
- `orders` — id, user_id, items[], address, subtotal, delivery_fee, total, payment_method, payment_status, status, created_at

## Seeded Content
5 categories × 7 items = **35 products** exactly matching the requested SKUs and prices.

## Business Rules
- Free delivery for orders ≥ ₹199, otherwise ₹25 delivery fee (computed server-side, prices always trusted from DB).
- OTP: 6-digit numeric, valid for 10 minutes.
- Razorpay: mock order returned when keys are absent; WebView shows a DEMO MODE payment sheet.

## How to modify / extend later

### 1. Add a new category or product
Edit `/app/backend/seed_data.py` — add entries to `CATEGORIES` / `PRODUCTS`.
Then drop the collections (`mongo shell → use grocery_app; db.categories.drop(); db.products.drop();`)
and restart backend (`sudo supervisorctl restart backend`) — startup re-seeds automatically.

Alternative (for a live app): add an admin-only endpoint that inserts into
`db.products` — expose it under `/api/admin/...` protected by a role check.

### 2. Add a new screen
Drop a new `.tsx` in `/app/frontend/app/`. Filename becomes the route.
For a tab, add it to `/app/frontend/app/(tabs)/_layout.tsx`.
For a modal screen add it to `/app/frontend/app/_layout.tsx` Stack.

### 3. Add push notifications
Ask the main agent to integrate `Emergent-managed push notifications`
(needs a `google-services.json` from Firebase; works only in a native build, not Expo Go).

### 4. Enable real payments
Put real `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` into `/app/backend/.env`.
No frontend code change needed.

### 5. Enable real OTP emails
Put `SENDGRID_API_KEY` and a verified `SENDGRID_FROM_EMAIL` into `/app/backend/.env`.
No frontend code change needed.

### 6. Change theme colors
Edit `/app/frontend/src/theme.ts` — one file drives every screen.
