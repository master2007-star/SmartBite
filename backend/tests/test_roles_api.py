# SmartBite backend: /api/me + /api/users role management (Clerk auth)
import os
import pytest
import requests
from dotenv import dotenv_values

BASE_URL = (os.environ.get("REACT_APP_BACKEND_URL") or dotenv_values("/app/frontend/.env").get("REACT_APP_BACKEND_URL") or "").rstrip("/")
SECRET = os.environ.get("CLERK_SECRET_KEY") or dotenv_values("/app/backend/.env").get("CLERK_SECRET_KEY") or ""
CH = {"Authorization": f"Bearer {SECRET}", "User-Agent": "emergent-test"}

STUDENT = "user_3MpzhLA42Rbs23MJbE0kyqOoOyy"
VENDOR = "user_3MpzhMKMrT5saQ7E9TwsuhU6emX"
OWNER = "user_3MpzhV9HkjyduRiST1rIsAynUsA"


def token_for(user_id):
    if not SECRET:
        pytest.skip("CLERK_SECRET_KEY not set")
    s = requests.post("https://api.clerk.com/v1/sessions", json={"user_id": user_id}, headers=CH, timeout=15)
    assert s.status_code == 200, s.text
    t = requests.post(f"https://api.clerk.com/v1/sessions/{s.json()['id']}/tokens", json={}, headers=CH, timeout=15)
    assert t.status_code == 200, t.text
    return t.json()["jwt"]


def H(user_id):
    return {"Authorization": f"Bearer {token_for(user_id)}"}


# Health / unauthenticated
class TestMe:
    def test_root(self):
        r = requests.get(f"{BASE_URL}/api/")
        assert r.status_code == 200 and r.json()["message"] == "SmartBite API"

    def test_me_no_token(self):
        assert requests.get(f"{BASE_URL}/api/me").status_code == 401

    def test_me_bad_token(self):
        assert requests.get(f"{BASE_URL}/api/me", headers={"Authorization": "Bearer junk"}).status_code == 401

    @pytest.mark.parametrize("uid,role", [(STUDENT, "student"), (VENDOR, "vendor"), (OWNER, "admin")])
    def test_me_roles(self, uid, role):
        r = requests.get(f"{BASE_URL}/api/me", headers=H(uid))
        assert r.status_code == 200
        d = r.json()
        assert d["user_id"] == uid and d["role"] == role
        assert "_id" not in d and d["email"].endswith("clerk_test@example.com")


# Admin user listing + role change
class TestUsers:
    def test_list_forbidden(self):
        for uid in (STUDENT, VENDOR):
            assert requests.get(f"{BASE_URL}/api/users", headers=H(uid)).status_code == 403

    def test_list_admin(self):
        r = requests.get(f"{BASE_URL}/api/users", headers=H(OWNER))
        assert r.status_code == 200
        d = r.json()
        assert d["roles"] == ["admin", "vendor", "student"]
        ids = {u["user_id"] for u in d["users"]}
        assert {STUDENT, VENDOR, OWNER} <= ids
        assert all("_id" not in u for u in d["users"])

    def test_patch_forbidden_for_non_admin(self):
        for uid in (STUDENT, VENDOR):
            r = requests.patch(f"{BASE_URL}/api/users/{STUDENT}/role", json={"role": "vendor"}, headers=H(uid))
            assert r.status_code == 403

    def test_patch_invalid_role(self):
        r = requests.patch(f"{BASE_URL}/api/users/{STUDENT}/role", json={"role": "superadmin"}, headers=H(OWNER))
        assert r.status_code == 403

    def test_patch_missing_body(self):
        r = requests.patch(f"{BASE_URL}/api/users/{STUDENT}/role", json={}, headers=H(OWNER))
        assert r.status_code == 422

    def test_patch_unknown_user(self):
        r = requests.patch(f"{BASE_URL}/api/users/user_nope_TEST/role", json={"role": "vendor"}, headers=H(OWNER))
        assert r.status_code == 404

    def test_demote_only_admin(self):
        r = requests.patch(f"{BASE_URL}/api/users/{OWNER}/role", json={"role": "student"}, headers=H(OWNER))
        assert r.status_code == 409
        me = requests.get(f"{BASE_URL}/api/me", headers=H(OWNER)).json()
        assert me["role"] == "admin"

    def test_promote_and_restore_student(self):
        h = H(OWNER)
        try:
            r = requests.patch(f"{BASE_URL}/api/users/{STUDENT}/role", json={"role": "vendor"}, headers=h)
            assert r.status_code == 200 and r.json()["role"] == "vendor"
            assert requests.get(f"{BASE_URL}/api/me", headers=H(STUDENT)).json()["role"] == "vendor"
        finally:
            r2 = requests.patch(f"{BASE_URL}/api/users/{STUDENT}/role", json={"role": "student"}, headers=h)
            assert r2.status_code == 200
        assert requests.get(f"{BASE_URL}/api/me", headers=H(STUDENT)).json()["role"] == "student"
