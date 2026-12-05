import { useState } from "react";
import { Link } from "react-router-dom";
import { Clock3, StickyNote, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useOrders } from "@/store/OrderStore";
import { REJECT_REASONS } from "@/data/catalog";
import { ago, inr, minsUntil, timeOf } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { Card, Pill, StatusPill } from "@/components/common";
import { cn } from "@/lib/utils";

const PAY_TONE = { paid: "ok", pending: "warn", refunded: "neutral", failed: "bad" };

export const PaymentPill = ({ payment }) => (
  <Pill tone={PAY_TONE[payment.status]} dot={false}>{payment.method.toUpperCase()} · {payment.status}</Pill>
);

export function Ticket({ order, children, compact }) {
  useNow(15000);
  const left = minsUntil(order.etaAt);
  const late = ["accepted", "preparing"].includes(order.status) && left < 0;
  return (
    <Card className={cn("flex flex-col p-4", order.status === "ready" && "border-l-4 border-l-emerald-800 bg-emerald-50/70", late && "border-red-300")} data-testid={`ticket-${order.token}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link to={`/vendor/orders/${order.id}`} className="font-token text-2xl font-bold hover:text-brand" data-testid={`ticket-link-${order.token}`}>{order.token}</Link>
          <p className="text-sm text-muted-foreground">{order.studentName}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <StatusPill status={order.status} />
          <span className="text-xs text-muted-foreground tnum">{ago(order.createdAt)}</span>
        </div>
      </div>
      {!compact && (
        <ul className="mt-3 space-y-1 border-t pt-3 text-sm">
          {order.items.map((l) => <li key={l.itemId} className="flex justify-between gap-2"><span><span className="font-semibold tnum">{l.qty}×</span> {l.name}</span></li>)}
        </ul>
      )}
      {order.notes && !compact && <p className="mt-2 flex items-start gap-1.5 rounded bg-secondary px-2 py-1.5 text-xs"><StickyNote className="mt-0.5 h-3 w-3 shrink-0" />{order.notes}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <Pill tone={order.slot.type === "asap" ? "brand" : "info"} dot={false}>{order.slot.type === "asap" ? "ASAP" : `Slot ${timeOf(order.slot.time)}`}</Pill>
          <PaymentPill payment={order.payment} />
        <span className="font-semibold tnum">{inr(order.total)}</span>
        {["accepted", "preparing"].includes(order.status) && (
          <span className={cn("ml-auto inline-flex items-center gap-1 font-medium tnum", late ? "text-red-700" : "text-muted-foreground")}>
            <Clock3 className="h-3.5 w-3.5" /> {late ? `${-left} min late` : `due in ${left} min`}
          </span>
        )}
      </div>
      {children && <div className="mt-4 flex flex-wrap gap-2">{children}</div>}
    </Card>
  );
}

export function RejectDialog({ order, open, onOpenChange }) {
  const { dispatch } = useOrders();
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  const [custom, setCustom] = useState("");
  const submit = () => {
    dispatch({ type: "REJECT", id: order.id, reason: custom.trim() || reason });
    onOpenChange(false);
    toast(`${order.token} rejected`, { description: order.payment.method === "cash" ? "No payment was taken." : "Refund initiated (demo)." });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="reject-dialog">
        <DialogHeader>
          <DialogTitle>Reject {order.token}?</DialogTitle>
          <DialogDescription>The order status updates in the app{order.payment.method !== "cash" ? " and a refund is simulated" : ""}. No push notification is sent.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {REJECT_REASONS.map((r, i) => (
            <button key={r} onClick={() => { setReason(r); setCustom(""); }} aria-pressed={reason === r && !custom} data-testid={`reject-reason-${i}`}
              className={cn("rounded-md border px-3 py-2.5 text-left text-sm transition-colors duration-150", reason === r && !custom ? "border-red-600 bg-bad-bg" : "hover:bg-secondary")}>{r}</button>
          ))}
        </div>
        <Label htmlFor="custom-reason">Or write a reason</Label>
        <Input id="custom-reason" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={100} placeholder="e.g. Gas cylinder being replaced" data-testid="reject-custom-input" />
        <Button variant="destructive" onClick={submit} data-testid="reject-confirm-button"><X className="mr-1 h-4 w-4" /> Reject order</Button>
      </DialogContent>
    </Dialog>
  );
}

export function DelayPopover({ order }) {
  const { dispatch } = useOrders();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const add = (mins) => {
    dispatch({ type: "DELAY", id: order.id, mins, note: note.trim() });
    setOpen(false);
    setNote("");
    toast(`${order.token} delayed +${mins} min`, { description: "An in-app demo update is generated while the student app is syncing." });
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" data-testid={`delay-button-${order.token}`}><Clock3 className="mr-1 h-4 w-4" /> Delay</Button></PopoverTrigger>
      <PopoverContent className="w-72" data-testid="delay-popover">
        <p className="text-sm font-semibold">Add delay to {order.token}</p>
        <Input className="mt-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Reason (optional)" maxLength={80} data-testid="delay-note-input" />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[5, 10, 15].map((m) => <Button key={m} size="sm" variant="secondary" onClick={() => add(m)} data-testid={`delay-add-${m}`}>+{m} min</Button>)}
        </div>
      </PopoverContent>
    </Popover>
  );
}
