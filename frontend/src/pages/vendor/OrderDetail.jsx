import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useOrders } from "@/store/OrderStore";
import { STATUS_META } from "@/lib/orders";
import { dateTimeOf, inr, timeOf } from "@/lib/format";
import { Card, DemoTag, EmptyState, Pill, StatusPill } from "@/components/common";
import { DelayPopover, PaymentPill, RejectDialog } from "@/pages/vendor/Tickets";

function IssueCard({ order }) {
  const { dispatch } = useOrders();
  const [note, setNote] = useState("");
  const { issue } = order;
  const resolve = (refund) => {
    const resolution = note.trim() || (refund ? `Refund of ${inr(order.total)} issued (demo).` : "Checked and resolved by the stall.");
    dispatch({ type: "RESOLVE_ISSUE", id: order.id, refund, resolution });
    toast("Issue resolved", { description: "The in-app demo alert updates while the student app is syncing. No push notification is sent." });
  };
  return (
    <Card className="border-amber-300 p-5" data-testid="issue-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-5 w-5 text-amber-600" /><div><p className="font-semibold">{issue.type}</p><p className="text-xs text-muted-foreground">Reported {dateTimeOf(issue.at)}</p></div></div>
        <Pill tone={issue.status === "open" ? "warn" : "ok"}>{issue.status === "open" ? "Open" : "Resolved"}</Pill>
      </div>
      {issue.note && <p className="mt-3 rounded bg-secondary px-3 py-2 text-sm">“{issue.note}”</p>}
      {issue.status === "open" ? (
        <div className="mt-4 space-y-2">
          <Label htmlFor="resolution">Message to student (optional)</Label>
          <Input id="resolution" value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} data-testid="resolution-input" />
          <div className="flex flex-wrap gap-2 pt-1">
            {order.payment.status === "paid" && <Button className="bg-brand hover:bg-brand/90" onClick={() => resolve(true)} data-testid="resolve-refund-button">Refund & resolve</Button>}
            <Button variant="outline" onClick={() => resolve(false)} data-testid="resolve-button">Resolve without refund</Button>
          </div>
        </div>
      ) : <p className="mt-3 text-sm text-muted-foreground" data-testid="issue-resolution">{issue.resolution}</p>}
    </Card>
  );
}

function Actions({ order }) {
  const { dispatch } = useOrders();
  const [rejecting, setRejecting] = useState(false);
  const go = (type, msg) => { dispatch({ type, id: order.id }); toast(`${order.token} ${msg}`); };
  return (
    <div className="flex flex-wrap gap-2" data-testid="order-actions">
      {order.status === "received" && <><Button className="bg-brand hover:bg-brand/90" onClick={() => go("ACCEPT", "accepted")} data-testid="detail-accept">Accept</Button><Button variant="outline" onClick={() => setRejecting(true)} data-testid="detail-reject">Reject</Button></>}
      {order.status === "accepted" && <Button className="bg-brand hover:bg-brand/90" onClick={() => go("START_PREP", "started")} data-testid="detail-start">Start prep</Button>}
      {order.status === "preparing" && <Button className="bg-emerald-700 hover:bg-emerald-800" onClick={() => go("READY", "marked ready")} data-testid="detail-ready">Mark ready</Button>}
      {["accepted", "preparing"].includes(order.status) && <DelayPopover order={order} />}
      {order.status === "ready" && <Button asChild variant="outline" data-testid="detail-verify"><Link to={`/vendor/verify?token=${order.token}`}>Verify & hand over</Link></Button>}
      {rejecting && <RejectDialog order={order} open onOpenChange={setRejecting} />}
    </div>
  );
}

export default function OrderDetail() {
  const { orderId } = useParams();
  const { state, vendorStallId } = useOrders();
  const order = state.orders.find((o) => o.id === orderId && o.stallId === vendorStallId);
  if (!order) return <EmptyState title="Order not found" testId="vendor-order-not-found" action={<Link to="/vendor/reports" className="text-brand underline">Back to reports</Link>} />;

  return (
    <div className="mx-auto max-w-5xl" data-testid="vendor-order-detail">
      <Link to="/vendor/reports" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Reports & issues</Link>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h1 className="font-token text-4xl font-bold" data-testid="detail-token">{order.token}</h1>
          <StatusPill status={order.status} />
          {order.sample && <DemoTag>Sample history</DemoTag>}
        </div>
        <Actions order={order} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="text-base font-semibold">Order</h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">Student</dt><dd className="font-medium">{order.studentName}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Placed</dt><dd className="tnum">{dateTimeOf(order.createdAt)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Pickup</dt><dd>{order.slot.type === "asap" ? "ASAP" : `Slot ${timeOf(order.slot.time)}`}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Delay added</dt><dd className="tnum">{order.delayMins} min</dd></div>
              {order.rejectReason && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Reject reason</dt><dd className="text-bad-fg">{order.rejectReason}</dd></div>}
              {order.notes && <div className="col-span-2"><dt className="text-xs text-muted-foreground">Kitchen note</dt><dd>{order.notes}</dd></div>}
            </dl>
            <ul className="mt-4 divide-y border-t text-sm">
              {order.items.map((l) => <li key={l.itemId} className="flex justify-between py-2"><span>{l.qty} × {l.name}</span><span className="tnum">{inr(l.qty * l.price)}</span></li>)}
            </ul>
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span className="tnum">{inr(order.total)}</span></div>
          </Card>
          <Card className="p-5" data-testid="payment-details">
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Payment</h2><DemoTag>Simulated</DemoTag></div>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted-foreground">Method & status</dt><dd className="mt-1"><PaymentPill payment={order.payment} /></dd></div>
              <div><dt className="text-xs text-muted-foreground">Reference</dt><dd className="font-token text-sm">{order.payment.ref}</dd></div>
            </dl>
          </Card>
          {order.issue && <IssueCard order={order} />}
        </div>
        <Card className="h-fit p-5" data-testid="order-history-log">
          <h2 className="text-base font-semibold">History</h2>
          <ol className="mt-3 space-y-3 border-l pl-4 text-sm">
            {order.history.map((h, i) => (
              <li key={i} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                <p className="font-medium">{STATUS_META[h.status]?.label || "Delay added"}</p>
                <p className="text-xs text-muted-foreground tnum">{timeOf(h.at)}{h.note ? ` · ${h.note}` : ""}</p>
              </li>
            ))}
          </ol>
        </Card>
      </div>
    </div>
  );
}
