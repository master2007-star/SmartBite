import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";

const appearance = {
  variables: {
    colorPrimary: "#b43403",
    colorPrimaryForeground: "#ffffff",
    colorForeground: "#111827",
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    borderRadius: "0.5rem",
  },
};

const BACKEND_URL = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/+$/, "");
const FALLBACK_PUBLISHABLE_KEY = process.env.REACT_APP_CLERK_PUBLISHABLE_KEY || "";
const CONFIG_CACHE_KEY = "smartbite:clerk-config";

function readCachedConfig() {
  try {
    const raw = localStorage.getItem(CONFIG_CACHE_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    return cfg?.enabled && cfg?.publishable_key ? cfg : null;
  } catch {
    return null;
  }
}

function cacheConfig(cfg) {
  try {
    localStorage.setItem(CONFIG_CACHE_KEY, JSON.stringify(cfg));
  } catch {}
}

export default function ClerkAuthProvider({ children }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState(() => readCachedConfig());
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!BACKEND_URL) {
      if (FALLBACK_PUBLISHABLE_KEY) {
        setConfig({ enabled: true, publishable_key: FALLBACK_PUBLISHABLE_KEY, proxy_url: "" });
      } else {
        setUnavailable(true);
      }
      return;
    }
    const load = async (attempt = 0) => {
      try {
        const cfg = await (await fetch(`${BACKEND_URL}/api/clerk/config`)).json();
        if (cfg.enabled) {
          const proxyUrl = cfg.proxy_url?.startsWith("/") ? `${BACKEND_URL}${cfg.proxy_url}` : cfg.proxy_url;
          const nextConfig = { ...cfg, proxy_url: proxyUrl || "" };
          cacheConfig(nextConfig);
          return cancelled || setConfig(nextConfig);
        }
      } catch {}
      if (cancelled) return;
      if (attempt >= 20) {
        if (FALLBACK_PUBLISHABLE_KEY) {
          return setConfig({ enabled: true, publishable_key: FALLBACK_PUBLISHABLE_KEY, proxy_url: "" });
        }
        return setUnavailable(true);
      }
      setTimeout(() => load(attempt + 1), 700);
    };
    load();
    return () => { cancelled = true; };
  }, []);

  if (unavailable) return <p style={{ padding: 24 }}>Sign-in is unavailable right now. Refresh the page to try again.</p>;
  if (!config) return null;
  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
