import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const start = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("../src/mcp.js", () => ({ startStdioServer: start }));

const { main } = await import("../src/cli.js");

let out: string[];
let err: string[];

beforeEach(() => {
  out = [];
  err = [];
  vi.spyOn(process.stdout, "write").mockImplementation(
    (chunk: string | Uint8Array) => {
      out.push(String(chunk));
      return true;
    },
  );
  vi.spyOn(process.stderr, "write").mockImplementation(
    (chunk: string | Uint8Array) => {
      err.push(String(chunk));
      return true;
    },
  );
  start.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("cli main", () => {
  it.each(["--help", "-h"])("prints usage for %s", async (flag) => {
    expect(await main([flag])).toBe(0);
    expect(out.join("")).toContain("Usage: pec-parser-mcp");
    expect(out.join("")).toContain("parse_pec_eml");
    expect(start).not.toHaveBeenCalled();
  });

  it.each(["--version", "-v"])(
    "prints the package version for %s",
    async (flag) => {
      expect(await main([flag])).toBe(0);
      expect(out.join("")).toBe("0.1.0\n");
    },
  );

  it("rejects unknown arguments with exit code 2", async () => {
    expect(await main(["--bogus"])).toBe(2);
    expect(err.join("")).toContain("unknown argument");
    expect(await main(["--help", "extra"])).toBe(0);
  });

  it("starts the stdio server without arguments", async () => {
    start.mockResolvedValue(undefined);
    expect(await main([])).toBe(0);
    expect(start).toHaveBeenCalledTimes(1);
    expect(out).toEqual([]);
    expect(err.join("")).toContain("server running on stdio");
  });

  it("returns 1 and hides error details when the server fails to start", async () => {
    start.mockRejectedValue(new Error("secret detail"));
    expect(await main([])).toBe(1);
    expect(err.join("")).toContain("failed to start (Error)");
    expect(err.join("")).not.toContain("secret detail");
  });
});
