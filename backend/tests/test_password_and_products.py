"""Iteration 3 tests — change-password + admin product CRUD + non-regression."""
import os
import uuid
import base64
import pytest
import requests

BASE_URL = os.environ.get(
    "EXPO_PUBLIC_BACKEND_URL", "https://grocery-cart-hub-6.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "sujalgupta8138@gmail.com"
ADMIN_PASSWORD = "Sujal@396"

# ---- Tiny valid JPEG (>100 bytes) — Base64 of a 1x1 red JPEG, padded with EOI ----
# We use a real 1x1 JPEG (~125 bytes) so length checks pass.
JPEG_1x1_B64 = (
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a"
    "HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIy"
    "MjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIA"
    "AhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQA"
    "AAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3"
    "ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWm"
    "p6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oADAMB"
    "AAIRAxEAPwD3+iiigD//2Q=="
)
JPEG_DATA_URL = f"data:image/jpeg;base64,{JPEG_1x1_B64}"

STATE: dict = {}


# ---------------- fixtures ----------------
@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user"]["is_admin"] is True
    STATE["admin_token"] = body["token"]
    return body["token"]


@pytest.fixture(scope="module")
def customer_ctx():
    email = f"TEST_cp_{uuid.uuid4().hex[:8]}@test.com"
    password = "OldPass123"
    r = requests.post(f"{API}/auth/signup", json={"name": "TEST CP", "email": email, "password": password})
    assert r.status_code == 200, r.text
    STATE["cp_email"] = email
    STATE["cp_password"] = password
    STATE["cp_token"] = r.json()["token"]
    return STATE


@pytest.fixture(scope="module")
def category_id():
    r = requests.get(f"{API}/categories")
    assert r.status_code == 200
    cats = r.json()
    assert len(cats) >= 1
    return cats[0]["id"]


# ============ (a) change-password ============
class TestChangePassword:
    def test_change_password_no_auth_401(self):
        r = requests.post(f"{API}/auth/change-password",
                          json={"old_password": "x", "new_password": "abcdef"})
        assert r.status_code == 401, r.text

    def test_change_password_wrong_old_400(self, customer_ctx):
        h = {"Authorization": f"Bearer {STATE['cp_token']}", "Content-Type": "application/json"}
        r = requests.post(f"{API}/auth/change-password", headers=h,
                          json={"old_password": "WRONG!!!", "new_password": "newpass1"})
        assert r.status_code == 400, r.text
        assert "current password" in r.json().get("detail", "").lower()

    def test_change_password_short_new_400(self, customer_ctx):
        h = {"Authorization": f"Bearer {STATE['cp_token']}", "Content-Type": "application/json"}
        r = requests.post(f"{API}/auth/change-password", headers=h,
                          json={"old_password": STATE["cp_password"], "new_password": "abc"})
        assert r.status_code == 400, r.text

    def test_change_password_happy_path_and_revert(self, customer_ctx):
        h = {"Authorization": f"Bearer {STATE['cp_token']}", "Content-Type": "application/json"}
        new_pw = "BrandNew456"

        # 1. change
        r = requests.post(f"{API}/auth/change-password", headers=h,
                          json={"old_password": STATE["cp_password"], "new_password": new_pw})
        assert r.status_code == 200, r.text

        # 2. old password should now fail
        r2 = requests.post(f"{API}/auth/login",
                           json={"email": STATE["cp_email"], "password": STATE["cp_password"]})
        assert r2.status_code == 401

        # 3. new password logs in
        r3 = requests.post(f"{API}/auth/login",
                           json={"email": STATE["cp_email"], "password": new_pw})
        assert r3.status_code == 200
        new_token = r3.json()["token"]

        # 4. revert
        h2 = {"Authorization": f"Bearer {new_token}", "Content-Type": "application/json"}
        r4 = requests.post(f"{API}/auth/change-password", headers=h2,
                           json={"old_password": new_pw, "new_password": STATE["cp_password"]})
        assert r4.status_code == 200

        # 5. original works again
        r5 = requests.post(f"{API}/auth/login",
                           json={"email": STATE["cp_email"], "password": STATE["cp_password"]})
        assert r5.status_code == 200


# ============ (d) admin product CRUD ============
class TestAdminProductCreate:
    def test_create_product_ok(self, admin_token, category_id):
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        body = {
            "category_id": category_id,
            "name": "TEST_ProdCreate",
            "price": 42.5,
            "quantity": "250g",
            "image_base64": JPEG_DATA_URL,
        }
        r = requests.post(f"{API}/admin/products", headers=h, json=body)
        assert r.status_code == 200, r.text
        prod = r.json()
        assert prod["name"] == "TEST_ProdCreate"
        assert prod["price"] == 42.5
        assert prod["quantity"] == "250g"
        assert prod["category_id"] == category_id
        assert prod["image"].startswith("/api/static/products/")
        assert prod["image"].endswith(".jpg")
        STATE["created_product_id"] = prod["id"]
        STATE["created_product_image"] = prod["image"]

        # File on disk (via public URL)
        url = f"{BASE_URL}{prod['image']}"
        head = requests.get(url)
        assert head.status_code == 200, f"Image URL not reachable: {url} → {head.status_code}"
        assert head.headers.get("content-type", "").startswith("image/")

    def test_created_appears_in_products_list(self, admin_token):
        r = requests.get(f"{API}/products")
        assert r.status_code == 200
        assert any(p["id"] == STATE["created_product_id"] for p in r.json())

    def test_create_invalid_category_400(self, admin_token):
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        body = {"category_id": "no-such-cat", "name": "X", "price": 1, "quantity": "1", "image_base64": JPEG_DATA_URL}
        r = requests.post(f"{API}/admin/products", headers=h, json=body)
        assert r.status_code == 400, r.text

    def test_create_missing_image_400(self, admin_token, category_id):
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        body = {"category_id": category_id, "name": "NoImg", "price": 1, "quantity": "1"}
        r = requests.post(f"{API}/admin/products", headers=h, json=body)
        assert r.status_code == 400, r.text

    def test_create_forbidden_for_non_admin(self, customer_ctx, category_id):
        h = {"Authorization": f"Bearer {STATE['cp_token']}", "Content-Type": "application/json"}
        body = {"category_id": category_id, "name": "X", "price": 1, "quantity": "1", "image_base64": JPEG_DATA_URL}
        r = requests.post(f"{API}/admin/products", headers=h, json=body)
        assert r.status_code == 403, r.text


class TestAdminProductUpdate:
    def test_update_price_and_name_only(self, admin_token):
        pid = STATE["created_product_id"]
        original_image = STATE["created_product_image"]
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        r = requests.patch(f"{API}/admin/products/{pid}", headers=h,
                           json={"price": 99.9, "name": "TEST_ProdUpdated"})
        assert r.status_code == 200, r.text
        p = r.json()
        assert p["price"] == 99.9
        assert p["name"] == "TEST_ProdUpdated"
        # Untouched
        assert p["image"] == original_image
        assert p["quantity"] == "250g"

    def test_update_with_new_image(self, admin_token):
        pid = STATE["created_product_id"]
        old_image = STATE["created_product_image"]
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        r = requests.patch(f"{API}/admin/products/{pid}", headers=h,
                           json={"image_base64": JPEG_DATA_URL})
        assert r.status_code == 200, r.text
        p = r.json()
        assert p["image"] != old_image, "Image path should change"
        assert p["image"].startswith("/api/static/products/") and p["image"].endswith(".jpg")
        # new file is reachable
        head = requests.get(f"{BASE_URL}{p['image']}")
        assert head.status_code == 200
        STATE["created_product_image"] = p["image"]

    def test_update_nonexistent_404(self, admin_token):
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        r = requests.patch(f"{API}/admin/products/does-not-exist-{uuid.uuid4().hex[:6]}",
                           headers=h, json={"price": 1.0})
        assert r.status_code == 404, r.text

    def test_update_forbidden_for_non_admin(self, customer_ctx):
        pid = STATE["created_product_id"]
        h = {"Authorization": f"Bearer {STATE['cp_token']}", "Content-Type": "application/json"}
        r = requests.patch(f"{API}/admin/products/{pid}", headers=h, json={"price": 1})
        assert r.status_code == 403, r.text


class TestAdminProductDelete:
    def test_delete_forbidden_for_non_admin(self, customer_ctx):
        pid = STATE["created_product_id"]
        h = {"Authorization": f"Bearer {STATE['cp_token']}"}
        r = requests.delete(f"{API}/admin/products/{pid}", headers=h)
        assert r.status_code == 403, r.text

    def test_delete_ok(self, admin_token):
        pid = STATE["created_product_id"]
        h = {"Authorization": f"Bearer {admin_token}"}
        r = requests.delete(f"{API}/admin/products/{pid}", headers=h)
        assert r.status_code == 200, r.text
        # gone from listing
        pr = requests.get(f"{API}/products")
        assert pr.status_code == 200
        assert not any(p["id"] == pid for p in pr.json())

    def test_delete_nonexistent_404(self, admin_token):
        h = {"Authorization": f"Bearer {admin_token}"}
        r = requests.delete(f"{API}/admin/products/does-not-exist-{uuid.uuid4().hex[:6]}",
                            headers=h)
        assert r.status_code == 404, r.text


# ============ Non-regression sweep ============
class TestNonRegression:
    def test_admin_login_is_admin_true(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
        assert r.status_code == 200
        assert r.json()["user"]["is_admin"] is True

    def test_categories_5(self):
        r = requests.get(f"{API}/categories")
        assert r.status_code == 200
        assert len(r.json()) == 5

    def test_products_baseline_present(self):
        r = requests.get(f"{API}/products")
        assert r.status_code == 200
        # We may have residual TEST products from prior runs; baseline is 35 seeded.
        assert len(r.json()) >= 35

    def test_static_thumbs_up(self):
        r = requests.get(f"{API}/static/products/thumbs-up.jpg")
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("image/")

    def test_signup_and_cod_order(self, category_id):
        email = f"TEST_reg2_{uuid.uuid4().hex[:6]}@test.com"
        r = requests.post(f"{API}/auth/signup", json={"name": "R", "email": email, "password": "pass1234"})
        assert r.status_code == 200
        assert r.json()["user"]["is_admin"] is False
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
        STATE["nr_order_id"] = orr.json()["id"]
        STATE["nr_headers"] = headers

    def test_admin_patch_order_delivered_still_works(self, admin_token):
        assert "nr_order_id" in STATE
        h = {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}
        r = requests.patch(f"{API}/admin/orders/{STATE['nr_order_id']}", headers=h,
                           json={"status": "delivered"})
        assert r.status_code == 200
        # Verify from admin listing
        r2 = requests.get(f"{API}/admin/orders", headers=h)
        target = next(o for o in r2.json() if o["id"] == STATE["nr_order_id"])
        assert target["status"] == "delivered"
        assert target["payment_status"] == "paid"
