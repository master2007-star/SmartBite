import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ScanLine, Search, ShieldAlert, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useOrders } from "@/store/OrderStore";
import { IS_DEMO_MODE } from "@/lib/env";
import { Card, DemoTag, PageHeader } from "@/components/common";
import { PaymentPill, Ticket } from "@/pages/vendor/Tickets";

function Result({ verification, onCollect, onNoShow, busy }) {
  if (!verification) return null;
  if (verification.notFound) {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-bad-bg p-4 text-sm text-bad-fg" data-testid="verify-not-found">
        <AlertTriangle className="h-4 w-4 shrink-0" /> {verification.message || "No order with this token at this stall."}
      </p>
    );
  }
  const { order, result, message } = verification;
  const ok = result === "ok" && order?.status === "ready";
  const isDuplicate = result === "duplicate" || order?.status === "collected";

  return (
    <div className="space-y-3" data-testid="verify-result">
      <p
        className={`flex items-center gap-2 rounded-lg p-3 text-sm font-medium ${
          ok ? "bg-ok-bg text-ok-fg" : isDuplicate ? "border border-red-300 bg-bad-bg text-bad-fg" : "bg-warn-bg text-warn-fg"
        }`}
        data-testid="verify-message"
      >
        {ok ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : isDuplicate ? (
          <ShieldAlert className="h-4 w-4 shrink-0" />
        ) : (
          <AlertTriangle className="h-4 w-4 shrink-0" />
        )}
        {message}
      </p>
      {order && (
        <Ticket order={order}>
          {order.payment?.status === "pending" && ok && (
            <span className="w-full text-xs text-warn-fg">Collect cash {`₹${order.total}`} before handing over.</span>
          )}
          <PaymentPill payment={order.payment} />
          {ok && (
            <Button
              variant="outline"
              disabled={busy}
              className="text-red-700 hover:bg-bad-bg hover:text-red-800"
              onClick={onNoShow}
              data-testid="mark-no-show-button"
            >
              <UserX className="mr-1 h-4 w-4" /> No-show
            </Button>
          )}
          <Button
            className="ml-auto bg-brand hover:bg-brand/90"
            disabled={!ok || busy}
            onClick={onCollect}
            data-testid="mark-collected-button"
          >
            {isDuplicate ? "Already collected" : "Confirm Collected"}
          </Button>
        </Ticket>
      )}
    </div>
  );
}

export default function Verify() {
  const [params] = useSearchParams();
  const { state, dispatch, verifyToken, vendorStallId } = useOrders();
  const [value, setValue] = useState(params.get("token") || "");
  const [verification, setVerification] = useState(null);
  const [busy, setBusy] = useState(false);

  const mine = state.orders.filter((o) => o.stallId === vendorStallId);
  const ready = mine.filter((o) => o.status === "ready");
  const collected = mine.filter((o) => o.status === "collected").slice(0, 4);

  const runVerify = useCallback(
    async (rawToken) => {
      const tokenInput = (rawToken ?? value).trim();
      if (!tokenInput) return;
      setBusy(true);
      try {
        const res = await verifyToken({ stallId: vendorStallId, token: tokenInput });
        setVerification(res);
      } catch (err) {
        const data = err?.response?.data;
        const detail = data?.detail;
        if (err?.response?.status === 409 && detail && typeof detail === "object") {
          setVerification(detail);
        } else {
          setVerification({
            notFound: true,
            message: typeof detail === "string" ? detail : detail?.message || "No order with this token at this stall.",
          });
        }
      } finally {
        setBusy(false);
      }
    },
    [value, verifyToken, vendorStallId]
  );

  useEffect(() => {
    const t = params.get("token");
    if (t) {
      setValue(t);
      runVerify(t);
    }
  }, [params, runVerify]);

  const scan = () => {
    if (!ready.length) return toast("No ready orders to scan", { description: "Demo scanner picks a ready order." });
    const o = ready[Math.floor(Math.random() * ready.length)];
    setValue(o.token);
    runVerify(o.token);
    toast(`Scanned ${o.token}`, { description: "Simulated QR scan" });
  };

  const collect = async () => {
    if (!verification?.order || busy) return;
    setBusy(true);
    try {
      await dispatch({
        type: "COLLECT",
        id: verification.order.id,
        cash: verification.order.payment?.status === "pending",
      });
      toast.success(`${verification.order.token} marked Collected`);
      await runVerify(verification.order.token);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not mark collected");
    } finally {
      setBusy(false);
    }
  };

  const markNoShow = async () => {
    if (!verification?.order || busy) return;
    setBusy(true);
    try {
      await dispatch({ type: "NO_SHOW", id: verification.order.id });
      toast(`${verification.order.token} marked as no-show`);
      await runVerify(verification.order.token);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not mark no-show");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl" data-testid="verify-page">
      <PageHeader title="Verify pickup" subtitle="Type the token or scan the student's QR. Only counter staff can confirm Collected." />
      <Card className="p-5">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            runVerify(value);
          }}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="e.g. A-128 or SMARTBITE:A-128:..."
              aria-label="Pickup token"
              className="h-12 pl-9 font-token text-lg uppercase"
              data-testid="verify-token-input"
              data-tour="vendor-verify"
            />
          </div>
          <Button type="submit" disabled={busy} className="h-12 bg-brand px-6 hover:bg-brand/90" data-testid="verify-token-button">
            Verify
          </Button>
          {IS_DEMO_MODE && (
            <Button type="button" variant="outline" disabled={busy} className="h-12" onClick={scan} data-testid="simulate-scan-button">
              <ScanLine className="mr-2 h-4 w-4" /> Scan QR
            </Button>
          )}
        </form>
        {IS_DEMO_MODE && <DemoTag className="mt-3">QR scanning is simulated · Duplicate scans are rejected</DemoTag>}
      </Card>

      {verification && (
        <div className="mt-5">
          <Result verification={verification} onCollect={collect} onNoShow={markNoShow} busy={busy} />
        </div>
      )}

      <h2 className="mb-3 mt-8 text-base font-semibold md:text-lg">
        Ready now <span className="tnum text-muted-foreground">{ready.length}</span>
      </h2>
      <div className="flex flex-wrap gap-2" data-testid="ready-tokens">
        {ready.map((o) => (
          <button
            key={o.id}
            onClick={() => {
              setValue(o.token);
              runVerify(o.token);
            }}
            data-testid={`ready-token-${o.token}`}
            className="rounded-lg border bg-card px-4 py-2 font-token text-lg font-bold transition-colors duration-150 hover:border-brand hover:text-brand"
          >
            {o.token}
          </button>
        ))}
        {!ready.length && <p className="text-sm text-muted-foreground">No orders waiting for pickup.</p>}
      </div>

      {IS_DEMO_MODE && collected.length > 0 && (
        <div className="mt-8" data-testid="collected-tokens-demo">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recently collected (test duplicate token rejection)
          </h3>
          <div className="flex flex-wrap gap-2">
            {collected.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setValue(o.token);
                  runVerify(o.token);
                }}
                data-testid={`collected-token-${o.token}`}
                className="rounded-lg border border-dashed bg-secondary/60 px-3 py-1.5 font-token text-sm font-semibold text-muted-foreground hover:border-red-400 hover:text-bad-fg"
              >
                {o.token} (Collected)
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
