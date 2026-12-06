import { QRCodeSVG } from "qrcode.react";
import { Check, CheckCircle2, MapPin } from "lucide-react";
import { DemoTag, StatusPill } from "@/components/common";
import { minsUntil, timeOf } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

const STEPS = [
  { id: "received", label: "Received" },
  { id: "accepted", label: "Accepted" },
  { id: "preparing", label: "Preparing" },
  { id: "ready", label: "Ready" },
];

const CONFETTI = [
  { left: "8%", delay: "0s", color: "#f59e0b" },
  { left: "22%", delay: "0.25s", color: "#10b981" },
  { left: "38%", delay: "0.1s", color: "#f97316" },
  { left: "55%", delay: "0.4s", color: "#38bdf8" },
  { left: "70%", delay: "0.15s", color: "#f59e0b" },
  { left: "84%", delay: "0.3s", color: "#10b981" },
  { left: "94%", delay: "0.05s", color: "#f97316" },
];

function TokenProgress({ status }) {
  const idx = status === "collected" ? STEPS.length : STEPS.findIndex((s) => s.id === status);
  if (idx < 0) return null;
  const pct = Math.min(100, (idx / (STEPS.length - 1)) * 100);
  return (
    <div className="px-6 pt-5" data-testid="token-progress" aria-label={`Order progress: ${STEPS[Math.min(idx, STEPS.length - 1)].label}`}>
      <div className="relative">
        <div className="absolute left-0 right-0 top-[13px] h-1.5 rounded-full bg-secondary" aria-hidden />
        <div className="absolute left-0 top-[13px] h-1.5 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-500 transition-all duration-700" style={{ width: `${pct}%` }} aria-hidden />
        <ol className="relative flex justify-between">
          {STEPS.map((s, i) => {
            const done = i < idx || status === "collected";
            const current = i === idx && status !== "collected";
            return (
              <li key={s.id} className="flex w-16 flex-col items-center gap-1.5 text-center">
                <span className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-bold transition-all duration-500",
                  done && "border-emerald-600 bg-emerald-600 text-white",
                  current && "border-orange-500 bg-card text-orange-600 ring-4 ring-orange-500/20",
                  !done && !current && "border-border bg-card text-muted-foreground",
                )}>
                  {done ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
                </span>
                <span className={cn("text-[11px] font-semibold", current ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

export function TokenCard({ order, stall }) {
  useNow(15000);
  const left = minsUntil(order.etaAt);
  const eta =
    order.status === "ready"
      ? "Ready now"
      : order.status === "collected"
        ? "Collected"
        : order.status === "rejected" || order.status === "no_show" || order.status === "payment_failed"
          ? "—"
          : left > 0
            ? `~${left} min`
            : "Any moment";
  const counterLabel = order.counter || stall?.counter || "Counter 03";
  const stallName = order.stallName || stall?.name || "Campus Stall";
  const stallLocation = stall?.location || "";
  const qrPayload = `SMARTBITE:${order.token}:${order.id}`;
  return (
    <div className="nm-raised overflow-hidden rounded-[2rem]" data-testid="token-card">
      {order.status === "ready" && (
        <div className="relative flex items-center gap-2 overflow-hidden border-b border-emerald-900/20 bg-gradient-to-r from-emerald-200 to-emerald-100 px-6 py-4 text-base font-extrabold text-emerald-950" role="status" aria-live="polite" data-testid="student-ready-banner">
          {CONFETTI.map((c, i) => (
            <span key={i} aria-hidden className="sb-confetti-dot" style={{ left: c.left, animationDelay: c.delay, backgroundColor: c.color }} />
          ))}
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          Ready for pickup · Go to {counterLabel}
        </div>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3 bg-gradient-to-br from-[#c23f08] to-[#7c1d00] px-6 py-6 text-white">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-white/80">Pickup token</p>
          <p className="font-token whitespace-nowrap text-5xl font-bold leading-none tracking-tight text-white drop-shadow-[0_4px_10px_rgb(0_0_0/0.35)] sm:text-7xl" data-testid="token-value">{order.token}</p>
        </div>
        <StatusPill status={order.status} data-testid="token-status" />
      </div>
      <TokenProgress status={order.status} />
      <div className="grid gap-6 px-6 py-6 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="nm-inset relative mx-auto w-fit rounded-2xl p-3" data-testid="token-qr">
          <QRCodeSVG value={qrPayload} size={132} level="M" fgColor="#111827" />
          <DemoTag className="absolute -bottom-2.5 left-1/2 -translate-x-1/2">{order.token} · QR</DemoTag>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Counter</dt>
            <dd className="text-lg font-extrabold" data-testid="token-counter">{counterLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Estimated</dt>
            <dd className="text-lg font-extrabold tnum" data-testid="token-eta">{eta}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Pickup</dt>
            <dd className="font-semibold tnum">{order.slot?.type === "asap" ? "ASAP" : order.slot?.label || timeOf(order.slot?.time)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Payment</dt>
            <dd className="font-semibold capitalize">{order.payment?.status}</dd>
          </div>
          <div className="col-span-2 flex items-start gap-1.5 text-xs text-muted-foreground">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            {stallName}{stallLocation ? ` · ${stallLocation}` : ""}
          </div>
          <div className="col-span-2 nm-inset px-3 py-2 text-xs font-medium text-foreground" data-testid="vendor-only-collect-note">
            Express handover at {counterLabel} · Only counter staff can confirm Collected.
          </div>
        </dl>
      </div>
    </div>
  );
}
