import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { Bell, CalendarClock, ChefHat, HelpCircle, ReceiptText, Store, Ticket } from "lucide-react";
import { toast } from "sonner";
import { useOrders } from "@/store/OrderStore";
import { isVendorRole, useMe } from "@/store/MeContext";
import { selectTokenOrder, isMine } from "@/lib/orders";
import { activeStudentTab, consoleSwitchLabel } from "@/lib/nav";
import { getTourSteps, isTourCompleted, markTourCompleted } from "@/lib/tour";
import { AppTour } from "@/components/AppTour";
import { DemoTag, SyncBoundary } from "@/components/common";
import { ThemeToggle } from "@/components/ThemeToggle";
import { cn } from "@/lib/utils";

export const Logo = ({ to = "/" }) => (
  <Link to={to} className="flex items-center gap-2" data-testid="brand-logo">
    <span className="flex h-8 w-8 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_8px_18px_-6px_rgb(180_52_3/0.7)]"><ChefHat className="h-5 w-5" aria-hidden /></span>
    <span className="text-lg font-bold tracking-tight">SmartBite</span>
  </Link>
);

// Toast whenever a new unread notification for this viewer appears (demo live notifications).
export function useNotificationToasts(viewer) {
  const { state, refresh } = useOrders();
  const mine = state.notifications.filter((n) => isMine(n, viewer));
  const seen = useRef(null);
  const latest = mine[0]?.id;
  useEffect(() => {
    if (seen.current && latest && latest !== seen.current) {
      const n = mine[0];
      toast(n.title, { description: `${n.body}  · Demo notification` });
    }
    seen.current = latest || "none";
  }, [latest]); // eslint-disable-line react-hooks/exhaustive-deps
  return mine.filter((n) => !n.read).length;
}

export default function StudentShell() {
  const me = useMe();
  const { state } = useOrders();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unread = useNotificationToasts({ audience: "student", userId: me.userId });
  const active = selectTokenOrder(state.orders, me.userId).primary;
  const activeTab = activeStudentTab(pathname);
  const switchLabel = consoleSwitchLabel(me.role);
  const tourSteps = useMemo(() => getTourSteps("student"), []);
  const [tourOpen, setTourOpen] = useState(() => !isTourCompleted(me.userId, "student"));
  const [tourStep, setTourStep] = useState(0);

  useEffect(() => {
    if (!tourOpen) return;
    const step = tourSteps[tourStep];
    const onTokenRedirectedRoute = step?.id === "token" && pathname.startsWith("/orders/");
    if (step?.route && pathname !== step.route && !onTokenRedirectedRoute) {
      navigate(step.route);
    }
  }, [tourOpen, tourStep, tourSteps, pathname, navigate]);

  const closeTour = () => {
    markTourCompleted(me.userId, "student");
    setTourOpen(false);
  };

  const replayTour = () => {
    setTourStep(0);
    setTourOpen(true);
    if (tourSteps[0]?.route && pathname !== tourSteps[0].route) {
      navigate(tourSteps[0].route);
    }
  };

  const tabs = [
    { to: "/stalls", label: "Stalls", icon: Store, id: "stalls" },
    { to: "/timetable", label: "Timetable", icon: CalendarClock, id: "timetable" },
    { to: "/token", label: "Token", icon: Ticket, id: "token", badge: active ? "•" : null },
    { to: "/orders", label: "Orders", icon: ReceiptText, id: "orders" },
    { to: "/alerts", label: "Alerts", icon: Bell, id: "alerts", badge: unread || null },
  ];

  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="glass sticky top-0 z-30 border-b">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo to="/stalls" />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Student">
            {tabs.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <NavLink
                  key={t.id}
                  to={t.to}
                  data-testid={`nav-${t.id}`}
                  className={cn(
                    "relative rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 hover:bg-secondary",
                    isActive ? "nm-inset text-brand-ink" : "text-muted-foreground"
                  )}
                >
                  {t.label}
                  {t.badge && <span className="ml-1.5 rounded-full bg-brand px-1.5 text-[10px] font-semibold text-white">{t.badge}</span>}
                </NavLink>
              );
            })}
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={replayTour}
              data-testid="replay-tour-btn"
              aria-label="App tour"
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground sm:px-2.5"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden />
              <span className="hidden sm:inline">Tour</span>
            </button>
            <ThemeToggle />
            {isVendorRole(me.role) && switchLabel && (
              <Link
                to="/vendor"
                className="inline-flex items-center rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:bg-secondary sm:px-3"
                data-testid="switch-to-vendor"
              >
                {switchLabel}
              </Link>
            )}
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <SyncBoundary state={state} onRetry={() => refresh({ showLoading: true })}>
          <Outlet />
        </SyncBoundary>
      </main>
      <footer className="mx-auto hidden max-w-6xl px-6 pb-8 md:block"><DemoTag>Payments, QR and notifications are simulated in this demo</DemoTag></footer>
      <nav className="safe-bottom glass fixed inset-x-3 bottom-3 z-30 grid grid-cols-5 rounded-[2rem] border md:hidden" aria-label="Student mobile">
        {tabs.map((t) => {
          const isActive = activeTab === t.id;
          return (
            <NavLink
              key={t.id}
              to={t.to}
              data-testid={`mobile-nav-${t.id}`}
              className={cn(
                "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                isActive ? "text-brand" : "text-muted-foreground"
              )}
            >
              <t.icon className="h-5 w-5" aria-hidden />
              {t.label}
              {t.badge && <span className="absolute right-[28%] top-2 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold text-white">{t.badge}</span>}
            </NavLink>
          );
        })}
      </nav>
      <AppTour
        open={tourOpen}
        steps={tourSteps}
        stepIndex={tourStep}
        currentPath={pathname}
        onStepChange={setTourStep}
        onFinish={closeTour}
        onSkip={closeTour}
        audience="student"
      />
    </div>
  );
}
