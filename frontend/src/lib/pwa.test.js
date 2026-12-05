import fs from "fs";
import path from "path";

const publicDir = path.join(__dirname, "..", "..", "public");

describe("PWA shell assets", () => {
  test("manifest icons exist and match their declared PNG dimensions", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(publicDir, "manifest.json"), "utf8"));
    expect(manifest.display).toBe("standalone");

    manifest.icons.forEach((icon) => {
      const bytes = fs.readFileSync(path.join(publicDir, icon.src.replace(/^\//, "")));
      expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
      const [width, height] = icon.sizes.split("x").map(Number);
      expect(bytes.readUInt32BE(16)).toBe(width);
      expect(bytes.readUInt32BE(20)).toBe(height);
    });
  });

  test("the mislabeled Cheese Maggi PNG is served with a .png path", () => {
    const bytes = fs.readFileSync(path.join(publicDir, "images", "menu", "cheese-maggi.png"));
    expect(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))).toBe(true);
  });

  test("service worker replaces only its versioned shell cache and fetches fresh navigations", () => {
    const worker = fs.readFileSync(path.join(publicDir, "sw.js"), "utf8");
    expect(worker).toMatch(/CACHE_NAME\s*=\s*`\$\{CACHE_PREFIX\}v2`/);
    expect(worker).toContain("k.startsWith(CACHE_PREFIX)");
    expect(worker).toContain('fetch(request, { cache: "no-store" })');
    expect(worker).toContain('cache.match("/index.html")');
  });
});
