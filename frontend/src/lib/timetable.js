/**
 * Weekly class timetable & break-window safety logic.
 * Days: 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
 */

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MAX_CLASSES_PER_DAY = 16;

const DAY_ALIASES = {
  "0": "0", sun: "0", sunday: "0",
  "1": "1", mon: "1", monday: "1",
  "2": "2", tue: "2", tues: "2", tuesday: "2",
  "3": "3", wed: "3", wednesday: "3",
  "4": "4", thu: "4", thur: "4", thurs: "4", thursday: "4",
  "5": "5", fri: "5", friday: "5",
  "6": "6", sat: "6", saturday: "6",
};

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

export function resolveTimetable(userTimetable) {
  if (userTimetable && typeof userTimetable === "object" && !Array.isArray(userTimetable)) {
    const hasAnyDay = DAY_NAMES.some((_, idx) => Boolean(userTimetable[idx] || userTimetable[String(idx)]));
    if (hasAnyDay) return userTimetable;
  }
  return WEEKLY_TIMETABLE;
}

export function parseDayKey(rawDay) {
  const key = DAY_ALIASES[String(rawDay ?? "").trim().toLowerCase()];
  if (key === undefined) {
    throw new Error(`Invalid day "${rawDay}". Use 0-6 or Monday-Sunday.`);
  }
  return key;
}

export function normalizeTimeHHMM(raw) {
  const s = String(raw ?? "").trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(s);
  if (!match) {
    throw new Error(`Invalid time "${raw}". Expected HH:MM (e.g. 09:00).`);
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) {
    throw new Error(`Invalid time "${raw}". Hours must be 00-23 and minutes 00-59.`);
  }
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function normalizeTimetable(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Timetable must be an object keyed by day 0-6.");
  }

  const byKey = {};
  for (const [rawKey, val] of Object.entries(input)) {
    const k = parseDayKey(rawKey);
    byKey[k] = val;
  }

  const out = {};
  for (let i = 0; i < 7; i++) {
    const key = String(i);
    const entry = byKey[key];
    const rawClasses = Array.isArray(entry?.classes) ? entry.classes : [];
    if (rawClasses.length > MAX_CLASSES_PER_DAY) {
      throw new Error(`${DAY_NAMES[i]} exceeds max ${MAX_CLASSES_PER_DAY} classes.`);
    }
    const clean = rawClasses.map((item, idx) => {
      const start = normalizeTimeHHMM(item?.start);
      const end = normalizeTimeHHMM(item?.end);
      if (toMinutes(end) <= toMinutes(start)) {
        throw new Error(`${DAY_NAMES[i]}: end time (${end}) must be after start time (${start}).`);
      }
      const name = String(item?.name ?? "").trim();
      if (!name) {
        throw new Error(`${DAY_NAMES[i]}: class name is required.`);
      }
      const id = String(item?.id ?? "").trim() || `d${key}-${idx + 1}`;
      return { id, name: name.slice(0, 80), start, end };
    });
    clean.sort((a, b) => toMinutes(a.start) - toMinutes(b.start) || toMinutes(a.end) - toMinutes(b.end));
    out[key] = { day: DAY_NAMES[i], classes: clean };
  }
  return out;
}

function splitCSVLine(line) {
  const fields = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur.trim());
  return fields;
}

export function parseTimetableCSV(csvText) {
  const lines = String(csvText ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) {
    throw new Error("CSV is empty. Expected columns: day,start,end,name");
  }

  const firstCols = splitCSVLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCols[0] === "day" &&
    firstCols[1] === "start" &&
    firstCols[2] === "end" &&
    firstCols[3] === "name";
  const dataLines = hasHeader ? lines.slice(1) : lines;
  if (!dataLines.length) {
    throw new Error("CSV has only a header row and no class rows.");
  }

  const draft = {};
  for (let i = 0; i < 7; i++) {
    draft[String(i)] = { day: DAY_NAMES[i], classes: [] };
  }

  dataLines.forEach((line, idx) => {
    const cols = splitCSVLine(line);
    if (cols.length < 4) {
      throw new Error(`CSV row ${idx + 1}: expected 4 columns (day,start,end,name).`);
    }
    const [rawDay, rawStart, rawEnd, ...rest] = cols;
    const key = parseDayKey(rawDay);
    const start = normalizeTimeHHMM(rawStart);
    const end = normalizeTimeHHMM(rawEnd);
    const name = rest.join(",").trim();
    draft[key].classes.push({
      id: `csv-${key}-${draft[key].classes.length + 1}`,
      name,
      start,
      end,
    });
  });

  return normalizeTimetable(draft);
}

export function parseTimetableJSON(jsonInput) {
  let parsed = jsonInput;
  if (typeof jsonInput === "string") {
    try {
      parsed = JSON.parse(jsonInput);
    } catch {
      throw new Error("Invalid JSON syntax.");
    }
  }

  if (Array.isArray(parsed)) {
    const draft = {};
    for (let i = 0; i < 7; i++) {
      draft[String(i)] = { day: DAY_NAMES[i], classes: [] };
    }
    parsed.forEach((row, idx) => {
      if (!row || typeof row !== "object") {
        throw new Error(`JSON item #${idx + 1} must be an object {day,start,end,name}.`);
      }
      const key = parseDayKey(row.day);
      draft[key].classes.push({
        id: row.id || `json-${key}-${draft[key].classes.length + 1}`,
        name: row.name,
        start: row.start,
        end: row.end,
      });
    });
    return normalizeTimetable(draft);
  }

  return normalizeTimetable(parsed);
}

export function timetableToCSV(timetable) {
  const normalized = normalizeTimetable(resolveTimetable(timetable));
  const rows = ["day,start,end,name"];
  for (let i = 0; i < 7; i++) {
    const entry = normalized[String(i)];
    for (const c of entry.classes) {
      const safeName = c.name.includes(",") ? `"${c.name.replace(/"/g, '""')}"` : c.name;
      rows.push(`${entry.day},${c.start},${c.end},${safeName}`);
    }
  }
  return rows.join("\n");
}
