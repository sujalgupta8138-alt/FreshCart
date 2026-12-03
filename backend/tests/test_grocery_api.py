"""Comprehensive grocery app backend tests - auth, catalog, addresses, orders, payments, voice-search."""
import os
import io
import time
import uuid
import wave
import struct
import subprocess
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://grocery-cart-hub-6.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

# Shared state across tests
STATE = {}


@pytest.fixture(scope="session")
def client():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth_headers(client):
    """Signup a unique user and return authorization headers."""
    email = f"TEST_user_{uuid.uuid4().hex[:8]}@test.com"
    password = "TestPass123!"
    r = client.post(f"{API}/auth/signup", json={"name": "Test User", "email": email, "password": password})
    assert r.status_code == 200, r.text
    body = r.json()
    STATE["email"] = email.lower()  # backend lowercases
    STATE["password"] = password
    STATE["user_id"] = body["user"]["id"]
    STATE["token"] = body["token"]
    return {"Authorization": f"Bearer {body['token']}", "Content-Type": "application/json"}


# =============== Categories & Products ===============
class TestCatalog:
    def test_categories_returns_5(self, client):
        r = client.get(f"{API}/categories")
        assert r.status_code == 200
        cats = r.json()
        assert len(cats) == 5
        ids = {c["id"] for c in cats}
        assert ids == {"cold-drinks", "namkeen", "hair-oils", "chocolates", "toothpastes"}

    def test_products_returns_35(self, client):
        r = client.get(f"{API}/products")
        assert r.status_code == 200
        prods = r.json()
        assert len(prods) == 35

    def test_cold_drinks_exact_prices(self, client):
        r = client.get(f"{API}/products", params={"category_id": "cold-drinks"})
        assert r.status_code == 200
        prods = r.json()
        assert len(prods) == 7
        by_name = {p["name"]: p["price"] for p in prods}
        expected = {"Thumbs Up": 85, "Sprite": 85, "Mountain Dew": 90, "Water Bottle": 30,
                    "Maaza": 100, "Coca-Cola": 85, "Frooti": 100}
        for name, price in expected.items():
            assert name in by_name, f"Missing {name}"
            assert by_name[name] == price, f"{name} expected {price} got {by_name[name]}"
        # Save one product id for later
        STATE["cold_drink_products"] = [(p["id"], p["price"], p["name"]) for p in prods]


# =============== Auth ===============
class TestAuth:
    def test_signup_and_duplicate(self, client):
        email = f"TEST_dup_{uuid.uuid4().hex[:8]}@test.com"
        r1 = client.post(f"{API}/auth/signup", json={"name": "Dup", "email": email, "password": "pass1234"})
        assert r1.status_code == 200
        assert "token" in r1.json() and "user" in r1.json()

        r2 = client.post(f"{API}/auth/signup", json={"name": "Dup", "email": email, "password": "pass1234"})
        assert r2.status_code == 400

    def test_login_success_and_wrong_password(self, client, auth_headers):
        r_ok = client.post(f"{API}/auth/login", json={"email": STATE["email"], "password": STATE["password"]})
        assert r_ok.status_code == 200
        assert "token" in r_ok.json()

        r_bad = client.post(f"{API}/auth/login", json={"email": STATE["email"], "password": "wrong-password"})
        assert r_bad.status_code == 401

    def test_me_requires_token(self, client, auth_headers):
        r_no = requests.get(f"{API}/auth/me")
        assert r_no.status_code == 401

        r = requests.get(f"{API}/auth/me", headers={"Authorization": auth_headers["Authorization"]})
        assert r.status_code == 200
        me = r.json()
        assert me["email"] == STATE["email"]
        assert me["id"] == STATE["user_id"]

    def test_forgot_and_reset_password(self, client, auth_headers):
        # Trigger forgot-password (OTP logged to backend log)
        r = client.post(f"{API}/auth/forgot-password", json={"email": STATE["email"]})
        assert r.status_code == 200
        assert "message" in r.json()

        # Read OTP from backend log
        time.sleep(1)
        otp = None
        try:
            out = subprocess.check_output(
                ["tail", "-n", "300", "/var/log/supervisor/backend.err.log"], timeout=5
            ).decode("utf-8", errors="ignore")
            # Find latest OTP for this email
            for line in reversed(out.splitlines()):
                if "[DEV OTP]" in line and STATE["email"] in line:
                    # Format: "[DEV OTP] To: <email> | OTP: 123456"
                    otp = line.strip().split("OTP:")[-1].strip()
                    break
        except Exception as e:
            pytest.skip(f"Cannot read backend log: {e}")

        if not otp or not otp.isdigit():
            # Try backend.out.log as well
            try:
                out = subprocess.check_output(
                    ["tail", "-n", "300", "/var/log/supervisor/backend.out.log"], timeout=5
                ).decode("utf-8", errors="ignore")
                for line in reversed(out.splitlines()):
                    if "[DEV OTP]" in line and STATE["email"] in line:
                        otp = line.strip().split("OTP:")[-1].strip()
                        break
            except Exception:
                pass

        assert otp and otp.isdigit(), f"OTP not found in backend logs for {STATE['email']}"

        new_password = "NewPass456!"
        r2 = client.post(f"{API}/auth/reset-password",
                         json={"email": STATE["email"], "otp": otp, "new_password": new_password})
        assert r2.status_code == 200, r2.text

        # Login with new password
        r3 = client.post(f"{API}/auth/login", json={"email": STATE["email"], "password": new_password})
        assert r3.status_code == 200
        # Update token in state
        STATE["password"] = new_password
        STATE["token"] = r3.json()["token"]


# =============== Addresses ===============
class TestAddresses:
    def test_create_list_delete(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}", "Content-Type": "application/json"}
        payload = {
            "label": "Home",
            "full_name": "TEST User",
            "phone": "9876543210",
            "address_line": "123 TEST Street",
            "city": "Bangalore",
            "state": "KA",
            "pincode": "560001",
            "latitude": 12.97,
            "longitude": 77.59,
            "is_default": True,
        }
        r = client.post(f"{API}/addresses", json=payload, headers=headers)
        assert r.status_code == 200, r.text
        addr = r.json()
        assert addr["label"] == "Home"
        assert addr["is_default"] is True
        STATE["address_id"] = addr["id"]

        r2 = client.get(f"{API}/addresses", headers=headers)
        assert r2.status_code == 200
        addrs = r2.json()
        assert any(a["id"] == STATE["address_id"] for a in addrs)

        # Create another for delete
        r3 = client.post(f"{API}/addresses", json={**payload, "label": "Work", "is_default": False}, headers=headers)
        assert r3.status_code == 200
        del_id = r3.json()["id"]

        r4 = client.delete(f"{API}/addresses/{del_id}", headers=headers)
        assert r4.status_code == 200

        r5 = client.get(f"{API}/addresses", headers=headers)
        assert not any(a["id"] == del_id for a in r5.json())


# =============== Orders ===============
class TestOrders:
    def test_order_delivery_fee_below_199(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}", "Content-Type": "application/json"}
        # Pick a cheap product (Water Bottle ₹30)
        prods = STATE.get("cold_drink_products", [])
        water = next((p for p in prods if p[2] == "Water Bottle"), None)
        assert water
        r = client.post(f"{API}/orders", json={
            "items": [{"product_id": water[0], "quantity": 1}],
            "address_id": STATE["address_id"],
            "payment_method": "cod",
        }, headers=headers)
        assert r.status_code == 200, r.text
        order = r.json()
        assert order["subtotal"] == 30
        assert order["delivery_fee"] == 25
        assert order["total"] == 55
        assert order["payment_status"] == "cod_pending"
        STATE["cod_order_id"] = order["id"]

    def test_order_free_delivery_above_199(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}", "Content-Type": "application/json"}
        prods = STATE.get("cold_drink_products", [])
        maaza = next((p for p in prods if p[2] == "Maaza"), None)
        assert maaza
        r = client.post(f"{API}/orders", json={
            "items": [{"product_id": maaza[0], "quantity": 2}],  # 200
            "address_id": STATE["address_id"],
            "payment_method": "razorpay",
        }, headers=headers)
        assert r.status_code == 200
        order = r.json()
        assert order["subtotal"] == 200
        assert order["delivery_fee"] == 0
        assert order["total"] == 200
        assert order["payment_status"] == "pending"
        STATE["rzp_order_id"] = order["id"]

    def test_list_orders(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}"}
        r = client.get(f"{API}/orders", headers=headers)
        assert r.status_code == 200
        orders = r.json()
        assert len(orders) >= 2
        ids = {o["id"] for o in orders}
        assert STATE["cod_order_id"] in ids
        assert STATE["rzp_order_id"] in ids


# =============== Razorpay Mock ===============
class TestRazorpayMock:
    def test_create_mock_order(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}", "Content-Type": "application/json"}
        r = client.post(f"{API}/payments/razorpay/create-order", json={"amount": 200}, headers=headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("mock") is True
        assert data["amount"] == 20000
        assert data["currency"] == "INR"
        assert data["id"].startswith("order_mock_")
        STATE["mock_rzp_id"] = data["id"]

    def test_verify_mock_marks_paid(self, client):
        headers = {"Authorization": f"Bearer {STATE['token']}", "Content-Type": "application/json"}
        r = client.post(f"{API}/payments/razorpay/verify", json={
            "razorpay_order_id": STATE["mock_rzp_id"],
            "razorpay_payment_id": f"pay_mock_{uuid.uuid4().hex[:8]}",
            "razorpay_signature": "mock_sig",
            "order_id": STATE["rzp_order_id"],
        }, headers=headers)
        assert r.status_code == 200
        assert r.json().get("verified") is True

        # Verify order marked paid
        r2 = client.get(f"{API}/orders", headers=headers)
        rzp = next(o for o in r2.json() if o["id"] == STATE["rzp_order_id"])
        assert rzp["payment_status"] == "paid"


# =============== Voice Search ===============
class TestVoiceSearch:
    def _generate_wav(self):
        """Generate a small WAV with a sine tone (silent enough won't be transcribed but tests endpoint)."""
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(16000)
            # 1 second of low-volume tone
            frames = b"".join(struct.pack("<h", int(3000 * ((i % 100) / 100))) for i in range(16000))
            w.writeframes(frames)
        return buf.getvalue()

    def test_voice_search_endpoint(self):
        wav_bytes = self._generate_wav()
        r = requests.post(
            f"{API}/voice-search",
            files={"audio": ("test.wav", wav_bytes, "audio/wav")},
            timeout=60,
        )
        # Whisper can either return a text (possibly empty) or 500 on very short/silent audio
        assert r.status_code in (200, 500), f"Unexpected: {r.status_code} {r.text}"
        if r.status_code == 200:
            data = r.json()
            assert "text" in data
        else:
            # 500 acceptable only when transcription fails on synthetic audio
            assert "Transcription failed" in r.text or "not configured" in r.text
