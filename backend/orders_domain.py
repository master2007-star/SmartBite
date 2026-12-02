"""SmartBite order domain rules — pure functions, no I/O.

Vocabulary shared with the frontend (`frontend/src/lib/orders.js`):

    payment_processing ──payment ok──▶ received ─▶ accepted ─▶ preparing ─▶ ready ─▶ collected
            │                             │            │            │
            └──payment failed──▶ payment_failed        └────────────┴──▶ rejected / no_show

Every function takes the current order list (or a single order) and returns new
values; the repository only handles persistence and atomic counters.
"""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Any, Iterable

SLOT_MINUTES = 15
SLOT_CAPACITY = 6
SLOT_COUNT = 8
TOKEN_START = {"ccc": 127, "sth": 39, "cnb": 211, "gng": 62}

ACTIVE = ("received", "accepted", "preparing", "ready")
QUEUE = ("received", "accepted", "preparing")
LOCKS_SLOT = ("payment_processing", "payment_failed", "received", "accepted", "preparing", "ready")
FINISHED = ("collected", "rejected", "no_show")

PAYMENT_METHODS = ("upi", "card", "cash")

STALLS: dict[str, dict[str, Any]] = {
    "ccc": {
        "id": "ccc",
        "name": "Campus Central Café",
        "counter": "Counter 03",
        "prefix": "A",
        "location": "Ground floor, Block 32",
        "hours": "8:00 – 20:00",
        "wait_base": 4,
        "menu": [
            {"id": "veg-sandwich", "name": "Veg Sandwich", "price": 60, "prep_minutes": 5, "stock": 24, "available": True},
            {"id": "masala-dosa", "name": "Masala Dosa", "price": 80, "prep_minutes": 8, "stock": 30, "available": True},
            {"id": "paneer-rice-bowl", "name": "Paneer Rice Bowl", "price": 120, "prep_minutes": 10, "stock": 18, "available": True},
            {"id": "cold-coffee", "name": "Cold Coffee", "price": 70, "prep_minutes": 3, "stock": 0, "available": False},
        ],
    },
    "sth": {
        "id": "sth",
        "name": "South Tiffin Hut",
        "counter": "Counter 01",
        "prefix": "S",
        "location": "Food court, Block 34",
        "hours": "7:30 – 16:00",
        "wait_base": 5,
        "menu": [
            {"id": "idli-vada", "name": "Idli Vada", "price": 50, "prep_minutes": 4, "stock": 40, "available": True},
            {"id": "lemon-rice", "name": "Lemon Rice", "price": 60, "prep_minutes": 4, "stock": 25, "available": True},
            {"id": "filter-coffee", "name": "Filter Coffee", "price": 25, "prep_minutes": 2, "stock": 60, "available": True},
        ],
    },
    "cnb": {
        "id": "cnb",
        "name": "Chai & Bites",
        "counter": "Counter 05",
        "prefix": "C",
        "location": "Library lawn",
        "hours": "9:00 – 21:00",
        "wait_base": 11,
        "menu": [
            {"id": "masala-chai", "name": "Masala Chai", "price": 20, "prep_minutes": 2, "stock": 80, "available": True},
            {"id": "samosa", "name": "Samosa (2 pcs)", "price": 30, "prep_minutes": 2, "stock": 50, "available": True},
            {"id": "bun-maska", "name": "Bun Maska", "price": 30, "prep_minutes": 3, "stock": 30, "available": True},
        ],
    },
    "gng": {
        "id": "gng",
        "name": "Greens & Grills",
        "counter": "Counter 07",
        "prefix": "G",
        "location": "Sports complex",
        "hours": "11:00 – 19:00",
        "wait_base": 8,
        "menu": [
            {"id": "chicken-wrap", "name": "Grilled Chicken Wrap", "price": 110, "prep_minutes": 8, "stock": 20, "available": True},
            {"id": "garden-salad", "name": "Garden Salad", "price": 90, "prep_minutes": 5, "stock": 15, "available": True},
            {"id": "lime-soda", "name": "Fresh Lime Soda", "price": 40, "prep_minutes": 2, "stock": 40, "available": True},
        ],
    },
}


# --------------------------------------------------------------------------- time helpers
def parse(iso: str) -> dt.datetime:
    return dt.datetime.fromisoformat(iso.replace("Z", "+00:00"))


def iso_of(moment: dt.datetime) -> str:
    return moment.astimezone(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def now_iso() -> str:
    return iso_of(dt.datetime.now(dt.timezone.utc))


def slot_label(iso: str) -> str:
    moment = parse(iso)
    hour = moment.hour % 12 or 12
    return f"{hour}:{moment.minute:02d} {'AM' if moment.hour < 12 else 'PM'}"


def next_slot_start(now: dt.datetime) -> dt.datetime:
    now = now.astimezone(dt.timezone.utc).replace(second=0, microsecond=0)
    remainder = now.minute % SLOT_MINUTES
    return now + dt.timedelta(minutes=SLOT_MINUTES - remainder)


def slot_time(iso: str) -> str:
    """Normalise a slot instant to its 15-minute bucket (UTC ISO)."""
    moment = parse(iso).astimezone(dt.timezone.utc).replace(second=0, microsecond=0)
    moment = moment.replace(minute=moment.minute - moment.minute % SLOT_MINUTES)
    return iso_of(moment)


def eta_for(stall_id: str, items: list[dict], orders: list[dict], now: dt.datetime, delay_minutes: int = 0) -> dt.datetime:
    stall = STALLS.get(stall_id) or {"menu": []}
    prep = max([item_prep(stall, line["item_id"]) for line in items] or [5])
    ahead = len([o for o in orders if o.get("stall_id") == stall_id and o.get("status") in QUEUE])
    qty = sum(int(line.get("qty", 1)) for line in items)
    return now + dt.timedelta(minutes=prep + max(0, qty - 1) + ahead * 2 + delay_minutes)


def item_prep(stall: dict, item_id: str) -> int:
    for item in stall.get("menu", []):
        if item["id"] == item_id:
            return int(item.get("prep_minutes", 5))
    return 5


# --------------------------------------------------------------------------- discovery
def stall_view(stall_id: str, orders: list[dict], settings: dict | None, now: dt.datetime) -> dict[str, Any]:
    stall = STALLS[stall_id]
    settings = settings or {}
    active = [o for o in orders if o.get("stall_id") == stall_id and o.get("status") in QUEUE]
    delay = int(settings.get("delay_minutes", 0))
    minimum = stall["wait_base"] + len(active) * 2 + delay
    if active:
        source, source_kind = f"Live queue · {len(active)} order{'s' if len(active) != 1 else ''} ahead", "live"
    else:
        source, source_kind = "Estimated from today's average", "estimated"
    if delay:
        source, source_kind = f"Vendor updated · +{delay} min kitchen delay", "vendor"
    crowd = "low" if len(active) <= 2 else "moderate" if len(active) <= 5 else "high"
    return {
        "id": stall_id,
        "name": stall["name"],
        "counter": stall["counter"],
        "location": stall["location"],
        "hours": stall["hours"],
        "accepting": settings.get("accepting", True) is not False,
        "wait": {"min": minimum, "max": minimum + 4, "crowd": crowd, "ahead": len(active), "source": source, "sourceKind": source_kind},
        "menu": [dict(item) for item in stall["menu"]],
    }


def catalog(orders: list[dict], settings: dict, now: dt.datetime) -> dict[str, Any]:
    return {"stalls": [stall_view(key, orders, settings.get(key), now) for key in STALLS]}


def kitchen_load(orders: list[dict], stall_id: str) -> dict[str, Any]:
    active = [o for o in orders if o.get("stall_id") == stall_id and o.get("status") in QUEUE]
    level = "low" if len(active) <= 2 else "moderate" if len(active) <= 5 else "high"
    label = {"low": "Kitchen running light", "moderate": "Kitchen getting busy", "high": "Kitchen at peak"}[level]
    return {"active": len(active), "level": level, "label": label}


def available_slots(
    orders: list[dict],
    stall_id: str,
    now: dt.datetime,
    bookings: dict[str, int] | None = None,
    count: int = SLOT_COUNT,
    capacity: int = SLOT_CAPACITY,
) -> list[dict[str, Any]]:
    """Next `count` 15-minute pickup slots with live capacity."""
    bookings = bookings or {}
    start = next_slot_start(now)
    slots = []
    for index in range(count):
        moment = start + dt.timedelta(minutes=index * SLOT_MINUTES)
        key = iso_of(moment)
        booked = bookings.get(key, 0)
        booked += len([o for o in orders if o.get("stall_id") == stall_id and o.get("status") in LOCKS_SLOT and (o.get("slot") or {}).get("time") == key])
        left = max(0, capacity - booked)
        demand = booked / capacity
        load = "low" if demand < 0.5 else "moderate" if demand < 0.85 else "high"
        slots.append({
            "time": key,
            "label": slot_label(key),
            "capacity": capacity,
            "booked": booked,
            "left": left,
            "full": left <= 0,
            "load": load,
        })
    return slots


def next_available_slot(slots: list[dict], after: str | None = None) -> dict | None:
    candidates = [s for s in slots if not s["full"]]
    if after:
        later = [s for s in candidates if s["time"] > after]
        if later:
            return later[0]
    return candidates[0] if candidates else None


def alternative_stall(stall_id: str, orders: list[dict], settings: dict, item_ids: list[str]) -> dict | None:
    """Shortest-wait stall that can actually make everything in the cart."""
    options = []
    for key, stall in STALLS.items():
        if key == stall_id or (settings.get(key) or {}).get("accepting", True) is False:
            continue
        menu = {item["id"]: item for item in stall["menu"]}
        if not all(item_id in menu and menu[item_id]["available"] and menu[item_id]["stock"] > 0 for item_id in item_ids):
            continue
        view = stall_view(key, orders, settings.get(key), dt.datetime.now(dt.timezone.utc))
        options.append(view)
    options.sort(key=lambda view: view["wait"]["min"])
    return options[0] if options else None


# --------------------------------------------------------------------------- validation
def _error(code: str, message: str, **extra: Any) -> dict[str, Any]:
    return {"code": code, "message": message, **extra}


def resolve_items(stall: dict, lines: Iterable[dict]) -> tuple[list[dict], list[dict]]:
    """Match cart lines to the live menu; returns (priced lines, errors)."""
    menu = {item["id"]: item for item in stall["menu"]}
    priced: list[dict] = []
    errors: list[dict] = []
    merged: dict[str, int] = {}
    for line in lines:
        item_id = line.get("itemId") or line.get("item_id")
        qty = int(line.get("qty", 0))
        if item_id not in menu:
            errors.append(_error("unknown_item", "That item is not on this menu.", itemId=item_id))
            continue
        merged[item_id] = merged.get(item_id, 0) + qty
    if not merged:
        errors.append(_error("empty_cart", "Your cart is empty."))
    for item_id, qty in merged.items():
        item = menu[item_id]
        if qty <= 0:
            errors.append(_error("invalid_qty", "Quantity must be at least 1.", itemId=item_id))
            continue
        if not item["available"]:
            errors.append(_error("item_sold_out", f"{item['name']} is sold out.", itemId=item_id))
        elif item["stock"] < qty:
            errors.append(_error("insufficient_stock", f"Only {item['stock']} × {item['name']} left.", itemId=item_id, available=item["stock"]))
        else:
            priced.append({"item_id": item_id, "name": item["name"], "price": item["price"], "qty": qty})
    return priced, errors


def validate_checkout(
    *,
    stall_id: str,
    orders: list[dict],
    settings: dict,
    slots: list[dict],
    draft: dict,
    now: dt.datetime,
) -> dict[str, Any]:
    """Revalidate stock and slot capacity right before an order is created."""
    stall = STALLS.get(stall_id)
    errors: list[dict] = []
    suggestions: dict[str, Any] = {}
    if stall is None:
        return {"ok": False, "errors": [_error("unknown_stall", "Unknown stall.")], "suggestions": {}}

    if (settings or {}).get("accepting", True) is False:
        errors.append(_error("stall_paused", f"{stall['name']} has paused new orders."))

    priced, item_errors = resolve_items(stall, draft.get("items") or [])
    errors.extend(item_errors)

    payment = draft.get("payment") or {}
    method = payment.get("method", "upi")
    if method not in PAYMENT_METHODS:
        errors.append(_error("invalid_payment", "Choose UPI, campus card or cash."))

    slot = draft.get("slot") or {"type": "asap"}
    if slot.get("type") == "scheduled":
        key = slot_time(slot.get("time", ""))
        match = next((s for s in slots if s["time"] == key), None)
        if match is None:
            errors.append(_error("slot_unavailable", "That pickup slot is no longer offered."))
            suggestions["slot"] = next_available_slot(slots)
        elif match["full"]:
            errors.append(_error("slot_full", f"Slot {match['label']} is full.", slot=match["label"]))
            suggestions["slot"] = next_available_slot(slots, after=match["time"])
        slot["time"] = key
    elif slot.get("type") != "asap":
        errors.append(_error("invalid_slot", "Pick ASAP or a scheduled slot."))

    if suggestions.get("slot") is None:
        suggestions.pop("slot", None)
    if any(error["code"] in ("item_sold_out", "insufficient_stock", "stall_paused") for error in errors):
        alt = alternative_stall(stall_id, orders, settings, [line["item_id"] for line in priced] or [])
        if alt:
            suggestions["stall"] = alt

    subtotal = sum(line["price"] * line["qty"] for line in priced)
    return {
        "ok": not errors,
        "errors": errors,
        "suggestions": suggestions,
        "pricedItems": priced,
        "subtotal": subtotal,
        "slot": slot,
        "payment": payment,
    }


# --------------------------------------------------------------------------- order building
def new_order_id() -> str:
    return uuid.uuid4().hex


def token_for(stall_id: str, seq: int) -> str:
    return f"{STALLS[stall_id]['prefix']}-{seq}"


def build_order(
    *,
    stall_id: str,
    seq: int,
    draft: dict,
    priced_items: list[dict],
    subtotal: int,
    slot: dict,
    payment: dict,
    now: dt.datetime,
    orders: list[dict],
) -> dict[str, Any]:
    stall = STALLS[stall_id]
    method = payment.get("method", "upi")
    delay = int((draft.get("settings") or {}).get("delay_minutes", 0))
    if slot.get("type") == "scheduled":
        eta = parse(slot["time"])
    else:
        eta = eta_for(stall_id, priced_items, orders, now, delay)
    created = iso_of(now)
    status = "received" if method == "cash" else "payment_processing"
    payment_status = "pending" if method == "cash" else "processing"
    token = token_for(stall_id, seq)
    order = {
        "id": new_order_id(),
        "token": token,
        "stall_id": stall_id,
        "stall_name": stall["name"],
        "counter": stall["counter"],
        "student_id": draft.get("studentId") or draft.get("student_id") or "demo-student",
        "student_name": draft.get("studentName") or draft.get("student_name") or "Student",
        "items": priced_items,
        "subtotal": subtotal,
        "fee": 0,
        "total": subtotal,
        "slot": {"type": slot.get("type", "asap"), "time": slot.get("time") if slot.get("type") == "scheduled" else None,
                 "label": slot_label(slot["time"]) if slot.get("type") == "scheduled" else "ASAP"},
        "payment": {
            "method": method,
            "status": payment_status,
            "ref": f"DEMO-{seq}{now.strftime('%H%M%S')}",
            "attempts": [{"at": created, "result": "processing" if method != "cash" else "cash_pending"}],
        },
        "status": status,
        "notes": (draft.get("notes") or "").strip(),
        "delay_minutes": 0,
        "created_at": created,
        "updated_at": created,
        "eta_at": iso_of(eta),
        "history": [{"status": status, "at": created, "by": "student"}],
        "idempotency_key": draft.get("idempotencyKey") or draft.get("idempotency_key"),
        "verify_attempts": [],
    }
    return order


# --------------------------------------------------------------------------- transitions
ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "payment_processing": {"payment_failed", "received", "rejected"},
    "payment_failed": {"payment_processing", "received", "rejected"},
    "received": {"accepted", "rejected", "no_show"},
    "accepted": {"preparing", "rejected", "no_show"},
    "preparing": {"ready", "no_show"},
    "ready": {"collected", "no_show"},
    "collected": set(),
    "rejected": set(),
    "no_show": set(),
}

VENDOR_ACTIONS = {
    "accepted": {"from": ("received",), "label": "Accepted"},
    "preparing": {"from": ("accepted",), "label": "Preparing"},
    "ready": {"from": ("preparing",), "label": "Ready for pickup"},
    "no_show": {"from": ("received", "accepted", "preparing", "ready"), "label": "No show"},
    "rejected": {"from": ("received", "accepted", "preparing"), "label": "Rejected"},
}


def can_transition(current: str, target: str) -> bool:
    return target in ALLOWED_TRANSITIONS.get(current, set())


def transition(
    order: dict,
    target: str,
    *,
    now: dt.datetime,
    by: str = "vendor",
    note: str | None = None,
    extra: dict | None = None,
) -> dict:
    if not can_transition(order["status"], target):
        raise ValueError(f"Cannot move {order['token']} from {order['status']} to {target}")
    updated = dict(order)
    updated.update(extra or {})
    updated["status"] = target
    updated["updated_at"] = iso_of(now)
    updated["history"] = list(order.get("history", [])) + [{"status": target, "at": iso_of(now), "by": by, "note": note}]
    if target == "collected":
        updated["collected_at"] = iso_of(now)
    if target == "no_show":
        updated["no_show_at"] = iso_of(now)
    if target == "rejected":
        updated["reject_reason"] = note or "Rejected by the stall"
    return updated


def apply_payment(order: dict, outcome: str, *, now: dt.datetime, method: str | None = None) -> dict:
    """Simulated gateway callback. Outcome: success | failure | cash."""
    if order["status"] in FINISHED:
        raise ValueError("This order is already closed.")
    if outcome not in ("success", "failure", "cash"):
        raise ValueError("Unknown payment outcome")
    payment = dict(order.get("payment", {}))
    attempts = list(payment.get("attempts", []))
    at = iso_of(now)
    if outcome == "failure":
        attempts.append({"at": at, "result": "failed"})
        payment.update({"status": "failed", "attempts": attempts})
        return transition(order, "payment_failed", now=now, by="student", note="Payment declined", extra={"payment": payment})
    if outcome == "cash":
        attempts.append({"at": at, "result": "cash_pending"})
        payment.update({"method": "cash", "status": "pending", "attempts": attempts})
        target = "received" if order["status"] in ("payment_processing", "payment_failed") else order["status"]
        return transition(order, target, now=now, by="student", note="Cash fallback selected", extra={"payment": payment})
    attempts.append({"at": at, "result": "paid"})
    payment.update({"status": "paid", "attempts": attempts})
    if method:
        payment["method"] = method
    target = "received" if order["status"] in ("payment_processing", "payment_failed") else order["status"]
    return transition(order, target, now=now, by="student", note="Payment approved", extra={"payment": payment})


def verify_handover(order: dict, token: str, *, by: str) -> dict:
    """Describe what would happen if the vendor handed this order over."""
    if order["token"] != token:
        return {"result": "token_mismatch", "message": "This token belongs to a different order."}
    if order["status"] == "collected":
        return {"result": "duplicate", "message": "Already collected. Do not hand over again."}
    if order["status"] == "rejected":
        return {"result": "rejected", "message": "This order was rejected."}
    if order["status"] == "no_show":
        return {"result": "no_show", "message": "Marked as a no-show. Ask a supervisor before handing over."}
    if order["status"] != "ready":
        return {"result": "not_ready", "message": "Not ready yet. Ask the student to wait."}
    return {"result": "ok", "message": "Token verified. Hand over the order."}


def record_verify_attempt(order: dict, token: str, result: str, *, now: dt.datetime, by: str) -> dict:
    attempts = list(order.get("verify_attempts", []))
    attempts.append({"at": iso_of(now), "token": token, "result": result, "by": by})
    updated = dict(order)
    updated["verify_attempts"] = attempts[-20:]
    return updated


def pickup_sort_key(order: dict) -> str:
    """Vendor queue ordering: earliest pickup commitment first."""
    slot = order.get("slot") or {}
    return slot.get("time") or order.get("eta_at") or order.get("created_at") or ""


def vendor_queue(orders: list[dict], stall_id: str) -> list[dict]:
    rows = [o for o in orders if o.get("stall_id") == stall_id and o.get("status") not in ("payment_processing", "payment_failed", "rejected", "no_show", "collected")]
    return sorted(rows, key=lambda o: (pickup_sort_key(o), o.get("created_at", "")))
