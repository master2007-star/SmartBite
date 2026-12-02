import {
  computeLeaveTime,
  evaluateSlotsForTimetable,
  getFreeWindowsForDay,
  getTimetableStatus,
} from "./timetable";

function localDate(year, month1, day, hh, mm) {
  return new Date(year, month1 - 1, day, hh, mm, 0, 0);
}

describe("Timetable free windows & break safety", () => {
  test("free windows match Monday-Friday schedule", () => {
    expect(getFreeWindowsForDay(1).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "11:50", end: "12:40", afterAllClasses: false },
    ]);
    expect(getFreeWindowsForDay(2).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "11:00", end: "11:50", afterAllClasses: false },
      { start: "12:40", end: "13:30", afterAllClasses: false },
    ]);
    expect(getFreeWindowsForDay(3).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "12:40", end: "16:00", afterAllClasses: false },
    ]);
    expect(getFreeWindowsForDay(4).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "13:30", end: "15:10", afterAllClasses: false },
    ]);
    // Friday: back-to-back 10:10-14:20 -> zero in-between free windows
    expect(getFreeWindowsForDay(5).filter((w) => !w.afterAllClasses)).toEqual([]);
  });

  test("computeLeaveTime subtracts walking (5m) and pickup (3m) buffers", () => {
    expect(computeLeaveTime("12:40")).toBe("12:32");
    expect(computeLeaveTime("11:50", 5, 3)).toBe("11:42");
  });

  test("Monday during 11:50-12:40 free window computes leave time 12:32 PM", () => {
    // 2026-11-30 is Monday
    const mon = localDate(2026, 11, 30, 12, 5);
    const status = getTimetableStatus(mon);
    expect(status.dayName).toBe("Monday");
    expect(status.currentFreeWindow).toEqual({ start: "11:50", end: "12:40", afterAllClasses: false });
    expect(status.nextClass.start).toBe("12:40");
    expect(status.leaveAtHHMM).toBe("12:32");
    expect(status.hasSafeWindowBeforeNextClass).toBe(true);
  });

  test("Friday 10:10-14:20 blocks risky slots during classes and suggests after class", () => {
    // 2026-12-04 is Friday
    const fri = localDate(2026, 12, 4, 11, 30);
    const slots = [
      { time: localDate(2026, 12, 4, 12, 0).toISOString(), label: "12:00 PM", full: false, left: 6, capacity: 6 },
      { time: localDate(2026, 12, 4, 13, 30).toISOString(), label: "1:30 PM", full: false, left: 6, capacity: 6 },
      { time: localDate(2026, 12, 4, 14, 30).toISOString(), label: "2:30 PM", full: false, left: 6, capacity: 6 },
    ];
    const res = evaluateSlotsForTimetable(slots, fri);
    expect(res.slots[0].safe).toBe(false);
    expect(res.slots[1].safe).toBe(false);
    expect(res.slots[2].safe).toBe(true);
    expect(res.hasSafeBeforeNextClass).toBe(false);
    expect(res.afterClassSlot.label).toBe("2:30 PM");
  });

  test("Monday rejects slot too close to 12:40 class (< 8 min buffer)", () => {
    const mon = localDate(2026, 11, 30, 12, 0);
    const slots = [
      { time: localDate(2026, 11, 30, 12, 15).toISOString(), label: "12:15 PM", full: false, left: 4, capacity: 6 },
      { time: localDate(2026, 11, 30, 12, 35).toISOString(), label: "12:35 PM", full: false, left: 4, capacity: 6 },
    ];
    const res = evaluateSlotsForTimetable(slots, mon);
    expect(res.slots[0].safe).toBe(true);
    expect(res.slots[1].safe).toBe(false);
  });
});
