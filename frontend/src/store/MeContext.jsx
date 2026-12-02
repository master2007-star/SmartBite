import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import axios from "axios";
import { IS_DEMO_MODE } from "@/lib/env";

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/+$/, "");
const API = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";
const MeContext = createContext(null);

export const isVendorRole = (role) => role === "vendor" || role === "admin";

export function MeProvider({ children }) {
  const { getToken } = useAuth();
  const { user } = useUser();
  const [me, setMe] = useState(null);
  const [error, setError] = useState(false);

  const authed = useCallback(async () => ({ headers: { Authorization: `Bearer ${await getToken()}` } }), [getToken]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data } = await axios.get(`${API}/me`, await authed());
        if (!cancelled) setMe(data);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => { cancelled = true; };
  }, [authed]);

  const name = user?.fullName || me?.name || user?.primaryEmailAddress?.emailAddress?.split("@")[0] || "Student";
  const assignedStallId = me?.stall_id || "ccc";
  const canSwitchStall = me?.role === "admin" || IS_DEMO_MODE;
  const value = me
    ? {
        ...me,
        userId: me.user_id,
        name,
        email: me.email || user?.primaryEmailAddress?.emailAddress,
        assignedStallId,
        canSwitchStall,
        authed,
        API,
      }
    : null;

  if (error) return <p className="p-6 text-sm" data-testid="me-error">Could not load your profile. Refresh to try again.</p>;
  if (!value) return <FullLoader />;
  return <MeContext.Provider value={value}>{children}</MeContext.Provider>;
}

export const FullLoader = () => (
  <div className="flex min-h-screen items-center justify-center" data-testid="app-loading">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
  </div>
);

export const useMe = () => useContext(MeContext);
