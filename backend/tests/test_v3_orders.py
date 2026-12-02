"""SmartBite V3 backend tests: slot capacity, sold-out, payments, idempotency,
token verification and status sync. Runs against the real FastAPI app with an
in-process store — no network, no database, no Clerk."""

import os
import sys
import time

import pytest

os.environ.setdefault("MONGO_URL", "")
os.environ.setdefault("DB_NAME", "smartbite_test")
os.environ.setdefault("DEMO_MODE", "true")
os.environ.setdefault("CLERK_SECRET_KEY", "")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from fastapi.testclient import TestClient  # noqa: E402

import server  # noqa: E402
from backend import orders_domain as domain  # noqa: E402
from backend.store import MemoryStore  # noqa: E402
from backend.orders_api import OrdersApi  # noqa: E402

STUDENT = {"X-SmartBite-Role": "student", "X-SmartBite-Student": "test-student", "X-SmartBite-Name": "Test Student"}
VENDOR = {"X-SmartBite-Role": "vendor", "X-SmartBite-Stall": "ccc"}
OTHER_STUDENT = {"X-SmartBite-Role": "student", "X-SmartBite-Student": "other-student"}


@pytest.fixture()
def api():
    """Fresh API + in-memory store for each test (no cross-test order bleed)."""
    store = MemoryStore()
    instance = OrdersApi(store, demomode=True) if False else OrdersApi(store, member_lookup=None, demo_mode=True)
    from fastapi import FastAPI

    app = FastAPI()
    app.include_router(instance.router)
    return TestClient(app), store


def catalog(api_client):
    r = api_client.get("/api/catalog", headers=STUDENT)
    assert r.status_code == 200, r.text
    return r.json()


def items_for(api_client, stall_id="ccc", item_id="masala-dosa", qty=1):
    stalls = catalog(api_client)["stalls"]
    stall = next(s for s in stalls if s["id"] == stall_id)
    item = next(i for i in stall["menu"] if i["id"] == item_id)
    return [{"itemId": item_id, "qty": qty}], item


def place(api_client, *, slot=None, items=None, method="upi", key=None, headers=STUDENT, stall="ccc"):
    body = {
        "stallId": stall,
        "items": items or [{"itemId": "masala-dosa", "qty": 1}],
        "slot": slot or {"type": "asap"},
        "payment": {"method": method},
    }
    if key:
        body["idempotencyKey"] = key
    return api_client.post("/api/orders", json=body, headers=headers)


# --------------------------------------------------------------------------- health
class TestHealth:
    def test_health_ok(self):
        client = TestClient(server.app)
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

    def test_root_message(self):
        client = TestClient(server.app)
        assert client.get("/api/").json()["message"] == "SmartBite API"


# --------------------------------------------------------------------------- discovery
class TestDiscovery:
    def test_catalog_wait_labels(self, api):
        client, _ = api
        data = catalog(client)
        ccc = next(s for s in data["stalls"] if s["id"] == "ccc")
        assert ccc["counter"] == "Counter 03"
        assert ccc["wait"]["sourceKind"] in ("live", "estimated", "vendor")
        coffee = next(i for i in ccc["menu"] if i["id"] == "cold-coffee")
        assert coffee["soldOut"] and not coffee["available"]

    def test_slots_have_capacity_and_load(self, api):
        client, _ = api
        slots = catalog(client)["slots"]
        assert len(slots) == domain.SLOT_COUNT
        assert all({"left", "capacity", "load", "full"} <= set(s) for s in slots)
        assert all(s["capacity"] == domain.SLOT_CAPACITY for s in slots)


# --------------------------------------------------------------------------- capacity
class TestSlotCapacity:
    def test_full_slot_is_rejected_and_suggests_next(self, api):
        client, store = api
        slot = catalog(client)["slots"][1]
        # Fill the slot to capacity.
        for index in range(domain.SLOT_CAPACITY):
            r = place(client, slot={"type": "scheduled", "time": slot["time"]}, method="cash",
                      headers={"X-SmartBite-Role": "student", "X-SmartBite-Student": f"filler-{index}"})
            assert r.status_code == 200, r.text
            assert r.json()["order"]["status"] == "received"

        r = place(client, slot={"type": "scheduled", "time": slot["time"]}, method="cash")
        payload = r.json()
        assert payload["ok"] is False
        codes = {e["code"] for e in payload["errors"]}
        assert "slot_full" in codes
        suggestion = payload["suggestions"]["slot"]
        assert suggestion["time"] != slot["time"] and suggestion["left"] > 0

    def test_validate_reports_next_best_slot(self, api):
        client, _ = api
        slot = catalog(client)["slots"][0]
        for index in range(domain.SLOT_CAPACITY):
            place(client, slot={"type": "scheduled", "time": slot["time"]}, method="cash",
                  headers={"X-SmartBite-Role": "student", "X-SmartBite-Student": f"filler-{index}"})
        r = client.post("/api/checkout/validate", headers=STUDENT, json={
            "stallId": "ccc", "items": [{"itemId": "masala-dosa", "qty": 1}],
            "slot": {"type": "scheduled", "time": slot["time"]}, "payment": {"method": "upi"}})
        data = r.json()
        assert data["ok"] is False
        assert data["suggestions"]["slot"]["left"] > 0


# --------------------------------------------------------------------------- stock
class TestSoldOut:
    def test_sold_out_item_is_blocked(self, api):
        client, _ = api
        r = place(client, items=[{"itemId": "cold-coffee", "qty": 1}])
        payload = r.json()
        assert payload["ok"] is False
        assert any(e["code"] == "item_sold_out" for e in payload["errors"])

    def test_stock_cannot_be_overbooked(self, api):
        client, _ = api
        r = place(client, items=[{"itemId": "paneer-rice-bowl", "qty": 99}])
        payload = r.json()
        assert payload["ok"] is False
        assert any(e["code"] == "insufficient_stock" for e in payload["errors"])

    def test_vendor_stock_toggle_syncs_to_student_menu(self, api):
        client, _ = api
        r = client.patch("/api/vendor/menu/masala-dosa", headers=VENDOR,
                         json={"available": False, "stallId": "ccc"})
        assert r.status_code == 200, r.text
        assert r.json()["item"]["soldOut"] is True
        ccc = next(s for s in catalog(client)["stalls"] if s["id"] == "ccc")
        dosa = next(i for i in ccc["menu"] if i["id"] == "masala-dosa")
        assert dosa["soldOut"] is True
        blocked = place(client, items=[{"itemId": "masala-dosa", "qty": 1}]).json()
        assert blocked["ok"] is False

    def test_order_deducts_stock(self, api):
        client, _ = api
        before = next(i for i in next(s for s in catalog(client)["stalls"] if s["id"] == "ccc")["menu"]
                      if i["id"] == "veg-sandwich")["stock"]
        assert place(client, items=[{"itemId": "veg-sandwich", "qty": 2}]).json().get("ok") is not False
        after = next(i for i in next(s for s in catalog(client)["stalls"] if s["id"] == "ccc")["menu"]
                     if i["id"] == "veg-sandwich")["stock"]
        assert after == before - 2


# --------------------------------------------------------------------------- payments
class TestPayments:
    def test_upi_order_starts_processing_then_received(self, api):
        client, _ = api
        order = place(client).json()["order"]
        assert order["status"] == "payment_processing"
        assert order["payment"]["status"] == "processing"

        paid = client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "success"}).json()
        assert paid["order"]["status"] == "received"
        assert paid["order"]["payment"]["status"] == "paid"

    def test_failed_payment_can_retry(self, api):
        client, _ = api
        order = place(client).json()["order"]
        failed = client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "failure"}).json()
        assert failed["order"]["status"] == "payment_failed"
        assert failed["order"]["payment"]["status"] == "failed"

        retried = client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "success"}).json()
        assert retried["order"]["status"] == "received"
        assert len(retried["order"]["payment"]["attempts"]) >= 3

    def test_cash_fallback_after_failure(self, api):
        client, _ = api
        order = place(client).json()["order"]
        client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "failure"})
        cash = client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "cash"}).json()
        assert cash["order"]["status"] == "received"
        assert cash["order"]["payment"]["method"] == "cash"
        assert cash["order"]["payment"]["status"] == "pending"

    def test_duplicate_payment_callback_is_idempotent(self, api):
        client, _ = api
        order = place(client).json()["order"]
        client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "success"})
        again = client.post(f"/api/orders/{order['id']}/payment", headers=STUDENT, json={"outcome": "success"}).json()
        assert again.get("duplicate") is True
        assert again["order"]["status"] == "received"


# --------------------------------------------------------------------------- duplicate orders
class TestDuplicateOrders:
    def test_same_idempotency_key_returns_one_order(self, api):
        client, store = api
        first = place(client, key="tap-1").json()
        second = place(client, key="tap-1").json()
        assert first["order"]["id"] == second["order"]["id"]
        assert second["duplicate"] is True

    def test_double_tap_without_key_creates_one_order(self, api):
        client, _ = api
        a = place(client, method="cash").json()
        b = place(client, method="cash").json()
        assert a["order"]["id"] == b["order"]["id"]
        assert b["duplicate"] is True
        listed = client.get("/api/orders", headers=STUDENT).json()["orders"]
        assert len([o for o in listed if o["stallId"] == "ccc"]) == 1

    def test_different_basket_is_a_new_order(self, api):
        client, _ = api
        first = place(client, items=[{"itemId": "masala-dosa", "qty": 1}], method="cash").json()
        second = place(client, items=[{"itemId": "veg-sandwich", "qty": 1}], method="cash").json()
        assert first["order"]["id"] != second["order"]["id"]


# --------------------------------------------------------------------------- lifecycle
def make_ready(client):
    order = place(client, method="cash").json()["order"]
    oid = order["id"]
    assert client.post(f"/api/orders/{oid}/accept", headers=VENDOR, json={}).status_code == 200
    assert client.post(f"/api/orders/{oid}/preparing", headers=VENDOR, json={}).status_code == 200
    assert client.post(f"/api/orders/{oid}/ready", headers=VENDOR, json={}).status_code == 200
    return client.get(f"/api/orders/{oid}", headers=STUDENT).json()["order"]


class TestLifecycle:
    def test_vendor_accept_reject_with_reason(self, api):
        client, _ = api
        order = place(client, method="cash").json()["order"]
        rejected = client.post(f"/api/orders/{order['id']}/reject", headers=VENDOR, json={"reason": "Item ran out"})
        assert rejected.status_code == 200
        assert rejected.json()["order"]["status"] == "rejected"
        assert rejected.json()["order"]["rejectReason"] == "Item ran out"

    def test_reject_requires_reason(self, api):
        client, _ = api
        order = place(client, method="cash").json()["order"]
        assert client.post(f"/api/orders/{order['id']}/reject", headers=VENDOR, json={}).status_code == 422

    def test_every_status_change_is_timestamped(self, api):
        client, _ = api
        order = make_ready(client)
        history = order["history"]
        assert [h["status"] for h in history] == ["received", "accepted", "preparing", "ready"]
        assert all(h.get("at") for h in history)
        times = [h["at"] for h in history]
        assert times == sorted(times)

    def test_student_view_matches_vendor_view(self, api):
        client, _ = api
        order = make_ready(client)
        student = client.get(f"/api/orders/{order['id']}", headers=STUDENT).json()["order"]
        vendor = client.get(f"/api/orders/{order['id']}", headers=VENDOR).json()["order"]
        assert student["status"] == vendor["status"] == "ready"
        assert student["updatedAt"] == vendor["updatedAt"]

    def test_student_cannot_see_other_students_orders(self, api):
        client, _ = api
        order = place(client, method="cash").json()["order"]
        assert client.get(f"/api/orders/{order['id']}", headers=OTHER_STUDENT).status_code == 404


# --------------------------------------------------------------------------- handover
class TestHandover:
    def test_student_cannot_mark_collected(self, api):
        client, _ = api
        order = make_ready(client)
        r = client.post(f"/api/orders/{order['id']}/collect", headers=STUDENT, json={"token": order["token"]})
        assert r.status_code == 403
        still = client.get(f"/api/orders/{order['id']}", headers=STUDENT).json()["order"]
        assert still["status"] == "ready"
        assert still.get("collectedAt") is None

    def test_vendor_collects_after_verify(self, api):
        client, _ = api
        order = make_ready(client)
        verify = client.post("/api/vendor/verify", headers=VENDOR, json={"token": order["token"], "collect": True}).json()
        assert verify["result"] == "collected"
        assert verify["order"]["status"] == "collected"
        assert verify["order"]["collectedAt"]

    def test_duplicate_token_scan_is_rejected(self, api):
        client, _ = api
        order = make_ready(client)
        first = client.post("/api/vendor/verify", headers=VENDOR, json={"token": order["token"], "collect": True}).json()
        assert first["result"] == "collected"
        second = client.post("/api/vendor/verify", headers=VENDOR, json={"token": order["token"], "collect": True}).json()
        assert second["result"] == "duplicate"
        assert second["duplicate"] is True
        third = client.post(f"/api/orders/{order['id']}/collect", headers=VENDOR, json={"token": order["token"]})
        assert third.status_code == 200
        assert third.json()["duplicate"] is True

    def test_verify_rejects_unready_order(self, api):
        client, _ = api
        order = place(client, method="cash").json()["order"]
        check = client.post("/api/vendor/verify", headers=VENDOR, json={"token": order["token"]}).json()
        assert check["result"] == "not_ready"
        assert check["order"]["status"] == "received"

    def test_verify_unknown_token(self, api):
        client, _ = api
        assert client.post("/api/vendor/verify", headers=VENDOR, json={"token": "Z-999"}).json()["result"] == "not_found"

    def test_token_normalisation(self, api):
        client, _ = api
        order = make_ready(client)
        raw = order["token"].replace("-", "")
        assert client.post("/api/vendor/verify", headers=VENDOR, json={"token": raw}).json()["result"] == "ok"

    def test_pickup_card_is_read_only(self, api):
        client, _ = api
        order = make_ready(client)
        card = client.get(f"/api/orders/{order['id']}/pickup", headers=STUDENT).json()
        assert card["token"] == order["token"]
        assert card["counter"] == "Counter 03"
        assert card["canCollect"] is True
        assert card["collectedBy"] == "vendor"


# --------------------------------------------------------------------------- no-show
class TestNoShow:
    def test_no_show_restores_stock_and_notifies(self, api):
        client, _ = api
        order = make_ready(client)
        before = next(i for i in next(s for s in catalog(client)["stalls"] if s["id"] == "ccc")["menu"]
                      if i["id"] == "masala-dosa")["stock"]
        moved = client.post(f"/api/orders/{order['id']}/no-show", headers=VENDOR,
                            json={"reason": "Not collected in slot"}).json()["order"]
        assert moved["status"] == "no_show"
        assert moved["noShowAt"]
        after = next(i for i in next(s for s in catalog(client)["stalls"] if s["id"] == "ccc")["menu"]
                     if i["id"] == "masala-dosa")["stock"]
        assert after == before + 1


# --------------------------------------------------------------------------- vendor queue
class TestVendorQueue:
    def test_queue_sorted_by_pickup_time(self, api):
        client, _ = api
        slots = catalog(client)["slots"]
        early, later = slots[1], slots[3]
        place(client, slot={"type": "scheduled", "time": later["time"]}, method="cash")
        place(client, slot={"type": "scheduled", "time": early["time"]}, method="cash")
        queue = client.get("/api/vendor/orders", headers=VENDOR, params={"stallId": "ccc"}).json()["queue"]
        times = [q["slot"]["time"] for q in queue if q["slot"]["time"]]
        assert times == sorted(times)

    def test_student_cannot_open_vendor_queue(self, api):
        client, _ = api
        assert client.get("/api/vendor/orders", headers=STUDENT).status_code == 403
        assert client.post("/api/vendor/verify", headers=STUDENT, json={"token": "A-1"}).status_code == 403


# --------------------------------------------------------------------------- domain units
class TestDomainRules:
    def test_transition_guard(self):
        assert domain.can_transition("ready", "collected")
        assert not domain.can_transition("received", "collected")
        assert not domain.can_transition("collected", "ready")

    def test_slot_bucketing(self):
        assert domain.slot_time("2026-12-02T13:22:41Z") == "2026-12-02T13:15:00Z"

    def test_token_normalise(self):
        from backend.orders_api import domain_normalise_token

        assert domain_normalise_token("a128") == "A-128"
        assert domain_normalise_token(" A-128 ") == "A-128"

    def test_next_available_slot_skips_full(self):
        slots = [{"time": "1", "full": True, "left": 0}, {"time": "2", "full": False, "left": 2}]
        assert domain.next_available_slot(slots)["time"] == "2"

    def test_kitchen_load_levels(self):
        orders = [{"stall_id": "ccc", "status": "preparing"} for _ in range(6)]
        assert domain.kitchen_load(orders, "ccc")["level"] == "high"


# --------------------------------------------------------------------------- demo mode security
class TestDemoModeSecurity:
    def test_unauthenticated_vendor_header_rejected_when_demo_mode_false(self):
        from fastapi import FastAPI

        store = MemoryStore()
        # Default demo_mode is False
        instance = OrdersApi(store, member_lookup=None)
        assert instance.demo_mode is False
        app = FastAPI()
        app.include_router(instance.router)
        client = TestClient(app)

        assert client.get("/api/vendor/orders", headers=VENDOR).status_code == 401
        assert client.post("/api/vendor/verify", headers=VENDOR, json={"token": "A-128"}).status_code == 401
        assert client.patch("/api/vendor/menu/veg-sandwich", headers=VENDOR, json={"available": False}).status_code == 401
        assert client.get("/api/orders", headers=STUDENT).status_code == 401
        assert client.get("/api/catalog", headers=VENDOR).status_code == 401

    def test_unauthenticated_with_member_lookup_none_rejects_vendor_header(self):
        from fastapi import FastAPI

        async def no_member(_request):
            return None

        store = MemoryStore()
        app = FastAPI()
        app.include_router(OrdersApi(store, member_lookup=no_member, demo_mode=False).router)
        client = TestClient(app)

        assert client.get("/api/vendor/orders", headers=VENDOR).status_code == 401
        assert client.post("/api/orders", headers=STUDENT, json={"stallId": "ccc", "items": []}).status_code == 401

    def test_authenticated_student_cannot_escalate_with_vendor_header(self):
        from fastapi import FastAPI

        async def student_member(_request):
            return {"user_id": "clerk_stu_1", "role": "student", "name": "Real Student"}

        store = MemoryStore()
        app = FastAPI()
        app.include_router(OrdersApi(store, member_lookup=student_member, demo_mode=False).router)
        client = TestClient(app)

        assert client.get("/api/vendor/orders", headers=VENDOR).status_code == 403
        assert client.get("/api/orders", headers=VENDOR).status_code == 200

    def test_server_demo_mode_defaults_to_false(self, monkeypatch):
        import importlib

        monkeypatch.delenv("DEMO_MODE", raising=False)
        reloaded = importlib.reload(server)
        assert reloaded.DEMO_MODE is False

        monkeypatch.setenv("DEMO_MODE", "false")
        reloaded = importlib.reload(server)
        assert reloaded.DEMO_MODE is False

        monkeypatch.setenv("DEMO_MODE", "true")
        reloaded = importlib.reload(server)
        assert reloaded.DEMO_MODE is True

    def test_normal_vendor_scoped_to_assigned_stall_while_admin_can_switch(self):
        from fastapi import FastAPI

        async def vendor_member(_request):
            return {"user_id": "clerk_vend_1", "role": "vendor", "name": "Stall Staff", "stall_id": "ccc"}

        async def admin_member(_request):
            return {"user_id": "clerk_admin_1", "role": "admin", "name": "Canteen Owner"}

        store = MemoryStore()
        vendor_app = FastAPI()
        vendor_app.include_router(OrdersApi(store, member_lookup=vendor_member, demo_mode=False).router)
        v_client = TestClient(vendor_app)

        assert v_client.get("/api/vendor/orders", params={"stallId": "ccc"}).status_code == 200
        assert v_client.get("/api/vendor/orders", params={"stallId": "sth"}).status_code == 403
        assert v_client.patch("/api/vendor/menu/idli-vada", json={"stallId": "sth", "available": False}).status_code == 403

        admin_app = FastAPI()
        admin_app.include_router(OrdersApi(store, member_lookup=admin_member, demo_mode=False).router)
        a_client = TestClient(admin_app)
        for sid in ("ccc", "sth", "cnb", "gng"):
            assert a_client.get("/api/vendor/orders", params={"stallId": sid}).status_code == 200


class _StrictFakeUsersCollection:
    """In-memory users collection that enforces MongoDB's $set/$setOnInsert disjointness."""

    def __init__(self, initial):
        self.docs = {d["user_id"]: dict(d) for d in initial}

    async def find_one(self, query, projection=None):
        doc = self.docs.get(query["user_id"])
        return dict(doc) if doc else None

    async def find_one_and_update(self, query, update, upsert=False, projection=None, return_document=None):
        set_fields = update.get("$set", {})
        insert_fields = update.get("$setOnInsert", {})
        overlap = set(set_fields.keys()) & set(insert_fields.keys())
        if overlap:
            raise ValueError(f"Updating the path '{sorted(overlap)[0]}' would create a conflict")
        uid = query["user_id"]
        doc = self.docs.get(uid)
        if doc is None and upsert:
            doc = dict(insert_fields)
            self.docs[uid] = doc
        if doc is not None:
            doc.update(set_fields)
        return dict(doc) if doc else None

    async def update_one(self, query, update):
        uid = query["user_id"]
        doc = self.docs.get(uid)
        if doc is not None and "$set" in update:
            doc.update(update["$set"])


class _StrictFakeDB:
    def __init__(self, initial):
        self.users = _StrictFakeUsersCollection(initial)


class TestAdminRoleUpgrade:
    def test_valid_signed_in_me_new_user_upsert(self, monkeypatch):
        fake_db = _StrictFakeDB([])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setenv("ADMIN_EMAIL", "owner@gmail.com")
        monkeypatch.setattr(
            server,
            "_clerk_user",
            lambda uid: {
                "first_name": "New",
                "last_name": "Student",
                "email_addresses": [{"email_address": "newstudent@gmail.com", "verification": {"status": "verified"}}],
            },
        )
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_new_1"}
        try:
            client = TestClient(server.app)
            r = client.get("/api/me")
            assert r.status_code == 200
            data = r.json()
            assert data["user_id"] == "user_new_1"
            assert data["role"] == "student"
            assert data["email"] == "newstudent@gmail.com"
            assert data["name"] == "New Student"
            assert data["stall_id"] == "ccc"
        finally:
            server.app.dependency_overrides.clear()

    def test_existing_student_with_verified_admin_email_becomes_admin_on_me(self, monkeypatch):
        fake_db = _StrictFakeDB([{"user_id": "user_admin_1", "role": "student", "email": "old@example.com", "name": "Old"}])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setenv("ADMIN_EMAIL", "owner@gmail.com")
        monkeypatch.setattr(
            server,
            "_clerk_user",
            lambda uid: {
                "first_name": "Campus",
                "last_name": "Owner",
                "email_addresses": [{"email_address": "owner@gmail.com", "verification": {"status": "verified"}}],
            },
        )
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_admin_1"}
        try:
            client = TestClient(server.app)
            r = client.get("/api/me")
            assert r.status_code == 200
            data = r.json()
            assert data["role"] == "admin"
            assert data["email"] == "owner@gmail.com"
            assert data["name"] == "Campus Owner"
            assert fake_db.users.docs["user_admin_1"]["role"] == "admin"
        finally:
            server.app.dependency_overrides.clear()

    def test_existing_vendor_not_downgraded_when_not_in_admin_email(self, monkeypatch):
        fake_db = _StrictFakeDB([{"user_id": "user_vend_1", "role": "vendor", "email": "vendor@example.com", "name": "Chef"}])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setenv("ADMIN_EMAIL", "owner@gmail.com")
        monkeypatch.setattr(
            server,
            "_clerk_user",
            lambda uid: {
                "first_name": "Chef",
                "last_name": "One",
                "email_addresses": [{"email_address": "vendor@example.com", "verification": {"status": "verified"}}],
            },
        )
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_vend_1"}
        try:
            client = TestClient(server.app)
            r = client.get("/api/me")
            assert r.status_code == 200
            assert r.json()["role"] == "vendor"
        finally:
            server.app.dependency_overrides.clear()

    def test_me_falls_back_to_existing_member_when_clerk_profile_lookup_fails(self, monkeypatch):
        def fail_lookup(uid):
            raise RuntimeError("Clerk unavailable")

        fake_db = _StrictFakeDB([{"user_id": "user_student_1", "role": "student", "email": "student@example.com", "name": "Student One"}])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setattr(server, "_clerk_user", fail_lookup)
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_student_1"}
        try:
            client = TestClient(server.app)
            r = client.get("/api/me")
            assert r.status_code == 200
            assert r.json()["role"] == "student"
            assert r.json()["email"] == "student@example.com"
        finally:
            server.app.dependency_overrides.clear()

    def test_cors_preflight_allows_configured_production_origin(self, monkeypatch):
        import importlib
        monkeypatch.setenv("CORS_ORIGINS", "https://smartbite-1k7.pages.dev,http://localhost:3000")
        reloaded = importlib.reload(server)
        try:
            client = TestClient(reloaded.app)
            r = client.options(
                "/api/me",
                headers={
                    "Origin": "https://smartbite-1k7.pages.dev",
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            assert r.status_code == 200
            assert r.headers.get("access-control-allow-origin") == "https://smartbite-1k7.pages.dev"
            assert r.headers.get("access-control-allow-credentials") == "true"
        finally:
            monkeypatch.delenv("CORS_ORIGINS", raising=False)
            importlib.reload(server)


class TestStudentTimetable:
    def test_save_and_read_timetable_and_me_includes_timetable(self, monkeypatch):
        fake_db = _StrictFakeDB([{"user_id": "user_tt_1", "role": "student", "email": "s@campus.edu", "name": "Student"}])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setattr(
            server,
            "_clerk_user",
            lambda uid: {
                "first_name": "Student",
                "last_name": "One",
                "email_addresses": [{"email_address": "s@campus.edu", "verification": {"status": "verified"}}],
            },
        )
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_tt_1"}
        try:
            client = TestClient(server.app)
            payload = {
                "timetable": {
                    "1": {
                        "day": "Monday",
                        "classes": [
                            {"id": "c2", "name": "  Afternoon Lab  ", "start": "12:40", "end": "14:00"},
                            {"id": "c1", "name": "  Morning Lecture ", "start": "09:00", "end": "11:50"},
                        ],
                    },
                    "5": {
                        "day": "Friday",
                        "classes": [
                            {"id": "f1", "name": "Systems", "start": "10:10", "end": "11:50"},
                            {"id": "f2", "name": "Studio", "start": "11:50", "end": "13:05"},
                        ],
                    },
                }
            }
            put_res = client.put("/api/me/timetable", json=payload)
            assert put_res.status_code == 200
            saved = put_res.json()["timetable"]
            assert [c["name"] for c in saved["1"]["classes"]] == ["Morning Lecture", "Afternoon Lab"]
            assert saved["0"] == {"day": "Sunday", "classes": []}
            assert saved["6"] == {"day": "Saturday", "classes": []}

            get_res = client.get("/api/me/timetable")
            assert get_res.status_code == 200
            assert get_res.json()["timetable"]["1"]["classes"][0]["start"] == "09:00"

            me_res = client.get("/api/me")
            assert me_res.status_code == 200
            assert me_res.json()["timetable"]["5"]["classes"][1]["name"] == "Studio"
        finally:
            server.app.dependency_overrides.clear()

    def test_invalid_time_rejected(self, monkeypatch):
        fake_db = _StrictFakeDB([{"user_id": "user_tt_2", "role": "student", "email": "s2@campus.edu", "name": "S2"}])
        monkeypatch.setattr(server, "db", fake_db)
        monkeypatch.setattr(server, "_clerk_user", lambda uid: {"email_addresses": []})
        server.app.dependency_overrides[server.require_user] = lambda: {"user_id": "user_tt_2"}
        try:
            client = TestClient(server.app)
            bad_format = client.put(
                "/api/me/timetable",
                json={"timetable": {"1": {"classes": [{"name": "Math", "start": "25:99", "end": "26:00"}]}}},
            )
            assert bad_format.status_code == 422

            end_before_start = client.put(
                "/api/me/timetable",
                json={"timetable": {"1": {"classes": [{"name": "Math", "start": "11:00", "end": "10:00"}]}}},
            )
            assert end_before_start.status_code == 422
        finally:
            server.app.dependency_overrides.clear()

    def test_unauthenticated_timetable_returns_401(self):
        server.app.dependency_overrides.clear()
        client = TestClient(server.app)
        assert client.get("/api/me/timetable").status_code in (401, 503)
        assert client.put("/api/me/timetable", json={"timetable": {}}).status_code in (401, 503)
