// Persistence boundary. Swap these for Node.js API calls (GET /state, POST /actions) later.
const KEY = "smartbite:state:v1";

export const repository = {
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  },
  clear() {
    localStorage.removeItem(KEY);
  },
  subscribe(onChange) {
    const handler = (e) => {
      if (e.key === KEY && e.newValue) onChange(JSON.parse(e.newValue));
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  },
};
