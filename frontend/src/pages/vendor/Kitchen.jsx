import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { VENDOR_STALL_ID } from "@/data/catalog";
import { PageHeader } from "@/components/common";
import { DelayPopover, Ticket } from "@/pages/vendor/Tickets";

function Column({ title, hint, orders, render, testId }) {
  return (
    <section className="min-w-0 rounded-lg bg-secondary/60 p-3" data-testid={testId}>
      <div className="mb-3 flex items-baseline justify-between px-1">
        <h2 className="text-base font-semibold">{title} <span className="tnum text-muted-foreground">{orders.length}</span></h2>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <div className="space-y-3">
        <AnimatePresence initial={false}>
          {orders.map((o) => (
            <motion.div key={o.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.2 }}>
              {render(o)}
            </motion.div>
          ))}
        </AnimatePresence>
        {!orders.length && <p className="rounded-md border border-dashed bg-card px-3 py-6 text-center text-xs text-muted-foreground">Nothing here</p>}
      </div>
    </section>
  );
}

export default function Kitchen() {
  const { state, dispatch } = useOrders();
  const mine = state.orders.filter((o) => o.stallId === VENDOR_STALL_ID);
  const by = (s) => mine.filter((o) => o.status === s).sort((a, b) => a.etaAt.localeCompare(b.etaAt));
  const act = (type, o, msg) => { dispatch({ type, id: o.id }); toast(`${o.token} ${msg}`, { description: "Student notified (demo)." }); };

  return (
    <div data-testid="kitchen-page">
      <PageHeader title="Kitchen queue" subtitle="Sorted by due time. Late tickets get a red border." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Column title="To start" hint="Accepted" orders={by("accepted")} testId="column-accepted" render={(o) => (
          <Ticket order={o}>
            <Button className="flex-1 bg-brand hover:bg-brand/90" onClick={() => act("START_PREP", o, "started")} data-testid={`start-prep-${o.token}`}>Start prep</Button>
            <DelayPopover order={o} />
          </Ticket>
        )} />
        <Column title="Preparing" hint="On the stove" orders={by("preparing")} testId="column-preparing" render={(o) => (
          <Ticket order={o}>
            <Button className="flex-1 bg-emerald-700 hover:bg-emerald-800" onClick={() => act("READY", o, "marked ready")} data-testid={`mark-ready-${o.token}`}>Mark ready</Button>
            <DelayPopover order={o} />
          </Ticket>
        )} />
        <Column title="Ready for pickup" hint="Waiting for student" orders={by("ready")} testId="column-ready" render={(o) => (
          <Ticket order={o} compact>
            <Button asChild variant="outline" className="flex-1" data-testid={`go-verify-${o.token}`}><Link to={`/vendor/verify?token=${o.token}`}>Verify & hand over</Link></Button>
          </Ticket>
        )} />
      </div>
    </div>
  );
}
