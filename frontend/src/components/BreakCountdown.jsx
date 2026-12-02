import { useEffect, useState } from "react";
import { AlertTriangle, BellRing, CalendarClock, Clock, Footprints } from "lucide-react";
import { timeOf } from "@/lib/format";
import {
  DEFAULT_PICKUP_BUFFER_MINS,
  DEFAULT_WALK_BUFFER_MINS,
  formatClock12,
  getTimetableStatus,
  resolveTimetable,
} from "@/lib/timetable";

export function BreakCountdown({ activeOrder, stall, nowOverride = null, timetable = null, timetableOverride = null }) {
  const [nowMs, setNowMs] = useState(() => (nowOverride ? nowOverride.getTime() : Date.now()));

  useEffect(() => {
    if (nowOverride) {
      setNowMs(nowOverride.getTime());
      return undefined;
    }
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [nowOverride]);

  const nowDate = new Date(nowMs);
  const resolvedTimetable = resolveTimetable(timetableOverride || timetable);
  const tt = getTimetableStatus(nowDate, {
    walkBufferMins: DEFAULT_WALK_BUFFER_MINS,
    pickupBufferMins: DEFAULT_PICKUP_BUFFER_MINS,
    timetable: resolvedTimetable,
  });

  const remainingSec = tt.breakSecondsLeft;
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");

  let leaveText = tt.leaveAtLabel ? `Leave class at ${tt.leaveAtLabel}` : "No more classes today";
  let leaveSub = `Buffers: ${tt.walkBufferMins}m walk + ${tt.pickupBufferMins}m pickup`;

  if (activeOrder) {
    if (activeOrder.status === "ready") {
      leaveText = "Leave class now";
      leaveSub = `${activeOrder.token} is ready at ${activeOrder.counter || stall?.counter || "the counter"}`;
    } else if (activeOrder.status === "collected") {
      leaveText = "Order collected";
      leaveSub = "Back in time for next class";
    } else if (activeOrder.etaAt) {
      const etaMs = new Date(activeOrder.etaAt).getTime();
      const leaveByOrder = etaMs - tt.walkBufferMins * 60000;
      leaveText =
        leaveByOrder <= nowMs
          ? "Leave class now"
          : `Leave class at ${timeOf(new Date(leaveByOrder).toISOString())}`;
      leaveSub = `${activeOrder.token} ready ~${timeOf(activeOrder.etaAt)} · ${tt.walkBufferMins}m walk + ${tt.pickupBufferMins}m pickup`;
    }
  } else if (!tt.hasSafeWindowBeforeNextClass && tt.nextClass) {
    leaveText = "No safe pickup window before next class";
    leaveSub = tt.afterClassWindow
      ? `Back-to-back classes · Order for after ${formatClock12(tt.afterClassWindow.start)}`
      : "Back-to-back classes · Order for after class";
  }

  const classLine = tt.currentClass
    ? `Now: ${tt.currentClass.name} (${formatClock12(tt.currentClass.start)}–${formatClock12(tt.currentClass.end)})`
    : tt.nextClass
      ? `Next class: ${tt.nextClass.name} at ${formatClock12(tt.nextClass.start)}`
      : `${tt.dayName}: No scheduled classes`;

  const windowLine = tt.currentFreeWindow
    ? tt.currentFreeWindow.afterAllClasses
      ? `Free after classes (${formatClock12(tt.currentFreeWindow.start)} onwards)`
      : `Free window now: ${formatClock12(tt.currentFreeWindow.start)}–${formatClock12(tt.currentFreeWindow.end)}`
    : tt.nextFreeWindow
      ? `Next free window: ${formatClock12(tt.nextFreeWindow.start)}–${formatClock12(tt.nextFreeWindow.end)}`
      : "No remaining free window today";

  const risky = !activeOrder && !tt.hasSafeWindowBeforeNextClass && Boolean(tt.nextClass);

  return (
    <div
      className="mb-6 flex flex-col justify-between gap-4 rounded-xl border border-brand/25 bg-brand-soft/60 p-4 sm:flex-row sm:items-center"
      data-testid="break-countdown"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
          {risky ? <AlertTriangle className="h-5 w-5" aria-hidden /> : <Footprints className="h-5 w-5" aria-hidden />}
        </span>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold text-brand-ink" data-testid="leave-class-at">
              {leaveText}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-brand-ink">
              <BellRing className="h-3 w-3" aria-hidden /> {tt.dayName}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{leaveSub}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-foreground">
            <span className="inline-flex items-center gap-1" data-testid="timetable-current-class">
              <CalendarClock className="h-3.5 w-3.5 text-brand" aria-hidden /> {classLine}
            </span>
            <span className="text-muted-foreground" data-testid="timetable-free-window">
              {windowLine}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-4">
        <div className="text-right">
          <p className="flex items-center justify-end gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            <Clock className="h-3 w-3" aria-hidden />{" "}
            {tt.currentFreeWindow ? "Window left" : "Until free window"}
          </p>
          <p className="font-token text-xl font-bold tnum text-foreground" data-testid="break-timer">
            {mm}:{ss}
          </p>
        </div>
      </div>
    </div>
  );
}
