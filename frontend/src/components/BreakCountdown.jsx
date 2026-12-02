import { useEffect, useState } from "react";
import { BellRing, Clock, Footprints } from "lucide-react";
import { timeOf } from "@/lib/format";
import { cn } from "@/lib/utils";

const WALK_MINS = 3;

export function BreakCountdown({ activeOrder, stall, defaultBreakMins = 15 }) {
  const [breakMins, setBreakMins] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("smartbite:breakMins"));
      return saved === 10 || saved === 15 ? saved : defaultBreakMins;
    } catch {
      return defaultBreakMins;
    }
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [breakStartedAt, setBreakStartedAt] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const selectBreak = (mins) => {
    setBreakMins(mins);
    setBreakStartedAt(Date.now());
    try {
      localStorage.setItem("smartbite:breakMins", String(mins));
    } catch {
      // ignore storage errors
    }
  };

  const breakEndMs = breakStartedAt + breakMins * 60000;
  const remainingSec = Math.max(0, Math.floor((breakEndMs - nowMs) / 1000));
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");

  let leaveText = "Pre-order now";
  let leaveSub = `${breakMins}-min break window · ${WALK_MINS} min walk to counter`;

  if (activeOrder) {
    if (activeOrder.status === "ready") {
      leaveText = "Leave class now";
      leaveSub = `${activeOrder.token} is ready at ${activeOrder.counter || stall?.counter || "the counter"}`;
    } else if (activeOrder.status === "collected") {
      leaveText = "Order collected";
      leaveSub = "Back in time for next class";
    } else if (activeOrder.etaAt) {
      const etaMs = new Date(activeOrder.etaAt).getTime();
      const leaveMs = etaMs - WALK_MINS * 60000;
      if (leaveMs <= nowMs) {
        leaveText = "Leave class now";
        leaveSub = `Walk ${WALK_MINS} min to ${activeOrder.counter || stall?.counter || "counter"} for ${activeOrder.token}`;
      } else {
        leaveText = `Leave class at ${timeOf(new Date(leaveMs).toISOString())}`;
        leaveSub = `Ready ~${timeOf(activeOrder.etaAt)} · ${WALK_MINS} min walk to ${activeOrder.counter || stall?.counter || "counter"}`;
      }
    }
  } else {
    const estLeaveMs = nowMs + Math.max(1, breakMins - WALK_MINS - 4) * 60000;
    leaveText = `Leave class by ${timeOf(new Date(estLeaveMs).toISOString())}`;
  }

  return (
    <div
      className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-brand/25 bg-brand-soft/60 p-4 sm:flex-row sm:items-center"
      data-testid="break-countdown"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
          <Footprints className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-brand-ink" data-testid="leave-class-at">
              {leaveText}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-brand-ink">
              <BellRing className="h-3 w-3" aria-hidden /> Express pickup
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{leaveSub}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="flex rounded-lg border bg-white p-0.5 text-xs font-medium" role="group" aria-label="Break length">
          {[10, 15].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectBreak(m)}
              data-testid={`break-duration-${m}`}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                breakMins === m ? "bg-foreground text-white" : "text-muted-foreground hover:bg-secondary"
              )}
            >
              {m}m break
            </button>
          ))}
        </div>
        <div className="text-right">
          <p className="flex items-center justify-end gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Clock className="h-3 w-3" aria-hidden /> Break left
          </p>
          <p className="font-token text-xl font-bold tnum text-foreground" data-testid="break-timer">
            {mm}:{ss}
          </p>
        </div>
      </div>
    </div>
  );
}
