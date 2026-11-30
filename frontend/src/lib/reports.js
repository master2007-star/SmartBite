import { STALLS } from "@/data/catalog";

const isToday = (iso) => new Date(iso).toDateString() === new Date().toDateString();

export function todayStats(orders) {
  const today = orders.filter((o) => isToday(o.createdAt));
  const collected = today.filter((o) => o.status === "collected");
  const revenue = collected.reduce((s, o) => s + o.total, 0);
  const prep = collected.map((o) => (new Date(o.collectedAt || o.etaAt) - new Date(o.createdAt)) / 60000).filter((m) => m > 0 && m < 120);
  const avgPrep = prep.length ? Math.round(prep.reduce((a, b) => a + b, 0) / prep.length) : 0;
  return {
    today, collected, revenue, avgPrep,
    rejected: today.filter((o) => o.status === "rejected").length,
    openIssues: orders.filter((o) => o.issue?.status === "open").length,
  };
}

export function byHour(orders) {
  const map = {};
  orders.forEach((o) => {
    const h = new Date(o.createdAt).getHours();
    map[h] = map[h] || { hour: h, orders: 0, revenue: 0 };
    map[h].orders += 1;
    if (o.status === "collected") map[h].revenue += o.total;
  });
  return Object.values(map).sort((a, b) => a.hour - b.hour).map((r) => ({ ...r, label: `${r.hour % 12 || 12}${r.hour < 12 ? "a" : "p"}` }));
}

export function byItem(orders, stallId) {
  const menu = STALLS.find((s) => s.id === stallId).menu;
  return menu.map((m) => {
    const lines = orders.filter((o) => o.status === "collected").flatMap((o) => o.items.filter((l) => l.itemId === m.id));
    return { name: m.name, qty: lines.reduce((s, l) => s + l.qty, 0), revenue: lines.reduce((s, l) => s + l.qty * l.price, 0) };
  }).sort((a, b) => b.revenue - a.revenue);
}

export function byPayment(orders) {
  const label = { upi: "UPI", card: "Campus Card", cash: "Cash" };
  return Object.entries(label).map(([id, name]) => ({ name, orders: orders.filter((o) => o.payment.method === id).length }));
}
