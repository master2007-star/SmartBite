/**
 * V3 Domain model + shared status vocabulary matching backend/orders_domain.py.
 */

export const ACTIVE = ["payment_processing", "payment_failed", "received", "accepted", "preparing", "ready"];
export const VALID_TOKEN_STATUSES = ["received", "accepted", "preparing", "ready"];
export const PAYMENT_PENDING_STATUSES = ["payment_failed", "payment_processing"];
export const IN_QUEUE = ["received", "accepted", "preparing"];
export const STEPS = ["received", "accepted", "preparing", "ready", "collected"];

const TOKEN_STATUS_RANK = { ready: 0, preparing: 1, accepted: 2, received: 3 };
const PAYMENT_STATUS_RANK = { payment_failed: 0, payment_processing: 1 };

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

export function selectTokenOrder(orders, userId) {
  const mine = (orders || []).filter((o) => o && (o.studentId === userId || o.userId === userId));
  const validOrders = mine
    .filter((o) => VALID_TOKEN_STATUSES.includes(o.status))
    .sort((a, b) => {
      const rankDiff = (TOKEN_STATUS_RANK[a.status] ?? 99) - (TOKEN_STATUS_RANK[b.status] ?? 99);
      if (rankDiff !== 0) return rankDiff;
      const slotDiff = pickupSortKey(a).localeCompare(pickupSortKey(b));
      if (slotDiff !== 0) return slotDiff;
      return (a.createdAt || "").localeCompare(b.createdAt || "");
    });

  const paymentOrders = mine
    .filter((o) => PAYMENT_PENDING_STATUSES.includes(o.status))
    .sort((a, b) => {
      const rankDiff = (PAYMENT_STATUS_RANK[a.status] ?? 99) - (PAYMENT_STATUS_RANK[b.status] ?? 99);
      if (rankDiff !== 0) return rankDiff;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });

  return {
    primary: validOrders[0] || null,
    others: validOrders.slice(1),
    paymentIssue: validOrders.length === 0 ? (paymentOrders[0] || null) : null,
  };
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
