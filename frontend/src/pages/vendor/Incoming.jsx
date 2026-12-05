import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { sortByPickupTime } from "@/lib/orders";
import { EmptyState, PageHeader } from "@/components/common";
import { RejectDialog, Ticket } from "@/pages/vendor/Tickets";

export function IncomingActions({ order, onReject }) {
  const { dispatch } = useOrders();
  const [accepting, setAccepting] = useState(false);
  const accept = async () => {
    if (accepting) return;
    setAccepting(true);
    try {
      await dispatch({ type: "ACCEPT", id: order.id });
      toast.success(`${order.token} accepted`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || `Could not accept ${order.token}`);
    } finally {
      setAccepting(false);
    }
  };
  return (
    <>
      <Button disabled={accepting} className="flex-1 bg-brand text-white hover:bg-brand/90" onClick={accept} data-testid={`accept-${order.token}`}>
        <Check className="mr-1 h-4 w-4" /> {accepting ? "Accepting…" : "Accept order"}
      </Button>
      <Button variant="outline" className="flex-1 text-red-700 hover:bg-bad-bg hover:text-red-800" onClick={() => onReject(order)} data-testid={`reject-${order.token}`}>Reject</Button>
    </>
  );
}

export default function Incoming() {
  const { state, dispatch, vendorStallId } = useOrders();
  const [rejecting, setRejecting] = useState(null);
  const [acceptingAll, setAcceptingAll] = useState(false);
  const list = sortByPickupTime(state.orders.filter((o) => o.stallId === vendorStallId && o.status === "received"));
  const acceptAll = async () => {
    if (acceptingAll) return;
    setAcceptingAll(true);
    try {
      await Promise.all(list.map((o) => dispatch({ type: "ACCEPT", id: o.id })));
      toast.success(`${list.length} orders accepted`);
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Some orders could not be accepted. Refresh the queue and try again.");
    } finally {
      setAcceptingAll(false);
    }
  };

  return (
    <div data-testid="incoming-page" data-tour="vendor-incoming">
      <PageHeader title="Incoming orders" subtitle="Sorted by pickup time. Accept to send to the kitchen, or reject with a reason."
        action={list.length > 1 && <Button variant="outline" disabled={acceptingAll} onClick={acceptAll} data-testid="accept-all-button">{acceptingAll ? "Accepting…" : `Accept all (${list.length})`}</Button>} />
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
