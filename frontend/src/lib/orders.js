/**
 * Domain model + pure state transitions. A future Node.js API can implement the same
 * actions server-side; the UI only talks to `dispatch(action)` via OrderStore.
 *
 * @typedef {'placed'|'accepted'|'preparing'|'ready'|'collected'|'rejected'} OrderStatus
 * @typedef {{itemId:string,name:string,price:number,qty:number}} OrderLine
 * @typedef {{id:string,token:string,stallId:string,userId:string,studentName:string,items:OrderLine[],
 *   subtotal:number,fee:number,total:number,slot:{type:'asap'|'scheduled',time:string|null},
 *   payment:{method:string,status:'paid'|'pending'|'refunded'|'failed',ref:string},
 *   status:OrderStatus,rejectReason?:string,delayMins:number,delayNote?:string,etaAt:string,
 *   createdAt:string,history:{status:string,at:string,note?:string}[],notes?:string,
 *   issue?:{type:string,note:string,status:'open'|'resolved',resolution?:string,at:string},sample?:boolean}} Order
 */

export const ACTIVE = ["placed", "accepted", "preparing", "ready"];
export const IN_QUEUE = ["placed", "accepted", "preparing"];

export const STATUS_META = {
  placed: { label: "Placed", tone: "info" },
  accepted: { label: "Accepted", tone: "info" },
  preparing: { label: "Preparing", tone: "warn" },
  ready: { label: "Ready for pickup", tone: "ok" },
  collected: { label: "Collected", tone: "neutral" },
  rejected: { label: "Rejected", tone: "bad" },
};

export const STEPS = ["placed", "accepted", "preparing", "ready", "collected"];

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
const addMins = (iso, m) => new Date(new Date(iso).getTime() + m * 60000).toISOString();

const STUDENT_MSG = {
  accepted: (o) => ["Order accepted", `${o.token} was accepted. We'll start preparing it shortly.`],
  preparing: (o) => ["Now preparing", `The kitchen started on ${o.token}.`],
  ready: (o) => ["Ready for pickup", `${o.token} is ready. Show your token at the counter.`],
  collected: (o) => ["Order collected", `Enjoy your meal! ${o.token} is complete.`],
  rejected: (o) => ["Order rejected", `${o.token} was rejected: ${o.rejectReason}. Refund initiated (demo).`],
};

function notify(state, n, now) {
  return { ...state, notifications: [{ id: uid(), at: now, read: false, ...n }, ...state.notifications].slice(0, 200) };
}

function patchOrder(state, id, fn) {
  return { ...state, orders: state.orders.map((o) => (o.id === id ? fn(o) : o)) };
}

function transition(state, id, status, now, extra = {}) {
  const order = state.orders.find((o) => o.id === id);
  if (!order) return state;
  let next = patchOrder(state, id, (o) => ({
    ...o, ...extra, status, history: [...o.history, { status, at: now, note: extra.rejectReason }],
  }));
  const updated = next.orders.find((o) => o.id === id);
  const [title, body] = STUDENT_MSG[status](updated);
  next = notify(next, { audience: "student", userId: order.userId, orderId: id, title, body, kind: status }, now);
  return next;
}

/** viewer: {audience:'student', userId} | {audience:'vendor', stallId} */
export function isMine(n, viewer) {
  if (n.audience !== viewer.audience) return false;
  return viewer.audience === "student" ? n.userId === viewer.userId : n.stallId === viewer.stallId;
}

export function queueAhead(state, stallId, excludeId) {
  return state.orders.filter((o) => o.stallId === stallId && IN_QUEUE.includes(o.status) && o.id !== excludeId).length;
}

export function prepMinutes(stall, items) {
  const max = Math.max(...items.map((l) => stall.menu.find((m) => m.id === l.itemId)?.prepMins || 5));
  return max + Math.max(0, items.reduce((s, l) => s + l.qty, 0) - 1);
}

export function applyAction(state, action) {
  const now = action.now || new Date().toISOString();
  switch (action.type) {
    case "HYDRATE":
      return action.state;
    case "PLACE_ORDER": {
      const { draft } = action;
      const stall = state.stalls.find((s) => s.id === draft.stallId);
      const seq = (state.tokenSeq[stall.id] || 100) + 1;
      const ahead = queueAhead(state, stall.id);
      const prep = prepMinutes(stall, draft.items) + ahead * 2 + (state.settings[stall.id]?.delayMins || 0);
      const etaAt = draft.slot.type === "scheduled" ? draft.slot.time : addMins(now, prep);
      const order = {
        id: uid(), token: `${stall.prefix}-${seq}`, status: "placed", delayMins: 0, createdAt: now, etaAt,
        history: [{ status: "placed", at: now }], ...draft,
        payment: { ...draft.payment, ref: `DEMO-${seq}${Date.now().toString().slice(-4)}` },
      };
      const stalls = state.stalls.map((s) => (s.id !== stall.id ? s : {
        ...s, menu: s.menu.map((m) => {
          const line = draft.items.find((l) => l.itemId === m.id);
          if (!line) return m;
          const stock = Math.max(0, m.stock - line.qty);
          return { ...m, stock, soldOut: m.soldOut || stock === 0 };
        }),
      }));
      let next = { ...state, stalls, orders: [order, ...state.orders], tokenSeq: { ...state.tokenSeq, [stall.id]: seq }, lastPlacedId: order.id };
      next = notify(next, { audience: "student", userId: order.userId, orderId: order.id, title: "Order placed", body: `Your token is ${order.token}. Waiting for ${stall.name} to accept.`, kind: "placed" }, now);
      next = notify(next, { audience: "vendor", stallId: stall.id, orderId: order.id, title: "New order", body: `${order.token} · ${order.studentName} · ₹${order.total}`, kind: "placed" }, now);
      return next;
    }
    case "ACCEPT":
      return transition(state, action.id, "accepted", now);
    case "START_PREP":
      return transition(state, action.id, "preparing", now);
    case "READY":
      return transition(state, action.id, "ready", now, { etaAt: now });
    case "COLLECT": {
      const o = state.orders.find((x) => x.id === action.id);
      const payment = o.payment.status === "pending" ? { ...o.payment, status: "paid" } : o.payment;
      return transition(state, action.id, "collected", now, { collectedAt: now, payment });
    }
    case "REJECT": {
      const o = state.orders.find((x) => x.id === action.id);
      const payment = { ...o.payment, status: o.payment.method === "cash" ? "pending" : "refunded" };
      return transition(state, action.id, "rejected", now, { rejectReason: action.reason, payment });
    }
    case "DELAY": {
      const o = state.orders.find((x) => x.id === action.id);
      if (!o) return state;
      let next = patchOrder(state, o.id, (x) => ({
        ...x, delayMins: x.delayMins + action.mins, delayNote: action.note, etaAt: addMins(x.etaAt, action.mins),
        history: [...x.history, { status: "delayed", at: now, note: `+${action.mins} min${action.note ? ` · ${action.note}` : ""}` }],
      }));
      return notify(next, { audience: "student", userId: o.userId, orderId: o.id, title: `Delayed by ${action.mins} min`, body: action.note || `${o.token} needs a little more time.`, kind: "delay" }, now);
    }
    case "UPDATE_ITEM":
      return {
        ...state,
        stalls: state.stalls.map((s) => (s.id !== action.stallId ? s : {
          ...s, menu: s.menu.map((m) => (m.id === action.itemId ? { ...m, ...action.patch } : m)),
        })),
      };
    case "SET_STALL_SETTINGS":
      return { ...state, settings: { ...state.settings, [action.stallId]: { ...state.settings[action.stallId], ...action.patch } } };
    case "REPORT_ISSUE": {
      const o = state.orders.find((x) => x.id === action.id);
      const next = patchOrder(state, o.id, (x) => ({ ...x, issue: { type: action.issueType, note: action.note, status: "open", at: now } }));
      return notify(next, { audience: "vendor", stallId: o.stallId, orderId: o.id, title: "Issue reported", body: `${o.token} · ${action.issueType}`, kind: "issue" }, now);
    }
    case "RESOLVE_ISSUE": {
      const o = state.orders.find((x) => x.id === action.id);
      const payment = action.refund ? { ...o.payment, status: "refunded" } : o.payment;
      const next = patchOrder(state, o.id, (x) => ({ ...x, payment, issue: { ...x.issue, status: "resolved", resolution: action.resolution } }));
      return notify(next, { audience: "student", userId: o.userId, orderId: o.id, title: "Issue resolved", body: `${o.token}: ${action.resolution}`, kind: "resolved" }, now);
    }
    case "MARK_READ":
      return { ...state, notifications: state.notifications.map((n) => (isMine(n, action.viewer) ? { ...n, read: true } : n)) };
    default:
      return state;
  }
}
