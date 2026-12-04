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
    target: '[data-tour="student-stalls"]',
    title: "Browse campus stalls",
    description: "Check live crowd levels and estimated wait times across campus counters before you walk over.",
    fallbackNote: "Stalls appear here once loaded.",
  },
  {
    id: "menu",
    route: "/stalls/ccc",
    target: '[data-tour="student-menu"]',
    title: "Explore stall menus & cart",
    description: "View item availability, veg/non-veg marks, and prep times, then add dishes to your cart.",
    fallbackNote: "Select any stall to view its menu items and cart bar.",
  },
  {
    id: "checkout",
    route: "/checkout",
    target: '[data-tour="student-checkout-slot"]',
    title: "Pick a safe pickup slot",
    description: "Choose ASAP or a scheduled slot that fits your break window without clashing with classes.",
    fallbackNote: "Add an item to your cart first to see the live pickup slot picker here.",
  },
  {
    id: "timetable",
    route: "/timetable",
    target: '[data-tour="student-timetable"]',
    title: "Sync your class timetable",
    description: "Upload CSV/JSON or edit your weekly classes so SmartBite computes safe pickup windows and leave times.",
    fallbackNote: "Use the timetable editor on this page to upload and save your schedule.",
  },
  {
    id: "orders",
    route: "/orders",
    target: '[data-tour="student-orders"]',
    title: "Track your orders",
    description: "Follow your order status from received to accepted, preparing, and ready for pickup.",
    fallbackNote: "Your active and past orders will appear in this list.",
  },
  {
    id: "token",
    route: "/token",
    target: '[data-tour="student-token"]',
    title: "Show your pickup token",
    description: "When your order is ready, open Token to show your pickup code and QR at the counter.",
    fallbackNote: "Once you place an order, your live pickup token and QR code appear here.",
  },
  {
    id: "alerts",
    route: "/alerts",
    target: '[data-tour="student-alerts"]',
    title: "Stay updated with alerts",
    description: "Receive notifications when your order is ready or if a counter posts a delay update.",
    fallbackNote: "Order and counter alerts appear here.",
  },
];

const VENDOR_STEPS = [
  {
    id: "dashboard",
    route: "/vendor",
    target: '[data-tour="vendor-dashboard"]',
    title: "Stall overview & status",
    description: "Monitor active queue counts, kitchen load, and pause or resume incoming orders for your stall.",
    fallbackNote: "Your stall dashboard controls appear on this page.",
  },
  {
    id: "incoming",
    route: "/vendor/incoming",
    target: '[data-tour="vendor-incoming"]',
    title: "Review incoming orders",
    description: "Accept new student orders into your kitchen queue or reject unavailable requests with a reason.",
    fallbackNote: "New incoming student orders appear here for acceptance.",
  },
  {
    id: "kitchen",
    route: "/vendor/kitchen",
    target: '[data-tour="vendor-kitchen"]',
    title: "Run the kitchen queue",
    description: "Advance orders through Accepted, Preparing, and Ready so students know when to head to the counter.",
    fallbackNote: "Accepted and preparing orders appear in this kitchen queue.",
  },
  {
    id: "verify",
    route: "/vendor/verify",
    target: '[data-tour="vendor-verify"]',
    title: "Verify pickup tokens",
    description: "Scan or enter the student's pickup token at the counter to confirm handover and mark Collected.",
    fallbackNote: "Use the token input on this page to verify pickups.",
  },
  {
    id: "menu",
    route: "/vendor/menu",
    target: '[data-tour="vendor-menu"]',
    title: "Manage menu & stock",
    description: "Update item stock counts or toggle sold-out items so student menus stay accurate.",
    fallbackNote: "Stall availability and item stock controls appear here.",
  },
  {
    id: "reports",
    route: "/vendor/reports",
    target: '[data-tour="vendor-reports"]',
    title: "Track reports & issues",
    description: "Review daily order metrics, no-shows, and resolve any student-reported pickup issues.",
    fallbackNote: "Daily order reports and issue logs appear here.",
  },
];

const TEAM_STEP = {
  id: "team",
  route: "/vendor/team",
  target: '[data-tour="vendor-team"]',
  title: "Manage team roles",
  description: "Assign vendor or admin access for campus counter staff from one place.",
  fallbackNote: "Team member roles are managed on this page.",
};

export function getTourSteps(audience = "student", { isAdmin = false } = {}) {
  if (audience === "vendor") {
    return isAdmin ? [...VENDOR_STEPS, TEAM_STEP] : [...VENDOR_STEPS];
  }
  return [...STUDENT_STEPS];
}
