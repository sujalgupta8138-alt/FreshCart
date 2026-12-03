"""Seed orders and customer accounts matching the FreshCart business dashboard data:
- Total revenue: ₹5173
- Collected revenue: ₹2470 (Delivered orders)
- Total orders: 22
- Customers: 26
- Status breakdown:
  - Placed: 13
  - Delivered: 4
  - Out For Delivery: 1
  - Cancelled: 2
  - Packed: 1
  - Confirmed: 1
"""

ADMIN_EMAIL = "sujalgupta8138@gmail.com"

# 26 Customer Accounts
CUSTOMER_PROFILES = [
    ("Rahul Sharma", "rahul.sharma@gmail.com", "9876543210"),
    ("Priya Verma", "priya.verma@gmail.com", "9823456781"),
    ("Amit Kumar", "amit.kumar@gmail.com", "9812345672"),
    ("Neha Singh", "neha.singh@gmail.com", "9898765433"),
    ("Vikas Patel", "vikas.patel@gmail.com", "9871234564"),
    ("Anjali Gupta", "anjali.gupta@gmail.com", "9865432105"),
    ("Rohit Yadav", "rohit.yadav@gmail.com", "9854321096"),
    ("Meera Joshi", "meera.joshi@gmail.com", "9843210987"),
    ("Deepak Mishra", "deepak.mishra@gmail.com", "9832109878"),
    ("Ritu Agarwal", "ritu.agarwal@gmail.com", "9821098769"),
    ("Suresh Choudhary", "suresh.choudhary@gmail.com", "9810987650"),
    ("Kavita Rawat", "kavita.rawat@gmail.com", "9809876541"),
    ("Manoj Tiwari", "manoj.tiwari@gmail.com", "9798765432"),
    ("Sneha Dubey", "sneha.dubey@gmail.com", "9787654323"),
    ("Rajesh Meena", "rajesh.meena@gmail.com", "9776543214"),
    ("Shilpa Soni", "shilpa.soni@gmail.com", "9765432105"),
    ("Mohit Bansal", "mohit.bansal@gmail.com", "9754321096"),
    ("Divya Pandey", "divya.pandey@gmail.com", "9743210987"),
    ("Ajay Saxena", "ajay.saxena@gmail.com", "9732109878"),
    ("Swati Bhatnagar", "swati.bhatnagar@gmail.com", "9721098769"),
    ("Gaurav Dixit", "gaurav.dixit@gmail.com", "9710987650"),
    ("Aarti Goyal", "aarti.goyal@gmail.com", "9709876541"),
    ("Pankaj Jain", "pankaj.jain@gmail.com", "9698765432"),
    ("Sunita Chauhan", "sunita.chauhan@gmail.com", "9687654323"),
    ("Naveen Shukla", "naveen.shukla@gmail.com", "9676543214"),
    ("Jyoti Tripathi", "jyoti.tripathi@gmail.com", "9665432105"),
]

SEED_USERS = {
    ADMIN_EMAIL: {
        "id": "user-admin-1",
        "name": "Sujal Gupta",
        "email": ADMIN_EMAIL,
        "phone": "9027520939",
        "is_admin": True,
        "password": "admin",
    }
}

SEED_ADDRESSES = [
    {
        "id": "addr-1",
        "user_id": "user-admin-1",
        "label": "Home",
        "full_name": "Sujal Gupta",
        "phone": "9027520939",
        "address_line": "House no. 396, Fatehabad Road, Village Kundol",
        "city": "Agra",
        "state": "Uttar Pradesh",
        "pincode": "283111",
        "is_default": True,
        "created_at": "2026-01-01T00:00:00Z",
    }
]

for idx, (name, email, phone) in enumerate(CUSTOMER_PROFILES, start=1):
    uid = f"user-customer-{idx}"
    SEED_USERS[email] = {
        "id": uid,
        "name": name,
        "email": email,
        "phone": phone,
        "is_admin": False,
        "password": f"pass{idx}123",
    }
    SEED_ADDRESSES.append({
        "id": f"addr-c{idx}",
        "user_id": uid,
        "label": "Home",
        "full_name": name,
        "phone": phone,
        "address_line": f"Flat {100 + idx}, Fatehabad Road, Kundol",
        "city": "Agra",
        "state": "Uttar Pradesh",
        "pincode": "283111",
        "is_default": True,
        "created_at": "2026-01-01T00:00:00Z",
    })

# Define the 22 orders with exact revenue sum: ₹5173, collected: ₹2470
ORDER_DEFINITIONS = [
    # 13 Placed orders (sum: 1708)
    {"id": "ord_p01", "user_idx": 1, "subtotal": 135, "delivery_fee": 0, "total": 135, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Kedar Tooth Powder + Snacks", "qty": 2, "price": 67.5, "date": "2026-10-25T19:30:00Z"},
    {"id": "ord_p02", "user_idx": 2, "subtotal": 115, "delivery_fee": 25, "total": 140, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "Dabur Amla Hair Oil 275ml", "qty": 1, "price": 115, "date": "2026-10-25T18:45:00Z"},
    {"id": "ord_p03", "user_idx": 3, "subtotal": 85, "delivery_fee": 25, "total": 110, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Beel Chap Tooth Powder", "qty": 2, "price": 42.5, "date": "2026-10-25T18:15:00Z"},
    {"id": "ord_p04", "user_idx": 4, "subtotal": 165, "delivery_fee": 0, "total": 165, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "5 photo Tooth Powder Pack", "qty": 3, "price": 55, "date": "2026-10-25T17:50:00Z"},
    {"id": "ord_p05", "user_idx": 5, "subtotal": 120, "delivery_fee": 0, "total": 120, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Stainless Steel Dishes (5 pcs)", "qty": 1, "price": 120, "date": "2026-10-25T17:20:00Z"},
    {"id": "ord_p06", "user_idx": 6, "subtotal": 125, "delivery_fee": 25, "total": 150, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "Steel Glass + Steel Lota Combo", "qty": 2, "price": 62.5, "date": "2026-10-25T16:40:00Z"},
    {"id": "ord_p07", "user_idx": 7, "subtotal": 70, "delivery_fee": 25, "total": 95, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Sabut Mirchi 200g Pack", "qty": 1, "price": 70, "date": "2026-10-25T15:30:00Z"},
    {"id": "ord_p08", "user_idx": 8, "subtotal": 180, "delivery_fee": 0, "total": 180, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "Sabut Haldi + Sabut Dhaniya Set", "qty": 1, "price": 180, "date": "2026-10-25T14:15:00Z"},
    {"id": "ord_p09", "user_idx": 9, "subtotal": 105, "delivery_fee": 25, "total": 130, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Sounf 100g (3 packs)", "qty": 3, "price": 35, "date": "2026-10-25T13:00:00Z"},
    {"id": "ord_p10", "user_idx": 10, "subtotal": 120, "delivery_fee": 25, "total": 145, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "Mata ka 16 shringar Puja Pack", "qty": 2, "price": 60, "date": "2026-10-25T11:45:00Z"},
    {"id": "ord_p11", "user_idx": 11, "subtotal": 100, "delivery_fee": 25, "total": 125, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Gulab Jal 30ML (5 bottles)", "qty": 5, "price": 20, "date": "2026-10-25T10:15:00Z"},
    {"id": "ord_p12", "user_idx": 12, "subtotal": 80, "delivery_fee": 25, "total": 105, "status": "placed", "payment_method": "cod", "payment_status": "pending", "name": "Gandhak 10g + Kawela 10g", "qty": 2, "price": 40, "date": "2026-10-25T09:30:00Z"},
    {"id": "ord_p13", "user_idx": 13, "subtotal": 83, "delivery_fee": 25, "total": 108, "status": "placed", "payment_method": "upi", "payment_status": "pending", "name": "Blue Vitrol (Neela Tota) 10g", "qty": 4, "price": 20.75, "date": "2026-10-25T08:50:00Z"},

    # 4 Delivered orders (collected revenue: ₹2470, paid)
    {"id": "ord_d01", "user_idx": 14, "subtotal": 650, "delivery_fee": 0, "total": 650, "status": "delivered", "payment_method": "upi", "payment_status": "paid", "name": "Monthly Grocery Hamper", "qty": 1, "price": 650, "date": "2026-10-24T18:20:00Z"},
    {"id": "ord_d02", "user_idx": 15, "subtotal": 580, "delivery_fee": 0, "total": 580, "status": "delivered", "payment_method": "upi", "payment_status": "paid", "name": "Hawan Samagri & Puja Thali Set", "qty": 1, "price": 580, "date": "2026-10-24T14:10:00Z"},
    {"id": "ord_d03", "user_idx": 16, "subtotal": 740, "delivery_fee": 0, "total": 740, "status": "delivered", "payment_method": "cod", "payment_status": "paid", "name": "Ayurvedic Personal Care Mega Pack", "qty": 1, "price": 740, "date": "2026-10-23T16:45:00Z"},
    {"id": "ord_d04", "user_idx": 17, "subtotal": 500, "delivery_fee": 0, "total": 500, "status": "delivered", "payment_method": "upi", "payment_status": "paid", "name": "Spices, Tea & Dry Fruits Collection", "qty": 1, "price": 500, "date": "2026-10-23T11:30:00Z"},

    # 1 Out For Delivery (total: 280)
    {"id": "ord_o01", "user_idx": 18, "subtotal": 280, "delivery_fee": 0, "total": 280, "status": "out_for_delivery", "payment_method": "cod", "payment_status": "pending", "name": "Household Essentials Pack", "qty": 1, "price": 280, "date": "2026-10-25T11:15:00Z"},

    # 1 Packed (total: 195)
    {"id": "ord_pk01", "user_idx": 19, "subtotal": 170, "delivery_fee": 25, "total": 195, "status": "packed", "payment_method": "upi", "payment_status": "pending", "name": "Daily Grocery Essentials", "qty": 1, "price": 170, "date": "2026-10-25T12:00:00Z"},

    # 1 Confirmed (total: 240)
    {"id": "ord_cf01", "user_idx": 20, "subtotal": 215, "delivery_fee": 25, "total": 240, "status": "confirmed", "payment_method": "cod", "payment_status": "pending", "name": "Herbal Tooth Powder + Hawan Set", "qty": 1, "price": 215, "date": "2026-10-25T12:30:00Z"},

    # 2 Cancelled orders (sum: 280)
    {"id": "ord_c01", "user_idx": 21, "subtotal": 135, "delivery_fee": 25, "total": 160, "status": "cancelled", "payment_method": "cod", "payment_status": "cancelled", "name": "Snacks & Cold Drinks Combo", "qty": 1, "price": 135, "date": "2026-10-24T10:00:00Z"},
    {"id": "ord_c02", "user_idx": 22, "subtotal": 120, "delivery_fee": 0, "total": 120, "status": "cancelled", "payment_method": "upi", "payment_status": "refunded", "name": "Ayurvedic Herb Samples", "qty": 1, "price": 120, "date": "2026-10-24T09:15:00Z"},
]

SEED_ORDERS = []
for item in ORDER_DEFINITIONS:
    cust_idx = item["user_idx"]
    cust_profile = CUSTOMER_PROFILES[cust_idx - 1]
    user_id = f"user-customer-{cust_idx}"
    addr = SEED_ADDRESSES[cust_idx]

    SEED_ORDERS.append({
        "id": item["id"],
        "user_id": user_id,
        "customer_name": cust_profile[0],
        "customer_email": cust_profile[1],
        "items": [
            {
                "product_id": f"p_{item['id']}",
                "name": item["name"],
                "price": item["price"],
                "quantity": item["qty"],
                "image": "/api/static/products/coca-cola.jpg",
                "line_total": item["subtotal"],
            }
        ],
        "address": addr,
        "subtotal": item["subtotal"],
        "delivery_fee": item["delivery_fee"],
        "total": item["total"],
        "payment_method": item["payment_method"],
        "payment_status": item["payment_status"],
        "upi_id": "9027520939@ybl" if item["payment_method"] == "upi" else None,
        "upi_ref_id": f"UTR{100000000000 + cust_idx}" if item["payment_method"] == "upi" else None,
        "status": item["status"],
        "created_at": item["date"],
    })
