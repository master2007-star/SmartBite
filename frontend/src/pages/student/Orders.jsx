import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { useMe } from "@/store/MeContext";
import { ACTIVE } from "@/lib/orders";
import { dateTimeOf, inr } from "@/lib/format";
import { EmptyState, PageHeader, StatusPill } from "@/components/common";
import { cn } from "@/lib/utils";

export default function Orders() {
  const me = useMe();
  const { state } = useOrders();
  const [tab, setTab] = useState("active");
  const mine = state.orders.filter((o) => o.userId === me.userId);
  const list = mine.filter((o) => (tab === "active" ? ACTIVE.includes(o.status) : !ACTIVE.includes(o.status)));
  const stallName = (id) => state.stalls.find((s) => s.id === id)?.name;

  return (
    <div data-testid="orders-page" data-tour="student-orders">
      <PageHeader title="My orders" subtitle="Track active tokens and look back at past orders." />
      <div className="mb-4 flex gap-1 rounded-lg border bg-card p-1 sm:w-fit" role="tablist">
        {[["active", "Active"], ["past", "History"]].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} data-testid={`orders-tab-${id}`}
            className={cn("flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors duration-150 sm:flex-none", tab === id ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary")}>
            {label} <span className="tnum opacity-70">{mine.filter((o) => (id === "active") === ACTIVE.includes(o.status)).length}</span>
          </button>
        ))}
      </div>
      {list.length ? (
        <ul className="divide-y rounded-lg border bg-card">
          {list.map((o) => (
            <li key={o.id}>
              <Link to={`/orders/${o.id}`} className="flex items-center gap-4 px-4 py-4 transition-colors duration-150 hover:bg-secondary/60" data-testid={`order-row-${o.token}`}>
                <span className="w-16 font-token text-lg font-bold">{o.token}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{stallName(o.stallId)}</p>
                  <p className="truncate text-xs text-muted-foreground">{o.items.map((l) => `${l.qty}× ${l.name}`).join(", ")}</p>
                </div>
                <div className="hidden text-right text-xs text-muted-foreground sm:block">{dateTimeOf(o.createdAt)}</div>
                <span className="w-16 text-right text-sm font-semibold tnum">{inr(o.total)}</span>
                <StatusPill status={o.status} className="hidden sm:inline-flex" />
                <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title={tab === "active" ? "No active orders" : "No past orders yet"} body="Order from a stall to get a pickup token." testId="orders-empty"
          action={<Button asChild className="bg-brand hover:bg-brand/90"><Link to="/stalls">Browse stalls</Link></Button>} />
      )}
    </div>
  );
}
