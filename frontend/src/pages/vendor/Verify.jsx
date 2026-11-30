import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ScanLine, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOrders } from "@/store/OrderStore";
import { VENDOR_STALL_ID } from "@/data/catalog";
import { Card, DemoTag, PageHeader } from "@/components/common";
import { PaymentPill, Ticket } from "@/pages/vendor/Tickets";

const normalise = (v) => {
  const t = v.trim().toUpperCase().replace(/\s+/g, "");
  return /^[A-Z]\d+$/.test(t) ? `${t[0]}-${t.slice(1)}` : t;
};

function Result({ order, onCollect }) {
  if (!order) return <p className="flex items-center gap-2 rounded-lg bg-bad-bg p-4 text-sm text-bad-fg" data-testid="verify-not-found"><AlertTriangle className="h-4 w-4" /> No order with this token at this stall.</p>;
  const ok = order.status === "ready";
  return (
    <div className="space-y-3" data-testid="verify-result">
      <p className={`flex items-center gap-2 rounded-lg p-3 text-sm font-medium ${ok ? "bg-ok-bg text-ok-fg" : "bg-warn-bg text-warn-fg"}`} data-testid="verify-message">
        {ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
        {ok ? "Token verified. Hand over the order." : order.status === "collected" ? "Already collected. Do not hand over again." : order.status === "rejected" ? "This order was rejected." : "Not ready yet. Ask the student to wait."}
      </p>
      <Ticket order={order}>
        {order.payment.status === "pending" && <span className="w-full text-xs text-warn-fg">Collect cash {`₹${order.total}`} before handing over.</span>}
        <PaymentPill payment={order.payment} />
        <Button className="ml-auto bg-brand hover:bg-brand/90" disabled={!ok} onClick={onCollect} data-testid="mark-collected-button">Mark collected</Button>
      </Ticket>
    </div>
  );
}

export default function Verify() {
  const [params] = useSearchParams();
  const { state, dispatch } = useOrders();
  const [value, setValue] = useState(params.get("token") || "");
  const [checked, setChecked] = useState(params.get("token") || null);
  const mine = state.orders.filter((o) => o.stallId === VENDOR_STALL_ID);
  const ready = mine.filter((o) => o.status === "ready");
  const found = checked ? mine.find((o) => o.token === normalise(checked)) : undefined;

  useEffect(() => { if (params.get("token")) { setValue(params.get("token")); setChecked(params.get("token")); } }, [params]);

  const scan = () => {
    if (!ready.length) return toast("No ready orders to scan", { description: "Demo scanner picks a ready order." });
    const o = ready[Math.floor(Math.random() * ready.length)];
    setValue(o.token);
    setChecked(o.token);
    toast(`Scanned ${o.token}`, { description: "Simulated QR scan" });
  };
  const collect = () => {
    dispatch({ type: "COLLECT", id: found.id, cash: found.payment.status === "pending" });
    toast(`${found.token} collected`);
  };

  return (
    <div className="mx-auto max-w-3xl" data-testid="verify-page">
      <PageHeader title="Verify pickup" subtitle="Type the token or scan the student's QR." />
      <Card className="p-5">
        <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setChecked(value); }}>
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. A-128" aria-label="Pickup token" className="h-12 pl-9 font-token text-lg uppercase" data-testid="verify-token-input" />
          </div>
          <Button type="submit" className="h-12 bg-brand px-6 hover:bg-brand/90" data-testid="verify-token-button">Verify</Button>
          <Button type="button" variant="outline" className="h-12" onClick={scan} data-testid="simulate-scan-button"><ScanLine className="mr-2 h-4 w-4" /> Scan QR</Button>
        </form>
        <DemoTag className="mt-3">QR scanning is simulated</DemoTag>
      </Card>
      {checked && <div className="mt-5"><Result order={found} onCollect={collect} /></div>}
      <h2 className="mb-3 mt-8 text-base font-semibold md:text-lg">Ready now <span className="tnum text-muted-foreground">{ready.length}</span></h2>
      <div className="flex flex-wrap gap-2" data-testid="ready-tokens">
        {ready.map((o) => (
          <button key={o.id} onClick={() => { setValue(o.token); setChecked(o.token); }} data-testid={`ready-token-${o.token}`}
            className="rounded-lg border bg-card px-4 py-2 font-token text-lg font-bold transition-colors duration-150 hover:border-brand hover:text-brand">{o.token}</button>
        ))}
        {!ready.length && <p className="text-sm text-muted-foreground">No orders waiting for pickup.</p>}
      </div>
    </div>
  );
}
