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

export const WAIT_BADGE_LABELS = {
  live: "LIVE UPDATED",
  estimated: "ESTIMATED",
  vendor: "VENDOR UPDATED",
};

/** Wait estimate with a labelled source: prefers live backend `stall.wait`. */
export function waitInfo(state, stall) {
  if (!stall) return { min: 5, max: 9, crowd: "low", ahead: 0, source: "Estimated", sourceKind: "estimated" };
  if (stall.wait && typeof stall.wait.min === "number") {
    return stall.wait;
  }
  const ahead = (state?.orders || []).filter((o) => o.stallId === stall.id && IN_QUEUE.includes(o.status)).length;
  const delay = state?.settings?.[stall.id]?.delayMins || 0;
  const min = 4 + ahead * 2 + delay;
  const crowd = ahead <= 2 ? "low" : ahead <= 5 ? "moderate" : "high";
  const sourceKind = delay ? "vendor" : ahead > 0 ? "live" : "estimated";
  const source = delay
    ? `Vendor updated · +${delay} min kitchen delay`
    : ahead > 0
      ? `Live queue · ${ahead} order${ahead === 1 ? "" : "s"} ahead`
      : "Estimated from today's average";
  return { min, max: min + 4, crowd, ahead, source, sourceKind };
}

/** Fallback 15-minute slots when offline. */
export function pickupSlots() {
  const start = new Date();
  start.setSeconds(0, 0);
  start.setMinutes(Math.ceil((start.getMinutes() + 15) / 15) * 15);
  return Array.from({ length: 8 }, (_, i) => {
    const t = new Date(start.getTime() + i * 15 * 60000);
    return { time: t.toISOString(), label: timeOf(t.toISOString()), capacity: 6, booked: 0, left: 6, full: false, load: "low" };
  });
}
