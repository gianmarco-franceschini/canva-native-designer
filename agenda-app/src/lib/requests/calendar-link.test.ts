import { describe, expect, it } from "vitest";
import { safeCalendarLink } from "./calendar-link";

describe("safeCalendarLink", () => {
  it.each([
    ["https://calendar.google.com/event?eid=1", "https://calendar.google.com/event?eid=1"],
    ["https://www.google.com/calendar/event?eid=1", "https://www.google.com/calendar/event?eid=1"],
  ])("accetta %s", (link, expected) => {
    expect(safeCalendarLink(link)).toBe(expected);
  });

  it.each([
    "http://calendar.google.com/x",
    "https://calendar.google.com.evil.net/x",
    "https://evilgoogle.com/x",
    "javascript:alert(1)",
    "non un url",
    null,
    42,
  ])("rifiuta %s", (link) => {
    expect(safeCalendarLink(link)).toBeNull();
  });
});
