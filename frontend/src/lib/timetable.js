/**
 * Weekly class timetable & break-window safety logic.
 * Days: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
 */

export const DEFAULT_WALK_BUFFER_MINS = 5;
export const DEFAULT_PICKUP_BUFFER_MINS = 3;

export const WEEKLY_TIMETABLE = {
  0: { day: "Sunday", classes: [] },
  1: {
    day: "Monday",
    classes: [
      { id: "mon-1", name: "Morning Lecture", start: "09:00", end: "11:50" },
      { id: "mon-2", name: "Afternoon Lab", start: "12:40", end: "16:00" },
    ],
  },
  2: {
    day: "Tuesday",
    classes: [
      { id: "tue-1", name: "Core Lecture", start: "09:00", end: "11:00" },
      { id: "tue-2", name: "Tutorial", start: "11:50", end: "12:40" },
      { id: "tue-3", name: "Afternoon Studio", start: "13:30", end: "16:00" },
    ],
  },
  3: {
    day: "Wednesday",
    classes: [
      { id: "wed-1", name: "Morning Block", start: "09:00", end: "12:40" },
      { id: "wed-2", name: "Evening Seminar", start: "16:00", end: "17:00" },
    ],
  },
  4: {
    day: "Thursday",
    classes: [
      { id: "thu-1", name: "Morning & Midday Block", start: "09:00", end: "13:30" },
      { id: "thu-2", name: "Afternoon Workshop", start: "15:10", end: "17:00" },
    ],
  },
  5: {
    day: "Friday",
    // Back-to-back classes 10:10-14:20 -> NO free window between 10:10 and 14:20
    classes: [
      { id: "fri-1", name: "Systems Lecture", start: "10:10", end: "11:50" },
      { id: "fri-2", name: "Design Studio", start: "11:50", end: "13:05" },
      { id: "fri-3", name: "Project Lab", start: "13:05", end: "14:20" },
    ],
  },
  6: { day: "Saturday", classes: [] },
};

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(mins) {
  const clamped = ((mins % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function formatClock12(hhmm) {
  const [h24, m] = hhmm.split(":").map(Number);
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function dateAtHHMM(refDate, hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(refDate);
  d.setHours(h, m, 0, 0);
  return d;
}

/**
 * Compute free windows between classes on a given day (0..6).
 * Only gaps strictly > 0 minutes between classes (plus after the last class until 18:00) are returned.
 */
export function getFreeWindowsForDay(dayIndex, timetable = WEEKLY_TIMETABLE) {
  const entry = timetable[dayIndex] || { day: "Day", classes: [] };
  const classes = [...(entry.classes || [])].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  if (!classes.length) {
    return [{ start: "08:00", end: "20:00", afterAllClasses: true }];
  }
  const windows = [];
  for (let i = 0; i < classes.length - 1; i++) {
    const gapStart = toMinutes(classes[i].end);
    const gapEnd = toMinutes(classes[i + 1].start);
    if (gapEnd > gapStart) {
      windows.push({
        start: classes[i].end,
        end: classes[i + 1].start,
        afterAllClasses: false,
      });
    }
  }
  const lastEnd = classes[classes.length - 1].end;
  if (toMinutes(lastEnd) < toMinutes("20:00")) {
    windows.push({
      start: lastEnd,
      end: "20:00",
      afterAllClasses: true,
    });
  }
  return windows;
}

/**
 * Leave time = next class start - walking buffer - pickup buffer.
 */
export function computeLeaveTime(
  nextClassStartHHMM,
  walkBufferMins = DEFAULT_WALK_BUFFER_MINS,
  pickupBufferMins = DEFAULT_PICKUP_BUFFER_MINS
) {
  if (!nextClassStartHHMM) return null;
  const leaveMins = toMinutes(nextClassStartHHMM) - walkBufferMins - pickupBufferMins;
  return fromMinutes(leaveMins);
}

/**
 * Full timetable snapshot at `now` (defaults to current Date).
 */
export function getTimetableStatus(
  now = new Date(),
  {
    walkBufferMins = DEFAULT_WALK_BUFFER_MINS,
    pickupBufferMins = DEFAULT_PICKUP_BUFFER_MINS,
    timetable = WEEKLY_TIMETABLE,
  } = {}
) {
  const dayIndex = now.getDay();
  const entry = timetable[dayIndex] || { day: "Today", classes: [] };
  const classes = [...(entry.classes || [])].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const windows = getFreeWindowsForDay(dayIndex, timetable);

  const currentClass = classes.find((c) => nowMins >= toMinutes(c.start) && nowMins < toMinutes(c.end)) || null;
  const nextClass = classes.find((c) => toMinutes(c.start) > nowMins) || null;

  const currentFreeWindow = windows.find((w) => nowMins >= toMinutes(w.start) && nowMins < toMinutes(w.end)) || null;
  const nextFreeWindow = currentFreeWindow || windows.find((w) => toMinutes(w.start) >= nowMins) || null;

  const totalBufferMins = walkBufferMins + pickupBufferMins;
  const leaveAtHHMM = nextClass ? computeLeaveTime(nextClass.start, walkBufferMins, pickupBufferMins) : null;

  let breakEndsAt = null;
  let breakSecondsLeft = 0;
  if (currentFreeWindow) {
    breakEndsAt = dateAtHHMM(now, currentFreeWindow.end);
    breakSecondsLeft = Math.max(0, Math.floor((breakEndsAt.getTime() - now.getTime()) / 1000));
  } else if (nextFreeWindow) {
    const nextStart = dateAtHHMM(now, nextFreeWindow.start);
    breakEndsAt = dateAtHHMM(now, nextFreeWindow.end);
    breakSecondsLeft = Math.max(0, Math.floor((nextStart.getTime() - now.getTime()) / 1000));
  }

  // Check if there is any safe pickup window before the next class
  let hasSafeWindowBeforeNextClass = false;
  if (!nextClass) {
    hasSafeWindowBeforeNextClass = true;
  } else if (currentFreeWindow && !currentFreeWindow.afterAllClasses) {
    const minsLeftInWindow = toMinutes(currentFreeWindow.end) - nowMins;
    hasSafeWindowBeforeNextClass = minsLeftInWindow >= totalBufferMins;
  } else {
    const upcomingGap = windows.find(
      (w) => !w.afterAllClasses && toMinutes(w.start) >= nowMins && toMinutes(w.end) <= toMinutes(nextClass.start)
    );
    if (upcomingGap) {
      hasSafeWindowBeforeNextClass = toMinutes(upcomingGap.end) - toMinutes(upcomingGap.start) >= totalBufferMins;
    }
  }

  const afterClassWindow = windows.find((w) => w.afterAllClasses) || null;

  return {
    dayIndex,
    dayName: entry.day,
    classes,
    windows,
    currentClass,
    nextClass,
    currentFreeWindow,
    nextFreeWindow,
    afterClassWindow,
    leaveAtHHMM,
    leaveAtLabel: leaveAtHHMM ? formatClock12(leaveAtHHMM) : null,
    walkBufferMins,
    pickupBufferMins,
    totalBufferMins,
    breakEndsAt,
    breakSecondsLeft,
    hasSafeWindowBeforeNextClass,
  };
}

/**
 * Evaluate candidate pickup slots against the day's timetable & buffers.
 * Marks slots during class or without enough walk+pickup buffer before next class as `safe: false`.
 */
export function evaluateSlotsForTimetable(
  slots,
  now = new Date(),
  {
    walkBufferMins = DEFAULT_WALK_BUFFER_MINS,
    pickupBufferMins = DEFAULT_PICKUP_BUFFER_MINS,
    timetable = WEEKLY_TIMETABLE,
  } = {}
) {
  const status = getTimetableStatus(now, { walkBufferMins, pickupBufferMins, timetable });
  const totalBuffer = walkBufferMins + pickupBufferMins;

  const annotated = (slots || []).map((slot) => {
    const dt = new Date(slot.time);
    const dayEntry = timetable[dt.getDay()] || { classes: [] };
    const slotMins = dt.getHours() * 60 + dt.getMinutes();
    const classes = [...(dayEntry.classes || [])].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    const windows = getFreeWindowsForDay(dt.getDay(), timetable);

    const duringClass = classes.find((c) => slotMins >= toMinutes(c.start) && slotMins < toMinutes(c.end));
    if (duringClass) {
      return {
        ...slot,
        safe: false,
        unsafeReason: `During ${duringClass.name} (${formatClock12(duringClass.start)}–${formatClock12(duringClass.end)})`,
      };
    }

    const matchingWindow = windows.find((w) => slotMins >= toMinutes(w.start) && slotMins < toMinutes(w.end));
    if (matchingWindow && !matchingWindow.afterAllClasses) {
      const remaining = toMinutes(matchingWindow.end) - slotMins;
      if (remaining < totalBuffer) {
        return {
          ...slot,
          safe: false,
          unsafeReason: `Too close to next class (needs ${totalBuffer} min buffer)`,
        };
      }
    }

    return { ...slot, safe: true, unsafeReason: null };
  });

  const safeOpenSlots = annotated.filter((s) => s.safe && !s.full);
  const nextSafeBeforeNextClass = status.nextClass
    ? safeOpenSlots.find((s) => {
        const dt = new Date(s.time);
        const slotMins = dt.getHours() * 60 + dt.getMinutes();
        return slotMins + totalBuffer <= toMinutes(status.nextClass.start);
      }) || null
    : safeOpenSlots[0] || null;

  const afterClassSlot =
    safeOpenSlots.find((s) => {
      if (!status.afterClassWindow) return false;
      const dt = new Date(s.time);
      const slotMins = dt.getHours() * 60 + dt.getMinutes();
      return slotMins >= toMinutes(status.afterClassWindow.start);
    }) ||
    safeOpenSlots[0] ||
    null;

  return {
    slots: annotated,
    status,
    safeOpenSlots,
    hasSafeBeforeNextClass: Boolean(nextSafeBeforeNextClass),
    suggestedSlot: nextSafeBeforeNextClass || afterClassSlot,
    afterClassSlot,
  };
}
