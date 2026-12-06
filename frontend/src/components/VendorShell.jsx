import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { BarChart3, ClipboardList, Flame, HelpCircle, LayoutDashboard, RefreshCw, ScanLine, Users, UtensilsCrossed } from "lucide-react";
import { useOrders } from "@/store/OrderStore";
import { isVendorRole, useMe } from "@/store/MeContext";
import { Logo, useNotificationToasts } from "@/components/StudentShell";
import { AppTour } from "@/components/AppTour";
import { DemoTag, SyncBoundary } from "@/components/common";
import { ThemeToggle } from "@/components/ThemeToggle";
import { StallSelector } from "@/components/StallSelector";
import { IS_DEMO_MODE } from "@/lib/env";
import { getTourSteps, isTourCompleted, markTourCompleted } from "@/lib/tour";
import { cn } from "@/lib/utils";

export default function VendorShell() {
  const me = useMe();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { state, refresh, resetDemo, vendorStallId, setVendorStallId, canSwitchStall } = useOrders();
  useNotificationToasts({ audience: "vendor", stallId: vendorStallId });
  const tourSteps = useMemo(() => getTourSteps("vendor", { isAdmin: me.role === "admin" }), [me.role]);
  const [tourOpen, setTourOpen] = useState(() => !isTourCompleted(me.userId, "vendor"));
  const [tourStep, setTourStep] = useState(0);

  const allowedVendor = isVendorRole(me.role);
  useEffect(() => {
    if (!allowedVendor || !tourOpen) return;
    const step = tourSteps[tourStep];
    if (step?.route && pathname !== step.route) {
      navigate(step.route);
    }
  }, [allowedVendor, tourOpen, tourStep, tourSteps, pathname, navigate]);

  if (!allowedVendor) return <Navigate to="/stalls" replace />;

  const closeTour = () => {
    markTourCompleted(me.userId, "vendor");
    setTourOpen(false);
  };

  const replayTour = () => {
    setTourStep(0);
    setTourOpen(true);
    if (tourSteps[0]?.route && pathname !== tourSteps[0].route) {
      navigate(tourSteps[0].route);
    }
  };

  const mine = state.orders.filter((o) => o.stallId === vendorStallId);
  const count = (s) => mine.filter((o) => o.status === s).length;
  const kitchen = count("accepted") + count("preparing");
  const issues = mine.filter((o) => o.issue?.status === "open").length;
  const stall = state.stalls.find((s) => s.id === vendorStallId) || state.stalls[0];
  const links = [
    { to: "/vendor", label: "Dashboard", icon: LayoutDashboard, id: "dashboard", end: true },
    { to: "/vendor/incoming", label: "Incoming", icon: ClipboardList, id: "incoming", badge: count("received") },
    { to: "/vendor/kitchen", label: "Kitchen queue", icon: Flame, id: "kitchen", badge: kitchen },
    { to: "/vendor/verify", label: "Verify pickup", icon: ScanLine, id: "verify", badge: count("ready") },
    { to: "/vendor/menu", label: "Menu & stock", icon: UtensilsCrossed, id: "menu" },
    { to: "/vendor/reports", label: "Reports & issues", icon: BarChart3, id: "reports", badge: issues, alert: true },
    ...(me.role === "admin" ? [{ to: "/vendor/team", label: "Team", icon: Users, id: "team" }] : []),
  ];
  const linkCls = ({ isActive }) =>
    cn(
      "flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
      isActive ? "nm-inset text-brand-ink" : "text-muted-foreground hover:bg-secondary hover:text-foreground"
    );
  const Badge = ({ l }) =>
    l.badge ? (
      <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-semibold tnum", l.alert ? "bg-red-600 text-white" : "bg-foreground text-white")}>
        {l.badge}
      </span>
    ) : null;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="glass sticky top-0 hidden h-screen flex-col border-r px-4 py-5 lg:flex">
        <Logo to="/vendor" />
        <div className="mt-6">
          <StallSelector
            stalls={state.stalls}
            value={vendorStallId}
            onChange={setVendorStallId}
            canSwitch={canSwitchStall}
            testId="vendor-stall-selector"
          />
        </div>
        <nav className="mt-5 flex flex-col gap-1" aria-label="Vendor">
          {links.map((l) => (
            <NavLink key={l.id} to={l.to} end={l.end} className={linkCls} data-testid={`vendor-nav-${l.id}`}>
              <l.icon className="h-4 w-4" aria-hidden /> {l.label} <Badge l={l} />
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          {IS_DEMO_MODE && <DemoTag>Live API · Demo mode</DemoTag>}
          <button
            onClick={resetDemo}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary"
            data-testid="reset-demo-button"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Sync now
          </button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="glass sticky top-0 z-30 border-b">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2 lg:hidden">
              <Logo to="/vendor" />
            </div>
            <p className="hidden text-sm text-muted-foreground lg:block">
              <span className="font-semibold text-foreground" data-testid="vendor-header-stall-name">{stall?.name}</span> ·{" "}
              {stall?.accepting === false || state.settings[vendorStallId]?.accepting === false ? "Paused for new orders" : "Accepting orders"}
            </p>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={replayTour}
                data-testid="replay-tour-btn"
                aria-label="Vendor app tour"
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground sm:px-2.5"
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden sm:inline">Tour</span>
              </button>
              <ThemeToggle />
              {canSwitchStall && (
                <select
                  aria-label="Select stall"
                  value={vendorStallId}
                  onChange={(e) => setVendorStallId(e.target.value)}
                  data-testid="vendor-mobile-stall-selector"
                  className="rounded-md border bg-card px-2 py-1 text-xs font-semibold text-foreground lg:hidden"
                >
                  {state.stalls.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
              <Link to="/stalls" className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-secondary" data-testid="switch-to-student">
                Student view
              </Link>
              <UserButton />
            </div>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2 lg:hidden" aria-label="Vendor mobile">
            {links.map((l) => (
              <NavLink key={l.id} to={l.to} end={l.end} className={linkCls} data-testid={`vendor-mobile-nav-${l.id}`}>
                <l.icon className="h-4 w-4" aria-hidden /> {l.label} <Badge l={l} />
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <SyncBoundary state={state} onRetry={() => refresh({ showLoading: true })}>
            <Outlet />
          </SyncBoundary>
        </main>
      </div>
      <AppTour
        open={tourOpen}
        steps={tourSteps}
        stepIndex={tourStep}
        currentPath={pathname}
        onStepChange={setTourStep}
        onFinish={closeTour}
        onSkip={closeTour}
        audience="vendor"
      />
    </div>
  );
}
