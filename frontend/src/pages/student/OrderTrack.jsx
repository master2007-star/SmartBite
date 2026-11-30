import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Clock3, FlaskConical, LifeBuoy, Navigation } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useOrders } from "@/store/OrderStore";
import { useMe } from "@/store/MeContext";
import { ISSUE_TYPES } from "@/data/catalog";
import { dateTimeOf, inr } from "@/lib/format";
import { TokenCard } from "@/components/TokenCard";
import { OrderTimeline } from "@/components/OrderTimeline";
import { Card, DemoTag, EmptyState, Pill } from "@/components/common";
import { cn } from "@/lib/utils";

const NEXT = { placed: "ACCEPT", accepted: "START_PREP", preparing: "READY", ready: "COLLECT" };

function ReportIssue({ order }) {
  const { dispatch } = useOrders();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState(ISSUE_TYPES[0]);
  const [note, setNote] = useState("");
  if (order.issue) {
    return (
      <Card className="p-4 text-sm" data-testid="issue-status">
        <div className="flex items-center justify-between gap-2"><p className="font-semibold">{order.issue.type}</p><Pill tone={order.issue.status === "open" ? "warn" : "ok"}>{order.issue.status === "open" ? "Under review" : "Resolved"}</Pill></div>
        {order.issue.resolution && <p className="mt-1 text-muted-foreground">{order.issue.resolution}</p>}
      </Card>
    );
  }
  const submit = () => {
    dispatch({ type: "REPORT_ISSUE", id: order.id, issueType: type, note: note.trim() });
    setOpen(false);
    toast("Issue sent to the stall", { description: "You'll get an alert once it's resolved." });
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" className="w-full" data-testid="report-issue-button"><LifeBuoy className="mr-2 h-4 w-4" /> Report an order or payment issue</Button></DialogTrigger>
      <DialogContent data-testid="report-issue-dialog">
        <DialogHeader><DialogTitle>What went wrong with {order.token}?</DialogTitle></DialogHeader>
        <div className="grid gap-2">
          {ISSUE_TYPES.map((t, i) => (
            <button key={t} onClick={() => setType(t)} data-testid={`issue-type-${i}`} aria-pressed={type === t}
              className={cn("rounded-md border px-3 py-2.5 text-left text-sm transition-colors duration-150", type === t ? "border-brand bg-brand-soft" : "hover:bg-secondary")}>{t}</button>
          ))}
        </div>
        <Label htmlFor="issue-note">Details (optional)</Label>
        <Textarea id="issue-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} data-testid="issue-note-input" />
        <Button className="bg-brand hover:bg-brand/90" onClick={submit} data-testid="issue-submit-button">Send to stall</Button>
      </DialogContent>
    </Dialog>
  );
}

export default function OrderTrack() {
  const { orderId } = useParams();
  const [params] = useSearchParams();
  const me = useMe();
  const { state, dispatch } = useOrders();
  const order = state.orders.find((o) => o.id === orderId && o.userId === me.userId);
  if (!order) return <EmptyState title="Order not found" body="This order isn't in your history." testId="order-not-found" action={<Link className="text-brand underline" to="/orders">My orders</Link>} />;
  const stall = state.stalls.find((s) => s.id === order.stallId);
  const next = NEXT[order.status];

  return (
    <div className="mx-auto max-w-4xl" data-testid="order-track-page">
      <Link to="/orders" className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> My orders</Link>
      {params.get("new") && (
        <motion.p initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-4 flex items-center gap-2 rounded-lg bg-ok-bg px-4 py-3 text-sm font-medium text-ok-fg" data-testid="order-confirmed-banner">
          <CheckCircle2 className="h-5 w-5" /> Order confirmed. Show token {order.token} at {stall.counter} when it's ready.
        </motion.p>
      )}
      {order.delayMins > 0 && ["accepted", "preparing", "placed"].includes(order.status) && (
        <p className="mb-4 flex items-center gap-2 rounded-lg bg-warn-bg px-4 py-3 text-sm text-warn-fg" data-testid="delay-banner">
          <Clock3 className="h-4 w-4" /> The stall added {order.delayMins} min{order.delayNote ? `: ${order.delayNote}` : ""}.
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-[1.1fr_1fr]">
        <div className="space-y-4">
          <TokenCard order={order} stall={stall} />
          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold"><Navigation className="h-4 w-4 text-brand" /> Pickup directions</div>
            <p className="mt-1 text-sm text-muted-foreground">Go to {stall.counter} at {stall.name}, {stall.location}. Show this token or QR to the counter staff.</p>
          </Card>
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="mb-4 text-base font-semibold md:text-lg">Live status</h2>
            <OrderTimeline order={order} />
            {next && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-amber-300 bg-warn-bg/60 p-3">
                <span className="flex items-center gap-1.5 text-xs text-warn-fg"><FlaskConical className="h-3.5 w-3.5" /> No vendor nearby? Advance it yourself.</span>
                <Button size="sm" variant="outline" onClick={() => dispatch({ type: NEXT[order.status], id: order.id })} data-testid="simulate-next-step-button">Simulate vendor update</Button>
              </div>
            )}
          </Card>
          <Card className="p-5" data-testid="order-items">
            <div className="flex items-center justify-between"><h2 className="text-base font-semibold md:text-lg">Items</h2><span className="text-xs text-muted-foreground">{dateTimeOf(order.createdAt)}</span></div>
            <ul className="mt-2 divide-y text-sm">
              {order.items.map((l) => <li key={l.itemId} className="flex justify-between py-2"><span>{l.qty} × {l.name}</span><span className="tnum">{inr(l.qty * l.price)}</span></li>)}
            </ul>
            <div className="flex justify-between border-t pt-2 font-semibold"><span>Total</span><span className="tnum">{inr(order.total)}</span></div>
            <p className="mt-2 text-xs text-muted-foreground">Paid via {order.payment.method.toUpperCase()} · Ref {order.payment.ref} <DemoTag className="ml-1">Demo</DemoTag></p>
            {order.notes && <p className="mt-2 text-xs text-muted-foreground">Note: {order.notes}</p>}
          </Card>
          <ReportIssue order={order} />
        </div>
      </div>
    </div>
  );
}
