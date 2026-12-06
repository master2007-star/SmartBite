import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useOrders } from "@/store/OrderStore";
import { inr, waitInfo } from "@/lib/format";
import { sortByPickupTime } from "@/lib/orders";
import { todayStats } from "@/lib/reports";
import { Card, CrowdMeter, PageHeader, WaitBlock } from "@/components/common";
import { cn } from "@/lib/utils";
import { NotificationList } from "@/pages/student/Notifications";
import { IncomingActions } from "@/pages/vendor/Incoming";
import { RejectDialog, Ticket } from "@/pages/vendor/Tickets";

const KPI_COLORS = [
  "bg-amber-100",
  "bg-emerald-100",
  "bg-sky-100",
  "bg-violet-100",
  "bg-rose-100",
];

export const KpiRow = ({ items }) => (
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="kpi-row" data-tour="vendor-dashboard">
    {items.map((k, idx) => (
      <div
        key={k.label}
        className={cn(
          "rounded-xl border-2 border-foreground px-4 py-4 shadow-[4px_4px_0px_0px_#111827]",
          KPI_COLORS[idx % KPI_COLORS.length]
        )}
        data-testid={`kpi-${k.id}`}
      >
        <p className="text-xs font-semibold text-foreground/80">{k.label}</p>
        <p className="mt-1 text-2xl font-bold tnum text-foreground">{k.value}</p>
        {k.hint && <p className="mt-0.5 text-xs font-medium text-foreground/75">{k.hint}</p>}
      </div>
    ))}
  </div>
);

export default function Dashboard() {
  const { state, dispatch, vendorStallId, setVendorStallId, canSwitchStall } = useOrders();
  const [rejecting, setRejecting] = useState(null);
  const stall = state.stalls.find((s) => s.id === vendorStallId) || state.stalls[0];
  const mine = state.orders.filter((o) => o.stallId === vendorStallId);
  const s = todayStats(mine);
  const info = waitInfo(state, stall);
  const incoming = sortByPickupTime(mine.filter((o) => o.status === "received")).slice(0, 4);
  const accepting = stall?.accepting !== false && state.settings[vendorStallId]?.accepting !== false;
  const active = mine.filter((o) => ["received", "accepted", "preparing", "ready"].includes(o.status)).length;

  return (
    <div data-testid="vendor-dashboard">
      <PageHeader title="Good to see you, chef" subtitle={`${stall.name} · ${stall.counter} · today`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {canSwitchStall && (
              <select
                aria-label="Switch stall"
                value={vendorStallId}
                onChange={(e) => setVendorStallId(e.target.value)}
                data-testid="dashboard-stall-selector"
                className="h-10 rounded-lg border bg-card px-3 text-sm font-semibold text-foreground"
              >
                {state.stalls.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
            )}
            <div
              className={cn(
                "flex items-center gap-3 rounded-xl border-2 border-foreground px-3.5 py-2 shadow-[3px_3px_0px_0px_#111827] transition-colors duration-100",
                accepting ? "bg-emerald-100 text-emerald-950" : "bg-red-100 text-red-950"
              )}
              data-testid="accepting-orders-control"
            >
              <Switch
                id="accepting"
                checked={accepting}
                onCheckedChange={(v) => dispatch({ type: "SET_STALL_SETTINGS", stallId: vendorStallId, patch: { accepting: v } })}
                data-testid="accepting-orders-switch"
                className="h-7 w-12 border-2 border-foreground transition-colors duration-100 data-[state=checked]:bg-emerald-600 data-[state=unchecked]:bg-red-600"
                thumbClassName="h-5 w-5 border border-foreground bg-white transition-transform duration-100 data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0.5"
              />
              <Label htmlFor="accepting" className="cursor-pointer text-sm font-bold">
                {accepting ? "Accepting orders" : "Paused"}
              </Label>
            </div>
          </div>
        } />
      <KpiRow items={[
        { id: "revenue", label: "Revenue (collected)", value: inr(s.revenue) },
        { id: "completed", label: "Completed orders", value: s.collected.length },
        { id: "active", label: "Active in queue", value: active },
        { id: "avg-prep", label: "Avg. order-to-pickup", value: `${s.avgPrep} min` },
        { id: "issues", label: "Open issues", value: s.openIssues, hint: s.rejected ? `${s.rejected} rejected today` : null },
      ]} />
      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold md:text-lg">Needs your decision</h2>
            <Link to="/vendor/incoming" className="inline-flex items-center gap-1 text-sm font-medium text-brand" data-testid="dashboard-view-incoming">All incoming <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {incoming.map((o) => <Ticket key={o.id} order={o}><IncomingActions order={o} onReject={setRejecting} /></Ticket>)}
            {!incoming.length && <p className="rounded-lg border border-dashed bg-card p-6 text-sm text-muted-foreground sm:col-span-2">All caught up. New orders will appear here.</p>}
          </div>
        </section>
        <section className="space-y-4">
          <Card className="p-5">
            <h2 className="text-base font-semibold">What students see</h2>
            <div className="mt-3 flex items-end justify-between gap-4"><WaitBlock info={info} testId="dashboard-wait" /><CrowdMeter level={info.crowd} /></div>
          </Card>
          <div>
            <h2 className="mb-3 text-base font-semibold md:text-lg">Activity</h2>
            <div className="max-h-[420px] overflow-y-auto">
              <NotificationList viewer={{ audience: "vendor", stallId: vendorStallId }} linkFor={(n) => `/vendor/orders/${n.orderId}`} testId="vendor-activity" />
            </div>
          </div>
        </section>
      </div>
      {rejecting && <RejectDialog order={rejecting} open onOpenChange={(o) => !o && setRejecting(null)} />}
    </div>
  );
}
