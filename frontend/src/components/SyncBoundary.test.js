import { act } from "react";
import { createRoot } from "react-dom/client";
import { SyncBoundary } from "./common";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(ui));
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("SyncBoundary", () => {
  test("hides empty page content until the first server snapshot loads", () => {
    const { container, unmount } = render(
      <SyncBoundary state={{ loading: true, error: null, lastSyncedAt: null }}>
        <p>No active orders</p>
      </SyncBoundary>
    );

    expect(container.querySelector('[data-testid="data-loading"]')).not.toBeNull();
    expect(container.textContent).not.toContain("No active orders");
    unmount();
  });

  test("shows a retry action after the first load fails", () => {
    const retry = jest.fn();
    const { container, unmount } = render(
      <SyncBoundary state={{ loading: false, error: "Network unavailable", lastSyncedAt: null }} onRetry={retry}>
        <p>No active orders</p>
      </SyncBoundary>
    );

    expect(container.querySelector('[data-testid="data-error"]')).not.toBeNull();
    expect(container.textContent).not.toContain("No active orders");
    act(() => container.querySelector('[data-testid="data-retry-button"]').click());
    expect(retry).toHaveBeenCalledTimes(1);
    unmount();
  });

  test("keeps the last successful page visible with a retry notice when refresh fails", () => {
    const { container, unmount } = render(
      <SyncBoundary state={{ loading: false, error: "Network unavailable", lastSyncedAt: "2026-12-05T00:00:00Z" }}>
        <p>Last active order</p>
      </SyncBoundary>
    );

    expect(container.querySelector('[data-testid="data-stale-warning"]')).not.toBeNull();
    expect(container.textContent).toContain("Last active order");
    unmount();
  });
});
