import { AlertTriangle, ArrowRight, CreditCard, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, StatusPill } from "@/components/common";
import { TokenCard } from "@/components/TokenCard";
import { selectTokenOrder } from "@/lib/orders";
import { timeOf } from "@/lib/format";

const DefaultLink = ({ to, children, ...rest }) => (
  <a href={to} {...rest}>{children}</a>
);

export function TokenView({
  me,
  state,
  refresh,
  LinkComponent = DefaultLink,
  NavigateComponent = null,
}) {
  const userId = me?.userId || me?.user_id;
  const { primary, others, paymentIssue } = selectTokenOrder(state?.orders, userId);

  if (state?.loading && !primary && !paymentIssue) {
    return (
      <div data-tour="student-token" data-testid="token-loading">
        <Card className="flex flex-col items-center px-6 py-12 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
          <p className="mt-3 text-sm font-medium text-muted-foreground">Loading your pickup token...</p>
        </Card>
      </div>
    );
  }

  if (state?.error && !primary && !paymentIssue) {
    return (
      <div data-tour="student-token" data-testid="token-error">
        <Card className="flex flex-col items-center px-6 py-10 text-center">
          <AlertTriangle className="mb-3 h-8 w-8 text-bad-fg" aria-hidden />
          <p className="font-semibold text-foreground">Could not load your pickup token</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">{state.error}</p>
          <Button
            type="button"
            onClick={() => refresh?.()}
            className="mt-4 bg-brand hover:bg-brand/90"
            data-testid="token-retry-button"
          >
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden /> Retry
          </Button>
        </Card>
      </div>
    );
  }

  if (primary) {
    if (others.length === 0 && NavigateComponent) {
      return <NavigateComponent to={`/orders/${primary.id}`} replace />;
    }
    const stall = (state?.stalls || []).find((s) => s.id === primary.stallId);
    return (
      <div className="mx-auto max-w-2xl space-y-5" data-tour="student-token" data-testid="token-active-view">
        <TokenCard order={primary} stall={stall} />
        <div className="flex justify-end">
          <Button asChild variant="outline" data-testid="token-open-primary-order">
            <LinkComponent to={`/orders/${primary.id}`}>
              Open order details <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
            </LinkComponent>
          </Button>
        </div>

        {others.length > 0 && (
          <Card className="p-4" data-testid="other-active-tokens">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Other active orders ({others.length})
            </p>
            <ul className="mt-2 divide-y">
              {others.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="flex items-center gap-2.5">
                    <span className="font-token font-bold text-foreground">{o.token}</span>
                    <span className="text-muted-foreground">{o.stallName}</span>
                    <StatusPill status={o.status} />
                  </div>
                  <LinkComponent
                    to={`/orders/${o.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                    data-testid={`other-token-link-${o.token}`}
                  >
                    {o.slot?.label || (o.slot?.time ? timeOf(o.slot.time) : "View")}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </LinkComponent>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  if (paymentIssue) {
    const failed = paymentIssue.status === "payment_failed";
    return (
      <div data-tour="student-token" data-testid="token-payment-action">
        <Card className="mx-auto flex max-w-lg flex-col items-center px-6 py-10 text-center">
          <CreditCard className="mb-3 h-8 w-8 text-warn-fg" aria-hidden />
          <p className="font-semibold text-foreground">
            {failed ? "Payment failed — action needed" : "Payment still processing"}
          </p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            {failed
              ? `Order ${paymentIssue.token} at ${paymentIssue.stallName || "the stall"} does not have a valid pickup token yet. Retry payment or switch to cash at the counter.`
              : `Order ${paymentIssue.token} is awaiting payment confirmation. Your pickup token will unlock once payment succeeds.`}
          </p>
          <Button asChild className="mt-4 bg-brand hover:bg-brand/90" data-testid="token-payment-recover-link">
            <LinkComponent to={`/orders/${paymentIssue.id}`}>
              {failed ? "Complete or retry payment" : "View payment status"}
            </LinkComponent>
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div data-tour="student-token">
      <EmptyState
        title="No active token"
        body="Order from a stall to get an express pickup token."
        testId="token-empty"
        action={
          <Button asChild className="bg-brand hover:bg-brand/90" data-testid="token-browse-stalls">
            <LinkComponent to="/stalls">Browse stalls</LinkComponent>
          </Button>
        }
      />
    </div>
  );
}
