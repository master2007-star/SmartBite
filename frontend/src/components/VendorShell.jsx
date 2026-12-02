import { Link, NavLink, Navigate, Outlet } from "react-router-dom";
import { UserButton } from "@clerk/react";
import { BarChart3, ClipboardList, Flame, LayoutDashboard, RotateCcw, ScanLine, Users, UtensilsCrossed } from "lucide-react";
import { useOrders } from "@/store/OrderStore";
import { isVendorRole, useMe } from "@/store/MeContext";
import { Logo, useNotificationToasts } from "@/components/StudentShell";
import { DemoTag } from "@/components/common";
import { VENDOR_STALL_ID } from "@/data/catalog";
import { cn } from "@/lib/utils";

export default function VendorShell() {
  const me = useMe();
  const { state, resetDemo } = useOrders();
  useNotificationToasts({ audience: "vendor", stallId: VENDOR_STALL_ID });
  if (!isVendorRole(me.role)) return <Navigate to="/stalls" replace />;

  const mine = state.orders.filter((o) => o.stallId === VENDOR_STALL_ID);
  const count = (s) => mine.filter((o) => o.status === s).length;
  const kitchen = count("accepted") + count("preparing");
  const issues = mine.filter((o) => o.issue?.status === "open").length;
  const stall = state.stalls.find((s) => s.id === VENDOR_STALL_ID);
  const links = [
    { to: "/vendor", label: "Dashboard", icon: LayoutDashboard, id: "dashboard", end: true },
    { to: "/vendor/incoming", label: "Incoming", icon: ClipboardList, id: "incoming", badge: count("received") },
    { to: "/vendor/kitchen", label: "Kitchen queue", icon: Flame, id: "kitchen", badge: kitchen },
    { to: "/vendor/verify", label: "Verify pickup", icon: ScanLine, id: "verify", badge: count("ready") },
    { to: "/vendor/menu", label: "Menu & stock", icon: UtensilsCrossed, id: "menu" },
    { to: "/vendor/reports", label: "Reports & issues", icon: BarChart3, id: "reports", badge: issues, alert: true },
    ...(me.role === "admin" ? [{ to: "/vendor/team", label: "Team", icon: Users, id: "team" }] : []),
  ];
  const linkCls = ({ isActive }) => cn("flex items-center gap-3 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150",
    isActive ? "bg-brand-soft text-brand-ink" : "text-muted-foreground hover:bg-secondary hover:text-foreground");
  const Badge = ({ l }) => (l.badge ? <span className={cn("ml-auto rounded-full px-1.5 text-[11px] font-semibold tnum", l.alert ? "bg-red-600 text-white" : "bg-foreground text-white")}>{l.badge}</span> : null);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[248px_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r bg-white px-4 py-5 lg:flex">
        <Logo to="/vendor" />
        <div className="mt-6 rounded-lg border bg-secondary/60 px-3 py-2.5">
          <p className="text-sm font-semibold">{stall.name}</p>
          <p className="text-xs text-muted-foreground">{stall.counter} · Vendor console</p>
        </div>
        <nav className="mt-5 flex flex-col gap-1" aria-label="Vendor">
          {links.map((l) => (
            <NavLink key={l.id} to={l.to} end={l.end} className={linkCls} data-testid={`vendor-nav-${l.id}`}>
              <l.icon className="h-4 w-4" aria-hidden /> {l.label} <Badge l={l} />
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-2">
          <DemoTag>Data stored in this browser</DemoTag>
          <button onClick={resetDemo} className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary" data-testid="reset-demo-button">
            <RotateCcw className="h-3.5 w-3.5" /> Reset demo data
          </button>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur-sm">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
            <div className="lg:hidden"><Logo to="/vendor" /></div>
            <p className="hidden text-sm text-muted-foreground lg:block">
              <span className="font-semibold text-foreground">{stall.name}</span> · {state.settings[VENDOR_STALL_ID]?.accepting === false ? "Paused for new orders" : "Accepting orders"}
            </p>
            <div className="flex items-center gap-3">
              <Link to="/stalls" className="rounded-md border px-3 py-1.5 text-xs font-semibold hover:bg-secondary" data-testid="switch-to-student">Student view</Link>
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
          <Outlet />
        </main>
      </div>
    </div>
  );
}
