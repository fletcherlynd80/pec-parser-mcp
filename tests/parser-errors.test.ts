import { describe, expect, it } from "vitest";
import { PecParserError, toToolError } from "../src/parser-errors.js";

describe("parser-errors", () => {
  it("carries a stable code, name and optional cause", () => {
    const cause = new Error("inner");
    const err = new PecParserError("MALFORMED_EML", "Bad MIME", { cause });
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe("PecParserError");
    expect(err.code).toBe("MALFORMED_EML");
    expect(err.message).toBe("Bad MIME");
    expect(err.cause).toBe(cause);
  });

  it("maps a PecParserError to a tool error with code and message", () => {
    const err = new PecParserError(
      "INVALID_BASE64",
      "Input is not valid base64",
    );
    expect(toToolError(err)).toEqual({
      code: "INVALID_BASE64",
      message: "Input is not valid base64",
    });
  });

  it("never forwards the text of unknown errors", () => {
    const leaked = new Error("secret content from sender@pec.example.com");
    const mapped = toToolError(leaked);
    expect(mapped.code).toBe("INTERNAL");
    expect(mapped.message).not.toContain("sender@pec.example.com");
    expect(toToolError("plain string").code).toBe("INTERNAL");
    expect(toToolError(undefined).code).toBe("INTERNAL");
  });
});
