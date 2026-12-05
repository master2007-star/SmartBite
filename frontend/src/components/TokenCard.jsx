import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, MapPin } from "lucide-react";
import { DemoTag, StatusPill } from "@/components/common";
import { minsUntil, timeOf } from "@/lib/format";
import { useNow } from "@/lib/useNow";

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
    <div className="overflow-hidden rounded-xl border bg-card" data-testid="token-card">
      {order.status === "ready" && (
        <div className="flex items-center gap-2 border-b border-emerald-800/20 bg-emerald-100 px-5 py-3 text-sm font-bold text-emerald-950" role="status" aria-live="polite" data-testid="student-ready-banner">
          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden />
          Ready for pickup · Go to {counterLabel}
        </div>
      )}
      <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Pickup token</p>
          <p className="font-token text-4xl font-bold leading-none tracking-tight text-foreground sm:text-5xl" data-testid="token-value">{order.token}</p>
        </div>
        <StatusPill status={order.status} data-testid="token-status" />
      </div>
      <div className="grid gap-5 px-5 py-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="relative mx-auto w-fit rounded-lg border bg-white p-3" data-testid="token-qr">
          <QRCodeSVG value={qrPayload} size={132} level="M" fgColor="#111827" />
          <DemoTag className="absolute -bottom-2.5 left-1/2 -translate-x-1/2">{order.token} · QR</DemoTag>
        </div>
        <dl className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Counter</dt>
            <dd className="font-semibold" data-testid="token-counter">{counterLabel}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Estimated</dt>
            <dd className="font-semibold tnum" data-testid="token-eta">{eta}</dd>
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
          <div className="col-span-2 rounded-md bg-secondary/70 px-2.5 py-1.5 text-[11px] text-muted-foreground" data-testid="vendor-only-collect-note">
            Express handover at {counterLabel} · Only counter staff can confirm Collected.
          </div>
        </dl>
      </div>
    </div>
  );
}
