import { act } from "react";
import { createRoot } from "react-dom/client";
import { TokenCard } from "./TokenCard";
import { OrderTimeline } from "./OrderTimeline";
import { BreakCountdown } from "./BreakCountdown";
import { WaitBlock } from "./common";
import { StallSelector } from "./StallSelector";
import { AppTour } from "./AppTour";
import { TokenView } from "./TokenView";
import { getTourSteps } from "../lib/tour";
import { STALLS } from "../data/catalog";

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
    expect(container.querySelector('[data-testid="student-ready-banner"]').textContent).toContain("Ready for pickup");
    expect(container.querySelector('[data-testid="student-ready-banner"]').textContent).toContain("Counter 03");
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

  test("BreakCountdown displays timetable class, free window, timer, and Friday no-safe-window warning", () => {
    const monBreak = new Date(2026, 10, 30, 12, 5, 0, 0); // Monday 12:05 PM
    const { container, unmount } = render(<BreakCountdown nowOverride={monBreak} />);
    expect(container.querySelector('[data-testid="break-timer"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="leave-class-at"]').textContent).toContain("12:32 PM");
    expect(container.querySelector('[data-testid="timetable-free-window"]').textContent).toContain("11:50 AM");
    unmount();

    const friRush = new Date(2026, 11, 4, 11, 30, 0, 0); // Friday 11:30 AM
    const fri = render(<BreakCountdown nowOverride={friRush} />);
    expect(fri.container.querySelector('[data-testid="leave-class-at"]').textContent).toBe(
      "No safe pickup window before next class"
    );
    expect(fri.container.querySelector('[data-testid="timetable-current-class"]').textContent).toContain("Systems Lecture");
    fri.unmount();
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

  test("StallSelector allows admin/demo to switch between all 4 stalls and restricts normal vendor", () => {
    const onChange = jest.fn();
    const admin = render(
      <StallSelector stalls={STALLS} value="ccc" onChange={onChange} canSwitch={true} testId="vendor-stall-selector" />
    );
    const select = admin.container.querySelector('[data-testid="vendor-stall-selector"]');
    expect(select).not.toBeNull();
    const options = Array.from(select.querySelectorAll("option")).map((o) => o.value);
    expect(options).toEqual(["ccc", "sth", "cnb", "gng"]);

    act(() => {
      select.value = "sth";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith("sth");
    admin.unmount();

    const vendor = render(
      <StallSelector stalls={STALLS} value="ccc" onChange={onChange} canSwitch={false} testId="vendor-stall-selector" />
    );
    expect(vendor.container.querySelector('[data-testid="vendor-stall-selector"]')).toBeNull();
    expect(vendor.container.querySelector('[data-testid="vendor-assigned-stall"]').textContent).toContain("Campus Central Café");
    vendor.unmount();
  });

  test("AppTour supports Next, Back, Skip, Finish and progress indicator", () => {
    const steps = getTourSteps("student");
    const onStepChange = jest.fn();
    const onFinish = jest.fn();
    const onSkip = jest.fn();

    const first = render(
      <AppTour open={true} steps={steps} stepIndex={0} onStepChange={onStepChange} onFinish={onFinish} onSkip={onSkip} />
    );
    expect(first.container.querySelector('[data-testid="tour-progress-label"]').textContent).toBe("Step 1 of 7");
    expect(first.container.querySelector('[data-testid="tour-back-btn"]').disabled).toBe(true);

    act(() => {
      first.container.querySelector('[data-testid="tour-next-btn"]').click();
    });
    expect(onStepChange).toHaveBeenCalledWith(1);

    act(() => {
      first.container.querySelector('[data-testid="tour-skip-btn"]').click();
    });
    expect(onSkip).toHaveBeenCalledTimes(1);
    first.unmount();

    const last = render(
      <AppTour open={true} steps={steps} stepIndex={steps.length - 1} onStepChange={onStepChange} onFinish={onFinish} onSkip={onSkip} />
    );
    expect(last.container.querySelector('[data-testid="tour-progress-label"]').textContent).toBe("Step 7 of 7");
    act(() => {
      last.container.querySelector('[data-testid="tour-back-btn"]').click();
      last.container.querySelector('[data-testid="tour-finish-btn"]').click();
    });
    expect(onStepChange).toHaveBeenCalledWith(steps.length - 2);
    expect(onFinish).toHaveBeenCalledTimes(1);
    last.unmount();
  });

  test("AppTour highlights target element when present and shows fallback note when missing", () => {
    const steps = getTourSteps("student");
    const targetEl = document.createElement("div");
    targetEl.setAttribute("data-tour", "student-stalls");
    targetEl.getBoundingClientRect = () => ({ top: 100, left: 20, width: 300, height: 120, bottom: 220, right: 320 });
    targetEl.scrollIntoView = jest.fn();
    document.body.appendChild(targetEl);

    const onStepChange = jest.fn();
    const present = render(
      <AppTour open={true} steps={steps} stepIndex={0} currentPath="/stalls" onStepChange={onStepChange} onFinish={jest.fn()} onSkip={jest.fn()} />
    );
    expect(targetEl.scrollIntoView).toHaveBeenCalled();
    expect(present.container.querySelector('[data-testid="tour-spotlight"]')).not.toBeNull();
    expect(present.container.querySelector('[data-testid="tour-fallback-note"]')).toBeNull();
    present.unmount();
    targetEl.remove();

    // Missing target on checkout (e.g. empty cart) renders fallback note instead of spotlight
    const missing = render(
      <AppTour open={true} steps={steps} stepIndex={2} currentPath="/checkout" onStepChange={onStepChange} onFinish={jest.fn()} onSkip={jest.fn()} />
    );
    expect(missing.container.querySelector('[data-testid="tour-spotlight"]')).toBeNull();
    expect(missing.container.querySelector('[data-testid="tour-fallback-note"]').textContent).toContain("Add an item to your cart");
    missing.unmount();
  });

  test("TokenView handles loading, sync error + retry, payment_failed, multiple active orders, and empty state", () => {
    const me = { userId: "u1" };
    const refresh = jest.fn();

    // 1. Loading state does not show empty token
    const loading = render(<TokenView me={me} state={{ loading: true, error: null, orders: [], stalls: STALLS }} refresh={refresh} />);
    expect(loading.container.querySelector('[data-testid="token-loading"]')).not.toBeNull();
    expect(loading.container.querySelector('[data-testid="token-empty"]')).toBeNull();
    loading.unmount();

    // 2. Sync error shows retry button and does not show empty token
    const errored = render(<TokenView me={me} state={{ loading: false, error: "Network error", orders: [], stalls: STALLS }} refresh={refresh} />);
    expect(errored.container.querySelector('[data-testid="token-error"]')).not.toBeNull();
    expect(errored.container.querySelector('[data-testid="token-empty"]')).toBeNull();
    act(() => {
      errored.container.querySelector('[data-testid="token-retry-button"]').click();
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    errored.unmount();

    // 3. payment_failed does not become a pickup token
    const failed = render(
      <TokenView
        me={me}
        state={{
          loading: false,
          error: null,
          orders: [{ id: "o-fail", studentId: "u1", stallId: "ccc", stallName: "Campus Central Café", token: "A-101", status: "payment_failed" }],
          stalls: STALLS,
        }}
        refresh={refresh}
      />
    );
    expect(failed.container.querySelector('[data-testid="token-payment-action"]')).not.toBeNull();
    expect(failed.container.querySelector('[data-testid="token-active-view"]')).toBeNull();
    expect(failed.container.textContent).toContain("Payment failed");
    failed.unmount();

    // 4. Multiple active orders: ready wins over received, and lists other active orders
    const multi = render(
      <TokenView
        me={me}
        state={{
          loading: false,
          error: null,
          orders: [
            { id: "o-recv", studentId: "u1", stallId: "sth", stallName: "South Tiffin Hut", token: "B-201", status: "received", slot: { label: "ASAP" }, payment: { method: "upi", status: "paid" } },
            { id: "o-ready", studentId: "u1", stallId: "ccc", stallName: "Campus Central Café", counter: "Counter 03", token: "A-128", status: "ready", slot: { label: "ASAP" }, payment: { method: "upi", status: "paid" } },
          ],
          stalls: STALLS,
        }}
        refresh={refresh}
      />
    );
    expect(multi.container.querySelector('[data-testid="token-active-view"]').textContent).toContain("A-128");
    expect(multi.container.querySelector('[data-testid="other-active-tokens"]').textContent).toContain("B-201");
    multi.unmount();

    // 5. No valid token after successful load shows empty state
    const empty = render(<TokenView me={me} state={{ loading: false, error: null, orders: [], stalls: STALLS }} refresh={refresh} />);
    expect(empty.container.querySelector('[data-testid="token-empty"]')).not.toBeNull();
    empty.unmount();
  });
});
