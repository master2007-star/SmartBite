/**
 * V3 Domain model + shared status vocabulary matching backend/orders_domain.py.
 */

export const ACTIVE = ["payment_processing", "payment_failed", "received", "accepted", "preparing", "ready"];
export const IN_QUEUE = ["received", "accepted", "preparing"];
export const STEPS = ["received", "accepted", "preparing", "ready", "collected"];

export const STATUS_META = {
  payment_processing: { label: "Payment processing", tone: "warn" },
  payment_failed: { label: "Payment failed", tone: "bad" },
  received: { label: "Received", tone: "info" },
  placed: { label: "Received", tone: "info" },
  accepted: { label: "Accepted", tone: "info" },
  preparing: { label: "Preparing", tone: "warn" },
  ready: { label: "Ready for pickup", tone: "ok" },
  collected: { label: "Collected", tone: "neutral" },
  rejected: { label: "Rejected", tone: "bad" },
  no_show: { label: "No-show", tone: "bad" },
};

const uid = () => (typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

export function normaliseOrder(order) {
  if (!order) return order;
  const status = order.status === "placed" ? "received" : order.status;
  return {
    ...order,
    status,
    userId: order.studentId || order.userId,
    studentId: order.studentId || order.userId,
    delayMins: order.delayMinutes ?? order.delayMins ?? 0,
    delayMinutes: order.delayMinutes ?? order.delayMins ?? 0,
    history: (order.history || []).map((h) => ({
      ...h,
      status: h.status === "placed" ? "received" : h.status,
    })),
  };
}

export function pickupSortKey(order) {
  return order?.slot?.time || order?.etaAt || order?.createdAt || "";
}

export function sortByPickupTime(orders) {
  return [...orders].sort((a, b) => pickupSortKey(a).localeCompare(pickupSortKey(b)));
}

/** viewer: {audience:'student', userId} | {audience:'vendor', stallId} */
export function isMine(n, viewer) {
  if (n.audience !== viewer.audience) return false;
  return viewer.audience === "student" ? n.userId === viewer.userId : n.stallId === viewer.stallId;
}

export function queueAhead(state, stallId, excludeId) {
  return (state.orders || []).filter(
    (o) => o.stallId === stallId && IN_QUEUE.includes(o.status) && o.id !== excludeId
  ).length;
}

export function prepMinutes(stall, items) {
  if (!stall?.menu?.length || !items?.length) return 5;
  const max = Math.max(...items.map((l) => stall.menu.find((m) => m.id === l.itemId)?.prepMins || 5));
  return max + Math.max(0, items.reduce((s, l) => s + l.qty, 0) - 1);
}

const STUDENT_MSG = {
  received: (o) => ["Order received", `${o.token} was received by ${o.stallName || "the stall"}.`],
  accepted: (o) => ["Order accepted", `${o.token} was accepted. We'll start preparing it shortly.`],
  preparing: (o) => ["Now preparing", `The kitchen started on ${o.token}.`],
  ready: (o) => ["Ready for pickup", `${o.token} is ready at ${o.counter || "the counter"}. Show your token.`],
  collected: (o) => ["Order collected", `Enjoy your meal! ${o.token} is complete.`],
  rejected: (o) => ["Order rejected", `${o.token} was rejected: ${o.rejectReason || "Unable to fulfill"}.`],
  no_show: (o) => ["Marked as no-show", `${o.token} was not collected in time.`],
};

export function diffOrderNotifications(prevOrders, nextOrders) {
  const prevById = new Map((prevOrders || []).map((o) => [o.id, o]));
  const notes = [];
  const now = new Date().toISOString();
  for (const order of nextOrders || []) {
    const prev = prevById.get(order.id);
    if (!prev) {
      if (order.status === "received") {
        notes.push({
          id: uid(),
          at: order.createdAt || now,
          read: false,
          audience: "vendor",
          stallId: order.stallId,
          orderId: order.id,
          title: "New order",
          body: `${order.token} · ${order.studentName} · ₹${order.total}`,
          kind: "received",
        });
      }
      continue;
    }
    if (prev.status !== order.status && STUDENT_MSG[order.status]) {
      const [title, body] = STUDENT_MSG[order.status](order);
      notes.push({
        id: uid(),
        at: order.updatedAt || now,
        read: false,
        audience: "student",
        userId: order.studentId || order.userId,
        orderId: order.id,
        title,
        body,
        kind: order.status,
      });
    }
  }
  return notes;
}
