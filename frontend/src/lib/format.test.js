import { slotTimeLabel, timeOf } from "./format";

describe("pickup time labels", () => {
  test("formats the slot instant in the user's local time instead of trusting a server label", () => {
    const slot = { time: "2026-12-05T08:15:00.000Z", label: "1:45 AM" };
    expect(slotTimeLabel(slot)).toBe(timeOf(slot.time));
    expect(slotTimeLabel(slot)).not.toBe(slot.label);
  });
});
