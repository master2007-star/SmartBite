import { IN_QUEUE } from "@/lib/orders";

export const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

export const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export const dateTimeOf = (iso) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export const minsUntil = (iso) => Math.round((new Date(iso).getTime() - Date.now()) / 60000);

export const ago = (iso) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)} h ago`;
};

/** Wait estimate with a labelled source: live queue for the real stall, sample figures otherwise. */
export function waitInfo(state, stall) {
  if (stall.sample) {
    return { min: stall.baseWait[0], max: stall.baseWait[1], crowd: stall.crowd, ahead: null, source: "Sample estimate (demo data)" };
  }
  const ahead = state.orders.filter((o) => o.stallId === stall.id && IN_QUEUE.includes(o.status)).length;
  const delay = state.settings[stall.id]?.delayMins || 0;
  const min = 4 + ahead * 2 + delay;
  const crowd = ahead <= 2 ? "low" : ahead <= 5 ? "moderate" : "high";
  return { min, max: min + 4, crowd, ahead, source: `Live queue · ${ahead} order${ahead === 1 ? "" : "s"} ahead${delay ? ` · +${delay} min vendor delay` : ""}` };
}

/** Next eight 15-minute pickup slots with sample capacity. */
export function pickupSlots() {
  const start = new Date();
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil((start.getMinutes() + 15) / 15) * 15);
  return Array.from({ length: 8 }, (_, i) => {
    const t = new Date(start.getTime() + i * 15 * 60000);
    const booked = (i * 3 + 5) % 9;
    return { time: t.toISOString(), label: timeOf(t.toISOString()), left: Math.max(0, 8 - booked) };
  });
}
