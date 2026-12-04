import {
  ACTIVE,
  IN_QUEUE,
  STEPS,
  STATUS_META,
  VALID_TOKEN_STATUSES,
  diffOrderNotifications,
  normaliseOrder,
  selectTokenOrder,
  sortByPickupTime,
} from "./orders";
import { WAIT_BADGE_LABELS, waitInfo } from "./format";

describe("V3 order domain helpers", () => {
  test("STEPS follow Received -> Accepted -> Preparing -> Ready -> Collected", () => {
    expect(STEPS).toEqual(["received", "accepted", "preparing", "ready", "collected"]);
    expect(ACTIVE).toContain("payment_processing");
    expect(ACTIVE).toContain("payment_failed");
    expect(IN_QUEUE).toEqual(["received", "accepted", "preparing"]);
    expect(STATUS_META.no_show.label).toBe("No-show");
  });

  test("normaliseOrder maps legacy placed to received and preserves studentId", () => {
    const o = normaliseOrder({
      id: "o1",
      token: "A-128",
      status: "placed",
      studentId: "stu-1",
      delayMinutes: 5,
      history: [{ status: "placed", at: "2026-01-01T07:00:00Z" }],
    });
    expect(o.status).toBe("received");
    expect(o.userId).toBe("stu-1");
    expect(o.delayMins).toBe(5);
    expect(o.history[0].status).toBe("received");
  });

  test("sortByPickupTime orders earliest slot time first", () => {
    const a = { id: "a", slot: { time: "2026-01-01T08:00:00Z" }, createdAt: "2026-01-01T07:00:00Z" };
    const b = { id: "b", slot: { time: "2026-01-01T07:30:00Z" }, createdAt: "2026-01-01T07:05:00Z" };
    expect(sortByPickupTime([a, b]).map((x) => x.id)).toEqual(["b", "a"]);
  });

  test("diffOrderNotifications emits student notification on status sync", () => {
    const prev = [{ id: "o1", token: "A-128", stallId: "ccc", studentId: "s1", status: "received", total: 80 }];
    const next = [{ id: "o1", token: "A-128", stallId: "ccc", studentId: "s1", status: "ready", counter: "Counter 03", total: 80 }];
    const notes = diffOrderNotifications(prev, next);
    expect(notes).toHaveLength(1);
    expect(notes[0].audience).toBe("student");
    expect(notes[0].kind).toBe("ready");
  });

  test("waitInfo preserves LIVE UPDATED / ESTIMATED / VENDOR UPDATED labels", () => {
    expect(WAIT_BADGE_LABELS.live).toBe("LIVE UPDATED");
    expect(WAIT_BADGE_LABELS.estimated).toBe("ESTIMATED");
    expect(WAIT_BADGE_LABELS.vendor).toBe("VENDOR UPDATED");

    const info = waitInfo({ orders: [], settings: {} }, {
      id: "ccc",
      wait: { min: 6, max: 10, crowd: "moderate", ahead: 1, source: "Live queue · 1 order ahead", sourceKind: "live" },
    });
    expect(info.sourceKind).toBe("live");
    expect(info.min).toBe(6);
  });

  test("selectTokenOrder prioritizes ready > preparing > accepted > received and excludes payment_failed", () => {
    expect(VALID_TOKEN_STATUSES).toEqual(["received", "accepted", "preparing", "ready"]);
    const orders = [
      { id: "o-fail", studentId: "u1", status: "payment_failed", token: "A-101", createdAt: "2026-01-01T07:00:00Z" },
      { id: "o-recv", studentId: "u1", status: "received", token: "A-102", slot: { time: "2026-01-01T07:10:00Z" }, createdAt: "2026-01-01T07:01:00Z" },
      { id: "o-ready-late", studentId: "u1", status: "ready", token: "A-103", slot: { time: "2026-01-01T07:30:00Z" }, createdAt: "2026-01-01T07:02:00Z" },
      { id: "o-ready-early", studentId: "u1", status: "ready", token: "A-104", slot: { time: "2026-01-01T07:15:00Z" }, createdAt: "2026-01-01T07:03:00Z" },
      { id: "o-other-user", studentId: "u2", status: "ready", token: "A-199", createdAt: "2026-01-01T07:00:00Z" },
    ];
    const picked = selectTokenOrder(orders, "u1");
    expect(picked.primary.id).toBe("o-ready-early");
    expect(picked.others.map((o) => o.id)).toEqual(["o-ready-late", "o-recv"]);
    expect(picked.paymentIssue).toBeNull();

    const onlyFailed = selectTokenOrder([orders[0]], "u1");
    expect(onlyFailed.primary).toBeNull();
    expect(onlyFailed.paymentIssue.id).toBe("o-fail");
  });
});
