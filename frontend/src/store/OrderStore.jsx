import { createContext, useCallback, useContext, useEffect, useMemo, useReducer } from "react";
import { applyAction } from "@/lib/orders";
import { buildSeed } from "@/data/seed";
import { repository } from "@/services/repository";
import { useMe } from "@/store/MeContext";

const OrderContext = createContext(null);

// Shared role-based order state; persisted per browser and synced across tabs (demo "live" updates).
export function OrderStoreProvider({ children }) {
  const me = useMe();
  const [state, dispatchRaw] = useReducer(applyAction, null, () => {
    const saved = repository.load();
    return saved?.version === 1 ? saved : buildSeed(me);
  });

  useEffect(() => { repository.save(state); }, [state]);
  useEffect(() => repository.subscribe((s) => dispatchRaw({ type: "HYDRATE", state: s })), []);

  const dispatch = useCallback((action) => dispatchRaw({ ...action, now: new Date().toISOString() }), []);
  const resetDemo = useCallback(() => dispatchRaw({ type: "HYDRATE", state: buildSeed(me) }), [me]);

  const value = useMemo(() => ({ state, dispatch, resetDemo }), [state, dispatch, resetDemo]);
  return <OrderContext.Provider value={value}>{children}</OrderContext.Provider>;
}

export const useOrders = () => useContext(OrderContext);

export const useStall = (id) => {
  const { state } = useOrders();
  return state.stalls.find((s) => s.id === id);
};
