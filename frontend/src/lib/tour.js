/**
 * Onboarding tour definitions and per-user completion persistence.
 */

export const TOUR_STORAGE_PREFIX = "smartbite.tour.v1";

export function tourStorageKey(userId, audience = "student") {
  return `${TOUR_STORAGE_PREFIX}:${audience}:${userId || "anon"}`;
}

export function isTourCompleted(userId, audience = "student", storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return true;
  try {
    return storage.getItem(tourStorageKey(userId, audience)) === "done";
  } catch {
    return false;
  }
}

export function markTourCompleted(userId, audience = "student", storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(tourStorageKey(userId, audience), "done");
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function resetTourCompleted(userId, audience = "student", storage = typeof window !== "undefined" ? window.localStorage : null) {
  if (!storage) return;
  try {
    storage.removeItem(tourStorageKey(userId, audience));
  } catch {
    // Ignore storage errors
  }
}

const STUDENT_STEPS = [
  {
    id: "stalls",
    route: "/stalls",
    title: "Browse campus stalls",
    description: "Check live crowd levels and estimated wait times across campus counters before you walk over.",
  },
  {
    id: "menu",
    route: "/stalls/ccc",
    title: "Explore stall menus",
    description: "View item availability, veg/non-veg marks, and prep times, then add dishes to your cart.",
  },
  {
    id: "checkout",
    route: "/checkout",
    title: "Pick a safe pickup slot",
    description: "Choose ASAP or a scheduled slot that fits your break window without clashing with classes.",
  },
  {
    id: "timetable",
    route: "/timetable",
    title: "Sync your class timetable",
    description: "Upload CSV/JSON or edit your weekly classes so SmartBite computes safe pickup windows and leave times.",
  },
  {
    id: "orders",
    route: "/orders",
    title: "Track your orders",
    description: "Follow your order status from received to accepted, preparing, and ready for pickup.",
  },
  {
    id: "token",
    route: "/token",
    title: "Show your pickup token",
    description: "When your order is ready, open Token to show your pickup code and QR at the counter.",
  },
  {
    id: "alerts",
    route: "/alerts",
    title: "Stay updated with alerts",
    description: "Receive notifications when your order is ready or if a counter posts a delay update.",
  },
];

const VENDOR_STEPS = [
  {
    id: "dashboard",
    route: "/vendor",
    title: "Stall overview & status",
    description: "Monitor active queue counts, kitchen load, and pause or resume incoming orders for your stall.",
  },
  {
    id: "incoming",
    route: "/vendor/incoming",
    title: "Review incoming orders",
    description: "Accept new student orders into your kitchen queue or reject unavailable requests with a reason.",
  },
  {
    id: "kitchen",
    route: "/vendor/kitchen",
    title: "Run the kitchen queue",
    description: "Advance orders through Accepted, Preparing, and Ready so students know when to head to the counter.",
  },
  {
    id: "verify",
    route: "/vendor/verify",
    title: "Verify pickup tokens",
    description: "Scan or enter the student's pickup token at the counter to confirm handover and mark Collected.",
  },
  {
    id: "menu",
    route: "/vendor/menu",
    title: "Manage menu & stock",
    description: "Update item stock counts or toggle sold-out items so student menus stay accurate.",
  },
  {
    id: "reports",
    route: "/vendor/reports",
    title: "Track reports & issues",
    description: "Review daily order metrics, no-shows, and resolve any student-reported pickup issues.",
  },
];

const TEAM_STEP = {
  id: "team",
  route: "/vendor/team",
  title: "Manage team roles",
  description: "Assign vendor or admin access for campus counter staff from one place.",
};

export function getTourSteps(audience = "student", { isAdmin = false } = {}) {
  if (audience === "vendor") {
    return isAdmin ? [...VENDOR_STEPS, TEAM_STEP] : [...VENDOR_STEPS];
  }
  return [...STUDENT_STEPS];
}
