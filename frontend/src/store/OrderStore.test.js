import { act } from "react";
import { createRoot } from "react-dom/client";
import { OrderStoreProvider, useOrders } from "./OrderStore";
import { smartbiteApi } from "@/services/api";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const STABLE_ME = {
  userId: "vendor-1",
  role: "admin",
  name: "Chef",
  assignedStallId: "ccc",
  canSwitchStall: true,
  authed: async () => ({ headers: { Authorization: "Bearer test" } }),
};

jest.mock("@/store/MeContext", () => ({
  useMe: () => STABLE_ME,
  isVendorRole: (role) => role === "vendor" || role === "admin",
}));

jest.mock("@/services/api", () => ({
  smartbiteApi: {
    getCatalog: jest.fn(),
    vendorOrders: jest.fn(),
    listOrders: jest.fn(),
    vendorUpdateSettings: jest.fn(),
  },
}));

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("OrderStore optimistic SET_STALL_SETTINGS", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    smartbiteApi.vendorOrders.mockResolvedValue({ orders: [] });
    smartbiteApi.listOrders.mockResolvedValue({ orders: [] });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("updates accepting/delayMins immediately, ignores stale poll while pending, and resyncs on failure", async () => {
    smartbiteApi.getCatalog.mockResolvedValue({
      stalls: [{ id: "ccc", name: "Campus Central Café", accepting: true, delayMinutes: 0, menu: [] }],
    });

    let storeApi;
    function Probe() {
      storeApi = useOrders();
      return null;
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <OrderStoreProvider>
          <Probe />
        </OrderStoreProvider>
      );
    });

    expect(storeApi.state.settings.ccc.accepting).toBe(true);

    // 1. Slow PATCH in flight -> immediate optimistic update
    const patchDef = deferred();
    smartbiteApi.vendorUpdateSettings.mockReturnValueOnce(patchDef.promise);

    let dispatchPromise;
    await act(async () => {
      dispatchPromise = storeApi.dispatch({
        type: "SET_STALL_SETTINGS",
        stallId: "ccc",
        patch: { accepting: false, delayMins: 10 },
      });
    });

    expect(storeApi.state.settings.ccc.accepting).toBe(false);
    expect(storeApi.state.settings.ccc.delayMins).toBe(10);
    expect(storeApi.state.stalls.find((s) => s.id === "ccc").accepting).toBe(false);

    // 2. Stale poll refresh while PATCH is still pending must NOT overwrite optimistic state
    smartbiteApi.getCatalog.mockResolvedValueOnce({
      stalls: [{ id: "ccc", name: "Campus Central Café", accepting: true, delayMinutes: 0, menu: [] }],
    });
    await act(async () => {
      await storeApi.refresh();
    });
    expect(storeApi.state.settings.ccc.accepting).toBe(false);
    expect(storeApi.state.settings.ccc.delayMins).toBe(10);

    // 3. Resolve PATCH -> refreshes from server
    smartbiteApi.getCatalog.mockResolvedValueOnce({
      stalls: [{ id: "ccc", name: "Campus Central Café", accepting: false, delayMinutes: 10, menu: [] }],
    });
    await act(async () => {
      patchDef.resolve({ ok: true });
      await dispatchPromise;
    });
    expect(storeApi.state.settings.ccc.accepting).toBe(false);
    expect(storeApi.state.error).toBeNull();

    // 4. Failed PATCH -> sets error and resyncs to server state
    const failDef = deferred();
    smartbiteApi.vendorUpdateSettings.mockReturnValueOnce(failDef.promise);
    smartbiteApi.getCatalog.mockResolvedValueOnce({
      stalls: [{ id: "ccc", name: "Campus Central Café", accepting: false, delayMinutes: 10, menu: [] }],
    });

    let failPromise;
    await act(async () => {
      failPromise = storeApi.dispatch({
        type: "SET_STALL_SETTINGS",
        stallId: "ccc",
        patch: { accepting: true },
      });
    });
    expect(storeApi.state.settings.ccc.accepting).toBe(true);

    await act(async () => {
      failDef.reject(new Error("Server unreachable"));
      await failPromise;
    });
    expect(storeApi.state.settings.ccc.accepting).toBe(false);
    expect(storeApi.state.error).toBe("Server unreachable");

    act(() => root.unmount());
    container.remove();
  });
});
