import { Link } from "react-router-dom";
import { AlertTriangle, Bell, CheckCircle2, Clock3, Flame, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { isMine } from "@/lib/orders";
import { ago } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { DemoTag, EmptyState, PageHeader } from "@/components/common";
import { cn } from "@/lib/utils";

const ICON = { ready: CheckCircle2, collected: CheckCircle2, resolved: CheckCircle2, rejected: XCircle, delay: Clock3, preparing: Flame, issue: AlertTriangle };

export function NotificationList({ viewer, linkFor, testId = "notifications-list" }) {
  useNow();
  const { state, dispatch } = useOrders();
  const list = state.notifications.filter((n) => isMine(n, viewer));
  if (!list.length) return (
    <>
      <DemoTag className="mb-3">In-app demo updates only · no push alerts</DemoTag>
      <EmptyState title="No in-app updates yet" body="Updates are generated while this app is open and syncing. This demo does not store or send notifications in the background." testId="notifications-empty" />
    </>
  );
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <DemoTag>In-app demo updates only · no push alerts</DemoTag>
        <Button variant="ghost" size="sm" onClick={() => dispatch({ type: "MARK_READ", viewer })} data-testid="mark-all-read-button">Mark all read</Button>
      </div>
      <ul className="divide-y rounded-lg border bg-card" data-testid={testId}>
        {list.map((n) => {
          const Icon = ICON[n.kind] || Bell;
          return (
            <li key={n.id}>
              <Link to={linkFor(n)} className={cn("flex items-start gap-3 px-4 py-3.5 transition-colors duration-150 hover:bg-secondary/60", !n.read && "bg-brand-soft/40")} data-testid={`notification-${n.id}`}>
                <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", n.kind === "rejected" || n.kind === "issue" ? "text-red-700" : n.kind === "delay" ? "text-amber-600" : "text-brand")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-sm text-muted-foreground">{n.body}</p>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{ago(n.at)}</span>
                {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand" aria-label="Unread" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function Notifications({ viewer }) {
  return (
    <div className="mx-auto max-w-3xl" data-testid="notifications-page" data-tour="student-alerts">
      <PageHeader title="Alerts" subtitle="Accepted, delayed, ready — every update on your orders." />
      <NotificationList viewer={viewer} linkFor={(n) => `/orders/${n.orderId}`} />
    </div>
  );
}
