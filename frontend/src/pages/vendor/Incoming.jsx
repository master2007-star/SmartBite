import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { VENDOR_STALL_ID } from "@/data/catalog";
import { sortByPickupTime } from "@/lib/orders";
import { EmptyState, PageHeader } from "@/components/common";
import { RejectDialog, Ticket } from "@/pages/vendor/Tickets";

export function IncomingActions({ order, onReject }) {
  const { dispatch } = useOrders();
  return (
    <>
      <Button className="flex-1 bg-brand hover:bg-brand/90" onClick={() => { dispatch({ type: "ACCEPT", id: order.id }); toast(`${order.token} accepted`); }} data-testid={`accept-${order.token}`}>
        <Check className="mr-1 h-4 w-4" /> Accept
      </Button>
      <Button variant="outline" className="flex-1 text-red-700 hover:bg-bad-bg hover:text-red-800" onClick={() => onReject(order)} data-testid={`reject-${order.token}`}>Reject</Button>
    </>
  );
}

export default function Incoming() {
  const { state, dispatch } = useOrders();
  const [rejecting, setRejecting] = useState(null);
  const list = sortByPickupTime(state.orders.filter((o) => o.stallId === VENDOR_STALL_ID && o.status === "received"));
  const acceptAll = async () => {
    await Promise.all(list.map((o) => dispatch({ type: "ACCEPT", id: o.id })));
    toast(`${list.length} orders accepted`);
  };

  return (
    <div data-testid="incoming-page">
      <PageHeader title="Incoming orders" subtitle="Sorted by pickup time. Accept to send to the kitchen, or reject with a reason."
        action={list.length > 1 && <Button variant="outline" onClick={acceptAll} data-testid="accept-all-button">Accept all ({list.length})</Button>} />
      {list.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((o) => <Ticket key={o.id} order={o}><IncomingActions order={o} onReject={setRejecting} /></Ticket>)}
        </div>
      ) : (
        <EmptyState title="No new orders" body="New orders appear here instantly (demo: from any tab in this browser)." testId="incoming-empty" />
      )}
      {rejecting && <RejectDialog order={rejecting} open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)} />}
    </div>
  );
}
