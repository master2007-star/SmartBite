import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useOrders } from "@/store/OrderStore";
import { useMe } from "@/store/MeContext";
import { ACTIVE } from "@/lib/orders";
import { inr, waitInfo } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { Card, CrowdMeter, DemoTag, FadeIn, PageHeader, Pill, StatusPill, WaitBlock } from "@/components/common";
import { BreakCountdown } from "@/components/BreakCountdown";
import { cn } from "@/lib/utils";

const SORTS = [{ id: "wait", label: "Shortest wait" }, { id: "name", label: "A–Z" }];

function ActiveBanner({ order, stall }) {
  return (
    <Link to={`/orders/${order.id}`} data-testid="active-order-banner"
      className="mb-6 flex items-center justify-between gap-4 glass-strong rounded-[1.75rem] px-5 py-4 transition-colors duration-150 hover:bg-brand-soft/70">
      <div className="flex items-center gap-4">
        <span className="font-token text-2xl font-bold text-brand-ink">{order.token}</span>
        <div>
          <p className="text-sm font-semibold text-brand-ink">Active order at {stall.name}</p>
          <StatusPill status={order.status} className="mt-1" />
        </div>
      </div>
      <ArrowRight className="h-5 w-5 text-brand-ink" aria-hidden />
    </Link>
  );
}

function StallCard({ stall, info, i }) {
  const available = stall.menu.filter((m) => !m.soldOut);
  return (
    <FadeIn delay={i * 0.05}>
      <Card className="nm-raised flex h-full flex-col rounded-[1.75rem] p-6 transition-transform duration-150 hover:-translate-y-1" data-testid={`stall-card-${stall.id}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold leading-tight">{stall.name}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{stall.counter} · {stall.tagline}</p>
          </div>
          {stall.sample && <DemoTag>Sample stall</DemoTag>}
        </div>
        <div className="mt-5 flex items-end justify-between gap-4 border-y py-4">
          <WaitBlock info={info} testId={`stall-wait-${stall.id}`} />
          <CrowdMeter level={info.crowd} testId={`stall-crowd-${stall.id}`} />
        </div>
        <ul className="mt-4 space-y-1.5 text-sm">
          {stall.menu.slice(0, 4).map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3">
              <span className={cn("truncate", m.soldOut && "text-muted-foreground line-through")}>{m.name}</span>
              <span className="flex shrink-0 items-center gap-2">
                <Pill tone={m.soldOut ? "bad" : "ok"} dot={false} className="px-1.5 py-0 text-[10px] font-bold uppercase">
                  {m.soldOut ? "SOLD OUT" : "AVAILABLE"}
                </Pill>
                <span className="tnum text-muted-foreground">{inr(m.price)}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{stall.location}</span>
          <Button asChild className="bg-brand hover:bg-brand/90" data-testid={`stall-open-${stall.id}`}>
            <Link to={`/stalls/${stall.id}`}>{available.length ? `Order from ${stall.counter}` : "View menu"}</Link>
          </Button>
        </div>
      </Card>
    </FadeIn>
  );
}

export default function Stalls() {
  useNow(20000);
  const { state } = useOrders();
  const me = useMe();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("wait");
  const active = state.orders.find((o) => o.userId === me.userId && ACTIVE.includes(o.status));

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return state.stalls
      .map((s) => ({ stall: s, info: waitInfo(state, s) }))
      .filter(({ stall }) => !term || stall.name.toLowerCase().includes(term) || stall.menu.some((m) => m.name.toLowerCase().includes(term)))
      .sort((a, b) => (sort === "wait" ? a.info.min - b.info.min : a.stall.name.localeCompare(b.stall.name)));
  }, [state, q, sort]);

  return (
    <div data-testid="stalls-page">
      <PageHeader title={`Hi ${me.name.split(" ")[0]}, where's the shortest wait?`} subtitle="Live crowd levels and wait times for campus stalls." />
      <BreakCountdown activeOrder={active} stall={active ? state.stalls.find((s) => s.id === active.stallId) : null} timetable={me?.timetable} />
      {active && <ActiveBanner order={active} stall={state.stalls.find((s) => s.id === active.stallId)} />}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search stalls or dishes" className="h-11 pl-9" aria-label="Search stalls or dishes" data-testid="stall-search-input" />
        </div>
        <div className="nm-inset flex gap-1 rounded-2xl p-1.5" role="group" aria-label="Sort stalls">
          {SORTS.map((s) => (
            <button key={s.id} onClick={() => setSort(s.id)} data-testid={`stall-sort-${s.id}`}
              className={cn("rounded-xl px-3 py-2 text-sm font-bold transition-all duration-150", sort === s.id ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary")}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      {list.length ? (
        <div className="grid gap-4 md:grid-cols-2" data-tour="student-stalls">
          {list.map(({ stall, info }, i) => <StallCard key={stall.id} stall={stall} info={info} i={i} />)}
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-muted-foreground" data-testid="stalls-empty">No stall or dish matches “{q}”.</p>
      )}
    </div>
  );
}
