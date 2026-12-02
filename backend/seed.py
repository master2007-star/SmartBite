"""Demo seed for the public SmartBite demo (works with or without a database).

Keeps the vendor console and the student's "active order" populated right after a
deploy, and reproduces the reference sample token A-128 from the design brief.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

try:
    from backend import orders_domain as domain
except ModuleNotFoundError:
    import orders_domain as domain

NAMES = ["Priya Sharma", "Arjun Mehta", "Sneha Reddy", "Karan Singh", "Ananya Iyer", "Rohit Gupta"]


def _line(stall_id: str, item_id: str, qty: int = 1) -> dict:
    item = next(i for i in domain.STALLS[stall_id]["menu"] if i["id"] == item_id)
    return {"item_id": item_id, "name": item["name"], "price": item["price"], "qty": qty}


def seed_orders(now: dt.datetime | None = None) -> list[dict[str, Any]]:
    """Deterministic demo history + active queue for stall `ccc`."""
    now = now or dt.datetime.now(dt.timezone.utc)

    def minutes_ago(minutes: int) -> dt.datetime:
        return now - dt.timedelta(minutes=minutes)

    def make(token: str, seq: int, student: str, items: list[dict], status: str, created: dt.datetime,
             method: str = "upi", payment: str = "paid", extra: dict | None = None) -> dict:
        created_iso = domain.iso_of(created)
        history = [{"status": "received", "at": created_iso, "by": "student"}]
        chain = ["accepted", "preparing", "ready", "collected"]
        if status in chain:
            for index, step in enumerate(chain[: chain.index(status) + 1], start=1):
                history.append({"status": step, "at": domain.iso_of(created + dt.timedelta(minutes=index * 2)), "by": "vendor"})
        order = {
            "id": f"seed-{token}",
            "token": token,
            "stall_id": "ccc",
            "stall_name": domain.STALLS["ccc"]["name"],
            "counter": domain.STALLS["ccc"]["counter"],
            "student_id": f"sample-{seq % len(NAMES)}",
            "student_name": student,
            "items": items,
            "subtotal": sum(i["price"] * i["qty"] for i in items),
            "fee": 0,
            "total": sum(i["price"] * i["qty"] for i in items),
            "slot": {"type": "asap", "time": None, "label": "ASAP"},
            "payment": {"method": method, "status": payment, "ref": f"DEMO-{token.replace('-', '')}", "attempts": []},
            "status": status,
            "notes": "",
            "delay_minutes": 0,
            "created_at": created_iso,
            "updated_at": history[-1]["at"],
            "eta_at": domain.iso_of(created + dt.timedelta(minutes=12)),
            "history": history,
            "version": len(history),
            "sample": True,
        }
        order.update(extra or {})
        return order

    return [
        make("A-123", 123, NAMES[3], [_line("ccc", "paneer-rice-bowl")], "collected", minutes_ago(40)),
        make("A-124", 124, NAMES[2], [_line("ccc", "veg-sandwich", 2)], "ready", minutes_ago(14)),
        make("A-125", 125, NAMES[4], [_line("ccc", "paneer-rice-bowl"), _line("ccc", "veg-sandwich")], "preparing", minutes_ago(10), method="card"),
        make("A-126", 126, NAMES[0], [_line("ccc", "masala-dosa", 2)], "accepted", minutes_ago(6)),
        make("A-127", 127, NAMES[1], [_line("ccc", "veg-sandwich"), _line("ccc", "paneer-rice-bowl")], "received", minutes_ago(2), method="cash", payment="pending"),
        make("A-128", 128, "Rahul Verma", [_line("ccc", "masala-dosa"), _line("ccc", "veg-sandwich")], "preparing", minutes_ago(5),
             extra={"eta_at": domain.iso_of(now + dt.timedelta(minutes=9))}),
    ]


async def seed_if_empty(store) -> None:
    existing = await store.list_orders()
    if existing:
        return
    for order in seed_orders():
        await store.save_order(order)
