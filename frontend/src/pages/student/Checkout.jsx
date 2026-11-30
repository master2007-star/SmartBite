import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, CheckCircle2, CreditCard, Loader2, Smartphone, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOrders, useStall } from "@/store/OrderStore";
import { useCart } from "@/store/CartStore";
import { useMe } from "@/store/MeContext";
import { PAYMENT_METHODS } from "@/data/catalog";
import { inr, pickupSlots, waitInfo } from "@/lib/format";
import { Card, DemoTag, EmptyState, PageHeader } from "@/components/common";
import { Stepper } from "@/pages/student/StallMenu";
import { cn } from "@/lib/utils";

const PAY_ICON = { upi: Smartphone, card: CreditCard, cash: Wallet };

const Choice = ({ selected, disabled, onClick, children, testId }) => (
  <button type="button" onClick={onClick} disabled={disabled} aria-pressed={selected} data-testid={testId}
    className={cn("rounded-lg border p-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40",
      selected ? "border-brand bg-brand-soft ring-1 ring-brand" : "bg-card hover:bg-secondary")}>{children}</button>
);

function SlotPicker({ slot, setSlot, info }) {
  const slots = useMemo(() => pickupSlots(), []);
  return (
    <Card className="p-5" data-testid="slot-picker">
      <h2 className="text-base font-semibold md:text-lg">Pickup time</h2>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Choice selected={slot.type === "asap"} onClick={() => setSlot({ type: "asap", time: null })} testId="slot-asap">
          <p className="font-semibold">ASAP</p><p className="text-xs text-muted-foreground">Ready in about {info.min}–{info.max} min</p>
        </Choice>
        <Choice selected={slot.type === "scheduled"} onClick={() => setSlot({ type: "scheduled", time: slots.find((s) => s.left)?.time })} testId="slot-scheduled">
          <p className="font-semibold">Schedule</p><p className="text-xs text-muted-foreground">Pick a 15-minute slot</p>
        </Choice>
      </div>
      {slot.type === "scheduled" && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {slots.map((s, i) => (
            <Choice key={s.time} selected={slot.time === s.time} disabled={!s.left} onClick={() => setSlot({ type: "scheduled", time: s.time })} testId={`slot-option-${i}`}>
              <p className="text-sm font-semibold tnum">{s.label}</p>
              <p className="text-[11px] text-muted-foreground">{s.left ? `${s.left} spots left` : "Full"}</p>
            </Choice>
          ))}
        </div>
      )}
    </Card>
  );
}

function PaymentPicker({ method, setMethod, fail, setFail }) {
  return (
    <Card className="p-5" data-testid="payment-picker">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold md:text-lg">Payment</h2>
        <DemoTag>No real money moves</DemoTag>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {PAYMENT_METHODS.map((p) => {
          const Icon = PAY_ICON[p.id];
          return (
            <Choice key={p.id} selected={method === p.id} onClick={() => setMethod(p.id)} testId={`pay-${p.id}`}>
              <Icon className="mb-2 h-5 w-5 text-brand" aria-hidden /><p className="font-semibold">{p.label}</p><p className="text-xs text-muted-foreground">{p.hint}</p>
            </Choice>
          );
        })}
      </div>
      {method !== "cash" && (
        <div className="mt-4 flex items-center gap-2">
          <Switch id="fail" checked={fail} onCheckedChange={setFail} data-testid="simulate-failure-switch" />
          <Label htmlFor="fail" className="text-sm text-muted-foreground">Simulate a failed payment</Label>
        </div>
      )}
    </Card>
  );
}

export default function Checkout() {
  const cart = useCart();
  const me = useMe();
  const { state, dispatch } = useOrders();
  const stall = useStall(cart.cart.stallId);
  const navigate = useNavigate();
  const [slot, setSlot] = useState({ type: "asap", time: null });
  const [method, setMethod] = useState("upi");
  const [fail, setFail] = useState(false);
  const [notes, setNotes] = useState("");
  const [phase, setPhase] = useState(null);

  if (!stall || !cart.count) {
    return <EmptyState title="Nothing to check out" body="Your cart is empty." testId="checkout-empty" action={<Button asChild className="bg-brand hover:bg-brand/90"><Link to="/stalls">Browse stalls</Link></Button>} />;
  }
  const info = waitInfo(state, stall);
  const paused = state.settings[stall.id]?.accepting === false;
  const unavailable = cart.cart.lines.filter((l) => stall.menu.find((m) => m.id === l.itemId)?.soldOut);

  const place = () => {
    setPhase("processing");
    setTimeout(() => {
      if (fail && method !== "cash") return setPhase("failed");
      dispatch({
        type: "PLACE_ORDER",
        draft: {
          stallId: stall.id, userId: me.userId, studentName: me.name, items: cart.cart.lines, subtotal: cart.subtotal, fee: 0, total: cart.subtotal,
          slot, notes: notes.trim(), payment: { method, status: method === "cash" ? "pending" : "paid" },
        },
      });
      setPhase("done");
    }, 1400);
  };

  const finish = () => {
    cart.clear();
    navigate(`/orders/${state.lastPlacedId}?new=1`);
  };

  return (
    <div data-testid="checkout-page">
      <PageHeader title="Review & pay" subtitle={`${stall.name} · ${stall.counter}`} />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <SlotPicker slot={slot} setSlot={setSlot} info={info} />
          <PaymentPicker method={method} setMethod={setMethod} fail={fail} setFail={setFail} />
          <Card className="p-5">
            <Label htmlFor="notes" className="text-base font-semibold">Note for the kitchen (optional)</Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={140} placeholder="e.g. Less spicy, no onion" className="mt-2" data-testid="order-notes-input" />
          </Card>
        </div>
        <Card className="h-fit p-5 lg:sticky lg:top-24" data-testid="order-summary">
          <h2 className="text-base font-semibold md:text-lg">Order summary</h2>
          <ul className="mt-3 divide-y">
            {cart.cart.lines.map((l) => {
              const item = stall.menu.find((m) => m.id === l.itemId);
              return (
                <li key={l.itemId} className="flex items-center justify-between gap-3 py-3">
                  <div><p className="text-sm font-medium">{l.name}</p><p className="text-xs text-muted-foreground tnum">{inr(l.price * l.qty)}</p></div>
                  <Stepper qty={l.qty} max={item?.stock || 0} onChange={(n) => cart.setQty(stall.id, item, n)} testId={`checkout-stepper-${l.itemId}`} />
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tnum">{inr(cart.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Platform fee</dt><dd className="tnum">₹0</dd></div>
            <div className="flex justify-between pt-1 text-base font-semibold"><dt>Total</dt><dd className="tnum" data-testid="checkout-total">{inr(cart.subtotal)}</dd></div>
          </dl>
          {unavailable.length > 0 && <p className="mt-3 text-sm text-bad-fg" data-testid="checkout-soldout-warning">{unavailable.map((l) => l.name).join(", ")} just sold out. Remove to continue.</p>}
          {paused && <p className="mt-3 text-sm text-bad-fg">This stall paused new orders.</p>}
          <Button className="mt-4 h-12 w-full bg-brand text-base hover:bg-brand/90" disabled={!!unavailable.length || paused || (slot.type === "scheduled" && !slot.time)} onClick={place} data-testid="place-order-button">
            {method === "cash" ? "Confirm & get token" : `Pay ${inr(cart.subtotal)} & get token`}
          </Button>
        </Card>
      </div>
      <PayDialog phase={phase} method={method} total={cart.subtotal} onClose={() => setPhase(null)} onRetry={() => { setFail(false); setPhase(null); }} onDone={finish} />
    </div>
  );
}

function PayDialog({ phase, method, total, onClose, onRetry, onDone }) {
  const label = PAYMENT_METHODS.find((p) => p.id === method)?.label;
  return (
    <Dialog open={!!phase} onOpenChange={(o) => !o && phase !== "processing" && (phase === "done" ? onDone() : onClose())}>
      <DialogContent className="sm:max-w-sm" data-testid="payment-dialog">
        <DialogHeader>
          <DialogTitle>{phase === "processing" ? "Processing payment" : phase === "failed" ? "Payment failed" : "Order confirmed"}</DialogTitle>
          <DialogDescription><DemoTag>Demo {label} payment</DemoTag></DialogDescription>
        </DialogHeader>
        {phase === "processing" && <div className="flex items-center gap-3 py-4 text-sm"><Loader2 className="h-5 w-5 animate-spin text-brand" /> Contacting {label} for {inr(total)}…</div>}
        {phase === "failed" && (
          <div className="space-y-4" data-testid="payment-failed">
            <p className="flex items-start gap-2 rounded-lg bg-bad-bg p-3 text-sm text-bad-fg"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> The simulated payment was declined. No order was created and nothing was charged.</p>
            <Button className="w-full bg-brand hover:bg-brand/90" onClick={onRetry} data-testid="payment-retry-button">Try again</Button>
          </div>
        )}
        {phase === "done" && (
          <div className="space-y-4" data-testid="payment-success">
            <p className="flex items-center gap-2 text-sm text-ok-fg"><CheckCircle2 className="h-5 w-5" /> {method === "cash" ? "Pay at the counter on pickup." : "Payment approved."} Your token is ready.</p>
            <Button className="w-full bg-brand hover:bg-brand/90" onClick={onDone} data-testid="view-token-button">View my token</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
