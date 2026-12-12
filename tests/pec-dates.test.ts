import { describe, expect, it } from "vitest";
import {
  normalizeCertifiedDate,
  normalizeHeaderDate,
} from "../src/pec-dates.js";

describe("normalizeCertifiedDate", () => {
  it("normalizes the Italian day format with a numeric zone", () => {
    expect(normalizeCertifiedDate("12/12/2026", "09:15:30", "+0100")).toEqual({
      iso: "2026-12-12T09:15:30+01:00",
      utc: "2026-12-12T08:15:30Z",
      zone: "+01:00",
    });
  });

  it("accepts ISO days, short days, missing seconds and zone variants", () => {
    expect(normalizeCertifiedDate("2026-07-01", "10:00", "+02:00").utc).toBe(
      "2026-07-01T08:00:00Z",
    );
    expect(normalizeCertifiedDate("1/2/2026", "9:05", "+01").iso).toBe(
      "2026-02-01T09:05:00+01:00",
    );
    expect(normalizeCertifiedDate("12/12/2026", "09:00:00", "Z").zone).toBe(
      "+00:00",
    );
    expect(normalizeCertifiedDate("12/12/2026", "09:00:00", "utc").zone).toBe(
      "+00:00",
    );
  });

  it("converts across day boundaries with negative offsets", () => {
    expect(normalizeCertifiedDate("31/12/2026", "22:30:00", "-0530")).toEqual({
      iso: "2026-12-31T22:30:00-05:30",
      utc: "2027-01-01T04:00:00Z",
      zone: "-05:30",
    });
  });

  it.each([
    ["missing zone", "12/12/2026", "09:00", ""],
    ["alphabetic zone", "12/12/2026", "09:00", "CET"],
    ["out-of-range zone", "12/12/2026", "09:00", "+1500"],
    ["unsupported day format", "12.12.2026", "09:00", "+0100"],
    ["unsupported time format", "12/12/2026", "9h00", "+0100"],
    ["invalid calendar date", "31/02/2026", "09:00", "+0100"],
    ["invalid hour", "12/12/2026", "24:00", "+0100"],
    ["invalid month", "12/13/2026", "09:00", "+0100"],
  ])("rejects %s", (_label, day, time, zone) => {
    expect(() => normalizeCertifiedDate(day, time, zone)).toThrow(
      expect.objectContaining({ code: "MALFORMED_DATICERT" }),
    );
  });
});

describe("normalizeHeaderDate", () => {
  it("parses an RFC 5322 date and preserves the offset", () => {
    expect(normalizeHeaderDate("Sat, 12 Dec 2026 09:15:30 +0100")).toEqual({
      iso: "2026-12-12T09:15:30+01:00",
      utc: "2026-12-12T08:15:30Z",
      zone: "+01:00",
    });
  });

  it("accepts dates without weekday or seconds and with GMT", () => {
    expect(normalizeHeaderDate("1 Jul 2026 10:00 GMT")?.utc).toBe(
      "2026-07-01T10:00:00Z",
    );
    expect(normalizeHeaderDate("12 dec 2026 09:00:00 -0200")?.utc).toBe(
      "2026-12-12T11:00:00Z",
    );
  });

  it.each([
    ["unknown zone -0000", "Sat, 12 Dec 2026 09:15:30 -0000"],
    ["alphabetic zone", "Sat, 12 Dec 2026 09:15:30 EST"],
    ["unknown month", "12 Foo 2026 09:15:30 +0100"],
    ["invalid day", "30 Feb 2026 09:15:30 +0100"],
    ["garbage", "yesterday"],
  ])("returns undefined for %s", (_label, value) => {
    expect(normalizeHeaderDate(value)).toBeUndefined();
  });
});
