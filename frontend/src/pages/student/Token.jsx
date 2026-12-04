import { Link, Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/common";
import { ACTIVE } from "@/lib/orders";
import { useMe } from "@/store/MeContext";
import { useOrders } from "@/store/OrderStore";

export default function Token() {
  const me = useMe();
  const { state } = useOrders();
  const active = state.orders.find(
    (o) => (o.studentId === me.userId || o.userId === me.userId) && ACTIVE.includes(o.status)
  );
  if (active) {
    return <Navigate to={`/orders/${active.id}`} replace />;
  }
  return (
    <div data-tour="student-token">
      <EmptyState
        title="No active token"
        body="Order from a stall to get an express pickup token."
        testId="token-empty"
        action={
          <Button asChild className="bg-brand hover:bg-brand/90" data-testid="token-browse-stalls">
            <Link to="/stalls">Browse stalls</Link>
          </Button>
        }
      />
    </div>
  );
}
