# -*- coding: utf-8 -*-
"""
KT3 - Kiểm thử phân quyền: tài khoản Chỉ xem bị 403 khi tạo phiếu
Chạy: python scripts/kt3_rbac_403.py
"""
import json
import urllib.request
import urllib.error
from datetime import datetime

BASE_URL = "http://localhost:8000"

def login(email, password):
    payload = json.dumps({"email": email, "password": password}).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}/api/v1/auth/login",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    with urllib.request.urlopen(req) as resp:
        data = json.loads(resp.read())
    return data["accessToken"], data["user"]["role"]

def get_json(token, path):
    req = urllib.request.Request(
        f"{BASE_URL}{path}",
        headers={"Authorization": f"Bearer {token}"}
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def resolve_targets(token):
    warehouses = get_json(token, "/api/v1/warehouses")
    active_wh = next((w for w in warehouses if w.get("status") == "Đang hoạt động"), warehouses[0])
    warehouse_id = active_wh["id"]

    suppliers = get_json(token, "/api/v1/suppliers")
    active_sup = next((s for s in suppliers if s.get("active", True)), suppliers[0])
    supplier_id = active_sup["id"]

    inv_items = get_json(token, f"/api/v1/inventory?warehouseId={warehouse_id}")
    if isinstance(inv_items, list) and inv_items:
        product_id = inv_items[0]["productId"]
    else:
        products = get_json(token, "/api/v1/products?pageSize=1")
        product_id = products[0]["id"]

    return warehouse_id, product_id, supplier_id

def try_create_document(token, warehouse_id, product_id, supplier_id):
    payload = {
        "type": "Nhập kho",
        "warehouseId": warehouse_id,
        "supplierId": supplier_id,
        "partner": "Test KT3 viewer",
        "lines": [
            {"productId": product_id, "quantity": 1, "unitCost": 373822}
        ]
    }
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE_URL}/api/v1/documents",
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}"
        },
        method="POST"
    )
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())

def main():
    timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print("=" * 55)
    print("KT3 - Kiểm thử phân quyền RBAC (Chỉ xem → 403)")
    print("=" * 55)

    # --- Test 3a: Viewer bị 403 ---
    print("\n🔑 Login tài khoản VIEWER (Chỉ xem)...")
    viewer_token, viewer_role = login("viewer@anphat.com", "Viewer123!")
    print(f"✅ Login OK | Vai trò: {viewer_role}")

    warehouse_id, product_id, supplier_id = resolve_targets(viewer_token)

    print("\n📤 Thử tạo phiếu nhập bằng tài khoản Chỉ xem...")
    status, result = try_create_document(viewer_token, warehouse_id, product_id, supplier_id)
    ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    print(f"   HTTP {status} | {ts}")
    print(f"   Response: {json.dumps(result, ensure_ascii=False, indent=2)}")

    print("\n--- Kết quả KT3a ---")
    if status == 403:
        err = result.get("error", {})
        print(f"✅ KT3a PASS - Tài khoản Chỉ xem bị chặn đúng!")
        print(f"   Mã lỗi : {err.get('code', 'N/A')}")
        print(f"   Thông báo: {err.get('message', 'N/A')}")
    else:
        print(f"❌ KT3a FAIL - Mong đợi 403 nhưng nhận được {status}")

    # --- Test 3b: Admin vẫn tạo được ---
    print("\n🔑 Login tài khoản ADMIN (đối chiếu)...")
    admin_token, admin_role = login("admin@anphat.com", "Admin123!")
    print(f"✅ Login OK | Vai trò: {admin_role}")

    print("\n📤 Thử tạo phiếu nhập bằng tài khoản Admin (phải thành công)...")
    status_admin, result_admin = try_create_document(admin_token, warehouse_id, product_id, supplier_id)
    print(f"   HTTP {status_admin} | {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    print("\n--- Kết quả KT3b ---")
    if status_admin == 201:
        print(f"✅ KT3b PASS - Admin tạo phiếu thành công: {result_admin.get('code')}")
    else:
        print(f"⚠️  KT3b: {status_admin} - {json.dumps(result_admin, ensure_ascii=False)}")

    # --- Tổng kết ---
    print("\n" + "=" * 55)
    if status == 403 and status_admin == 201:
        print("✅ KT3 PASS HOÀN TOÀN!")
        print(f"   Viewer → HTTP 403 FORBIDDEN ✅")
        print(f"   Admin  → HTTP 201 Created   ✅")
    else:
        print("❌ KT3 cần xem xét lại")
    print(f"⏰ Thời gian: {timestamp}")

if __name__ == "__main__":
    main()
