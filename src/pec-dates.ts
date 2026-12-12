import { PecParserError } from "./parser-errors.js";

export interface CertifiedTimestamp {
  iso: string;
  utc: string;
  zone: string;
}

const MONTHS: Readonly<Record<string, number>> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

function pad(n: number, width = 2): string {
  return String(n).padStart(width, "0");
}

/** Parses "+0100", "+01:00", "+01", "Z" or "UTC"/"GMT"/"UT". Returns minutes east of UTC. */
function parseZone(zone: string): number | undefined {
  const z = zone.trim();
  if (/^(Z|UTC|UT|GMT)$/i.test(z)) {
    return 0;
  }
  const m = /^([+-])(\d{2}):?(\d{2})?$/.exec(z);
  if (m === null) {
    return undefined;
  }
  const hours = Number(m[2]);
  const minutes = Number(m[3] ?? "0");
  if (hours > 14 || minutes > 59) {
    return undefined;
  }
  const total = hours * 60 + minutes;
  return m[1] === "-" ? -total : total;
}

function formatZone(offsetMinutes: number): string {
  const sign = offsetMinutes < 0 ? "-" : "+";
  const abs = Math.abs(offsetMinutes);
  return sign + pad(Math.floor(abs / 60)) + ":" + pad(abs % 60);
}

function build(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  offsetMinutes: number,
): CertifiedTimestamp | undefined {
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return undefined;
  }
  const localMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const check = new Date(localMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return undefined;
  }
  const zone = formatZone(offsetMinutes);
  const iso =
    pad(year, 4) +
    "-" +
    pad(month) +
    "-" +
    pad(day) +
    "T" +
    pad(hour) +
    ":" +
    pad(minute) +
    ":" +
    pad(second) +
    zone;
  const utc = new Date(localMs - offsetMinutes * 60_000)
    .toISOString()
    .replace(".000Z", "Z");
  return { iso, utc, zone };
}

/**
 * Normalizes the giorno/ora/zona triple of daticert.xml. The zone is mandatory:
 * a missing or non-numeric zone is rejected instead of guessing Europe/Rome.
 */
export function normalizeCertifiedDate(
  day: string,
  time: string,
  zone: string,
): CertifiedTimestamp {
  const offset = parseZone(zone);
  if (offset === undefined) {
    throw new PecParserError(
      "MALFORMED_DATICERT",
      "Certified date has a missing or ambiguous time zone",
    );
  }
  const d = day.trim();
  let y: number;
  let mo: number;
  let da: number;
  const it = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(d);
  const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (it !== null) {
    da = Number(it[1]);
    mo = Number(it[2]);
    y = Number(it[3]);
  } else if (isoDay !== null) {
    y = Number(isoDay[1]);
    mo = Number(isoDay[2]);
    da = Number(isoDay[3]);
  } else {
    throw new PecParserError(
      "MALFORMED_DATICERT",
      "Certified day is not in a supported format",
    );
  }
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(time.trim());
  if (t === null) {
    throw new PecParserError(
      "MALFORMED_DATICERT",
      "Certified time is not in a supported format",
    );
  }
  const result = build(
    y,
    mo,
    da,
    Number(t[1]),
    Number(t[2]),
    Number(t[3] ?? "0"),
    offset,
  );
  if (result === undefined) {
    throw new PecParserError(
      "MALFORMED_DATICERT",
      "Certified date is not a valid calendar date",
    );
  }
  return result;
}

/**
 * Normalizes an RFC 5322 Date header. Returns undefined when the date is invalid
 * or its zone is unknown ("-0000" or alphabetic military/regional zones).
 */
export function normalizeHeaderDate(
  value: string,
): CertifiedTimestamp | undefined {
  const m =
    /^\s*(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s+([+-]\d{4}|UT|UTC|GMT|Z)\b/.exec(
      value,
    );
  if (m === null) {
    return undefined;
  }
  const zoneText = m[7] ?? "";
  if (zoneText === "-0000") {
    return undefined;
  }
  const offset = parseZone(zoneText);
  const month = MONTHS[(m[2] ?? "").toLowerCase()];
  if (offset === undefined || month === undefined) {
    return undefined;
  }
  return build(
    Number(m[3]),
    month,
    Number(m[1]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] ?? "0"),
    offset,
  );
}
