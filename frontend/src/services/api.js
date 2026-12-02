import axios from "axios";

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/+$/, "");
export const API_BASE = BACKEND_URL ? `${BACKEND_URL}/api` : "/api";

async function req(method, path, { data, params, headers } = {}) {
  const res = await axios({
    method,
    url: `${API_BASE}${path}`,
    data,
    params,
    headers,
    timeout: 15000,
  });
  return res.data;
}

export const smartbiteApi = {
  health: () => req("get", "/health"),
  getCatalog: (headers) => req("get", "/catalog", { headers }),
  getSlots: (stallId, headers) => req("get", `/stalls/${stallId}/slots`, { headers }),
  validateCheckout: (body, headers) => req("post", "/checkout/validate", { data: body, headers }),
  createOrder: (body, headers) => req("post", "/orders", { data: body, headers }),
  listOrders: (params, headers) => req("get", "/orders", { params, headers }),
  getOrder: (orderId, headers) => req("get", `/orders/${orderId}`, { headers }),
  getPickupCard: (orderId, headers) => req("get", `/orders/${orderId}/pickup`, { headers }),
  submitPayment: (orderId, body, headers) => req("post", `/orders/${orderId}/payment`, { data: body, headers }),
  reportIssue: (orderId, body, headers) => req("post", `/orders/${orderId}/issue`, { data: body, headers }),
  getTimetable: (headers) => req("get", "/me/timetable", { headers }),
  saveTimetable: (timetable, headers) => req("put", "/me/timetable", { data: { timetable }, headers }),

  // Vendor endpoints
  vendorOrders: (stallId, headers) => req("get", "/vendor/orders", { params: { stallId }, headers }),
  vendorVerify: (body, headers) => req("post", "/vendor/verify", { data: body, headers }),
  vendorUpdateMenu: (itemId, body, headers) => req("patch", `/vendor/menu/${itemId}`, { data: body, headers }),
  vendorUpdateSettings: (body, headers) => req("patch", "/vendor/settings", { data: body, headers }),
  vendorAction: (orderId, action, body, headers) => req("post", `/orders/${orderId}/${action}`, { data: body || {}, headers }),
};
