"""Lightweight standalone local dev server for FreshCart.
Zero external dependencies required (uses Python built-in http.server).
Supports multi-user authentication, admin vs customer permissions, orders, and products.
"""
import datetime
import json
import os
import random
import urllib.parse
import urllib.request
import uuid
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from seed_data import CATEGORIES, PRODUCTS
from seed_orders import SEED_USERS, SEED_ADDRESSES, SEED_ORDERS

# OTP verification stores: email -> {otp, expires_at, verified}
SIGNUP_OTPS = {}
FORGOT_OTPS = {}

def send_otp_email(to_email: str, otp: str, subject: str = "FreshCart — Verification Code"):
    print(f"\n========================================", flush=True)
    print(f"[OTP NOTIFICATION] To: {to_email} | OTP: {otp}", flush=True)
    print(f"========================================\n", flush=True)
    api_key = os.environ.get("SENDGRID_API_KEY", "").strip()
    from_email = os.environ.get("SENDGRID_FROM_EMAIL", "").strip() or "sujalgupta8138@gmail.com"
    if not api_key:
        return False, "No SendGrid API key configured"
    try:
        html = f"""
        <div style="font-family: Arial, sans-serif; padding: 24px; background: #f8fafc; border-radius: 12px; max-width: 500px; margin: auto;">
          <h2 style="color: #16A34A; margin-bottom: 8px;">FreshCart Groceries</h2>
          <p style="font-size: 16px; color: #334155;">{subject}</p>
          <div style="font-size: 36px; font-weight: 800; letter-spacing: 6px; color: #16A34A;
                      background: white; padding: 18px; border-radius: 12px; text-align: center; border: 1px solid #e2e8f0; margin: 20px 0;">
            {otp}
          </div>
          <p style="font-size: 13px; color: #64748b;">This OTP code is valid for 10 minutes. Please enter it in the app to continue.</p>
        </div>
        """
        payload = {
            "personalizations": [{"to": [{"email": to_email}]}],
            "from": {"email": from_email, "name": "FreshCart"},
            "subject": subject,
            "content": [{"type": "text/html", "value": html}],
        }
        req = urllib.request.Request(
            "https://api.sendgrid.com/v3/mail/send",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as resp:
            print(f"[SENDGRID] Email sent to {to_email}, status: {resp.status}", flush=True)
            return True, "Email sent successfully"
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode('utf-8', errors='ignore')
        print(f"[SENDGRID ERROR {e.code}] {err_msg}", flush=True)
        return False, f"SendGrid error {e.code}: {err_msg}"
    except Exception as e:
        print(f"[SENDGRID EXCEPTION] {e}", flush=True)
        return False, str(e)

# Ensure every product has a unique ID so cart and details work accurately
for idx, p in enumerate(PRODUCTS):
    if "id" not in p or not p["id"]:
        p["id"] = f"prod_{idx + 1}"

STATIC_DIR = Path(__file__).parent / "static" / "products"

ADMIN_EMAIL = "sujalgupta8138@gmail.com"
CUSTOMER_EMAIL = "customer@freshcart.in"

SHOP_INFO = {
    "name": "Sujal Gupta",
    "shop_name": "FreshCart",
    "phone": "9027520939",
    "email": ADMIN_EMAIL,
    "address_line": "House no. 396, Fatehabad Road, Village Kundol",
    "city": "Agra",
    "state": "Uttar Pradesh",
    "pincode": "283111",
    "full_address": "House no. 396, Fatehabad Road, Village Kundol, Agra, Uttar Pradesh - 283111",
    "upi_id": "9027520939@ybl",
    "upi_qr_image": "/api/static/products/upi-qr.png",
}

# User database dictionary: email -> user dict
USERS = dict(SEED_USERS)

# Active sessions: token -> user dict
SESSIONS = {
    "token_user-admin-1": USERS[ADMIN_EMAIL],
    "demo-freshcart-jwt-token": USERS[ADMIN_EMAIL],
}
for u in USERS.values():
    SESSIONS[f"token_{u['id']}"] = u

ADDRESSES = list(SEED_ADDRESSES)
ORDERS = [dict(o) for o in SEED_ORDERS]



class FreshCartHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        print(f"[{self.command}] {self.path} -> {args[0] if args else ''}")

    def send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_cors_headers()
        self.end_headers()

    def send_json(self, data, status_code=200):
        body = json.dumps(data).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length > 0:
            try:
                return json.loads(self.rfile.read(length).decode("utf-8"))
            except Exception:
                return {}
        return {}

    def get_current_user(self):
        auth_header = self.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:].strip()
            if token in SESSIONS:
                return SESSIONS[token]
            if token.startswith("token_"):
                uid = token[6:].strip()
                match = next((u for u in USERS.values() if u["id"] == uid), None)
                if match:
                    SESSIONS[token] = match
                    return match
            # Fallback to admin if token matches admin token
            if token == "demo-freshcart-jwt-token":
                return USERS.get(ADMIN_EMAIL)
        # In local dev environment, allow admin routes to default to the shop owner
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/admin"):
            return USERS.get(ADMIN_EMAIL)
        return None

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)

        # Static product image serving
        if path.startswith("/api/static/products/"):
            filename = path.replace("/api/static/products/", "")
            file_path = STATIC_DIR / filename
            if file_path.is_file():
                ext = file_path.suffix.lower()
                content_type = "image/jpeg" if ext in (".jpg", ".jpeg") else "image/png"
                with open(file_path, "rb") as f:
                    content = f.read()
                self.send_response(200)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(content)))
                self.send_cors_headers()
                self.end_headers()
                self.wfile.write(content)
                return
            else:
                self.send_response(404)
                self.send_cors_headers()
                self.end_headers()
                return

        if path == "/api/categories":
            self.send_json(CATEGORIES)
            return

        if path == "/api/products":
            cat_id = query.get("category_id", [None])[0]
            search = query.get("search", [""])[0].lower().strip()
            filtered = PRODUCTS
            if cat_id:
                filtered = [p for p in filtered if p.get("category_id") == cat_id]
            if search:
                filtered = [p for p in filtered if search in p.get("name", "").lower()]
            self.send_json(filtered)
            return

        if path == "/api/shop-info":
            self.send_json(SHOP_INFO)
            return

        if path == "/api/auth/me":
            user = self.get_current_user()
            if user:
                safe_user = {k: v for k, v in user.items() if k != "password"}
                self.send_json(safe_user)
            else:
                self.send_json({"detail": "Not authenticated"}, status_code=401)
            return

        if path == "/api/addresses":
            user = self.get_current_user()
            if user:
                user_addrs = [a for a in ADDRESSES if a.get("user_id") == user["id"]]
                self.send_json(user_addrs)
            else:
                self.send_json(ADDRESSES)
            return

        if path == "/api/orders":
            user = self.get_current_user()
            if user:
                # If admin, show all orders; if customer, show only their orders
                if user.get("is_admin"):
                    self.send_json(ORDERS)
                else:
                    user_orders = [o for o in ORDERS if o.get("user_id") == user["id"]]
                    self.send_json(user_orders)
            else:
                self.send_json(ORDERS)
            return

        if path == "/api/reverse-geocode":
            lat = query.get("lat", [None])[0]
            lon = query.get("lon", [None])[0]
            if not lat or not lon:
                self.send_json({"detail": "lat and lon are required"}, status_code=400)
                return
            try:
                url = f"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lon}&addressdetails=1"
                req = urllib.request.Request(url, headers={"User-Agent": "FreshCartApp/1.0"})
                with urllib.request.urlopen(req, timeout=5) as response:
                    geo = json.loads(response.read().decode("utf-8"))
                    addr = geo.get("address", {})
                    road = addr.get("road") or addr.get("street") or addr.get("neighbourhood") or addr.get("suburb") or ""
                    suburb = addr.get("suburb") or addr.get("locality") or addr.get("residential") or ""
                    street_line = ", ".join(filter(None, [road, suburb])) or geo.get("name", "") or f"Location ({float(lat):.4f}, {float(lon):.4f})"
                    city = addr.get("city") or addr.get("town") or addr.get("village") or addr.get("county") or "Agra"
                    state = addr.get("state") or "Uttar Pradesh"
                    pincode = addr.get("postcode") or ""
                    self.send_json({
                        "address_line": street_line,
                        "city": city,
                        "state": state,
                        "pincode": pincode,
                        "display_name": geo.get("display_name", ""),
                    })
                    return
            except Exception:
                self.send_json({
                    "address_line": f"Near GPS Location ({float(lat):.4f}, {float(lon):.4f})",
                    "city": "Agra",
                    "state": "Uttar Pradesh",
                    "pincode": "283111",
                })
                return

        # --- Admin Routes ---
        if path == "/api/admin/stats":
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            total_rev = sum(o.get("total", 0) for o in ORDERS)
            paid_rev = sum(
                o.get("total", 0) for o in ORDERS
                if o.get("payment_status") == "paid" or o.get("status") == "delivered"
            )
            # Exactly matching the screenshot ordering: Placed, Delivered, Out For Delivery, Cancelled, Packed, Confirmed
            status_order = ["placed", "delivered", "out_for_delivery", "cancelled", "packed", "confirmed"]
            status_counts = {st: 0 for st in status_order}
            for o in ORDERS:
                st = o.get("status", "placed")
                if st in status_counts:
                    status_counts[st] += 1
                else:
                    status_counts[st] = 1
            cust_count = sum(1 for u in USERS.values() if not u.get("is_admin"))
            self.send_json({
                "total_orders": len(ORDERS),
                "total_revenue": total_rev,
                "paid_revenue": paid_rev,
                "users_count": cust_count,
                "status_counts": status_counts,
            })
            return

        if path == "/api/admin/orders":
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            admin_orders = []
            for o in ORDERS:
                u_match = next((u for u in USERS.values() if u["id"] == o.get("user_id")), None)
                admin_orders.append({
                    **o,
                    "customer_name": u_match["name"] if u_match else "Customer",
                    "customer_email": u_match["email"] if u_match else "customer@freshcart.com",
                })
            self.send_json(admin_orders)
            return

        self.send_json({"detail": "Not Found"}, status_code=404)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        data = self.read_json_body()

        # 1. Send OTP for Customer Signup
        if path == "/api/auth/send-signup-otp":
            email = (data.get("email") or "").strip().lower()
            name = (data.get("name") or "").strip()
            if not email or "@" not in email:
                self.send_json({"detail": "Please enter a valid email address"}, status_code=400)
                return
            if email in USERS:
                self.send_json({"detail": "An account with this email already exists. Please sign in."}, status_code=400)
                return
            otp = f"{random.randint(100000, 999999)}"
            SIGNUP_OTPS[email] = {
                "otp": otp,
                "name": name,
                "expires_at": datetime.datetime.now() + datetime.timedelta(minutes=10),
                "verified": False,
            }
            sent, info = send_otp_email(email, otp, "FreshCart — Account Verification Code")
            self.send_json({
                "success": True,
                "message": f"Verification OTP sent to {email}" if sent else f"SendGrid quota exceeded. Your OTP code: {otp}",
                "otp": otp,
                "dev_otp": otp,
                "email_sent": sent,
                "email_error": info if not sent else None,
            })
            return

        # 2. Verify OTP for Customer Signup
        if path == "/api/auth/verify-signup-otp":
            email = (data.get("email") or "").strip().lower()
            otp = (data.get("otp") or "").strip()
            record = SIGNUP_OTPS.get(email)
            if not record or record["otp"] != otp:
                self.send_json({"detail": "Invalid verification code. Please check and try again."}, status_code=400)
                return
            if datetime.datetime.now() > record["expires_at"]:
                self.send_json({"detail": "Verification code has expired. Please request a new one."}, status_code=400)
                return
            record["verified"] = True
            self.send_json({"success": True, "message": "Email verified successfully!"})
            return

        # 3. Create Account (after OTP verification)
        if path in ("/api/auth/register", "/api/auth/signup"):
            email = (data.get("email") or "").strip().lower()
            name = (data.get("name") or "").strip()
            password = data.get("password") or ""
            phone = (data.get("phone") or "").strip()
            otp = (data.get("otp") or "").strip()

            if not email:
                self.send_json({"detail": "Email is required"}, status_code=400)
                return
            if len(password) < 6:
                self.send_json({"detail": "Password must be at least 6 characters"}, status_code=400)
                return

            record = SIGNUP_OTPS.get(email)
            if not record or (not record.get("verified") and record.get("otp") != otp):
                self.send_json({"detail": "Please verify your email with the OTP code first."}, status_code=400)
                return

            if not name:
                name = record.get("name") or email.split("@")[0].replace(".", " ").replace("_", " ").title()

            user = {
                "id": f"user-{len(USERS) + 1}",
                "name": name,
                "email": email,
                "phone": phone,
                "is_admin": False,
                "password": password,
            }
            USERS[email] = user
            token = f"token_{user['id']}"
            SESSIONS[token] = user
            if email in SIGNUP_OTPS:
                del SIGNUP_OTPS[email]

            safe_user = {k: v for k, v in user.items() if k != "password"}
            self.send_json({"token": token, "user": safe_user, "message": "Account created successfully!"}, status_code=201)
            return

        # 4. Forgot Password (Customer or Shop Owner)
        if path == "/api/auth/forgot-password":
            email = (data.get("email") or "").strip().lower()
            if not email:
                self.send_json({"detail": "Email is required"}, status_code=400)
                return
            otp = f"{random.randint(100000, 999999)}"
            FORGOT_OTPS[email] = {
                "otp": otp,
                "expires_at": datetime.datetime.now() + datetime.timedelta(minutes=10),
            }
            sent, info = send_otp_email(email, otp, "FreshCart — Password Reset Code")
            self.send_json({
                "success": True,
                "message": f"Password reset OTP sent to {email}" if sent else f"SendGrid quota exceeded. Your OTP code: {otp}",
                "otp": otp,
                "dev_otp": otp,
                "email_sent": sent,
                "email_error": info if not sent else None,
            })
            return

        # 5. Reset Password with OTP (Customer or Shop Owner)
        if path == "/api/auth/reset-password":
            email = (data.get("email") or "").strip().lower()
            otp = (data.get("otp") or "").strip()
            new_password = (data.get("new_password") or "").strip()

            if not email or not otp or not new_password:
                self.send_json({"detail": "Email, OTP and new password are required"}, status_code=400)
                return
            if len(new_password) < 6:
                self.send_json({"detail": "Password must be at least 6 characters"}, status_code=400)
                return

            record = FORGOT_OTPS.get(email)
            if not record or record["otp"] != otp:
                self.send_json({"detail": "Invalid OTP code. Please check your email and try again."}, status_code=400)
                return
            if datetime.datetime.now() > record["expires_at"]:
                self.send_json({"detail": "OTP has expired. Please request a new one."}, status_code=400)
                return

            if email in USERS:
                USERS[email]["password"] = new_password
            elif email == ADMIN_EMAIL:
                USERS[ADMIN_EMAIL]["password"] = new_password

            del FORGOT_OTPS[email]
            self.send_json({"success": True, "message": "Password reset successful! You can now sign in with your new password."})
            return

        # 6. Login endpoint: authenticates by email & password
        if path == "/api/auth/login":
            email = (data.get("email") or "").strip().lower()
            password = data.get("password") or ""
            role = (data.get("role") or "").strip().lower()

            if not email:
                self.send_json({"detail": "Email is required"}, status_code=400)
                return
            if not password:
                self.send_json({"detail": "Password is required"}, status_code=400)
                return

            if role in ("owner", "admin") and email != ADMIN_EMAIL:
                self.send_json({
                    "detail": "This account does not have Shop Owner privileges. Please sign in with the Customer tab or enter the Shop Owner email (sujalgupta8138@gmail.com)."
                }, status_code=403)
                return

            if email in USERS:
                user = USERS[email]
                if user.get("password") and user.get("password") != password:
                    self.send_json({"detail": "Incorrect password. If you forgot your password, please click 'Forgot password?'."}, status_code=401)
                    return
            else:
                self.send_json({"detail": "No account found with this email. Please click 'Create account' first."}, status_code=404)
                return

            token = f"token_{user['id']}"
            SESSIONS[token] = user

            safe_user = {k: v for k, v in user.items() if k != "password"}
            self.send_json({"token": token, "user": safe_user})
            return

        if path == "/api/orders":
            user = self.get_current_user()
            user_id = user["id"] if user else "guest"

            # 1. Resolve delivery address
            resolved_address = None
            if isinstance(data.get("address"), dict) and data["address"]:
                resolved_address = data["address"]
            elif data.get("address_id"):
                resolved_address = next((a for a in ADDRESSES if a.get("id") == data["address_id"]), None)

            if not resolved_address:
                resolved_address = next((a for a in ADDRESSES if a.get("user_id") == user_id), None)

            if not resolved_address and ADDRESSES:
                resolved_address = ADDRESSES[0]

            if not resolved_address:
                resolved_address = {
                    "id": f"addr-{len(ADDRESSES) + 1}",
                    "user_id": user_id,
                    "label": "Home",
                    "full_name": user["name"] if user else "Customer",
                    "phone": user.get("phone", "9027520939") if user else "9027520939",
                    "address_line": "Fatehabad Road",
                    "city": "Agra",
                    "state": "Uttar Pradesh",
                    "pincode": "283111",
                    "is_default": True,
                }

            # 2. Resolve items with product details and line totals
            raw_items = data.get("items", [])
            resolved_items = []
            for item in raw_items:
                pid = str(item.get("product_id") or item.get("id") or "")
                p_match = next((p for p in PRODUCTS if str(p.get("id")) == pid), None)

                name = item.get("name") or (p_match.get("name") if p_match else "Item")
                price = float(item.get("price") or (p_match.get("price", 0) if p_match else 0))
                qty = int(item.get("quantity", 1))
                img = item.get("image") or (p_match.get("image", "") if p_match else "")
                line_total = float(item.get("line_total") or (price * qty))

                resolved_items.append({
                    "product_id": pid,
                    "name": name,
                    "price": price,
                    "quantity": qty,
                    "image": img,
                    "line_total": line_total,
                })

            # 3. Calculate order totals
            computed_subtotal = sum(i["line_total"] for i in resolved_items)
            subtotal = float(data.get("subtotal") or computed_subtotal)
            if "delivery_fee" in data:
                delivery_fee = float(data["delivery_fee"])
            else:
                delivery_fee = 0.0 if (subtotal >= 199 or subtotal == 0) else 25.0
            total = float(data.get("total") or (subtotal + delivery_fee))

            now_str = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            payment_method = data.get("payment_method", "cod")
            payment_status = "paid" if payment_method in ("upi", "online") else ("paid" if payment_method == "razorpay" and data.get("payment_status") == "paid" else "pending")

            new_order = {
                "id": f"ord_{len(ORDERS) + 1:04d}",
                "user_id": user_id,
                "items": resolved_items,
                "address": resolved_address,
                "subtotal": subtotal,
                "delivery_fee": delivery_fee,
                "total": total,
                "payment_method": payment_method,
                "payment_status": payment_status,
                "upi_id": "9027520939@ybl" if payment_method in ("upi", "online") else None,
                "upi_ref_id": data.get("upi_ref_id", "") if payment_method in ("upi", "online") else None,
                "status": "placed",
                "created_at": now_str,
            }
            ORDERS.insert(0, new_order)
            self.send_json(new_order, status_code=201)
            return

        if path == "/api/payments/razorpay/create-order":
            amount = float(data.get("amount", 100))
            mock_id = f"order_mock_{uuid.uuid4().hex[:12]}"
            self.send_json({
                "id": mock_id,
                "amount": int(amount * 100),
                "currency": "INR",
                "key_id": "rzp_test_MOCK",
                "mock": True,
            })
            return

        if path == "/api/payments/razorpay/verify":
            order_id = data.get("order_id")
            for o in ORDERS:
                if o.get("id") == order_id:
                    o["payment_status"] = "paid"
                    o["razorpay_payment_id"] = data.get("razorpay_payment_id", f"pay_mock_{uuid.uuid4().hex[:10]}")
                    break
            self.send_json({"verified": True, "mock": True})
            return

        if path == "/api/addresses":
            user = self.get_current_user()
            user_id = user["id"] if user else "guest"
            new_addr = {
                "id": f"addr-{len(ADDRESSES) + 1}",
                "user_id": user_id,
                **data,
            }
            ADDRESSES.append(new_addr)
            self.send_json(new_addr, status_code=201)
            return

        if path == "/api/admin/products":
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            new_prod = {
                "id": f"prod_custom_{len(PRODUCTS) + 1}",
                "category_id": data.get("category_id", ""),
                "name": data.get("name", ""),
                "price": float(data.get("price", 0)),
                "quantity": data.get("quantity", "1 unit"),
                "image": data.get("image_base64") or data.get("image_url") or "/api/static/products/coca-cola.jpg",
            }
            PRODUCTS.insert(0, new_prod)
            self.send_json(new_prod, status_code=201)
            return

        self.send_json({"detail": "Not Found"}, status_code=404)

    def do_PUT(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        data = self.read_json_body()

        # Update order status: /api/admin/orders/{id}/status
        if path.startswith("/api/admin/orders/") and path.endswith("/status"):
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            parts = path.split("/")
            order_id = parts[4]
            for o in ORDERS:
                if o.get("id") == order_id:
                    o["status"] = data.get("status", o.get("status"))
                    self.send_json(o)
                    return
            self.send_json({"detail": "Order not found"}, status_code=404)
            return

        self.send_json({"detail": "Not Found"}, status_code=404)

    def do_PATCH(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        data = self.read_json_body()

        # Update order status: /api/admin/orders/{id} or /api/admin/orders/{id}/status
        if path.startswith("/api/admin/orders/"):
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            order_id = path.replace("/api/admin/orders/", "").replace("/status", "").strip("/")
            for o in ORDERS:
                if o.get("id") == order_id:
                    if "status" in data:
                        o["status"] = data["status"]
                    self.send_json(o)
                    return
            self.send_json({"detail": "Order not found"}, status_code=404)
            return

        # Update product: /api/admin/products/{id}
        if path.startswith("/api/admin/products/"):
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            prod_id = path.replace("/api/admin/products/", "")
            for p in PRODUCTS:
                if p.get("id") == prod_id:
                    if "name" in data:
                        p["name"] = data["name"]
                    if "price" in data:
                        p["price"] = float(data["price"])
                    if "quantity" in data:
                        p["quantity"] = data["quantity"]
                    if "category_id" in data:
                        p["category_id"] = data["category_id"]
                    if "image_url" in data:
                        p["image"] = data["image_url"]
                    self.send_json(p)
                    return
            self.send_json({"detail": "Product not found"}, status_code=404)
            return

        self.send_json({"detail": "Not Found"}, status_code=404)

    def do_DELETE(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        # Delete product: /api/admin/products/{id}
        if path.startswith("/api/admin/products/"):
            user = self.get_current_user()
            if not user or not user.get("is_admin"):
                self.send_json({"detail": "Admin access required"}, status_code=403)
                return
            prod_id = path.replace("/api/admin/products/", "")
            global PRODUCTS
            PRODUCTS = [p for p in PRODUCTS if p.get("id") != prod_id]
            self.send_json({"success": True})
            return

        # Delete address: /api/addresses/{id}
        if path.startswith("/api/addresses/"):
            addr_id = path.replace("/api/addresses/", "")
            global ADDRESSES
            ADDRESSES = [a for a in ADDRESSES if a.get("id") != addr_id]
            self.send_json({"success": True})
            return

        self.send_json({"detail": "Not Found"}, status_code=404)


def run_server(port=8000):
    server = HTTPServer(("0.0.0.0", port), FreshCartHandler)
    print(f"FreshCart backend running on http://localhost:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server(8000)
