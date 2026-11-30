import { STALLS, VENDOR_STALL_ID } from "@/data/catalog";

const NAMES = ["Priya Sharma", "Arjun Mehta", "Sneha Reddy", "Karan Singh", "Ananya Iyer", "Rohit Gupta", "Meera Nair", "Vikram Rao", "Ishita Das", "Aditya Joshi"];
const PAY = ["upi", "upi", "upi", "card", "cash"];

function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const iso = (ms) => new Date(ms).toISOString();

function line(menu, id, qty = 1) {
  const m = menu.find((x) => x.id === id);
  return { itemId: m.id, name: m.name, price: m.price, qty };
}

function makeOrder({ token, userId, studentName, items, status, minsAgo, method = "upi", sample, issue, delayMins = 0 }) {
  const now = Date.now();
  const created = now - minsAgo * 60000;
  const subtotal = items.reduce((s, l) => s + l.price * l.qty, 0);
  const steps = ["placed", "accepted", "preparing", "ready", "collected"];
  const upto = status === "rejected" ? 0 : steps.indexOf(status);
  const history = steps.slice(0, upto + 1).map((s, i) => ({ status: s, at: iso(created + i * 3 * 60000) }));
  if (status === "rejected") history.push({ status: "rejected", at: iso(created + 60000), note: "Kitchen overloaded right now" });
  return {
    id: `seed-${token}`, token, stallId: VENDOR_STALL_ID, userId, studentName, items, subtotal, fee: 0, total: subtotal,
    slot: { type: "asap", time: null }, payment: { method, status: method === "cash" && status !== "collected" ? "pending" : status === "rejected" ? "refunded" : "paid", ref: `DEMO-${token.replace("-", "")}` },
    status, delayMins, createdAt: iso(created), etaAt: iso(created + (12 + delayMins) * 60000), history, sample,
    ...(status === "collected" ? { collectedAt: iso(created + 14 * 60000) } : {}),
    ...(status === "rejected" ? { rejectReason: "Kitchen overloaded right now" } : {}),
    ...(issue ? { issue } : {}),
  };
}

function history(menu) {
  const r = rng(7);
  const now = Date.now();
  const start = Math.max(now - 8 * 3600000, new Date().setHours(0, 0, 0, 0));
  const span = Math.max(now - 45 * 60000 - start, 3600000);
  return Array.from({ length: 84 }, (_, i) => {
    const pool = menu.filter((m) => m.id !== "cold-coffee" || r() > 0.4);
    const items = [line(menu, pool[Math.floor(r() * pool.length)].id, 1 + Math.floor(r() * 2))];
    if (r() > 0.5) items.push(line(menu, pool[Math.floor(r() * pool.length)].id));
    const merged = Object.values(items.reduce((a, l) => ({ ...a, [l.itemId]: a[l.itemId] ? { ...l, qty: a[l.itemId].qty + l.qty } : l }), {}));
    const minsAgo = Math.round((now - (start + (i / 84) * span + r() * 600000)) / 60000);
    return makeOrder({
      token: `A-${String(i + 20).padStart(3, "0")}`, userId: `sample-${i % 10}`, studentName: NAMES[i % 10],
      items: merged, status: i % 29 === 7 ? "rejected" : "collected", minsAgo: Math.max(minsAgo, 50), method: PAY[Math.floor(r() * PAY.length)], sample: true,
    });
  });
}

/** Fresh demo state. The signed-in student (if any) owns sample token A-128. */
export function buildSeed(viewer) {
  const stalls = JSON.parse(JSON.stringify(STALLS));
  const menu = stalls[0].menu;
  const meId = viewer?.role === "student" ? viewer.userId : "sample-rahul";
  const meName = viewer?.role === "student" ? viewer.name || "Rahul Verma" : "Rahul Verma";
  const active = [
    makeOrder({ token: "A-123", userId: "sample-3", studentName: "Karan Singh", items: [line(menu, "paneer-rice-bowl")], status: "collected", minsAgo: 40, method: "upi",
      issue: { type: "Charged twice", note: "UPI app shows two debits of ₹120 (demo).", status: "open", at: iso(Date.now() - 30 * 60000) } }),
    makeOrder({ token: "A-124", userId: "sample-2", studentName: "Sneha Reddy", items: [line(menu, "veg-sandwich", 2)], status: "ready", minsAgo: 14 }),
    makeOrder({ token: "A-125", userId: "sample-4", studentName: "Ananya Iyer", items: [line(menu, "paneer-rice-bowl"), line(menu, "veg-sandwich")], status: "preparing", minsAgo: 10, method: "card", delayMins: 5 }),
    makeOrder({ token: "A-126", userId: "sample-0", studentName: "Priya Sharma", items: [line(menu, "masala-dosa", 2)], status: "accepted", minsAgo: 6 }),
    makeOrder({ token: "A-127", userId: "sample-1", studentName: "Arjun Mehta", items: [line(menu, "veg-sandwich"), line(menu, "paneer-rice-bowl")], status: "placed", minsAgo: 2, method: "cash" }),
    makeOrder({ token: "A-128", userId: meId, studentName: meName, items: [line(menu, "masala-dosa"), line(menu, "veg-sandwich")], status: "preparing", minsAgo: 5 }),
  ];
  active.find((o) => o.token === "A-128").etaAt = iso(Date.now() + 9 * 60000);
  const at = iso(Date.now() - 4 * 60000);
  return {
    version: 1,
    seededFor: meId,
    stalls,
    orders: [...active.reverse(), ...history(menu).reverse()],
    notifications: [
      { id: "n-seed-1", audience: "student", userId: meId, orderId: "seed-A-128", title: "Now preparing", body: "The kitchen started on A-128.", kind: "preparing", at, read: false },
      { id: "n-seed-2", audience: "vendor", stallId: VENDOR_STALL_ID, orderId: "seed-A-127", title: "New order", body: "A-127 · Arjun Mehta · ₹180", kind: "placed", at, read: false },
      { id: "n-seed-3", audience: "vendor", stallId: VENDOR_STALL_ID, orderId: "seed-A-123", title: "Issue reported", body: "A-123 · Charged twice", kind: "issue", at, read: false },
    ],
    tokenSeq: { ccc: 128, sth: 40, cnb: 212, gng: 63 },
    settings: { ccc: { accepting: true, delayMins: 0, broadcast: "" } },
  };
}
