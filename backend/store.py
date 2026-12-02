"""Persistence for SmartBite orders.

Two interchangeable stores: `MemoryStore` (tests, local demo, no database) and
`MongoStore` (Render + Atlas). Both keep token sequences atomic so two students
can never receive the same token.
"""

from __future__ import annotations

import asyncio
import copy
from typing import Any

from pymongo import ASCENDING, ReturnDocument

try:  # launched as `backend.store`
    from backend import orders_domain as domain
except ModuleNotFoundError:  # launched from inside backend/
    import orders_domain as domain


class MemoryStore:
    """Process-local store. Good enough for tests and single-instance demos."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._orders: dict[str, dict] = {}
        self._seq: dict[str, int] = dict(domain.TOKEN_START)
        self._settings: dict[str, dict] = {}
        self._items: dict[str, dict[str, dict]] = {}
        self._seen_keys: dict[str, str] = {}

    async def list_orders(self) -> list[dict]:
        async with self._lock:
            rows = [copy.deepcopy(o) for o in self._orders.values()]
        return sorted(rows, key=lambda o: o.get("created_at", ""), reverse=True)

    async def get_order(self, order_id: str) -> dict | None:
        async with self._lock:
            order = self._orders.get(order_id)
            return copy.deepcopy(order) if order else None

    async def get_by_token(self, stall_id: str, token: str) -> dict | None:
        async with self._lock:
            for order in self._orders.values():
                if order.get("stall_id") == stall_id and order.get("token") == token:
                    return copy.deepcopy(order)
        return None

    async def get_by_idempotency_key(self, key: str) -> dict | None:
        async with self._lock:
            order_id = self._seen_keys.get(key)
            order = self._orders.get(order_id) if order_id else None
            return copy.deepcopy(order) if order else None

    async def save_order(self, order: dict) -> dict:
        async with self._lock:
            self._orders[order["id"]] = copy.deepcopy(order)
            if order.get("idempotency_key"):
                self._seen_keys[order["idempotency_key"]] = order["id"]
            return copy.deepcopy(order)

    async def next_token_seq(self, stall_id: str) -> int:
        async with self._lock:
            self._seq[stall_id] = self._seq.get(stall_id, 100) + 1
            return self._seq[stall_id]

    async def get_settings(self, stall_id: str) -> dict:
        async with self._lock:
            return copy.deepcopy(self._settings.get(stall_id, {}))

    async def all_settings(self) -> dict[str, dict]:
        async with self._lock:
            return copy.deepcopy(self._settings)

    async def save_settings(self, stall_id: str, patch: dict) -> dict:
        async with self._lock:
            merged = {**self._settings.get(stall_id, {}), **patch}
            self._settings[stall_id] = merged
            return copy.deepcopy(merged)

    async def menu_overrides(self, stall_id: str) -> dict[str, dict]:
        async with self._lock:
            return copy.deepcopy(self._items.get(stall_id, {}))

    async def update_item(self, stall_id: str, item_id: str, patch: dict) -> dict:
        async with self._lock:
            base = dict(self._items.get(stall_id, {}))
            current = dict(base.get(item_id, {}))
            current.update(patch)
            base[item_id] = current
            self._items[stall_id] = base
            return copy.deepcopy(current)

    async def deduct_stock(self, stall_id: str, lines: list[dict]) -> dict[str, dict]:
        """Atomically take stock for the given lines; raises ValueError when short."""
        async with self._lock:
            menu = {item["id"]: dict(item) for item in domain.STALLS[stall_id]["menu"]}
            overrides = self._items.get(stall_id, {})
            for item_id, patch in overrides.items():
                if item_id in menu:
                    menu[item_id].update({k: v for k, v in patch.items() if k in ("stock", "available", "price")})
            changed: dict[str, dict] = {}
            for line in lines:
                item = menu.get(line["item_id"])
                if item is None:
                    raise ValueError("unknown item")
                if not item.get("available", True) or item["stock"] < line["qty"]:
                    raise ValueError(f"{item['name']} is sold out")
                changed[line["item_id"]] = {"stock": item["stock"] - line["qty"],
                                            "available": item["stock"] - line["qty"] > 0 and item.get("available", True)}
            base = dict(self._items.get(stall_id, {}))
            for item_id, patch in changed.items():
                base[item_id] = {**base.get(item_id, {}), **patch}
            self._items[stall_id] = base
            return copy.deepcopy(changed)

    async def restore_stock(self, stall_id: str, lines: list[dict]) -> None:
        async with self._lock:
            overrides = self._items.get(stall_id, {})
            menu = {item["id"]: dict(item) for item in domain.STALLS[stall_id]["menu"]}
            for item_id, patch in overrides.items():
                if item_id in menu:
                    menu[item_id].update({k: v for k, v in patch.items() if k in ("stock", "available")})
            base = dict(overrides)
            for line in lines:
                item = menu.get(line["item_id"])
                if item is None:
                    continue
                stock = item["stock"] + line["qty"]
                base[line["item_id"]] = {**base.get(line["item_id"], {}), "stock": stock, "available": True}
            self._items[stall_id] = base


class MongoStore(MemoryStore):
    """Mongo-backed store: identical interface, plus atomic `$inc` token sequences."""

    def __init__(self, db) -> None:
        super().__init__()
        self.db = db
        self.orders = db.orders
        self.counters = db.counters
        self.settings_coll = db.stall_settings
        self.items_coll = db.menu_items

    async def ensure_indexes(self) -> None:
        try:
            await self.orders.create_indexes([
                __import__("pymongo").IndexModel([("idempotency_key", ASCENDING)], name="idem", unique=True, sparse=True),
                __import__("pymongo").IndexModel([("stall_id", ASCENDING), ("token", ASCENDING)], name="stall_token", unique=True),
                __import__("pymongo").IndexModel([("stall_id", ASCENDING), ("status", ASCENDING)], name="stall_status"),
            ])
        except Exception:  # pragma: no cover - index races are non-fatal
            pass

    async def list_orders(self) -> list[dict]:
        rows = await self.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(2000)
        return rows

    async def get_order(self, order_id: str) -> dict | None:
        return await self.orders.find_one({"id": order_id}, {"_id": 0})

    async def get_by_token(self, stall_id: str, token: str) -> dict | None:
        return await self.orders.find_one({"stall_id": stall_id, "token": token}, {"_id": 0})

    async def get_by_idempotency_key(self, key: str) -> dict | None:
        return await self.orders.find_one({"idempotency_key": key}, {"_id": 0})

    async def save_order(self, order: dict) -> dict:
        try:
            await self.orders.update_one({"id": order["id"]}, {"$set": order}, upsert=True)
        except Exception as exc:  # duplicate idempotency key loses the race
            if "duplicate key" in str(exc).lower() and order.get("idempotency_key"):
                existing = await self.get_by_idempotency_key(order["idempotency_key"])
                if existing:
                    return existing
            raise
        return order

    async def next_token_seq(self, stall_id: str) -> int:
        doc = await self.counters.find_one_and_update(
            {"_id": f"token:{stall_id}"},
            {"$inc": {"seq": 1}, "$setOnInsert": {"start": domain.TOKEN_START.get(stall_id, 100)}},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return int(doc["seq"]) + int(doc.get("start", 100))

    async def get_settings(self, stall_id: str) -> dict:
        doc = await self.settings_coll.find_one({"_id": stall_id})
        return {k: v for k, v in (doc or {}).items() if k != "_id"}

    async def all_settings(self) -> dict[str, dict]:
        rows = await self.settings_coll.find({}).to_list(50)
        return {row["_id"]: {k: v for k, v in row.items() if k != "_id"} for row in rows}

    async def save_settings(self, stall_id: str, patch: dict) -> dict:
        doc = await self.settings_coll.find_one_and_update(
            {"_id": stall_id}, {"$set": patch}, upsert=True, return_document=ReturnDocument.AFTER)
        return {k: v for k, v in doc.items() if k != "_id"}

    async def menu_overrides(self, stall_id: str) -> dict[str, dict]:
        rows = await self.items_coll.find({"stall_id": stall_id}).to_list(200)
        return {row["item_id"]: {k: v for k, v in row.items() if k not in ("_id", "stall_id", "item_id")} for row in rows}

    async def update_item(self, stall_id: str, item_id: str, patch: dict) -> dict:
        doc = await self.items_coll.find_one_and_update(
            {"stall_id": stall_id, "item_id": item_id},
            {"$set": patch},
            upsert=True,
            return_document=ReturnDocument.AFTER,
        )
        return {k: v for k, v in doc.items() if k not in ("_id", "stall_id", "item_id")}

    async def deduct_stock(self, stall_id: str, lines: list[dict]) -> dict[str, dict]:
        # Menu overrides are read + written under a per-stall lock; order volume per
        # stall is small and tokens stay unique thanks to the atomic counter.
        async with self._lock:
            menu = {item["id"]: dict(item) for item in domain.STALLS[stall_id]["menu"]}
            for item_id, patch in (await self.menu_overrides(stall_id)).items():
                if item_id in menu:
                    menu[item_id].update({k: v for k, v in patch.items() if k in ("stock", "available", "price")})
            changed: dict[str, dict] = {}
            for line in lines:
                item = menu.get(line["item_id"])
                if item is None:
                    raise ValueError("unknown item")
                if not item.get("available", True) or item["stock"] < line["qty"]:
                    raise ValueError(f"{item['name']} is sold out")
                changed[line["item_id"]] = {"stock": item["stock"] - line["qty"],
                                            "available": item["stock"] - line["qty"] > 0 and item.get("available", True)}
            for item_id, patch in changed.items():
                await self.update_item(stall_id, item_id, patch)
            return changed

    async def restore_stock(self, stall_id: str, lines: list[dict]) -> None:
        async with self._lock:
            menu = {item["id"]: dict(item) for item in domain.STALLS[stall_id]["menu"]}
            overrides = await self.menu_overrides(stall_id)
            for item_id, patch in overrides.items():
                if item_id in menu:
                    menu[item_id].update({k: v for k, v in patch.items() if k in ("stock", "available")})
            for line in lines:
                item = menu.get(line["item_id"])
                if item is None:
                    continue
                await self.update_item(stall_id, line["item_id"],
                                       {"stock": item["stock"] + line["qty"], "available": True})


def merged_menu(stall_id: str, overrides: dict[str, dict]) -> list[dict[str, Any]]:
    """Live menu = static catalog + vendor stock/availability/price edits."""
    rows = []
    for item in domain.STALLS[stall_id]["menu"]:
        row = dict(item)
        patch = overrides.get(item["id"], {})
        for key in ("stock", "available", "price"):
            if key in patch:
                row[key] = patch[key]
        row.setdefault("available", True)
        if row.get("stock", 0) <= 0:
            row["available"] = False
        rows.append(row)
    return rows
