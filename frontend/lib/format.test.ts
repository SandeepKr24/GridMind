import { describe, expect, it } from "vitest";
import { formatClock, formatDayMonth, formatTimestamp } from "./format";

describe("formatTimestamp", () => {
  it("formats a backend timestamp as a readable UTC date and time", () => {
    expect(formatTimestamp("2026-09-26T14:51:02.629664+00:00")).toBe("26 Sep 2026, 14:51 UTC");
  });

  it("converts other offsets to UTC", () => {
    expect(formatTimestamp("2025-09-07T18:00:00+02:00")).toBe("7 Sep 2025, 16:00 UTC");
  });

  it("returns an unparseable value unchanged rather than 'Invalid Date'", () => {
    expect(formatTimestamp("not a date")).toBe("not a date");
  });
});

describe("formatDayMonth", () => {
  it("drops the year from ISO and written dates", () => {
    expect(formatDayMonth("2026-03-05")).toBe("5 Mar");
    expect(formatDayMonth("7 Sep 2025")).toBe("7 Sep");
  });
});

describe("formatClock", () => {
  it("shows minutes and seconds with two digits each", () => {
    expect(formatClock(3.9)).toBe("00:03");
    expect(formatClock(160)).toBe("02:40");
  });
});
