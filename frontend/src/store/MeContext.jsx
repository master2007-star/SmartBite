import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import axios from "axios";
import { IS_DEMO_MODE } from "@/lib/env";

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/+$/, "");
const API = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";
const MeContext = createContext(null);

export const isVendorRole = (role) => role === "vendor" || role === "admin";

export function MeProvider({ children }) {
  const { getToken, isLoaded } = useAuth();
  const { user } = useUser();
  const [me, setMe] = useState(null);
  const [error, setError] = useState(false);
  const [attemptKey, setAttemptKey] = useState(0);

  const authed = useCallback(async () => {
    const token = await getToken();
    if (!token) throw new Error("Missing session token");
    return { headers: { Authorization: `Bearer ${token}` } };
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return undefined;
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const { data } = await axios.get(`${API}/me`, await authed());
          if (!cancelled) {
            setMe(data);
            setError(false);
          }
          return;
        } catch (err) {
          const status = err?.response?.status;
          const retryable = !status || status >= 500 || err?.message === "Missing session token";
          if (attempt < 2 && retryable) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          console.error("Failed to load /api/me:", status || err?.message);
          if (!cancelled) setError(true);
          return;
        }
      }
    })();
    return () => { cancelled = true; };
  }, [authed, isLoaded, attemptKey]);

  const setTimetable = useCallback((timetable) => {
    setMe((prev) => (prev ? { ...prev, timetable } : prev));
  }, []);

  const name = user?.fullName || me?.name || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "Student";
  const assignedStallId = me?.stall_id || "ccc";
  const canSwitchStall = me?.role === "admin" || IS_DEMO_MODE;
  const value = useMemo(
    () =>
      me
        ? {
            ...me,
            userId: me.user_id,
            name,
            email: me.email || user?.primaryEmailAddress?.emailAddress,
            assignedStallId,
            canSwitchStall,
            timetable: me.timetable || null,
            setTimetable,
            authed,
            API,
          }
        : null,
    [me, name, user?.primaryEmailAddress?.emailAddress, assignedStallId, canSwitchStall, setTimetable, authed]
  );

  if (error) {
    return (
      <div className="p-6 text-sm" data-testid="me-error">
        <p>Could not load your profile. Refresh to try again.</p>
        <button
          type="button"
          className="mt-3 rounded-md bg-brand px-3 py-1.5 text-xs font-semibold text-white"
          onClick={() => {
            setError(false);
            setAttemptKey((k) => k + 1);
          }}
        >
          Retry
        </button>
      </div>
    );
  }
  if (!value) return <FullLoader />;
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

export const FullLoader = () => (
  <div className="flex min-h-screen items-center justify-center" data-testid="app-loading">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
  </div>
);

export const useMe = () => useContext(MeContext);
