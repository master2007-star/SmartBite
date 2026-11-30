import { Check, Clock3, X } from "lucide-react";
import { STEPS, STATUS_META } from "@/lib/orders";
import { timeOf } from "@/lib/format";
import { cn } from "@/lib/utils";

const LABEL = { placed: "Order placed", accepted: "Accepted by stall", preparing: "Preparing", ready: "Ready for pickup", collected: "Collected" };

export function OrderTimeline({ order }) {
  if (order.status === "rejected") {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-bad-bg p-4 text-bad-fg" data-testid="timeline-rejected">
        <X className="mt-0.5 h-5 w-5" aria-hidden />
        <div>
          <p className="font-semibold">Order rejected</p>
          <p className="text-sm">Reason: {order.rejectReason}</p>
          <p className="mt-1 text-xs">Payment: {order.payment.status === "refunded" ? "refund initiated (demo)" : "nothing charged"}</p>
        </div>
      </div>
    );
  }
  const current = STEPS.indexOf(order.status);
  const at = (s) => order.history.find((h) => h.status === s)?.at;
  const delays = order.history.filter((h) => h.status === "delayed");
  return (
    <ol className="relative space-y-5" data-testid="order-timeline">
      {STEPS.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s} className="relative flex items-start gap-3" data-testid={`timeline-step-${s}`}>
            {i < STEPS.length - 1 && <span className={cn("absolute left-[13px] top-7 h-[calc(100%-4px)] w-0.5", i < current ? "bg-brand" : "bg-border")} aria-hidden />}
            <span className={cn("z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-300",
              done ? "border-brand bg-brand text-white" : "border-border bg-card text-muted-foreground", i === current && "ring-4 ring-brand-soft")}>
              {done ? <Check className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
            </span>
            <div className="pt-0.5">
              <p className={cn("text-sm font-semibold", !done && "text-muted-foreground")}>{LABEL[s]}</p>
              {at(s) && <p className="text-xs text-muted-foreground tnum">{timeOf(at(s))}</p>}
              {s === "preparing" && delays.map((d) => (
                <p key={d.at} className="mt-1 inline-flex items-center gap-1 rounded bg-warn-bg px-2 py-0.5 text-xs text-warn-fg">
                  <Clock3 className="h-3 w-3" /> Delay {d.note}
                </p>
              ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export const statusLabel = (s) => STATUS_META[s]?.label || s;
