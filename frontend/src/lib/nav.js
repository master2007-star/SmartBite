/**
 * Shared navigation helpers for StudentShell (desktop + mobile).
 */

export function activeStudentTab(pathname = "/") {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/timetable" || clean.startsWith("/timetable/")) return "timetable";
  if (clean === "/orders") return "orders";
  if (clean === "/token" || clean.startsWith("/orders/")) return "token";
  if (clean === "/alerts" || clean.startsWith("/alerts/")) return "alerts";
  return "stalls";
}

export function consoleSwitchLabel(role) {
  if (role === "admin") return "Admin console";
  if (role === "vendor") return "Vendor console";
  return null;
}
