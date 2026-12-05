import fs from "fs";
import path from "path";
import { activeStudentTab, consoleSwitchLabel } from "./nav";
import { STALLS } from "../data/catalog";

describe("StudentShell navigation & admin console switch", () => {
  test("only one student tab is active on /orders, /orders/:id, /token, /stalls, /alerts, /timetable", () => {
    const tabIds = ["stalls", "timetable", "token", "orders", "alerts"];

    const activeOnOrders = tabIds.filter((id) => activeStudentTab("/orders") === id);
    expect(activeOnOrders).toEqual(["orders"]);

    const activeOnOrderDetail = tabIds.filter((id) => activeStudentTab("/orders/seed-A-128") === id);
    expect(activeOnOrderDetail).toEqual(["token"]);

    const activeOnToken = tabIds.filter((id) => activeStudentTab("/token") === id);
    expect(activeOnToken).toEqual(["token"]);

    const activeOnStalls = tabIds.filter((id) => activeStudentTab("/stalls/ccc") === id);
    expect(activeOnStalls).toEqual(["stalls"]);

    const activeOnAlerts = tabIds.filter((id) => activeStudentTab("/alerts") === id);
    expect(activeOnAlerts).toEqual(["alerts"]);

    const activeOnTimetable = tabIds.filter((id) => activeStudentTab("/timetable") === id);
    expect(activeOnTimetable).toEqual(["timetable"]);
  });

  test("consoleSwitchLabel returns Admin console for admin, Vendor console for vendor, null for student", () => {
    expect(consoleSwitchLabel("admin")).toBe("Admin console");
    expect(consoleSwitchLabel("vendor")).toBe("Vendor console");
    expect(consoleSwitchLabel("student")).toBeNull();
  });

  test("StudentShell renders switch-to-vendor on mobile (not hidden)", () => {
    const src = fs.readFileSync(path.join(__dirname, "../components/StudentShell.jsx"), "utf8");
    expect(src).toContain('to: "/token"');
    expect(src).toContain('data-testid="switch-to-vendor"');
    const switchBlock = src.slice(src.indexOf("switchLabel &&"), src.indexOf("<UserButton"));
    expect(switchBlock).not.toContain("hidden");
  });

  test("every stall has 7-9 items with local images and required metadata", () => {
    expect(STALLS).toHaveLength(4);
    for (const stall of STALLS) {
      expect(stall.menu.length).toBeGreaterThanOrEqual(7);
      expect(stall.menu.length).toBeLessThanOrEqual(9);
      for (const item of stall.menu) {
        expect(typeof item.price).toBe("number");
        expect(item.category).toBeTruthy();
        expect(typeof item.veg).toBe("boolean");
        expect(typeof item.prepMins).toBe("number");
        expect(typeof item.stock).toBe("number");
        expect(typeof item.soldOut).toBe("boolean");
        expect(item.desc).toBeTruthy();
        expect(item.image).toMatch(/^\/images\/menu\/[a-z0-9-]+\.(jpg|png|webp)$/);
        expect(item.image).toBe(`/images/menu/${item.id}.${item.id === "cheese-maggi" ? "png" : "jpg"}`);
        expect(item.imageAlt).toBeTruthy();
        const diskPath = path.join(__dirname, "../../public", item.image);
        expect(fs.existsSync(diskPath)).toBe(true);
        expect(fs.statSync(diskPath).size).toBeGreaterThan(1000);
      }
    }
  });

  test("Landing pickup card displays SmartBite headline and A-128 token proof", () => {
    const landing = fs.readFileSync(path.join(__dirname, "../pages/Landing.jsx"), "utf8");
    expect(landing).toContain('data-testid="landing-pickup-title"');
    expect(landing).toContain("SmartBite");
    expect(landing).toContain("A-128");
    expect(landing).toContain("Counter 03");
    expect(landing).toContain("Ready in ~9 min");
  });
});
