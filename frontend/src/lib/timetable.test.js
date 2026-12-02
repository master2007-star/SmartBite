import {
  computeLeaveTime,
  evaluateSlotsForTimetable,
  getFreeWindowsForDay,
  getTimetableStatus,
  parseTimetableCSV,
  parseTimetableJSON,
  resolveTimetable,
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

  test("CSV parser normalizes days, sorts classes, and drives free-window calculation", () => {
    const csv = [
      "day,start,end,name",
      "Mon,14:00,15:30,  Lab  ",
      "Monday,09:00,12:00,Algorithms",
      "5,10:10,11:50,Systems Lecture",
      "Fri,11:50,13:05,Design Studio",
      "Friday,13:05,14:20,Project Lab",
    ].join("\n");
    const parsed = parseTimetableCSV(csv);
    expect(parsed["1"].classes.map((c) => c.name)).toEqual(["Algorithms", "Lab"]);
    expect(getFreeWindowsForDay(1, parsed).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "12:00", end: "14:00", afterAllClasses: false },
    ]);

    // Friday back-to-back unsafe slot still blocked with parsed timetable
    const fri = localDate(2026, 12, 4, 11, 30);
    const friEval = evaluateSlotsForTimetable(
      [
        { time: localDate(2026, 12, 4, 12, 15).toISOString(), label: "12:15 PM", full: false, left: 4, capacity: 6 },
        { time: localDate(2026, 12, 4, 14, 30).toISOString(), label: "2:30 PM", full: false, left: 4, capacity: 6 },
      ],
      fri,
      { timetable: resolveTimetable(parsed) }
    );
    expect(friEval.slots[0].safe).toBe(false);
    expect(friEval.slots[1].safe).toBe(true);
  });

  test("JSON parser supports both array rows and normalized object", () => {
    const fromArray = parseTimetableJSON([
      { day: "Tue", start: "9:00", end: "10:30", name: "Math" },
      { day: "Tuesday", start: "11:00", end: "12:00", name: "Physics" },
    ]);
    expect(fromArray["2"].classes[0].start).toBe("09:00");
    expect(getFreeWindowsForDay(2, fromArray).filter((w) => !w.afterAllClasses)).toEqual([
      { start: "10:30", end: "11:00", afterAllClasses: false },
    ]);

    const fromObj = parseTimetableJSON(JSON.stringify(fromArray));
    expect(fromObj["2"].classes).toHaveLength(2);
    expect(() => parseTimetableCSV("Monday,12:00,11:00,Bad")).toThrow();
  });
});
