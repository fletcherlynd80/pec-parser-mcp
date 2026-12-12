import { describe, expect, it } from "vitest";
import { PecParserError } from "../src/parser-errors.js";
import { decodeEmlInput, parseMime } from "../src/parser-mime.js";
import { fixtureText, parseFixture } from "./helpers.js";

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err: unknown) {
    return err instanceof PecParserError ? err.code : "not-a-PecParserError";
  }
  return undefined;
}

describe("decodeEmlInput", () => {
  it("encodes text input as UTF-8 bytes", () => {
    const bytes = decodeEmlInput({ content: "Subject: è", encoding: "text" });
    expect(new TextDecoder().decode(bytes)).toBe("Subject: è");
  });

  it("decodes base64 input, ignoring whitespace and line breaks", () => {
    const b64 = Buffer.from("Subject: test\r\n\r\nbody").toString("base64");
    const wrapped = b64.slice(0, 8) + "\n " + b64.slice(8);
    const bytes = decodeEmlInput({ content: wrapped, encoding: "base64" });
    expect(new TextDecoder().decode(bytes)).toBe("Subject: test\r\n\r\nbody");
  });

  it("rejects empty input", () => {
    expect(
      codeOf(() => decodeEmlInput({ content: "", encoding: "text" })),
    ).toBe("INVALID_INPUT");
  });

  it("rejects invalid base64", () => {
    for (const content of ["@@@@", "abc", "   ", "ab=c"]) {
      expect(
        codeOf(() => decodeEmlInput({ content, encoding: "base64" })),
      ).toBe("INVALID_BASE64");
    }
  });

  it("rejects a non-positive or non-integer maxBytes", () => {
    for (const max of [0, -1, 1.5]) {
      expect(
        codeOf(() => decodeEmlInput({ content: "x", encoding: "text" }, max)),
      ).toBe("INVALID_INPUT");
    }
  });

  it("enforces the size limit on text and base64 input", () => {
    expect(
      codeOf(() => decodeEmlInput({ content: "12345", encoding: "text" }, 4)),
    ).toBe("INPUT_TOO_LARGE");
    const big = Buffer.alloc(64, 65).toString("base64");
    expect(
      codeOf(() => decodeEmlInput({ content: big, encoding: "base64" }, 8)),
    ).toBe("INPUT_TOO_LARGE");
    // 6 decoded bytes: passes the length pre-check (4 + 2) but not the exact check.
    const six = Buffer.from("123456").toString("base64");
    expect(
      codeOf(() => decodeEmlInput({ content: six, encoding: "base64" }, 4)),
    ).toBe("INPUT_TOO_LARGE");
    expect(
      decodeEmlInput({ content: six, encoding: "base64" }, 6).byteLength,
    ).toBe(6);
  });
});

describe("parseMime", () => {
  it("parses top-level headers of a plain message", async () => {
    const msg = await parseFixture("non-pec");
    expect(msg.from).toBe("alice@mail.example.com");
    expect(msg.to).toEqual(["bob@mail.example.org", "carol@mail.example.org"]);
    expect(msg.cc).toEqual([]);
    expect(msg.subject).toBe("Ordinary synthetic e-mail");
    expect(msg.messageId).toBe("<PLAIN-0001@mail.example.com>");
    expect(msg.date).toBe("Sat, 12 Dec 2026 10:00:00 +0100");
    expect(msg.headers.get("subject")).toBe("Ordinary synthetic e-mail");
    expect(msg.text).toContain("ordinary e-mail");
    expect(msg.nested).toHaveLength(0);
  });

  it("returns decoded attachment bytes with lower-cased content types", async () => {
    const msg = await parseFixture("non-pec");
    expect(msg.parts.map((p) => [p.filename, p.contentType])).toEqual([
      ["first.txt", "text/plain"],
      ["second.json", "application/json"],
    ]);
    expect(new TextDecoder().decode(msg.parts[0]?.body)).toBe(
      "First synthetic attachment.\n",
    );
    expect(msg.parts[0]?.headers.get("content-disposition")).toBe("attachment");
  });

  it("parses the nested postacert.eml of a PEC envelope", async () => {
    const msg = await parseFixture("transport-multi-attachments");
    expect(msg.headers.get("x-trasporto")).toBe("posta-certificata");
    expect(msg.nested).toHaveLength(1);
    const nested = msg.nested[0];
    expect(nested?.part.filename).toBe("postacert.eml");
    expect(nested?.part.contentType).toBe("message/rfc822");
    expect(nested?.message.subject).toBe("Synthetic message with attachments");
    expect(nested?.message.cc).toEqual(["copy@pec.example.org"]);
    expect(nested?.message.parts.map((p) => p.filename)).toEqual([
      "letter.txt",
      "table.csv",
      "blob.bin",
    ]);
    expect(nested?.part.children).toHaveLength(3);
    const names = msg.parts.map((p) => p.filename);
    expect(names).toEqual(
      expect.arrayContaining(["postacert.eml", "daticert.xml", "smime.p7s"]),
    );
  });

  it("expands group addresses", async () => {
    const raw =
      "From: a@example.com\r\nTo: Team: b@example.com, c@example.com;\r\nSubject: g\r\n\r\nbody";
    const msg = await parseMime(new TextEncoder().encode(raw));
    expect(msg.to).toEqual(["b@example.com", "c@example.com"]);
  });

  it("rejects input without RFC 5322 headers", async () => {
    await expect(
      parseMime(new TextEncoder().encode("\r\n\r\njust a body")),
    ).rejects.toMatchObject({ code: "MALFORMED_EML" });
  });

  it("keeps the first occurrence of a repeated header", async () => {
    const raw = fixtureText("acceptance").replace(
      "X-Ricevuta: accettazione",
      "X-Ricevuta: accettazione\nX-Ricevuta: avvenuta-consegna",
    );
    const msg = await parseMime(new TextEncoder().encode(raw));
    expect(msg.headers.get("x-ricevuta")).toBe("accettazione");
  });
});
