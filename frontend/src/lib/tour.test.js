import fs from "fs";
import path from "path";
import {
  getTourSteps,
  isTourCompleted,
  markTourCompleted,
  resetTourCompleted,
} from "./tour";

function createMemoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

describe("Onboarding tour steps & per-user persistence", () => {
  test("student tour includes all 7 student workflow steps with routes and targets", () => {
    const steps = getTourSteps("student");
    expect(steps.map((s) => s.id)).toEqual([
      "stalls",
      "menu",
      "checkout",
      "timetable",
      "orders",
      "token",
      "alerts",
    ]);
    expect(steps.map((s) => s.route)).toEqual([
      "/stalls",
      "/stalls/ccc",
      "/checkout",
      "/timetable",
      "/orders",
      "/token",
      "/alerts",
    ]);
    steps.forEach((s) => expect(s.target).toMatch(/^\[data-tour="/));
  });

  test("vendor tour hides team step for vendor and includes it for admin with routes and targets", () => {
    const vendorSteps = getTourSteps("vendor", { isAdmin: false });
    expect(vendorSteps.map((s) => s.id)).toEqual([
      "dashboard",
      "incoming",
      "kitchen",
      "verify",
      "menu",
      "reports",
    ]);

    const adminSteps = getTourSteps("vendor", { isAdmin: true });
    expect(adminSteps.map((s) => s.id)).toEqual([
      "dashboard",
      "incoming",
      "kitchen",
      "verify",
      "menu",
      "reports",
      "team",
    ]);
    adminSteps.forEach((s) => {
      expect(s.route).toMatch(/^\/vendor/);
      expect(s.target).toMatch(/^\[data-tour="/);
    });
  });

  test("tour completion is persisted per userId and audience", () => {
    const storage = createMemoryStorage();
    expect(isTourCompleted("user_1", "student", storage)).toBe(false);

    markTourCompleted("user_1", "student", storage);
    expect(isTourCompleted("user_1", "student", storage)).toBe(true);
    expect(isTourCompleted("user_2", "student", storage)).toBe(false);
    expect(isTourCompleted("user_1", "vendor", storage)).toBe(false);

    resetTourCompleted("user_1", "student", storage);
    expect(isTourCompleted("user_1", "student", storage)).toBe(false);
  });

  test("AuthPages replaces oversized A-128 visual with local hero-dosa image", () => {
    const authPath = path.join(__dirname, "..", "pages", "AuthPages.jsx");
    const src = fs.readFileSync(authPath, "utf8");
    expect(src).toContain("/images/hero-dosa.jpg");
    expect(src).toContain("Token A-128 · Counter 03");
    expect(src).not.toContain("text-7xl");

    const heroImg = path.join(__dirname, "..", "..", "public", "images", "hero-dosa.jpg");
    expect(fs.existsSync(heroImg)).toBe(true);
  });
});
