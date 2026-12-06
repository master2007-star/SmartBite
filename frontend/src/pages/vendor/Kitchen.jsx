import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Clock, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { sortByPickupTime } from "@/lib/orders";
import { PageHeader, Pill } from "@/components/common";
import { DelayPopover, RejectDialog, Ticket } from "@/pages/vendor/Tickets";
import { IncomingActions } from "@/pages/vendor/Incoming";
import { cn } from "@/lib/utils";

const isFresh = (o) => {
  const t = new Date(o.createdAt).getTime();
  return Number.isFinite(t) && Date.now() - t < 90000;
};

function Column({ title, hint, orders, render, testId, accent }) {
  return (
    <section className="min-w-0 rounded-lg bg-secondary/60 p-3" data-testid={testId}>
      <div className="mb-3 flex items-baseline justify-between px-1">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <span className={cn("h-2.5 w-2.5 rounded-full", accent)} aria-hidden />
          {title} <span className="tnum text-muted-foreground">{orders.length}</span>
        </h2>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {orders.map((o) => (
            <motion.div
              key={o.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className={cn(o.status === "received" && isFresh(o) && "rounded-xl ring-2 ring-amber-400/70 ring-offset-2 ring-offset-secondary")}
              data-testid={o.status === "received" && isFresh(o) ? `fresh-order-${o.token}` : undefined}
            >
              {render(o)}
            </motion.div>
          ))}
        </AnimatePresence>
        {!orders.length && (
          <p className="rounded-md border border-dashed bg-card px-3 py-6 text-center text-xs text-muted-foreground">
            Nothing here
          </p>
        )}
      </div>
    </section>
  );
}

export default function Kitchen() {
  const { state, dispatch, vendorStallId } = useOrders();
  const [groupBySlot, setGroupBySlot] = useState(false);
  const [rejecting, setRejecting] = useState(null);
  const mine = state.orders.filter((o) => o.stallId === vendorStallId);

  const by = (s) => sortByPickupTime(mine.filter((o) => o.status === s));

  const act = async (type, o, msg) => {
    try {
      await dispatch({ type, id: o.id });
      toast(`${o.token} ${msg}`);
    } catch {
      toast.error(`Could not update ${o.token}`);
    }
  };

  const slotGroups = useMemo(() => {
    const active = sortByPickupTime(mine.filter((o) => ["accepted", "preparing", "ready"].includes(o.status)));
    const map = new Map();
    for (const o of active) {
      const key = o.slot?.type === "scheduled" ? o.slot?.label || "Scheduled" : "ASAP";
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(o);
    }
    return Array.from(map.entries());
  }, [mine]);

  const noShows = mine.filter((o) => o.status === "no_show");

  const renderOrderActions = (o) => {
    if (o.status === "accepted") {
      return (
        <>
          <Button className="flex-1 bg-brand hover:bg-brand/90" onClick={() => act("START_PREP", o, "started")} data-testid={`start-prep-${o.token}`}>
            Start prep
          </Button>
          <DelayPopover order={o} />
        </>
      );
    }
    if (o.status === "preparing") {
      return (
        <>
          <Button className="flex-1 bg-emerald-700 hover:bg-emerald-800" onClick={() => act("READY", o, "marked ready")} data-testid={`mark-ready-${o.token}`}>
            Mark ready
          </Button>
          <DelayPopover order={o} />
        </>
      );
    }
    return (
      <>
        <Button asChild variant="outline" className="flex-1" data-testid={`go-verify-${o.token}`}>
          <Link to={`/vendor/verify?token=${o.token}`}>Verify & hand over</Link>
        </Button>
        <Button
          variant="outline"
          className="text-red-700 hover:bg-bad-bg hover:text-red-800"
          onClick={() => act("NO_SHOW", o, "marked as no-show")}
          data-testid={`no-show-${o.token}`}
        >
          <UserX className="mr-1 h-4 w-4" /> No-show
        </Button>
      </>
    );
  };

  return (
    <div data-testid="kitchen-page" data-tour="vendor-kitchen">
      <PageHeader
        title="Kitchen queue"
        subtitle="Live pipeline: Received → Accepted → Preparing → Ready. Fresh orders glow for 90 seconds."
        action={
          <div className="flex rounded-lg border bg-card p-1 text-xs font-medium" role="group" aria-label="Queue grouping">
            <button
              type="button"
              onClick={() => setGroupBySlot(false)}
              data-testid="kitchen-view-stage"
              className={cn("rounded-md px-3 py-1.5 transition-colors", !groupBySlot ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary")}
            >
              Pipeline
            </button>
            <button
              type="button"
              onClick={() => setGroupBySlot(true)}
              data-testid="kitchen-view-slot"
              className={cn("rounded-md px-3 py-1.5 transition-colors", groupBySlot ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary")}
            >
              By pickup slot
            </button>
          </div>
        }
      />

      {groupBySlot ? (
        <div className="space-y-6" data-testid="kitchen-grouped-by-slot">
          {slotGroups.length ? (
            slotGroups.map(([slotLabel, groupOrders]) => (
              <section key={slotLabel} className="rounded-xl border bg-secondary/40 p-4" data-testid={`slot-group-${slotLabel}`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-brand" aria-hidden />
                    <h2 className="text-base font-semibold">{slotLabel}</h2>
                    <Pill tone="neutral" dot={false}>{groupOrders.length} orders</Pill>
                  </div>
                </div>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {groupOrders.map((o) => (
                    <Ticket key={o.id} order={o}>
                      {renderOrderActions(o)}
                    </Ticket>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="rounded-lg border border-dashed bg-card p-8 text-center text-sm text-muted-foreground">
              No active orders in the kitchen queue.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" data-testid="kitchen-pipeline">
          <Column title="Received" hint="New orders" accent="bg-amber-500" orders={by("received")} testId="column-received" render={(o) => <Ticket order={o}><IncomingActions order={o} onReject={setRejecting} /></Ticket>} />
          <Column title="Accepted" hint="To start" accent="bg-sky-500" orders={by("accepted")} testId="column-accepted" render={(o) => <Ticket order={o}>{renderOrderActions(o)}</Ticket>} />
          <Column title="Preparing" hint="On the stove" accent="bg-orange-500" orders={by("preparing")} testId="column-preparing" render={(o) => <Ticket order={o}>{renderOrderActions(o)}</Ticket>} />
          <Column title="Ready" hint="Waiting for student" accent="bg-emerald-500" orders={by("ready")} testId="column-ready" render={(o) => <Ticket order={o} compact>{renderOrderActions(o)}</Ticket>} />
        </div>
      )}

      {noShows.length > 0 && (
        <section className="mt-8" data-testid="no-show-section">
          <h2 className="mb-3 text-base font-semibold text-bad-fg">No-show orders ({noShows.length})</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {noShows.map((o) => (
              <Ticket key={o.id} order={o} compact>
                <span className="text-xs text-muted-foreground">Stock restored · no push notification is sent in this demo</span>
              </Ticket>
            ))}
          </div>
        </section>
      )}
      {rejecting && <RejectDialog order={rejecting} open onOpenChange={(o) => !o && setRejecting(null)} />}
    </div>
  );
}
