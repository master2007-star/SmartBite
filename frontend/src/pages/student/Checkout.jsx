import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, CreditCard, Flame, Loader2, Smartphone, Sparkles, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOrders, useStall } from "@/store/OrderStore";
import { useCart } from "@/store/CartStore";
import { useMe } from "@/store/MeContext";
import { PAYMENT_METHODS } from "@/data/catalog";
import { inr, slotTimeLabel, waitInfo } from "@/lib/format";
import { IS_DEMO_MODE } from "@/lib/env";
import { evaluateSlotsForTimetable, formatClock12, resolveTimetable } from "@/lib/timetable";
import { Card, DemoTag, EmptyState, PageHeader, Pill } from "@/components/common";
import { Stepper } from "@/pages/student/StallMenu";
import { cn } from "@/lib/utils";

const PAY_ICON = { upi: Smartphone, card: CreditCard, cash: Wallet };
const LOAD_TONE = { low: "ok", moderate: "warn", high: "bad" };

const Choice = ({ selected, disabled, onClick, children, testId }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-pressed={selected}
    data-testid={testId}
    className={cn(
      "rounded-lg border p-3 text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50",
      selected ? "border-brand bg-brand-soft ring-1 ring-brand" : "bg-card hover:bg-secondary"
    )}
  >
    {children}
  </button>
);

export function SlotPicker({ slot, setSlot, info, slots, kitchenLoad, slotsLoading, slotsError, onRetrySlots, onPickNextSlot }) {
  const me = useMe();
  const timetable = useMemo(() => resolveTimetable(me?.timetable), [me?.timetable]);
  const ttEval = useMemo(() => evaluateSlotsForTimetable(slots, new Date(), { timetable }), [slots, timetable]);
  const evaluatedSlots = ttEval.slots;
  const firstSafeOpen = ttEval.suggestedSlot || evaluatedSlots.find((s) => !s.full && s.safe);
  const selectedSlotObj = slot.type === "scheduled" ? evaluatedSlots.find((s) => s.time === slot.time) : null;
  const fullSelected = selectedSlotObj?.full;
  const unsafeSelected = selectedSlotObj && !selectedSlotObj.safe;
  const noSafeBeforeClass = !ttEval.hasSafeBeforeNextClass && Boolean(ttEval.status.nextClass);

  return (
    <Card className="p-5" data-testid="slot-picker" data-tour="student-checkout-slot">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold md:text-lg">Pickup time</h2>
        {kitchenLoad && (
          <Pill tone={LOAD_TONE[kitchenLoad.level] || "neutral"} data-testid="kitchen-load-indicator">
            <Flame className="h-3 w-3" aria-hidden /> {kitchenLoad.label} ({kitchenLoad.active} active)
          </Pill>
        )}
      </div>
      {noSafeBeforeClass && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-warn-bg px-3 py-2.5 text-xs text-warn-fg" data-testid="no-safe-window-banner">
          <span>
            <strong>No safe pickup window before next class</strong>
            {ttEval.status.afterClassWindow
              ? ` · Order for after class (${formatClock12(ttEval.status.afterClassWindow.start)} onwards).`
              : " · Schedule for after class."}
          </span>
          {ttEval.afterClassSlot && (
            <Button
              size="sm"
              variant="outline"
              className="bg-white text-foreground"
              onClick={() => setSlot({ type: "scheduled", time: ttEval.afterClassSlot.time })}
              data-testid="pick-after-class-slot"
            >
              Pick {slotTimeLabel(ttEval.afterClassSlot)} (after class)
            </Button>
          )}
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Choice selected={slot.type === "asap"} onClick={() => setSlot({ type: "asap", time: null })} testId="slot-asap">
          <p className="font-semibold">ASAP</p>
          <p className="text-xs text-muted-foreground">Ready in about {info.min}–{info.max} min</p>
        </Choice>
        <Choice
          selected={slot.type === "scheduled"}
          onClick={() => setSlot({ type: "scheduled", time: firstSafeOpen?.time || null })}
          disabled={slotsLoading || !!slotsError || !slots.length}
          testId="slot-scheduled"
        >
          <p className="font-semibold">Schedule</p>
          <p className="text-xs text-muted-foreground">Pick a safe 15-minute slot</p>
        </Choice>
      </div>
      {slotsLoading && <p className="mt-3 text-sm text-muted-foreground" role="status" data-testid="slots-loading">Loading live pickup availability…</p>}
      {slotsError && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-bad-bg px-3 py-2.5 text-sm text-bad-fg" role="alert" data-testid="slots-error">
          <span>Could not load live pickup slots. Scheduled checkout is paused. {slotsError}</span>
          <Button type="button" variant="outline" onClick={onRetrySlots} className="min-h-11 bg-white text-foreground" data-testid="slots-retry-button">Retry slots</Button>
        </div>
      )}
      {!slotsLoading && !slotsError && !slots.length && <p className="mt-3 text-sm text-muted-foreground" role="status">No scheduled pickup slots are available right now. Try ASAP.</p>}
      {slot.type === "scheduled" && (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {evaluatedSlots.map((s, i) => (
            <Choice
              key={s.time}
              selected={slot.time === s.time}
              disabled={s.full || !s.safe}
              onClick={() => setSlot({ type: "scheduled", time: s.time })}
              testId={`slot-option-${i}`}
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-sm font-semibold tnum">{slotTimeLabel(s)}</p>
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    s.full || !s.safe ? "bg-red-500" : s.load === "high" ? "bg-amber-500" : s.load === "moderate" ? "bg-amber-400" : "bg-emerald-500"
                  )}
                  aria-hidden
                />
              </div>
              <p className="text-[11px] text-muted-foreground tnum">
                {s.full ? "Full (0 left)" : !s.safe ? "In class / unsafe" : `${s.left}/${s.capacity} spots`}
              </p>
            </Choice>
          ))}
        </div>
      )}
      {(fullSelected || unsafeSelected) && firstSafeOpen && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-warn-bg px-3 py-2 text-xs text-warn-fg" data-testid="slot-full-suggestion">
          <span>
            {fullSelected ? `${slotTimeLabel(selectedSlotObj)} is full.` : selectedSlotObj.unsafeReason}{" "}
            Next safe slot: <strong>{slotTimeLabel(firstSafeOpen)}</strong> ({firstSafeOpen.left} spots left).
          </span>
          <Button size="sm" variant="outline" onClick={() => onPickNextSlot(firstSafeOpen.time)} data-testid="switch-next-slot-button">
            Switch to {slotTimeLabel(firstSafeOpen)}
          </Button>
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
              <Icon className="mb-2 h-5 w-5 text-brand" aria-hidden />
              <p className="font-semibold">{p.label}</p>
              <p className="text-xs text-muted-foreground">{p.hint}</p>
            </Choice>
          );
        })}
      </div>
      {IS_DEMO_MODE && method !== "cash" && (
        <div className="mt-4 flex items-center gap-2">
          <Switch id="fail" checked={fail} onCheckedChange={setFail} data-testid="simulate-failure-switch" />
          <Label htmlFor="fail" className="text-sm text-muted-foreground">Simulate a failed UPI/card payment</Label>
        </div>
      )}
    </Card>
  );
}

export default function Checkout() {
  const cart = useCart();
  const me = useMe();
  const { state, getSlots, validateCheckout, createOrder, submitPayment } = useOrders();
  const stall = useStall(cart.cart.stallId);
  const navigate = useNavigate();

  const [slot, setSlot] = useState({ type: "asap", time: null });
  const [slotsData, setSlotsData] = useState({ slots: [], kitchenLoad: null });
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsLoaded, setSlotsLoaded] = useState(false);
  const [slotsError, setSlotsError] = useState(null);
  const [method, setMethod] = useState("upi");
  const [fail, setFail] = useState(false);
  const [notes, setNotes] = useState("");
  const [phase, setPhase] = useState(null); // null | "processing" | "failed" | "done"
  const [activeOrder, setActiveOrder] = useState(null);
  const [checkoutIssues, setCheckoutIssues] = useState(null);
  const [payError, setPayError] = useState(null);
  const [demoFullSlot, setDemoFullSlot] = useState(false);
  const inFlightRef = useRef(false);

  const idemSeed = useMemo(
    () => `${stall?.id}:${JSON.stringify(cart.cart.lines)}:${slot.type}:${slot.time || ""}:${method}`,
    [stall?.id, cart.cart.lines, slot.type, slot.time, method]
  );
  const idempotencyKeyRef = useRef("");
  useEffect(() => {
    idempotencyKeyRef.current = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }, [idemSeed]);

  const loadSlots = useCallback(async () => {
    if (!stall?.id) return;
    setSlotsLoading(true);
    setSlotsLoaded(false);
    setSlotsError(null);
    setSlotsData((prev) => ({ ...prev, slots: [] }));
    try {
      const res = await getSlots(stall.id);
      if (!Array.isArray(res?.slots)) throw new Error("The server did not return pickup availability.");
      setSlotsData({ slots: res.slots, kitchenLoad: res.kitchenLoad || null });
      setSlotsLoaded(true);
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setSlotsError(typeof detail === "string" ? detail : detail?.message || err?.message || "Please try again.");
    } finally {
      setSlotsLoading(false);
    }
  }, [getSlots, stall?.id]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const displayedSlots = useMemo(() => {
    if (!demoFullSlot) return slotsData.slots;
    return slotsData.slots.map((s, idx) => (idx === 0 ? { ...s, booked: s.capacity, left: 0, full: true, load: "high" } : s));
  }, [slotsData.slots, demoFullSlot]);

  if (!stall || !cart.count) {
    return (
      <EmptyState
        title="Nothing to check out"
        body="Your cart is empty."
        testId="checkout-empty"
        action={<Button asChild className="bg-brand hover:bg-brand/90"><Link to="/stalls">Browse stalls</Link></Button>}
      />
    );
  }

  const info = waitInfo(state, stall);
  const paused = stall.accepting === false || state.settings[stall.id]?.accepting === false;
  const unavailable = cart.cart.lines.filter((l) => {
    const item = stall.menu.find((m) => m.id === l.itemId);
    return !item || item.soldOut || !item.available || item.stock < l.qty;
  });

  const runDemoScenario = (scenario) => {
    setCheckoutIssues(null);
    if (scenario === "normal") {
      setDemoFullSlot(false);
      setFail(false);
      setMethod("upi");
      setSlot({ type: "asap", time: null });
    } else if (scenario === "slot_full") {
      setDemoFullSlot(true);
      const first = slotsData.slots[0];
      if (first) setSlot({ type: "scheduled", time: first.time });
    } else if (scenario === "payment_failed") {
      setDemoFullSlot(false);
      setMethod("upi");
      setFail(true);
    }
  };

  const place = async () => {
    if (inFlightRef.current || phase === "processing") return;
    inFlightRef.current = true;
    setPayError(null);
    setCheckoutIssues(null);
    setPhase("processing");

    try {
      const payload = {
        stallId: stall.id,
        items: cart.cart.lines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
        slot,
        notes: notes.trim(),
        payment: { method },
        idempotencyKey: idempotencyKeyRef.current,
      };

      const check = await validateCheckout(payload);
      if (check && check.ok === false) {
        setCheckoutIssues(check);
        if (check.slots) setSlotsData((prev) => ({ ...prev, slots: check.slots }));
        setPhase(null);
        return;
      }

      const created = await createOrder(payload);
      if (created?.ok === false) {
        setCheckoutIssues(created);
        if (created.slots) setSlotsData((prev) => ({ ...prev, slots: created.slots }));
        setPhase(null);
        return;
      }

      let order = created.order;
      setActiveOrder(order);

      if (method === "cash") {
        setPhase("done");
        return;
      }

      const payRes = await submitPayment(order.id, { outcome: fail ? "failure" : "success", method });
      order = payRes.order;
      setActiveOrder(order);

      if (order.status === "payment_failed") {
        setPhase("failed");
      } else {
        setPhase("done");
      }
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setPayError(typeof detail === "string" ? detail : detail?.message || err?.message || "Could not place order.");
      setPhase("failed");
    } finally {
      inFlightRef.current = false;
    }
  };

  const retryUpi = async () => {
    if (inFlightRef.current || !activeOrder) return;
    inFlightRef.current = true;
    setPayError(null);
    setPhase("processing");
    try {
      const res = await submitPayment(activeOrder.id, { outcome: "success", method: "upi" });
      setActiveOrder(res.order);
      setPhase("done");
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setPayError(typeof detail === "string" ? detail : detail?.message || "Payment retry failed.");
      setPhase("failed");
    } finally {
      inFlightRef.current = false;
    }
  };

  const switchToCash = async () => {
    if (inFlightRef.current || !activeOrder) return;
    inFlightRef.current = true;
    setPayError(null);
    setPhase("processing");
    try {
      const res = await submitPayment(activeOrder.id, { outcome: "cash" });
      setActiveOrder(res.order);
      setMethod("cash");
      setPhase("done");
    } catch (err) {
      const detail = err?.response?.data?.detail;
      setPayError(typeof detail === "string" ? detail : detail?.message || "Could not switch to cash.");
      setPhase("failed");
    } finally {
      inFlightRef.current = false;
    }
  };

  const finish = () => {
    const id = activeOrder?.id;
    cart.clear();
    if (id) navigate(`/orders/${id}?new=1`);
    else navigate("/orders");
  };

  const suggestedSlot = checkoutIssues?.suggestions?.slot;
  const suggestedStall = checkoutIssues?.suggestions?.stall;
  const disablePlace = !!unavailable.length || paused || phase === "processing" || (slot.type === "scheduled" && (!slot.time || !slotsLoaded));

  return (
    <div data-testid="checkout-page">
      <PageHeader title="Review & pay" subtitle={`${stall.name} · ${stall.counter}`} />

      {IS_DEMO_MODE && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-xs" data-testid="demo-scenarios-bar">
          <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-brand" /> Demo scenarios:
          </span>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => runDemoScenario("normal")} data-testid="scenario-normal">
            Normal rush
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => runDemoScenario("slot_full")} data-testid="scenario-slot-full">
            1:15 slot full
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => runDemoScenario("payment_failed")} data-testid="scenario-payment-failed">
            Payment failed
          </Button>
        </div>
      )}

      {checkoutIssues?.errors?.length > 0 && (
        <div className="mb-5 space-y-2 rounded-lg border border-red-200 bg-bad-bg p-4 text-sm text-bad-fg" data-testid="checkout-validation-errors">
          {checkoutIssues.errors.map((e, i) => (
            <p key={i} className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0" /> {e.message}
            </p>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            {suggestedSlot && (
              <Button
                size="sm"
                variant="outline"
                className="bg-white text-foreground"
                onClick={() => {
                  setSlot({ type: "scheduled", time: suggestedSlot.time });
                  setCheckoutIssues(null);
                }}
                data-testid="suggested-slot-button"
              >
                Use {slotTimeLabel(suggestedSlot)} ({suggestedSlot.left} spots left)
              </Button>
            )}
            {suggestedStall && (
              <Button
                size="sm"
                variant="outline"
                className="bg-white text-foreground"
                onClick={() => navigate(`/stalls/${suggestedStall.id}`)}
                data-testid="suggested-stall-button"
              >
                Try {suggestedStall.name} (~{suggestedStall.wait?.min} min wait) <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <SlotPicker
            slot={slot}
            setSlot={setSlot}
            info={info}
            slots={displayedSlots}
            kitchenLoad={slotsData.kitchenLoad}
            slotsLoading={slotsLoading}
            slotsError={slotsError}
            onRetrySlots={loadSlots}
            onPickNextSlot={(t) => {
              setDemoFullSlot(false);
              setSlot({ type: "scheduled", time: t });
            }}
          />
          <PaymentPicker method={method} setMethod={setMethod} fail={fail} setFail={setFail} />
          <Card className="p-5">
            <Label htmlFor="notes" className="text-base font-semibold">Note for the kitchen (optional)</Label>
            <Textarea
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={140}
              placeholder="e.g. Less spicy, no onion"
              className="mt-2"
              data-testid="order-notes-input"
            />
          </Card>
        </div>

        <Card className="h-fit p-5 lg:sticky lg:top-24" data-testid="order-summary">
          <h2 className="text-base font-semibold md:text-lg">Order summary</h2>
          <ul className="mt-3 divide-y">
            {cart.cart.lines.map((l) => {
              const item = stall.menu.find((m) => m.id === l.itemId);
              return (
                <li key={l.itemId} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-sm font-medium">{l.name}</p>
                    <p className="text-xs text-muted-foreground tnum">{inr(l.price * l.qty)}</p>
                  </div>
                  <Stepper
                    qty={l.qty}
                    max={item?.stock || 0}
                    onChange={(n) => cart.setQty(stall.id, item, n)}
                    testId={`checkout-stepper-${l.itemId}`}
                  />
                </li>
              );
            })}
          </ul>
          <dl className="mt-3 space-y-1.5 border-t pt-3 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tnum">{inr(cart.subtotal)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">Platform fee</dt><dd className="tnum">₹0</dd></div>
            <div className="flex justify-between pt-1 text-base font-semibold"><dt>Total</dt><dd className="tnum" data-testid="checkout-total">{inr(cart.subtotal)}</dd></div>
          </dl>
          {unavailable.length > 0 && (
            <p className="mt-3 text-sm text-bad-fg" data-testid="checkout-soldout-warning">
              {unavailable.map((l) => l.name).join(", ")} just sold out or lacks stock. Edit cart to continue.
            </p>
          )}
          {paused && <p className="mt-3 text-sm text-bad-fg">This stall paused new orders.</p>}
          <Button
            className="mt-4 cta-brand h-14 w-full rounded-2xl text-lg hover:bg-brand/90"
            disabled={disablePlace}
            onClick={place}
            data-testid="place-order-button"
          >
            {phase === "processing"
              ? "Processing…"
              : method === "cash"
                ? "Confirm & get token"
                : `Pay ${inr(cart.subtotal)} & get token`}
          </Button>
        </Card>
      </div>

      <PayDialog
        phase={phase}
        method={method}
        total={cart.subtotal}
        error={payError}
        onClose={() => setPhase(null)}
        onRetry={retryUpi}
        onCashFallback={switchToCash}
        onDone={finish}
      />
    </div>
  );
}

function PayDialog({ phase, method, total, error, onClose, onRetry, onCashFallback, onDone }) {
  const label = PAYMENT_METHODS.find((p) => p.id === method)?.label || "UPI";
  return (
    <Dialog open={!!phase} onOpenChange={(o) => !o && phase !== "processing" && (phase === "done" ? onDone() : onClose())}>
      <DialogContent className="sm:max-w-sm" data-testid="payment-dialog">
        <DialogHeader>
          <DialogTitle>
            {phase === "processing" ? "Processing payment" : phase === "failed" ? "Payment failed" : "Order confirmed"}
          </DialogTitle>
          <DialogDescription><DemoTag>Demo {label} payment</DemoTag></DialogDescription>
        </DialogHeader>
        {phase === "processing" && (
          <div className="flex items-center gap-3 py-4 text-sm" data-testid="payment-processing">
            <Loader2 className="h-5 w-5 animate-spin text-brand" /> Contacting {label} for {inr(total)}…
          </div>
        )}
        {phase === "failed" && (
          <div className="space-y-3" data-testid="payment-failed">
            <p className="flex items-start gap-2 rounded-lg bg-bad-bg p-3 text-sm text-bad-fg">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {error || "The simulated UPI payment was declined. Retry UPI or switch to Cash at Counter."}
            </p>
            <Button className="w-full bg-brand hover:bg-brand/90" onClick={onRetry} data-testid="payment-retry-button">
              Retry UPI ({inr(total)})
            </Button>
            <Button variant="outline" className="w-full" onClick={onCashFallback} data-testid="payment-cash-fallback-button">
              Pay cash at counter instead
            </Button>
          </div>
        )}
        {phase === "done" && (
          <div className="space-y-4" data-testid="payment-success">
            <p className="flex items-center gap-2 text-sm text-ok-fg">
              <CheckCircle2 className="h-5 w-5" />
              {method === "cash" ? "Pay at the counter on pickup." : "Payment approved."} Your token is ready.
            </p>
            <Button className="w-full bg-brand hover:bg-brand/90" onClick={onDone} data-testid="view-token-button">
              View my token
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
