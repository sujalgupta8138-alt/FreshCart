"""Grocery App Backend — FastAPI + MongoDB + JWT auth + Whisper voice + Razorpay."""
import os
import uuid
import random
import logging
import tempfile
from pathlib import Path
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr
from passlib.context import CryptContext
from jose import jwt, JWTError

from seed_data import CATEGORIES, PRODUCTS

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

# --- Config ---
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGO = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_DAYS = int(os.environ.get("JWT_EXPIRE_DAYS", "30"))
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")
SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "").strip()
SENDGRID_FROM_EMAIL = os.environ.get("SENDGRID_FROM_EMAIL", "noreply@freshcart.app")
RAZORPAY_KEY_ID = os.environ.get("RAZORPAY_KEY_ID", "").strip()
RAZORPAY_KEY_SECRET = os.environ.get("RAZORPAY_KEY_SECRET", "").strip()

# --- Logging ---
logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("grocery")

# --- DB ---
mongo_client = AsyncIOMotorClient(MONGO_URL)
db = mongo_client[DB_NAME]

# --- Security ---
pwd_ctx = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)

# --- Shop / owner details (single-shop app) ---
SHOP_INFO = {
    "name": "Sujal Gupta",
    "shop_name": "FreshCart",
    "phone": "9027520939",
    "email": "sujalgupta8138@gmail.com",
    "address_line": "House no. 396, Fatehabad Road, Village Kundol",
    "city": "Agra",
    "state": "Uttar Pradesh",
    "pincode": "283111",
    "full_address": "House no. 396, Fatehabad Road, Village Kundol, Agra, Uttar Pradesh - 283111",
    "upi_id": "9027520939@ybl",
    "upi_qr_image": "/api/static/products/upi-qr.png",
}

ADMIN_EMAIL = SHOP_INFO["email"]
ADMIN_DEFAULT_PASSWORD = "Sujal@396"

# --- App ---
app = FastAPI(title="FreshCart Grocery API")
api = APIRouter(prefix="/api")


# ============ Models ============
class UserSignup(BaseModel):
    name: str
    email: EmailStr
    password: str


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp: str
    new_password: str


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class ProductCreate(BaseModel):
    category_id: str
    name: str
    price: float
    quantity: str
    image_base64: Optional[str] = None  # data URL or raw base64
    image_url: Optional[str] = None     # existing URL/path (overrides base64 if given)


class ProductUpdate(BaseModel):
    category_id: Optional[str] = None
    name: Optional[str] = None
    price: Optional[float] = None
    quantity: Optional[str] = None
    image_base64: Optional[str] = None
    image_url: Optional[str] = None


class UserResponse(BaseModel):
    id: str
    name: str
    email: str
    is_admin: bool = False


class AuthResponse(BaseModel):
    token: str
    user: UserResponse


class Category(BaseModel):
    id: str
    name: str
    icon: str
    color: str
    image: str
    sort_order: int


class Product(BaseModel):
    id: str
    category_id: str
    name: str
    price: float
    quantity: str
    image: str


class AddressCreate(BaseModel):
    label: str  # "Home", "Work", etc.
    full_name: str
    phone: str
    address_line: str
    city: str
    state: str
    pincode: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_default: bool = False


class Address(AddressCreate):
    id: str
    user_id: str
    created_at: str


class CartItemIn(BaseModel):
    product_id: str
    quantity: int


class OrderCreate(BaseModel):
    items: List[CartItemIn]
    address_id: str
    payment_method: str  # "cod", "upi", or "razorpay"
    upi_ref_id: Optional[str] = None


class RazorpayOrderRequest(BaseModel):
    amount: int  # in INR (rupees, whole)


class RazorpayVerify(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str
    order_id: str


# ============ Helpers ============
def create_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXPIRE_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
) -> dict:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload.get("sub")
        if not user_id:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0, "otp": 0, "otp_expires_at": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


def send_otp_email(to_email: str, otp: str) -> bool:
    """Send OTP via SendGrid. If no key configured, log to console (dev mode)."""
    if not SENDGRID_API_KEY:
        logger.info(f"[DEV OTP] To: {to_email} | OTP: {otp}")
        return True
    try:
        from sendgrid import SendGridAPIClient
        from sendgrid.helpers.mail import Mail

        html = f"""
        <div style="font-family: Arial, sans-serif; padding: 20px; background: #f8fafc;">
          <h2 style="color: #16A34A;">FreshCart Password Reset</h2>
          <p>Your OTP is:</p>
          <div style="font-size: 32px; font-weight: bold; letter-spacing: 4px;
                      background: white; padding: 16px; border-radius: 12px; display: inline-block;">
            {otp}
          </div>
          <p style="margin-top: 16px; color: #64748b;">This OTP is valid for 10 minutes.</p>
        </div>
        """
        message = Mail(
            from_email=SENDGRID_FROM_EMAIL,
            to_emails=to_email,
            subject="FreshCart — Password Reset OTP",
            html_content=html,
        )
        SendGridAPIClient(SENDGRID_API_KEY).send(message)
        logger.info(f"OTP email sent to {to_email}")
        return True
    except Exception as e:
        logger.error(f"SendGrid failure: {e}")
        logger.info(f"[FALLBACK OTP] To: {to_email} | OTP: {otp}")
        return True


# ============ Auth Endpoints ============
@api.post("/auth/signup", response_model=AuthResponse)
async def signup(body: UserSignup):
    email = body.email.lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")

    user_id = str(uuid.uuid4())
    user_doc = {
        "id": user_id,
        "name": body.name.strip(),
        "email": email,
        "password_hash": pwd_ctx.hash(body.password),
        "is_admin": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.users.insert_one(user_doc)

    token = create_token(user_id)
    return AuthResponse(
        token=token,
        user=UserResponse(id=user_id, name=body.name.strip(), email=email, is_admin=False),
    )


@api.post("/auth/login", response_model=AuthResponse)
async def login(body: UserLogin):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not pwd_ctx.verify(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_token(user["id"])
    return AuthResponse(
        token=token,
        user=UserResponse(
            id=user["id"], name=user["name"], email=user["email"],
            is_admin=bool(user.get("is_admin", False)),
        ),
    )


@api.post("/auth/forgot-password")
async def forgot_password(body: ForgotPasswordRequest):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user:
        # Don't leak whether an email exists
        return {"message": "If the email exists, an OTP has been sent."}

    otp = f"{random.randint(100000, 999999)}"
    expires = datetime.now(timezone.utc) + timedelta(minutes=10)
    await db.users.update_one(
        {"email": email},
        {"$set": {"otp": otp, "otp_expires_at": expires.isoformat()}},
    )
    send_otp_email(email, otp)
    return {"message": "If the email exists, an OTP has been sent."}


@api.post("/auth/reset-password")
async def reset_password(body: ResetPasswordRequest):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("otp"):
        raise HTTPException(status_code=400, detail="Invalid OTP")

    if user["otp"] != body.otp:
        raise HTTPException(status_code=400, detail="Invalid OTP")

    expires_at = datetime.fromisoformat(user["otp_expires_at"])
    if datetime.now(timezone.utc) > expires_at:
        raise HTTPException(status_code=400, detail="OTP expired")

    await db.users.update_one(
        {"email": email},
        {
            "$set": {"password_hash": pwd_ctx.hash(body.new_password)},
            "$unset": {"otp": "", "otp_expires_at": ""},
        },
    )
    return {"message": "Password reset successful"}


@api.post("/auth/change-password")
async def change_password(body: ChangePasswordRequest, user=Depends(get_current_user)):
    if len(body.new_password) < 6:
        raise HTTPException(status_code=400, detail="New password must be at least 6 characters")

    db_user = await db.users.find_one({"id": user["id"]})
    if not db_user or not pwd_ctx.verify(body.old_password, db_user["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"password_hash": pwd_ctx.hash(body.new_password)}},
    )
    return {"message": "Password updated successfully"}


@api.get("/auth/me", response_model=UserResponse)
async def get_me(user=Depends(get_current_user)):
    return UserResponse(
        id=user["id"], name=user["name"], email=user["email"],
        is_admin=bool(user.get("is_admin", False)),
    )


# ============ Shop Info & Admin ============
async def get_current_admin(user=Depends(get_current_user)) -> dict:
    if not user.get("is_admin"):
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


@api.get("/shop-info")
async def get_shop_info():
    """Public endpoint — shop / owner contact details shown on Profile & Order Success."""
    return SHOP_INFO


@api.get("/admin/stats")
async def admin_stats(admin=Depends(get_current_admin)):
    orders = await db.orders.find({}, {"_id": 0}).to_list(10000)
    total_revenue = sum(float(o.get("total", 0)) for o in orders)
    paid_revenue = sum(
        float(o.get("total", 0)) for o in orders
        if o.get("payment_status") == "paid" or o.get("status") == "delivered"
    )
    status_counts: dict = {}
    for o in orders:
        st = o.get("status", "placed")
        status_counts[st] = status_counts.get(st, 0) + 1

    users_count = await db.users.count_documents({})
    return {
        "total_orders": len(orders),
        "total_revenue": total_revenue,
        "paid_revenue": paid_revenue,
        "users_count": users_count,
        "status_counts": status_counts,
    }


@api.get("/admin/orders")
async def admin_list_orders(admin=Depends(get_current_admin)):
    orders = await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
    # Enrich each with customer name/email
    user_ids = list({o["user_id"] for o in orders})
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "id": 1, "name": 1, "email": 1}
    ).to_list(2000)
    user_map = {u["id"]: u for u in users}
    for o in orders:
        u = user_map.get(o["user_id"], {})
        o["customer_name"] = u.get("name", "Unknown")
        o["customer_email"] = u.get("email", "")
    return orders


class OrderStatusUpdate(BaseModel):
    status: str  # placed | preparing | out_for_delivery | delivered | cancelled


def _save_product_image(image_base64: str) -> str:
    """Decode a base64 (or data URL) image and save to static/products/. Returns relative path."""
    import base64
    payload = image_base64
    ext = "jpg"
    if payload.startswith("data:"):
        # e.g. data:image/png;base64,....
        header, _, payload = payload.partition(",")
        if "png" in header:
            ext = "png"
        elif "webp" in header:
            ext = "webp"
        elif "jpeg" in header or "jpg" in header:
            ext = "jpg"
    try:
        raw = base64.b64decode(payload, validate=False)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid image data")
    if not raw or len(raw) < 100:
        raise HTTPException(status_code=400, detail="Image too small or empty")
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image too large (max 5MB)")

    fn = f"{uuid.uuid4().hex}.{ext}"
    dst_dir = ROOT_DIR / "static" / "products"
    dst_dir.mkdir(parents=True, exist_ok=True)
    (dst_dir / fn).write_bytes(raw)
    return f"/api/static/products/{fn}"


@api.post("/admin/products", response_model=Product)
async def admin_create_product(body: ProductCreate, admin=Depends(get_current_admin)):
    cat = await db.categories.find_one({"id": body.category_id}, {"_id": 0})
    if not cat:
        raise HTTPException(status_code=400, detail="Invalid category_id")

    image_path = body.image_url
    if body.image_base64:
        image_path = _save_product_image(body.image_base64)
    if not image_path:
        raise HTTPException(status_code=400, detail="Provide image_base64 or image_url")

    doc = {
        "id": str(uuid.uuid4()),
        "category_id": body.category_id,
        "name": body.name.strip(),
        "price": float(body.price),
        "quantity": body.quantity.strip(),
        "image": image_path,
    }
    await db.products.insert_one(doc)
    doc.pop("_id", None)
    return Product(**doc)


@api.patch("/admin/products/{product_id}", response_model=Product)
async def admin_update_product(product_id: str, body: ProductUpdate, admin=Depends(get_current_admin)):
    existing = await db.products.find_one({"id": product_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Product not found")

    update: dict = {}
    if body.category_id is not None:
        cat = await db.categories.find_one({"id": body.category_id}, {"_id": 0})
        if not cat:
            raise HTTPException(status_code=400, detail="Invalid category_id")
        update["category_id"] = body.category_id
    if body.name is not None:
        update["name"] = body.name.strip()
    if body.price is not None:
        update["price"] = float(body.price)
    if body.quantity is not None:
        update["quantity"] = body.quantity.strip()
    if body.image_base64:
        update["image"] = _save_product_image(body.image_base64)
    elif body.image_url:
        update["image"] = body.image_url

    if update:
        await db.products.update_one({"id": product_id}, {"$set": update})

    merged = {**existing, **update}
    merged.pop("_id", None)
    return Product(**merged)


@api.delete("/admin/products/{product_id}")
async def admin_delete_product(product_id: str, admin=Depends(get_current_admin)):
    result = await db.products.delete_one({"id": product_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Product not found")
    return {"ok": True}


@api.patch("/admin/orders/{order_id}")
async def admin_update_order(order_id: str, body: OrderStatusUpdate, admin=Depends(get_current_admin)):
    valid = {"placed", "preparing", "out_for_delivery", "delivered", "cancelled"}
    if body.status not in valid:
        raise HTTPException(status_code=400, detail=f"Invalid status. Allowed: {sorted(valid)}")

    update: dict = {"status": body.status}
    # When marked delivered, treat COD as paid
    if body.status == "delivered":
        update["payment_status"] = "paid"

    result = await db.orders.update_one({"id": order_id}, {"$set": update})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Order not found")
    return {"ok": True, "status": body.status}


# ============ Catalog Endpoints ============
@api.get("/categories", response_model=List[Category])
async def list_categories():
    cats = await db.categories.find({}, {"_id": 0}).sort("sort_order", 1).to_list(100)
    return [Category(**c) for c in cats]


@api.get("/products", response_model=List[Product])
async def list_products(category_id: Optional[str] = None, q: Optional[str] = None):
    query: dict = {}
    if category_id:
        query["category_id"] = category_id
    if q:
        query["name"] = {"$regex": q, "$options": "i"}
    prods = await db.products.find(query, {"_id": 0}).to_list(1000)
    return [Product(**p) for p in prods]


# ============ Voice Search ============
@api.post("/voice-search")
async def voice_search(audio: UploadFile = File(...)):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="Voice search not configured")

    ext = (Path(audio.filename or "audio.m4a").suffix or ".m4a").lstrip(".").lower()
    if ext not in {"mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm"}:
        ext = "m4a"

    suffix = f".{ext}"
    contents = await audio.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Empty audio file")

    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(contents)
            tmp_path = tmp.name

        from emergentintegrations.llm.openai.speech_to_text import OpenAISpeechToText
        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        with open(tmp_path, "rb") as f:
            result = await stt.transcribe(file=f, model="whisper-1", response_format="json")
        # litellm returns a TranscriptionResponse with .text
        text = getattr(result, "text", None) or (result.get("text") if isinstance(result, dict) else str(result))
        return {"text": text.strip() if text else ""}
    except Exception as e:
        logger.error(f"Voice search failure: {e}")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {str(e)}")
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


# ============ Address Endpoints ============
@api.get("/addresses", response_model=List[Address])
async def list_addresses(user=Depends(get_current_user)):
    addrs = await db.addresses.find({"user_id": user["id"]}, {"_id": 0}).to_list(100)
    return [Address(**a) for a in addrs]


@api.post("/addresses", response_model=Address)
async def create_address(body: AddressCreate, user=Depends(get_current_user)):
    addr_id = str(uuid.uuid4())
    doc = {
        "id": addr_id,
        "user_id": user["id"],
        "created_at": datetime.now(timezone.utc).isoformat(),
        **body.dict(),
    }
    if body.is_default:
        await db.addresses.update_many(
            {"user_id": user["id"]}, {"$set": {"is_default": False}}
        )
    await db.addresses.insert_one(doc)
    doc.pop("_id", None)
    return Address(**doc)


@api.delete("/addresses/{address_id}")
async def delete_address(address_id: str, user=Depends(get_current_user)):
    res = await db.addresses.delete_one({"id": address_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Address not found")
    return {"message": "Address deleted"}


# ============ Orders ============
@api.post("/orders")
async def create_order(body: OrderCreate, user=Depends(get_current_user)):
    if not body.items:
        raise HTTPException(status_code=400, detail="Cart is empty")

    address = await db.addresses.find_one({"id": body.address_id, "user_id": user["id"]}, {"_id": 0})
    if not address:
        raise HTTPException(status_code=400, detail="Invalid delivery address")

    # Resolve items server-side (trust prices from DB)
    product_ids = [i.product_id for i in body.items]
    products = await db.products.find({"id": {"$in": product_ids}}, {"_id": 0}).to_list(1000)
    prod_map = {p["id"]: p for p in products}

    order_items = []
    subtotal = 0.0
    for it in body.items:
        p = prod_map.get(it.product_id)
        if not p:
            raise HTTPException(status_code=400, detail=f"Product {it.product_id} not found")
        if it.quantity <= 0:
            continue
        line_total = float(p["price"]) * it.quantity
        subtotal += line_total
        order_items.append({
            "product_id": p["id"],
            "name": p["name"],
            "price": float(p["price"]),
            "quantity": it.quantity,
            "image": p["image"],
            "line_total": line_total,
        })

    if not order_items:
        raise HTTPException(status_code=400, detail="No valid items")

    delivery_fee = 0 if subtotal >= 199 else 25
    total = subtotal + delivery_fee

    order_id = str(uuid.uuid4())
    order_doc = {
        "id": order_id,
        "user_id": user["id"],
        "items": order_items,
        "address": address,
        "subtotal": subtotal,
        "delivery_fee": delivery_fee,
        "total": total,
        "payment_method": body.payment_method,
        "payment_status": "paid" if body.payment_method in ("upi", "online") else ("pending" if body.payment_method == "razorpay" else "cod_pending"),
        "upi_id": "9027520939@ybl" if body.payment_method in ("upi", "online") else None,
        "upi_ref_id": body.upi_ref_id if body.payment_method in ("upi", "online") else None,
        "status": "placed",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.orders.insert_one(order_doc)
    order_doc.pop("_id", None)
    return order_doc


@api.get("/orders")
async def list_orders(user=Depends(get_current_user)):
    orders = await db.orders.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return orders


@api.post("/payments/razorpay/create-order")
async def razorpay_create_order(body: RazorpayOrderRequest, user=Depends(get_current_user)):
    if not RAZORPAY_KEY_ID or not RAZORPAY_KEY_SECRET:
        # Return a mock order so mobile UI still works in demo mode
        mock_id = f"order_mock_{uuid.uuid4().hex[:12]}"
        logger.info(f"[MOCK RAZORPAY] Order {mock_id} for ₹{body.amount}")
        return {
            "id": mock_id,
            "amount": body.amount * 100,
            "currency": "INR",
            "key_id": "",
            "mock": True,
        }

    try:
        import razorpay
        client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))
        rzp_order = client.order.create({
            "amount": body.amount * 100,
            "currency": "INR",
            "payment_capture": 1,
        })
        return {**rzp_order, "key_id": RAZORPAY_KEY_ID, "mock": False}
    except Exception as e:
        logger.error(f"Razorpay create failed: {e}")
        raise HTTPException(status_code=500, detail="Payment gateway error")


@api.post("/payments/razorpay/verify")
async def razorpay_verify(body: RazorpayVerify, user=Depends(get_current_user)):
    # In mock mode we simply mark as paid
    if not RAZORPAY_KEY_ID or not RAZORPAY_KEY_SECRET:
        await db.orders.update_one(
            {"id": body.order_id, "user_id": user["id"]},
            {"$set": {"payment_status": "paid", "razorpay_payment_id": body.razorpay_payment_id}},
        )
        return {"verified": True, "mock": True}

    try:
        import razorpay
        client = razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET))
        client.utility.verify_payment_signature({
            "razorpay_order_id": body.razorpay_order_id,
            "razorpay_payment_id": body.razorpay_payment_id,
            "razorpay_signature": body.razorpay_signature,
        })
        await db.orders.update_one(
            {"id": body.order_id, "user_id": user["id"]},
            {"$set": {"payment_status": "paid", "razorpay_payment_id": body.razorpay_payment_id}},
        )
        return {"verified": True}
    except Exception as e:
        logger.error(f"Verify failed: {e}")
        raise HTTPException(status_code=400, detail="Signature verification failed")


# ============ Root ============
@api.get("/")
async def root():
    return {"app": "FreshCart Grocery API", "status": "ok"}


# ============ Seeding ============
async def seed_db():
    """Seed categories and products (idempotent).

    Also re-seed when image URLs change (detected via a version tag on the first product).
    """
    SEED_VERSION = "v40-masale-munshi-panna"

    cat_count = await db.categories.count_documents({})
    if cat_count == 0:
        await db.categories.insert_many([{**c} for c in CATEGORIES])
        logger.info(f"Seeded {len(CATEGORIES)} categories")

    meta = await db.meta.find_one({"key": "seed"}, {"_id": 0})
    if not meta or meta.get("version") != SEED_VERSION:
        await db.categories.delete_many({})
        await db.categories.insert_many([{**c} for c in CATEGORIES])
        logger.info(f"Re-seeded {len(CATEGORIES)} categories (version {SEED_VERSION})")

        await db.products.delete_many({})
        products_with_ids = [
            {"id": str(uuid.uuid4()), **p} for p in PRODUCTS
        ]
        await db.products.insert_many(products_with_ids)
        await db.meta.update_one(
            {"key": "seed"}, {"$set": {"version": SEED_VERSION}}, upsert=True
        )
        logger.info(f"Seeded {len(products_with_ids)} products (version {SEED_VERSION})")


async def seed_admin():
    """Ensure the shop-owner admin account exists and has is_admin=True."""
    existing = await db.users.find_one({"email": ADMIN_EMAIL})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "name": SHOP_INFO["name"],
            "email": ADMIN_EMAIL,
            "password_hash": pwd_ctx.hash(ADMIN_DEFAULT_PASSWORD),
            "is_admin": True,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info(f"Seeded admin account: {ADMIN_EMAIL}")
    elif not existing.get("is_admin"):
        await db.users.update_one({"email": ADMIN_EMAIL}, {"$set": {"is_admin": True}})
        logger.info(f"Promoted existing user to admin: {ADMIN_EMAIL}")


@app.on_event("startup")
async def on_startup():
    await seed_db()
    await seed_admin()


@app.on_event("shutdown")
async def on_shutdown():
    mongo_client.close()


app.include_router(api)
app.mount("/api/static", StaticFiles(directory=str(ROOT_DIR / "static")), name="static")
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
