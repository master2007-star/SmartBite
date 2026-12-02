"""SmartBite V3 HTTP API: discovery, checkout, payments, order tracking and the vendor console.

Identity
--------
* Signed-in Clerk user -> role and id come from Mongo (`member_lookup`), so a student
  can never call a vendor-only endpoint.
* Demo mode (`DEMO_MODE`, on by default so the public demo works without signing in):
  unauthenticated callers identify themselves with `X-SmartBite-Role` and
  `X-SmartBite-Student` / `X-SmartBite-Stall` headers.
"""

from __future__ import annotations

import asyncio
import datetime as dt
from collections import defaultdict
from typing import Any, Callable

from fastapi import APIRouter, Body, Header, HTTPException, Query, Request

try:  # launched as backend.orders_api
    from backend import orders_domain as domain
    from backend.store import merged_menu
except ModuleNotFoundError:  # launched from inside backend/
    import orders_domain as domain
    from store import merged_menu

VENDOR_ROLES = ("vendor", "admin")


# --------------------------------------------------------------------------- serialisation
def _camel_order(order: dict) -> dict:
    """API boundary: snake_case storage -> camelCase JSON used by the frontend."""
    payment = dict(order.get("payment") or {})
    slot = dict(order.get("slot") or {})
    return {
        "id": order["id"],
        "token": order["token"],
        "stallId": order.get("stall_id"),
        "stallName": order.get("stall_name"),
        "counter": order.get("counter"),
        "studentId": order.get("student_id"),
        "studentName": order.get("student_name"),
        "items": [{"itemId": line["item_id"], "name": line["name"], "price": line["price"], "qty": line["qty"]}
                  for line in order.get("items", [])],
        "subtotal": order.get("subtotal", 0),
        "total": order.get("total", 0),
        "slot": {"type": slot.get("type", "asap"), "time": slot.get("time"), "label": slot.get("label", "ASAP")},
        "payment": {
            "method": payment.get("method", "upi"),
            "status": payment.get("status", "pending"),
            "ref": payment.get("ref", ""),
            "attempts": payment.get("attempts", []),
        },
        "status": order.get("status"),
        "notes": order.get("notes", ""),
        "delayMinutes": order.get("delay_minutes", 0),
        "createdAt": order.get("created_at"),
        "updatedAt": order.get("updated_at"),
        "etaAt": order.get("eta_at"),
        "collectedAt": order.get("collected_at"),
        "noShowAt": order.get("no_show_at"),
        "rejectReason": order.get("reject_reason"),
        "history": order.get("history", []),
        "issue": order.get("issue"),
        "version": order.get("version", len(order.get("history", []))),
        "sample": bool(order.get("sample")),
    }


def _camel_stall(view: dict, overrides: dict[str, dict]) -> dict:
    menu = merged_menu(view["id"], overrides)
    return {
        "id": view["id"],
        "name": view["name"],
        "counter": view["counter"],
        "location": view["location"],
        "hours": view["hours"],
        "accepting": view["accepting"],
        "wait": view["wait"],
        "menu": [{
            "id": item["id"],
            "name": item["name"],
            "price": item["price"],
            "category": item.get("category", "Meals"),
            "prepMins": item.get("prep_minutes", 5),
            "stock": item.get("stock", 0),
            "available": bool(item.get("available", True)),
            "soldOut": not bool(item.get("available", True)),
            "veg": item.get("veg", True),
            "desc": item.get("desc", ""),
            "image": item.get("image", ""),
            "imageAlt": item.get("imageAlt", item["name"]),
        } for item in menu],
    }


def _checkout_payload(result: dict) -> dict:
    return {
        "ok": result["ok"],
        "errors": result["errors"],
        "suggestions": result.get("suggestions", {}),
        "subtotal": result.get("subtotal", 0),
        "items": [{"itemId": line["item_id"], "name": line["name"], "price": line["price"], "qty": line["qty"]}
                  for line in result.get("pricedItems", [])],
        "slot": result.get("slot"),
    }


class OrdersApi:
    def __init__(self, store, member_lookup: Callable | None = None, demo_mode: bool = False) -> None:
        self.store = store
        self.member_lookup = member_lookup
        self.demo_mode = demo_mode
        self._create_lock = asyncio.Lock()
        self.router = APIRouter(prefix="/api")
        self._routes()

    # ------------------------------------------------------------------ identity
    async def viewer(self, request: Request) -> dict:
        """Resolve who is calling: {role, studentId, name, stallId}."""
        role = (request.headers.get("x-smartbite-role") or "student").strip().lower()
        student_id = (request.headers.get("x-smartbite-student") or "demo-student").strip() or "demo-student"
        name = (request.headers.get("x-smartbite-name") or "Rahul Verma").strip() or "Rahul Verma"
        stall_id = (request.headers.get("x-smartbite-stall") or "ccc").strip() or "ccc"

        if self.member_lookup is not None:
            try:
                member = await self.member_lookup(request)
            except Exception:
                member = None
            if member:
                role = member.get("role") or "student"
                student_id = member.get("user_id") or student_id
                name = member.get("name") or member.get("email") or name
                assigned_stall = (member.get("stall_id") or "ccc") if role == "vendor" else stall_id
                return {"role": role, "studentId": student_id, "name": name, "stallId": assigned_stall, "authed": True}
            if not self.demo_mode:
                raise HTTPException(status_code=401, detail="Not signed in")
        if not self.demo_mode:
            raise HTTPException(status_code=401, detail="Not signed in")
        if role not in ("student", *VENDOR_ROLES):
            role = "student"
        return {"role": role, "studentId": student_id, "name": name, "stallId": stall_id, "authed": False}

    @staticmethod
    def require_vendor(viewer: dict) -> None:
        if viewer["role"] not in VENDOR_ROLES:
            raise HTTPException(status_code=403, detail="Only the stall vendor can do this")

    @staticmethod
    def _vendor_stall(viewer: dict, requested: str | None = None) -> str:
        if viewer["role"] == "vendor" and viewer.get("authed"):
            assigned = viewer.get("stallId") or "ccc"
            if requested and requested != assigned:
                raise HTTPException(status_code=403, detail="You can only access your assigned stall")
            return assigned
        target = requested or viewer.get("stallId") or "ccc"
        if target not in domain.STALLS:
            raise HTTPException(status_code=404, detail="Unknown stall")
        return target

    # ------------------------------------------------------------------ helpers
    @staticmethod
    def _now() -> dt.datetime:
        return dt.datetime.now(dt.timezone.utc)

    async def _orders(self) -> list[dict]:
        return await self.store.list_orders()

    async def _settings(self) -> dict[str, dict]:
        return await self.store.all_settings()

    async def _slots(self, orders: list[dict], stall_id: str, now: dt.datetime) -> list[dict]:
        return domain.available_slots(orders, stall_id, now)

    async def _catalog(self, stall_id: str | None = None) -> dict:
        orders = await self._orders()
        settings = await self._settings()
        now = self._now()
        ids = [stall_id] if stall_id else list(domain.STALLS)
        stalls = []
        for key in ids:
            if key not in domain.STALLS:
                raise HTTPException(status_code=404, detail="Unknown stall")
            overrides = await self.store.menu_overrides(key)
            stalls.append(_camel_stall(domain.stall_view(key, orders, settings.get(key), now), overrides))
        payload: dict[str, Any] = {"stalls": stalls, "stallId": stall_id or stalls[0]["id"], "serverTime": domain.now_iso()}
        target = stall_id or stalls[0]["id"]
        payload["slots"] = await self._slots(orders, target, now)
        payload["kitchen"] = domain.kitchen_load(orders, target)
        return payload

    def _visible(self, order: dict, viewer: dict) -> bool:
        if viewer["role"] in VENDOR_ROLES:
            return True
        return order.get("student_id") == viewer["studentId"]

    # ------------------------------------------------------------------ routes
    def _routes(self) -> None:
        r = self.router

        @r.get("/health")
        async def health():
            return {"status": "ok", "service": "SmartBite API", "version": "3.0"}

        @r.get("/catalog")
        async def catalog(request: Request, stallId: str | None = Query(None)):
            await self.viewer(request)
            return await self._catalog(stallId)

        @r.get("/stalls/{stall_id}/slots")
        async def slots(stall_id: str, request: Request):
            await self.viewer(request)
            if stall_id not in domain.STALLS:
                raise HTTPException(status_code=404, detail="Unknown stall")
            orders = await self._orders()
            now = self._now()
            return {"slots": await self._slots(orders, stall_id, now), "kitchen": domain.kitchen_load(orders, stall_id)}

        @r.post("/checkout/validate")
        async def validate_checkout(request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            stall_id = body.get("stallId") or viewer["stallId"]
            if stall_id not in domain.STALLS:
                raise HTTPException(status_code=404, detail="Unknown stall")
            orders = await self._orders()
            settings = await self._settings()
            now = self._now()
            slots = await self._slots(orders, stall_id, now)
            result = domain.validate_checkout(
                stall_id=stall_id, orders=orders, settings=settings.get(stall_id) or {},
                slots=slots, draft={**body, "items": body.get("items") or []}, now=now)
            result["slots"] = slots
            return _checkout_payload(result) | {"slots": slots}

        @r.post("/orders")
        async def create_order(request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            stall_id = body.get("stallId") or viewer["stallId"]
            if stall_id not in domain.STALLS:
                raise HTTPException(status_code=404, detail="Unknown stall")
            idem = (body.get("idempotencyKey") or "").strip()

            async with self._create_lock:
                if idem:
                    existing = await self.store.get_by_idempotency_key(idem)
                    if existing:
                        return {"order": _camel_order(existing), "duplicate": True}

                orders = await self._orders()
                settings = (await self._settings()).get(stall_id) or {}
                now = self._now()
                slots = await self._slots(orders, stall_id, now)

                # Double-tap guard: same student + same stall + same basket + same slot in 45s.
                fingerprint = self._fingerprint(viewer, stall_id, body)
                twin = next((o for o in orders
                             if o.get("fingerprint") == fingerprint
                             and o.get("status") not in domain.FINISHED
                             and (now - domain.parse(o["created_at"])).total_seconds() < 45), None)
                if twin:
                    return {"order": _camel_order(twin), "duplicate": True}

                draft = {
                    "studentId": viewer["studentId"],
                    "studentName": viewer["name"],
                    "items": body.get("items") or [],
                    "notes": body.get("notes") or "",
                    "slot": body.get("slot") or {"type": "asap"},
                    "payment": body.get("payment") or {"method": "upi"},
                    "idempotencyKey": idem or None,
                }
                result = domain.validate_checkout(
                    stall_id=stall_id, orders=orders, settings=settings, slots=slots, draft=draft, now=now)
                if not result["ok"]:
                    return {"ok": False, "errors": result["errors"], "suggestions": result["suggestions"],
                            "slots": slots, "duplicate": False}

                try:
                    await self.store.deduct_stock(stall_id, result["pricedItems"])
                except ValueError as exc:
                    return {"ok": False, "duplicate": False,
                            "errors": [{"code": "item_sold_out", "message": str(exc)}],
                            "suggestions": {}, "slots": slots}

                seq = await self.store.next_token_seq(stall_id)
                order = domain.build_order(
                    stall_id=stall_id, seq=seq, draft=draft, priced_items=result["pricedItems"],
                    subtotal=result["subtotal"], slot=result["slot"], payment=result["payment"],
                    now=now, orders=orders,
                )
                order["fingerprint"] = fingerprint
                saved = await self.store.save_order(order)
                return {"order": _camel_order(saved), "duplicate": False,
                        "checkout": _checkout_payload({**result, "ok": True})}

        @r.get("/orders")
        async def list_orders(request: Request, stallId: str | None = Query(None), status: str | None = Query(None)):
            viewer = await self.viewer(request)
            rows = await self._orders()
            if viewer["role"] not in VENDOR_ROLES:
                rows = [o for o in rows if o.get("student_id") == viewer["studentId"]]
            elif stallId:
                rows = [o for o in rows if o.get("stall_id") == stallId]
            if status:
                wanted = set(status.split(","))
                rows = [o for o in rows if o.get("status") in wanted]
            return {"orders": [_camel_order(o) for o in rows], "serverTime": domain.now_iso()}

        @r.get("/orders/{order_id}")
        async def get_order(order_id: str, request: Request):
            viewer = await self.viewer(request)
            order = await self.store.get_order(order_id)
            if order is None or not self._visible(order, viewer):
                raise HTTPException(status_code=404, detail="Order not found")
            return {"order": _camel_order(order)}

        @r.get("/orders/{order_id}/pickup")
        async def pickup_card(order_id: str, request: Request):
            viewer = await self.viewer(request)
            order = await self.store.get_order(order_id)
            if order is None or not self._visible(order, viewer):
                raise HTTPException(status_code=404, detail="Order not found")
            return {
                "token": order["token"],
                "counter": order["counter"],
                "stallName": order["stall_name"],
                "status": order["status"],
                "code": f"SMARTBITE:{order['token']}:{order['id']}",
                "canCollect": order["status"] == "ready",
                "collectedBy": "vendor",
            }

        @r.post("/orders/{order_id}/payment")
        async def payment(order_id: str, request: Request, body: dict = Body(default={})):
            viewer = await self.viewer(request)
            order = await self.store.get_order(order_id)
            if order is None or not self._visible(order, viewer):
                raise HTTPException(status_code=404, detail="Order not found")
            outcome = (body.get("outcome") or "success").lower()
            async with self._create_lock:
                order = await self.store.get_order(order_id)
                if order["payment"].get("status") == "paid" and outcome != "failure":
                    return {"order": _camel_order(order), "duplicate": True}
                if order["status"] in ("accepted", "preparing", "ready", "collected"):
                    return {"order": _camel_order(order), "duplicate": True}
                now = self._now()
                try:
                    updated = domain.apply_payment(order, outcome, now=now, method=body.get("method"))
                except ValueError as exc:
                    raise HTTPException(status_code=409, detail=str(exc))
                if outcome == "success":
                    # Revalidate the reservation: stock may have gone while retrying.
                    stall_id = order["stall_id"]
                    if order.get("stock_released"):
                        try:
                            await self.store.deduct_stock(stall_id, [{"item_id": i["item_id"], "qty": i["qty"]} for i in order["items"]])
                        except ValueError as exc:
                            raise HTTPException(status_code=409, detail=f"{exc}. Please edit your cart.")
                        updated["stock_released"] = False
                    slots = await self._slots(await self._orders(), stall_id, now)
                    if updated["slot"]["type"] == "scheduled":
                        match = next((s for s in slots if s["time"] == updated["slot"]["time"]), None)
                        if match is None or match["full"]:
                            suggestion = domain.next_available_slot(slots)
                            raise HTTPException(status_code=409, detail={
                                "code": "slot_full",
                                "message": f"Slot {updated['slot']['label']} filled up while you were paying.",
                                "suggestion": suggestion,
                                "slots": slots,
                            })
                saved = await self.store.save_order(updated)
                return {"order": _camel_order(saved), "duplicate": False}

        @r.post("/orders/{order_id}/accept")
        async def accept(order_id: str, request: Request, body: dict = Body(default={})):
            return await self._vendor_transition(request, order_id, "accepted", body)

        @r.post("/orders/{order_id}/reject")
        async def reject(order_id: str, request: Request, body: dict = Body(default={})):
            reason = (body.get("reason") or "").strip()
            if not reason:
                raise HTTPException(status_code=422, detail="A rejection reason is required")
            return await self._vendor_transition(request, order_id, "rejected", body, note=reason)

        @r.post("/orders/{order_id}/preparing")
        async def preparing(order_id: str, request: Request, body: dict = Body(default={})):
            return await self._vendor_transition(request, order_id, "preparing", body)

        @r.post("/orders/{order_id}/ready")
        async def ready(order_id: str, request: Request, body: dict = Body(default={})):
            return await self._vendor_transition(request, order_id, "ready", body)

        @r.post("/orders/{order_id}/no-show")
        async def no_show(order_id: str, request: Request, body: dict = Body(default={})):
            return await self._vendor_transition(request, order_id, "no_show", body,
                                                 note=(body.get("reason") or "Student did not collect in time"))

        @r.post("/orders/{order_id}/collect")
        async def collect(order_id: str, request: Request, body: dict = Body(default={})):
            """Vendor-only. Students must not be able to mark an order collected."""
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            order = await self.store.get_order(order_id)
            if order is None:
                raise HTTPException(status_code=404, detail="Order not found")
            token = (body.get("token") or order["token"]).strip().upper()
            if token != order["token"]:
                raise HTTPException(status_code=409, detail="Token does not match this order")
            return await self._do_collect(order, viewer, body)

        @r.post("/orders/{order_id}/delay")
        async def delay(order_id: str, request: Request, body: dict = Body(default={})):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            order = await self.store.get_order(order_id)
            if order is None:
                raise HTTPException(status_code=404, detail="Order not found")
            minutes = int(body.get("minutes") or 5)
            if minutes <= 0 or minutes > 60:
                raise HTTPException(status_code=422, detail="Delay must be 1-60 minutes")
            now = self._now()
            updated = dict(order)
            updated["delay_minutes"] = order.get("delay_minutes", 0) + minutes
            updated["eta_at"] = domain.iso_of(domain.parse(order["eta_at"]) + dt.timedelta(minutes=minutes))
            updated["updated_at"] = domain.iso_of(now)
            updated["history"] = list(order["history"]) + [{
                "status": "delayed", "at": domain.iso_of(now), "by": "vendor",
                "note": f"+{minutes} min{(' · ' + body['reason']) if body.get('reason') else ''}"}]
            saved = await self.store.save_order(updated)
            return {"order": _camel_order(saved)}

        @r.post("/orders/{order_id}/issue")
        async def report_issue(order_id: str, request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            order = await self.store.get_order(order_id)
            if order is None or not self._visible(order, viewer):
                raise HTTPException(status_code=404, detail="Order not found")
            issue = {
                "type": body.get("type") or "Payment issue",
                "note": (body.get("note") or "").strip(),
                "status": "open",
                "at": domain.now_iso(),
            }
            updated = dict(order)
            updated["issue"] = issue
            updated["updated_at"] = issue["at"]
            await self.store.save_order(updated)
            return {"order": _camel_order(updated)}

        @r.post("/orders/{order_id}/issue/resolve")
        async def resolve_issue(order_id: str, request: Request, body: dict = Body(default={})):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            order = await self.store.get_order(order_id)
            if order is None:
                raise HTTPException(status_code=404, detail="Order not found")
            issue = dict(order.get("issue") or {})
            issue.update({"status": "resolved", "resolution": (body.get("resolution") or "Resolved by the stall"), "resolvedAt": domain.now_iso()})
            updated = dict(order)
            updated["issue"] = issue
            if body.get("refund") and order["payment"].get("status") == "paid":
                updated["payment"] = {**order["payment"], "status": "refunded"}
            await self.store.save_order(updated)
            return {"order": _camel_order(updated)}

        @r.get("/vendor/orders")
        async def vendor_orders(request: Request, stallId: str | None = Query(None), status: str | None = Query(None)):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            target_stall = self._vendor_stall(viewer, stallId)
            rows = [o for o in await self._orders() if o.get("stall_id") == target_stall]
            if status:
                wanted = set(status.split(","))
                rows = [o for o in rows if o.get("status") in wanted]
            queue = domain.vendor_queue(rows, target_stall)
            return {
                "orders": [_camel_order(o) for o in rows],
                "queue": [_camel_order(o) for o in queue],
                "slots": [{"time": key, "label": domain.slot_label(key),
                           "count": len([o for o in queue if (o.get("slot") or {}).get("time") == key])}
                          for key in sorted({(o.get("slot") or {}).get("time") for o in queue if (o.get("slot") or {}).get("time")})],
                "kitchen": domain.kitchen_load(rows, target_stall),
            }

        @r.post("/vendor/verify")
        async def verify(request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            token = domain_normalise_token(body.get("token") or "")
            if not token:
                raise HTTPException(status_code=422, detail="Enter a pickup token")
            stall_id = self._vendor_stall(viewer, body.get("stallId"))
            async with self._create_lock:
                order = await self.store.get_by_token(stall_id, token)
                if order is None:
                    return {"result": "not_found", "message": "No order with this token at this stall.", "order": None}
                check = domain.verify_handover(order, token, by=viewer["studentId"])
                order = domain.record_verify_attempt(order, token, check["result"], now=self._now(), by=viewer["studentId"])
                await self.store.save_order(order)
                if body.get("collect") and check["result"] == "ok":
                    collected = await self._do_collect(order, viewer, {"token": token}, already_checked=True)
                    return collected | {"result": "collected"}
                return {**check, "duplicate": check["result"] == "duplicate", "order": _camel_order(order)}

        @r.patch("/vendor/menu/{item_id}")
        async def update_item(item_id: str, request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            stall_id = self._vendor_stall(viewer, body.get("stallId"))
            menu = {item["id"] for item in domain.STALLS[stall_id]["menu"]}
            if item_id not in menu:
                raise HTTPException(status_code=404, detail="Unknown item")
            patch: dict[str, Any] = {}
            if "price" in body:
                patch["price"] = max(1, int(body["price"]))
            if "stock" in body:
                patch["stock"] = max(0, int(body["stock"]))
            if "available" in body:
                patch["available"] = bool(body["available"])
                if not patch["available"]:
                    patch["stock"] = 0
                elif patch.get("stock", 0) == 0 and "stock" not in body:
                    patch["stock"] = max(1, int(body.get("stock") or 1))
            if not patch:
                raise HTTPException(status_code=422, detail="Nothing to update")
            await self.store.update_item(stall_id, item_id, patch)
            overrides = await self.store.menu_overrides(stall_id)
            item = next(i for i in _camel_stall(domain.stall_view(stall_id, await self._orders(), await self.store.get_settings(stall_id), self._now()), overrides)["menu"] if i["id"] == item_id)
            return {"item": item, "catalog": await self._catalog(stall_id)}

        @r.patch("/vendor/settings")
        async def update_settings(request: Request, body: dict = Body(...)):
            viewer = await self.viewer(request)
            self.require_vendor(viewer)
            stall_id = self._vendor_stall(viewer, body.get("stallId"))
            patch: dict[str, Any] = {}
            if "accepting" in body:
                patch["accepting"] = bool(body["accepting"])
            if "delayMinutes" in body:
                patch["delay_minutes"] = max(0, min(60, int(body["delayMinutes"])))
            if "broadcast" in body:
                patch["broadcast"] = str(body["broadcast"])[:120]
            if not patch:
                raise HTTPException(status_code=422, detail="Nothing to update")
            settings = await self.store.save_settings(stall_id, patch)
            return {"settings": settings, "catalog": await self._catalog(stall_id)}

    # ------------------------------------------------------------------ internals
    async def _do_collect(self, order: dict, viewer: dict, body: dict, already_checked: bool = False) -> dict:
        if already_checked:
            return await self._do_collect_locked(order, viewer, body)
        async with self._create_lock:
            return await self._do_collect_locked(order, viewer, body)

    async def _do_collect_locked(self, order: dict, viewer: dict, body: dict) -> dict:
        token = domain_normalise_token(body.get("token") or order["token"])
        fresh = await self.store.get_order(order["id"])
        if fresh is None:
            raise HTTPException(status_code=404, detail="Order not found")
        check = domain.verify_handover(fresh, token, by=viewer["studentId"])
        if check["result"] == "duplicate":
            return {"result": "duplicate", "message": check["message"], "order": _camel_order(fresh), "duplicate": True}
        if check["result"] != "ok":
            raise HTTPException(status_code=409, detail=check["message"])
        now = self._now()
        payment = dict(fresh.get("payment") or {})
        if payment.get("status") in ("pending", "processing"):
            payment["status"] = "paid"
            payment["ref"] = payment.get("ref") or f"CASH-{fresh['token']}"
        collected = domain.transition(fresh, "collected", now=now, by="vendor", note="Handover verified", extra={"payment": payment})
        collected["verify_attempts"] = list(fresh.get("verify_attempts", [])) + [
            {"at": domain.iso_of(now), "token": token, "result": "collected", "by": viewer["studentId"]}]
        saved = await self.store.save_order(collected)
        return {"result": "collected", "message": "Collected. Handover complete.", "order": _camel_order(saved), "duplicate": False}

    async def _vendor_transition(self, request: Request, order_id: str, target: str, body: dict, note: str | None = None) -> dict:
        viewer = await self.viewer(request)
        self.require_vendor(viewer)
        async with self._create_lock:
            order = await self.store.get_order(order_id)
            if order is None:
                raise HTTPException(status_code=404, detail="Order not found")
            now = self._now()
            extra: dict[str, Any] = {}
            if target == "rejected":
                extra["payment"] = {**order["payment"], "status": "refunded" if order["payment"].get("status") == "paid" else order["payment"].get("status", "pending")}
            try:
                updated = domain.transition(order, target, now=now, by="vendor", note=note, extra=extra)
            except ValueError as exc:
                raise HTTPException(status_code=409, detail=str(exc))
            if target in ("rejected", "no_show") and not order.get("stock_released"):
                await self.store.restore_stock(order["stall_id"], [{"item_id": i["item_id"], "qty": i["qty"]} for i in order["items"]])
                updated["stock_released"] = True
            saved = await self.store.save_order(updated)
            return {"order": _camel_order(saved)}

    def _fingerprint(self, viewer: dict, stall_id: str, body: dict) -> str:
        items = sorted((line.get("itemId") or line.get("item_id"), int(line.get("qty", 0))) for line in body.get("items") or [])
        slot = (body.get("slot") or {}).get("time") or "asap"
        return f"{viewer['studentId']}|{stall_id}|{slot}|{items}"


def domain_normalise_token(value: str) -> str:
    token = (value or "").strip().upper().replace(" ", "")
    if len(token) > 1 and token[0].isalpha() and token[1].isdigit():
        return f"{token[0]}-{token[1:]}"
    return token


def build_router(store, member_lookup: Callable | None = None, demo_mode: bool = False) -> APIRouter:
    return OrdersApi(store, member_lookup=member_lookup, demo_mode=demo_mode).router
