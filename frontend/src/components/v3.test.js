import { act } from "react";
import { createRoot } from "react-dom/client";
import { TokenCard } from "./TokenCard";
import { OrderTimeline } from "./OrderTimeline";
import { BreakCountdown } from "./BreakCountdown";
import { WaitBlock } from "./common";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(ui);
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("SmartBite V3 components", () => {
  test("TokenCard renders A-128, Counter 03, QR and read-only vendor note", () => {
    const order = {
      id: "ord-128",
      token: "A-128",
      counter: "Counter 03",
      stallName: "Campus Central Café",
      status: "ready",
      etaAt: new Date(Date.now() + 5 * 60000).toISOString(),
      slot: { type: "asap", time: null, label: "ASAP" },
      payment: { method: "upi", status: "paid" },
    };
    const { container, unmount } = render(<TokenCard order={order} stall={{ counter: "Counter 03", name: "Campus Central Café", location: "Block 32" }} />);
    expect(container.textContent).toContain("A-128");
    expect(container.textContent).toContain("Counter 03");
    expect(container.textContent).toContain("Only counter staff can confirm Collected");
    expect(container.querySelector('[data-testid="mark-collected-button"]')).toBeNull();
    unmount();
  });

  test("OrderTimeline renders Received -> Accepted -> Preparing -> Ready -> Collected and no-show", () => {
    const order = {
      status: "preparing",
      payment: { status: "paid" },
      history: [
        { status: "received", at: "2026-01-01T07:00:00Z" },
        { status: "accepted", at: "2026-01-01T07:02:00Z" },
        { status: "preparing", at: "2026-01-01T07:04:00Z" },
      ],
    };
    const { container, unmount } = render(<OrderTimeline order={order} />);
    expect(container.textContent).toContain("Order received");
    expect(container.textContent).toContain("Accepted by stall");
    expect(container.textContent).toContain("Preparing");
    expect(container.textContent).toContain("Ready for pickup");
    expect(container.textContent).toContain("Collected");
    unmount();

    const noShow = render(<OrderTimeline order={{ status: "no_show", noShowAt: "2026-01-01T07:30:00Z", payment: {} }} />);
    expect(noShow.container.textContent).toContain("Marked as no-show");
    noShow.unmount();
  });

  test("BreakCountdown displays break timer and leave class reminder", () => {
    const { container, unmount } = render(<BreakCountdown />);
    expect(container.querySelector('[data-testid="break-timer"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="leave-class-at"]').textContent).toMatch(/Leave class/);
    unmount();
  });

  test("WaitBlock displays LIVE UPDATED / ESTIMATED / VENDOR UPDATED badges", () => {
    const { container, unmount } = render(
      <WaitBlock info={{ min: 6, max: 10, source: "Live queue · 1 order ahead", sourceKind: "live" }} testId="w1" />
    );
    expect(container.querySelector('[data-testid="w1-badge"]').textContent).toBe("LIVE UPDATED");
    unmount();

    const est = render(<WaitBlock info={{ min: 5, max: 9, source: "Estimated", sourceKind: "estimated" }} testId="w2" />);
    expect(est.container.querySelector('[data-testid="w2-badge"]').textContent).toBe("ESTIMATED");
    est.unmount();

    const vend = render(<WaitBlock info={{ min: 10, max: 14, source: "Vendor updated", sourceKind: "vendor" }} testId="w3" />);
    expect(vend.container.querySelector('[data-testid="w3-badge"]').textContent).toBe("VENDOR UPDATED");
    vend.unmount();
  });
});
