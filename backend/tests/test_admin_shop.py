"""Admin + shop-info endpoints tests (iteration 2) - non-regression + new features."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL", "https://grocery-cart-hub-6.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "sujalgupta8138@gmail.com"
ADMIN_PASSWORD = "Sujal@396"

STATE = {}


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    body = r.json()
    assert body["user"]["is_admin"] is True, f"Admin flag not set: {body['user']}"
    STATE["admin_token"] = body["token"]
    STATE["admin_user_id"] = body["user"]["id"]
    return body["token"]


@pytest.fixture(scope="module")
def customer_ctx():
    """Fresh customer -> token, address, order."""
    email = f"TEST_cust_{uuid.uuid4().hex[:8]}@test.com"
    password = "Cust1234!"
    r = requests.post(f"{API}/auth/signup", json={"name": "TEST Cust", "email": email, "password": password})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["is_admin"] is False
    token = body["token"]
    STATE["cust_token"] = token
    STATE["cust_email"] = email.lower()
    STATE["cust_name"] = "TEST Cust"
    STATE["cust_user_id"] = body["user"]["id"]

    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    # create address
    ar = requests.post(f"{API}/addresses", headers=headers, json={
        "label": "Home", "full_name": "TEST Cust", "phone": "9999999999",
        "address_line": "TEST 42", "city": "Agra", "state": "UP", "pincode": "283111",
        "is_default": True,
    })
    assert ar.status_code == 200, ar.text
    STATE["cust_address_id"] = ar.json()["id"]

    # place a COD order — pick any product
    pr = requests.get(f"{API}/products")
    assert pr.status_code == 200
    prod = pr.json()[0]
    orr = requests.post(f"{API}/orders", headers=headers, json={
        "items": [{"product_id": prod["id"], "quantity": 3}],
        "address_id": STATE["cust_address_id"],
        "payment_method": "cod",
    })
    assert orr.status_code == 200, orr.text
    STATE["cust_order_id"] = orr.json()["id"]
    return STATE


# =============== Admin login ===============
class TestAdminAuth:
    def test_admin_login_returns_is_admin_true(self, admin_token):
        assert admin_token  # already asserted in fixture

    def test_signup_user_is_not_admin(self, customer_ctx):
        # login again and check flag
        r = requests.post(f"{API}/auth/login", json={
            "email": STATE["cust_email"], "password": "Cust1234!"
        })
        assert r.status_code == 200
        assert r.json()["user"]["is_admin"] is False


# =============== Shop info (public) ===============
class TestShopInfo:
    def test_shop_info_payload(self):
        r = requests.get(f"{API}/shop-info")
        assert r.status_code == 200
        info = r.json()
        assert info["name"] == "Sujal Gupta"
        assert info["shop_name"] == "FreshCart"
        assert info["phone"] == "9027520939"
        assert info["email"] == "sujalgupta8138@gmail.com"
        assert info["pincode"] == "283111"
        assert "Village Kundol" in info["full_address"]
        assert "Agra" in info["full_address"]


# =============== Admin stats ===============
class TestAdminStats:
    def test_stats_ok_for_admin(self, admin_token):
        r = requests.get(f"{API}/admin/stats", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200, r.text
        data = r.json()
        for key in ("total_orders", "total_revenue", "paid_revenue", "users_count", "status_counts"):
            assert key in data, f"Missing key {key} in {data}"
        assert isinstance(data["status_counts"], dict)
        assert isinstance(data["total_orders"], int)
        assert data["users_count"] >= 1

    def test_stats_forbidden_for_regular_user(self, customer_ctx):
        r = requests.get(f"{API}/admin/stats", headers={"Authorization": f"Bearer {STATE['cust_token']}"})
        assert r.status_code == 403, r.text


# =============== Admin orders list ===============
class TestAdminOrders:
    def test_admin_can_see_new_customer_order(self, admin_token, customer_ctx):
        r = requests.get(f"{API}/admin/orders", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        orders = r.json()
        assert isinstance(orders, list) and len(orders) >= 1
        # find our created order
        target = next((o for o in orders if o["id"] == STATE["cust_order_id"]), None)
        assert target is not None, "Customer order not present in admin listing"
        assert target.get("customer_name") == STATE["cust_name"]
        assert target.get("customer_email") == STATE["cust_email"]

    def test_admin_orders_forbidden_for_regular_user(self, customer_ctx):
        r = requests.get(f"{API}/admin/orders", headers={"Authorization": f"Bearer {STATE['cust_token']}"})
        assert r.status_code == 403

    def test_admin_orders_no_token(self):
        r = requests.get(f"{API}/admin/orders")
        assert r.status_code in (401, 403)


# =============== Admin PATCH order ===============
class TestAdminOrderPatch:
    def test_invalid_status_returns_400(self, admin_token, customer_ctx):
        r = requests.patch(
            f"{API}/admin/orders/{STATE['cust_order_id']}",
            headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
            json={"status": "bogus_state"},
        )
        assert r.status_code == 400

    def test_nonexistent_order_returns_404(self, admin_token):
        r = requests.patch(
            f"{API}/admin/orders/does-not-exist-{uuid.uuid4().hex[:6]}",
            headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
            json={"status": "delivered"},
        )
        assert r.status_code == 404

    def test_patch_without_token(self, customer_ctx):
        r = requests.patch(
            f"{API}/admin/orders/{STATE['cust_order_id']}",
            json={"status": "delivered"},
        )
        assert r.status_code in (401, 403)

    def test_patch_by_regular_user_forbidden(self, customer_ctx):
        r = requests.patch(
            f"{API}/admin/orders/{STATE['cust_order_id']}",
            headers={"Authorization": f"Bearer {STATE['cust_token']}", "Content-Type": "application/json"},
            json={"status": "delivered"},
        )
        assert r.status_code == 403

    def test_mark_delivered_flips_payment_paid(self, admin_token, customer_ctx):
        r = requests.patch(
            f"{API}/admin/orders/{STATE['cust_order_id']}",
            headers={"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"},
            json={"status": "delivered"},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body.get("ok") is True
        assert body.get("status") == "delivered"

        # Verify via admin listing
        r2 = requests.get(f"{API}/admin/orders", headers={"Authorization": f"Bearer {admin_token}"})
        target = next(o for o in r2.json() if o["id"] == STATE["cust_order_id"])
        assert target["status"] == "delivered"
        assert target["payment_status"] == "paid"

        # Verify customer-facing GET /orders reflects the same
        r3 = requests.get(f"{API}/orders", headers={"Authorization": f"Bearer {STATE['cust_token']}"})
        assert r3.status_code == 200
        cust_order = next(o for o in r3.json() if o["id"] == STATE["cust_order_id"])
        assert cust_order["status"] == "delivered"
        assert cust_order["payment_status"] == "paid"


# =============== Non-regression ===============
class TestNonRegression:
    def test_categories_5(self):
        r = requests.get(f"{API}/categories")
        assert r.status_code == 200
        assert len(r.json()) == 5

    def test_products_35(self):
        r = requests.get(f"{API}/products")
        assert r.status_code == 200
        assert len(r.json()) == 35

    def test_signup_creates_non_admin(self):
        email = f"TEST_reg_{uuid.uuid4().hex[:6]}@test.com"
        r = requests.post(f"{API}/auth/signup", json={"name": "R", "email": email, "password": "pass1234"})
        assert r.status_code == 200
        assert r.json()["user"]["is_admin"] is False

    def test_cod_order_flow(self):
        email = f"TEST_cod_{uuid.uuid4().hex[:6]}@test.com"
        r = requests.post(f"{API}/auth/signup", json={"name": "C", "email": email, "password": "pass1234"})
        assert r.status_code == 200
        headers = {"Authorization": f"Bearer {r.json()['token']}", "Content-Type": "application/json"}
        ar = requests.post(f"{API}/addresses", headers=headers, json={
            "label": "H", "full_name": "C", "phone": "9000000000",
            "address_line": "1", "city": "X", "state": "Y", "pincode": "111111", "is_default": True,
        })
        assert ar.status_code == 200
        prod = requests.get(f"{API}/products").json()[0]
        orr = requests.post(f"{API}/orders", headers=headers, json={
            "items": [{"product_id": prod["id"], "quantity": 1}],
            "address_id": ar.json()["id"],
            "payment_method": "cod",
        })
        assert orr.status_code == 200
        assert orr.json()["payment_status"] == "cod_pending"

    def test_static_image_serves(self):
        r = requests.get(f"{API}/static/products/thumbs-up.jpg")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/")
