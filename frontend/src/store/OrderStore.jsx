import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { STALLS as CATALOG_STALLS, VENDOR_STALL_ID } from "@/data/catalog";
import { diffOrderNotifications, isMine, normaliseOrder } from "@/lib/orders";
import { smartbiteApi } from "@/services/api";
import { isVendorRole, useMe } from "@/store/MeContext";

const OrderContext = createContext(null);

const CATALOG_META = new Map(CATALOG_STALLS.map((s) => [s.id, s]));

function mergeStall(apiStall) {
  const meta = CATALOG_META.get(apiStall.id) || {};
  const metaItems = new Map((meta.menu || []).map((m) => [m.id, m]));
  return {
    ...meta,
    ...apiStall,
    tagline: apiStall.tagline || meta.tagline || apiStall.location || "",
    sample: apiStall.id !== "ccc",
    menu: (apiStall.menu || []).map((item) => {
      const mMeta = metaItems.get(item.id) || {};
      return {
        ...mMeta,
        ...item,
        category: item.category && item.category !== "Meals" ? item.category : mMeta.category || item.category || "Meals",
        veg: mMeta.veg !== undefined ? mMeta.veg : item.veg !== false,
        desc: item.desc || mMeta.desc || "",
        available: item.available !== false && !item.soldOut,
        soldOut: item.soldOut ?? item.available === false,
      };
    }),
  };
}

function buildInitialStalls() {
  return CATALOG_STALLS.map((s) => ({
    ...s,
    accepting: true,
    menu: s.menu.map((m) => ({ ...m, available: !m.soldOut })),
  }));
}

const VALID_STALL_IDS = new Set(CATALOG_STALLS.map((s) => s.id));
const VENDOR_STALL_STORAGE_KEY = "smartbite:vendorStallId";

function resolveInitialVendorStall(me) {
  const assigned = VALID_STALL_IDS.has(me?.assignedStallId) ? me.assignedStallId : VENDOR_STALL_ID;
  if (!me?.canSwitchStall) return assigned;
  try {
    const saved = localStorage.getItem(VENDOR_STALL_STORAGE_KEY);
    if (saved && VALID_STALL_IDS.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return assigned;
}

export function OrderStoreProvider({ children }) {
  const me = useMe();
  const isVendor = isVendorRole(me?.role);
  const canSwitchStall = Boolean(me?.canSwitchStall);
  const [vendorStallId, setVendorStallIdState] = useState(() => resolveInitialVendorStall(me));
  const vendorStallRef = useRef(vendorStallId);
  const [stalls, setStalls] = useState(buildInitialStalls);
  const [orders, setOrders] = useState([]);
  const [settings, setSettings] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const prevOrdersRef = useRef([]);
  const initialLoadRef = useRef(true);
  const hasSyncedRef = useRef(false);
  const refreshInFlightRef = useRef(false);
  const refreshAgainRef = useRef(false);
  const refreshAgainLoadingRef = useRef(false);
  const refreshRef = useRef(null);
  const requestContextRef = useRef(0);
  const lastCatalogJsonRef = useRef("");
  const lastOrdersJsonRef = useRef("");
  const pendingSettingsRef = useRef({});

  useEffect(() => {
    if (!canSwitchStall) {
      const assigned = VALID_STALL_IDS.has(me?.assignedStallId) ? me.assignedStallId : VENDOR_STALL_ID;
      if (assigned !== vendorStallRef.current) {
        vendorStallRef.current = assigned;
        requestContextRef.current += 1;
        hasSyncedRef.current = false;
        initialLoadRef.current = true;
        prevOrdersRef.current = [];
        setLoading(true);
        setError(null);
        setLastSyncedAt(null);
      }
      setVendorStallIdState(assigned);
    }
  }, [canSwitchStall, me?.assignedStallId]);

  const setVendorStallId = useCallback(
    (nextId) => {
      if (!canSwitchStall || !VALID_STALL_IDS.has(nextId)) return;
      if (nextId === vendorStallId) return;
      try {
        localStorage.setItem(VENDOR_STALL_STORAGE_KEY, nextId);
      } catch {
        // ignore storage errors
      }
      initialLoadRef.current = true;
      hasSyncedRef.current = false;
      requestContextRef.current += 1;
      vendorStallRef.current = nextId;
      prevOrdersRef.current = [];
      setLoading(true);
      setError(null);
      setLastSyncedAt(null);
      setVendorStallIdState(nextId);
    },
    [canSwitchStall, vendorStallId]
  );

  const authHeaders = useCallback(async () => {
    const base = me?.authed ? await me.authed() : { headers: {} };
    return {
      ...(base.headers || {}),
      "X-SmartBite-Role": me?.role || "student",
      "X-SmartBite-Student": me?.userId || "demo-student",
      "X-SmartBite-Name": me?.name || "Student",
      "X-SmartBite-Stall": vendorStallId,
    };
  }, [me, vendorStallId]);

  const refresh = useCallback(async ({ showLoading = false } = {}) => {
    if (refreshInFlightRef.current) {
      // Keep at most one trailing refresh so slow responses cannot pile up or
      // resolve out of order when the four-second poll overlaps a mutation.
      refreshAgainRef.current = true;
      refreshAgainLoadingRef.current = refreshAgainLoadingRef.current || showLoading;
      return;
    }

    if (showLoading && !hasSyncedRef.current) setLoading(true);
    const requestContext = requestContextRef.current;
    const requestStallId = vendorStallId;
    refreshInFlightRef.current = true;
    try {
      const headers = await authHeaders();
      const [catData, ordersData] = await Promise.all([
        smartbiteApi.getCatalog(headers),
        isVendor ? smartbiteApi.vendorOrders(vendorStallId, headers) : smartbiteApi.listOrders({}, headers),
      ]);

      if (requestContext !== requestContextRef.current || requestStallId !== vendorStallRef.current) return;

      const nextStalls = (catData?.stalls || []).map((raw) => {
        const merged = mergeStall(raw);
        const pending = pendingSettingsRef.current[merged.id];
        if (!pending) return merged;
        return {
          ...merged,
          ...(pending.accepting !== undefined ? { accepting: pending.accepting } : {}),
          ...(pending.delayMins !== undefined ? { delayMinutes: pending.delayMins } : {}),
        };
      });
      const nextSettings = {};
      for (const s of nextStalls) {
        nextSettings[s.id] = { accepting: s.accepting !== false, delayMins: s.delayMinutes || 0 };
      }
      const nextOrders = (ordersData?.orders || []).map(normaliseOrder);

      if (!initialLoadRef.current) {
        const newNotes = diffOrderNotifications(prevOrdersRef.current, nextOrders);
        if (newNotes.length) {
          setNotifications((prev) => [...newNotes, ...prev].slice(0, 200));
        }
      }
      const wasSynced = hasSyncedRef.current;
      initialLoadRef.current = false;
      hasSyncedRef.current = true;
      prevOrdersRef.current = nextOrders;

      const catalogJson = JSON.stringify(nextStalls);
      const ordersJson = JSON.stringify(nextOrders);
      const catalogChanged = catalogJson !== lastCatalogJsonRef.current;
      const ordersChanged = ordersJson !== lastOrdersJsonRef.current;
      if (catalogChanged) {
        lastCatalogJsonRef.current = catalogJson;
        setStalls(nextStalls);
        setSettings(nextSettings);
      }
      if (ordersChanged) {
        lastOrdersJsonRef.current = ordersJson;
        setOrders(nextOrders);
      }
      setError(null);
      if (!wasSynced || catalogChanged || ordersChanged) setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      if (requestContext === requestContextRef.current && requestStallId === vendorStallRef.current) {
        const detail = err?.response?.data?.detail;
        setError(typeof detail === "string" ? detail : detail?.message || err?.message || "Failed to sync with SmartBite API");
      }
    } finally {
      refreshInFlightRef.current = false;
      if (requestContext === requestContextRef.current && requestStallId === vendorStallRef.current) setLoading(false);
      if (refreshAgainRef.current) {
        const showNextLoading = refreshAgainLoadingRef.current;
        refreshAgainRef.current = false;
        refreshAgainLoadingRef.current = false;
        queueMicrotask(() => refreshRef.current?.({ showLoading: showNextLoading }));
      }
    }
  }, [authHeaders, isVendor, vendorStallId]);

  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") {
        refresh();
      }
    }, 4000);
    return () => clearInterval(id);
  }, [refresh]);

  const getSlots = useCallback(async (stallId) => {
    const headers = await authHeaders();
    return smartbiteApi.getSlots(stallId, headers);
  }, [authHeaders]);

  const validateCheckout = useCallback(async (body) => {
    const headers = await authHeaders();
    return smartbiteApi.validateCheckout(body, headers);
  }, [authHeaders]);

  const createOrder = useCallback(async (body) => {
    const headers = await authHeaders();
    const res = await smartbiteApi.createOrder(body, headers);
    await refresh();
    return res;
  }, [authHeaders, refresh]);

  const submitPayment = useCallback(async (orderId, body) => {
    const headers = await authHeaders();
    const res = await smartbiteApi.submitPayment(orderId, body, headers);
    await refresh();
    return res;
  }, [authHeaders, refresh]);

  const verifyToken = useCallback(async (body) => {
    const headers = await authHeaders();
    return smartbiteApi.vendorVerify(body, headers);
  }, [authHeaders]);

  const dispatch = useCallback(async (action) => {
    const headers = await authHeaders();
    switch (action.type) {
      case "ACCEPT":
        await smartbiteApi.vendorAction(action.id, "accept", {}, headers);
        return refresh();
      case "REJECT":
        await smartbiteApi.vendorAction(action.id, "reject", { reason: action.reason }, headers);
        return refresh();
      case "START_PREP":
        await smartbiteApi.vendorAction(action.id, "preparing", {}, headers);
        return refresh();
      case "READY":
        await smartbiteApi.vendorAction(action.id, "ready", {}, headers);
        return refresh();
      case "COLLECT":
        await smartbiteApi.vendorAction(action.id, "collect", { cashCollected: action.cash }, headers);
        return refresh();
      case "NO_SHOW":
        await smartbiteApi.vendorAction(action.id, "no-show", { reason: action.reason }, headers);
        return refresh();
      case "DELAY":
        await smartbiteApi.vendorAction(action.id, "delay", { minutes: action.mins, note: action.note }, headers);
        return refresh();
      case "UPDATE_ITEM":
        await smartbiteApi.vendorUpdateMenu(
          action.itemId,
          {
            stallId: action.stallId || vendorStallId,
            available: action.patch?.soldOut !== undefined ? !action.patch.soldOut : action.patch?.available,
            stock: action.patch?.stock,
          },
          headers
        );
        return refresh();
      case "SET_STALL_SETTINGS": {
        const targetStallId = action.stallId || vendorStallId;
        const patch = {};
        if (action.patch?.accepting !== undefined) patch.accepting = action.patch.accepting;
        if (action.patch?.delayMins !== undefined) patch.delayMins = action.patch.delayMins;

        const prevPending = pendingSettingsRef.current[targetStallId] || {};
        const seq = (prevPending.seq || 0) + 1;
        if (Object.keys(patch).length) {
          pendingSettingsRef.current[targetStallId] = { ...prevPending, ...patch, seq };
          setSettings((prev) => ({
            ...prev,
            [targetStallId]: { ...(prev[targetStallId] || {}), ...patch },
          }));
          setStalls((prev) =>
            prev.map((s) =>
              s.id === targetStallId
                ? {
                    ...s,
                    ...(patch.accepting !== undefined ? { accepting: patch.accepting } : {}),
                    ...(patch.delayMins !== undefined ? { delayMinutes: patch.delayMins } : {}),
                  }
                : s
            )
          );
        }

        try {
          await smartbiteApi.vendorUpdateSettings(
            {
              stallId: targetStallId,
              accepting: action.patch?.accepting,
              delayMinutes: action.patch?.delayMins,
            },
            headers
          );
          if (pendingSettingsRef.current[targetStallId]?.seq === seq) {
            delete pendingSettingsRef.current[targetStallId];
          }
          return refresh();
        } catch (err) {
          if (pendingSettingsRef.current[targetStallId]?.seq === seq) {
            delete pendingSettingsRef.current[targetStallId];
          }
          lastCatalogJsonRef.current = "";
          const detail = err?.response?.data?.detail;
          const msg = typeof detail === "string" ? detail : detail?.message || err?.message || "Failed to update stall settings";
          await refresh();
          setError(msg);
          return null;
        }
      }
      case "REPORT_ISSUE":
        await smartbiteApi.reportIssue(action.id, { type: action.issueType, note: action.note }, headers);
        return refresh();
      case "RESOLVE_ISSUE":
        await smartbiteApi.vendorAction(action.id, "issue/resolve", { resolution: action.resolution, refund: action.refund }, headers);
        return refresh();
      case "MARK_READ":
        setNotifications((prev) => prev.map((n) => (isMine(n, action.viewer) ? { ...n, read: true } : n)));
        return;
      default:
        return;
    }
  }, [authHeaders, refresh, vendorStallId]);

  const state = useMemo(
    () => ({ stalls, orders, settings, notifications, loading, error, lastSyncedAt, vendorStallId }),
    [stalls, orders, settings, notifications, loading, error, lastSyncedAt, vendorStallId]
  );

  const value = useMemo(
    () => ({
      state,
      dispatch,
      refresh,
      resetDemo: refresh,
      getSlots,
      validateCheckout,
      createOrder,
      submitPayment,
      verifyToken,
      vendorStallId,
      setVendorStallId,
      canSwitchStall,
    }),
    [state, dispatch, refresh, getSlots, validateCheckout, createOrder, submitPayment, verifyToken, vendorStallId, setVendorStallId, canSwitchStall]
  );

  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export const useOrders = () => useContext(OrderContext);

export const useStall = (id) => {
  const { state } = useOrders();
  return state.stalls.find((s) => s.id === id);
};
