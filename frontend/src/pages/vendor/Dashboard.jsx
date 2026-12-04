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
import { NotificationList } from "@/pages/student/Notifications";
import { IncomingActions } from "@/pages/vendor/Incoming";
import { RejectDialog, Ticket } from "@/pages/vendor/Tickets";

export const KpiRow = ({ items }) => (
  <div className="grid grid-cols-2 divide-x divide-y rounded-lg border bg-card sm:grid-cols-3 lg:grid-cols-5 lg:divide-y-0" data-testid="kpi-row" data-tour="vendor-dashboard">
    {items.map((k) => (
      <div key={k.label} className="px-4 py-4" data-testid={`kpi-${k.id}`}>
        <p className="text-xs text-muted-foreground">{k.label}</p>
        <p className="mt-1 text-2xl font-semibold tnum">{k.value}</p>
        {k.hint && <p className="text-xs text-muted-foreground">{k.hint}</p>}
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
            <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
              <Switch id="accepting" checked={accepting} onCheckedChange={(v) => dispatch({ type: "SET_STALL_SETTINGS", stallId: vendorStallId, patch: { accepting: v } })} data-testid="accepting-orders-switch" />
              <Label htmlFor="accepting" className="text-sm">{accepting ? "Accepting orders" : "Paused"}</Label>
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
