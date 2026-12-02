import asyncio
import logging
import os
from contextlib import suppress
from pathlib import Path

import requests
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, APIRouter, HTTPException
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel
from pymongo import ASCENDING, IndexModel, ReturnDocument
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router, require_user
    from backend.orders_api import build_router as build_orders_router
    from backend.seed import seed_if_empty
    from backend.store import MemoryStore, MongoStore
    from backend.timetable import normalize_timetable
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router, require_user
    from orders_api import build_router as build_orders_router
    from seed import seed_if_empty
    from store import MemoryStore, MongoStore
    from timetable import normalize_timetable

# V3: the order book needs a database but the public demo must also run without one.
# MONGO_URL missing/failing -> in-process store (single Render instance, demo data only).
DEMO_MODE = os.environ.get("DEMO_MODE", "false").strip().lower() == "true"
client = None
db = None
store = MemoryStore()
try:
    client = AsyncIOMotorClient(os.environ['MONGO_URL'], serverSelectionTimeoutMS=4000)
    db = client[os.environ['DB_NAME']]
    store = MongoStore(db)
except Exception:  # noqa: BLE001 - demo mode without a database
    logging.getLogger(__name__).warning("MONGO_URL not configured; using in-memory order store")

INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("env", ASCENDING), ("role", ASCENDING)], name="env_role"),
    ],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:
                logging.getLogger(__name__).error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)

app = FastAPI()
api_router = APIRouter(prefix="/api")

# Role list is code (highest first). admin = canteen owner, vendor = counter staff, student = default.
ROLES = ["admin", "vendor", "student"]
DEFAULT_ROLE = "student"
RETIRED_ROLES: dict[str, str] = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_user(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
                     headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "smartbite-api"})
    r.raise_for_status()
    return r.json()


def _profile_and_admin(user_id: str) -> tuple[dict, bool]:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    data = _clerk_user(user_id)
    emails = data.get("email_addresses", [])
    is_admin = any(e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified" for e in emails)
    name = " ".join(p for p in [data.get("first_name"), data.get("last_name")] if p) or ""
    email = emails[0]["email_address"] if emails else ""
    return {"email": email, "name": name}, is_admin


async def current_member(user: dict = Depends(require_user)) -> dict:
    if db is None:
        logging.getLogger(__name__).error("Database not configured when loading /api/me for %s", user.get("user_id"))
        raise HTTPException(status_code=503, detail="Database is not configured")
    uid = user["user_id"]
    logger = logging.getLogger(__name__)
    try:
        member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    except Exception as exc:  # noqa: BLE001
        logger.exception("Failed to read user %s from MongoDB: %s", uid, type(exc).__name__)
        raise HTTPException(status_code=500, detail="Could not load user profile")

    try:
        profile, is_admin = await asyncio.to_thread(_profile_and_admin, uid)
    except Exception as exc:  # noqa: BLE001 - Clerk profile lookup must not break /api/me
        logger.warning("Clerk profile lookup failed for %s: %s", uid, type(exc).__name__)
        profile = {"email": (member or {}).get("email", ""), "name": (member or {}).get("name", "")}
        is_admin = False

    existing_role = effective_role(member.get("role")) if (member and member.get("role")) else None
    if is_admin:
        role = "admin"
    elif existing_role:
        role = existing_role
    else:
        role = DEFAULT_ROLE

    updates = {"env": ENV, "role": role}
    if profile.get("email"):
        updates["email"] = profile["email"]
    if profile.get("name"):
        updates["name"] = profile["name"]

    # MongoDB rejects updating the same field in both $set and $setOnInsert (WriteError code 40).
    set_on_insert = {"user_id": uid}
    if "email" not in updates:
        set_on_insert["email"] = ""
    if "name" not in updates:
        set_on_insert["name"] = ""

    try:
        member = await db.users.find_one_and_update(
            {"user_id": uid},
            {"$set": updates, "$setOnInsert": set_on_insert},
            upsert=True,
            projection={"_id": 0},
            return_document=ReturnDocument.AFTER,
        )
    except Exception as exc:  # noqa: BLE001
        logger.exception("Failed to upsert user %s in MongoDB: %s", uid, type(exc).__name__)
        raise HTTPException(status_code=500, detail="Could not save user profile")
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


class RoleIn(BaseModel):
    role: str


@api_router.get("/")
async def root():
    return {"message": "SmartBite API", "version": "3.0"}


@api_router.get("/health")
async def health():
    """Render prewarm / uptime probe. Must stay cheap and dependency-free."""
    return {"status": "ok", "service": "SmartBite API", "version": "3.0"}


@api_router.get("/me")
async def me(member: dict = Depends(current_member)):
    return {
        "user_id": member["user_id"],
        "role": member["role"],
        "email": member.get("email", ""),
        "name": member.get("name", ""),
        "stall_id": member.get("stall_id") or "ccc",
        "timetable": member.get("timetable"),
    }


class TimetableIn(BaseModel):
    timetable: dict


@api_router.get("/me/timetable")
async def get_my_timetable(member: dict = Depends(current_member)):
    return {"timetable": member.get("timetable")}


@api_router.put("/me/timetable")
async def save_my_timetable(body: TimetableIn, member: dict = Depends(current_member)):
    try:
        normalized = normalize_timetable(body.timetable)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    await db.users.update_one(
        {"user_id": member["user_id"]},
        {"$set": {"timetable": normalized}},
    )
    return {"timetable": normalized}


@api_router.get("/users")
async def list_users(admin: dict = Depends(require_role("admin"))):
    people = await db.users.find(IN_ENV, {"_id": 0}).to_list(1000)
    return {"roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
            "users": [{**p, "role": effective_role(p.get("role"))} for p in people]}


@api_router.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleIn, admin: dict = Depends(require_role("admin"))):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    return {"user_id": user_id, "role": body.role}


async def member_for_request(request):
    """Bridge Clerk -> role for the V3 order API (None means: demo headers only)."""
    try:  # local import keeps the package/bare-module duality in one place
        from backend.clerk_auth import _secret_key
    except ModuleNotFoundError:
        from clerk_auth import _secret_key
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else request.cookies.get("__session", "")
    if not token or not _secret_key():
        return None
    try:
        user = require_user(request)
        member = await current_member(user)
        return {"user_id": member["user_id"], "role": member["role"],
                "name": member.get("name") or member.get("email") or "",
                "stall_id": member.get("stall_id")}
    except HTTPException:
        return None
    except Exception:  # noqa: BLE001 - Clerk hiccup must not break the demo
        return None


app.include_router(api_router)
app.include_router(build_orders_router(store, member_lookup=member_for_request, demo_mode=DEMO_MODE))
app.include_router(clerk_router)

_raw_origins = os.environ.get("CORS_ORIGINS", "")
_cors_origins = [o.strip().rstrip("/") for o in _raw_origins.split(",") if o.strip() and o.strip() != "*"]
if not _cors_origins:
    _cors_origins = ["http://localhost:3000"]

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=_cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')


@app.on_event("startup")
async def startup():
    if db is not None:
        for old, new in RETIRED_ROLES.items():
            await db.users.update_many({"role": old}, {"$set": {"role": new}})
    app.state.index_task = asyncio.create_task(ensure_indexes())
    try:
        if isinstance(store, MongoStore):
            await store.ensure_indexes()
        if DEMO_MODE:
            await seed_if_empty(store)
    except Exception as exc:  # noqa: BLE001 - never block boot on demo data
        logging.getLogger(__name__).warning("startup seed skipped: %s", exc)


@app.on_event("shutdown")
async def shutdown_db_client():
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    if client is not None:
        client.close()
