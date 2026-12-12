import { describe, expect, it } from "vitest";
import { extractPecEnvelope } from "../src/pec-envelope.js";
import { makeMessage, makePart, parseFixture } from "./helpers.js";

describe("extractPecEnvelope", () => {
  it("extracts original message, daticert.xml and signature from a transport envelope", async () => {
    const env = extractPecEnvelope(
      await parseFixture("transport-multi-attachments"),
    );
    expect(env.kind).toBe("transport");
    expect(env.signaturePresent).toBe(true);
    expect(env.original?.subject).toBe("Synthetic message with attachments");
    expect(env.daticertXml).toContain('tipo="posta-certificata"');
  });

  it("handles an acceptance receipt without original message", async () => {
    const env = extractPecEnvelope(await parseFixture("acceptance"));
    expect(env.kind).toBe("transport");
    expect(env.original).toBeUndefined();
    expect(env.daticertXml).toContain('tipo="accettazione"');
  });

  it("handles a delivery receipt carrying postacert.eml", async () => {
    const env = extractPecEnvelope(await parseFixture("delivery"));
    expect(env.original?.messageId).toBe("<ORIGINAL-0001@mail.example.com>");
    expect(env.daticertXml).toContain('tipo="avvenuta-consegna"');
  });

  it("handles a delivery-failure receipt", async () => {
    const env = extractPecEnvelope(await parseFixture("non-delivery"));
    expect(env.kind).toBe("transport");
    expect(env.daticertXml).toContain('errore="no-dest"');
  });

  it("recognizes the anomaly envelope by its X-Trasporto header", async () => {
    const env = extractPecEnvelope(await parseFixture("anomaly-envelope"));
    expect(env.kind).toBe("transport");
    expect(env.daticertXml).toBeUndefined();
    expect(env.signaturePresent).toBe(false);
    expect(env.original?.subject).toBe("Synthetic test message");
  });

  it("returns kind none for a non-PEC message", async () => {
    const env = extractPecEnvelope(await parseFixture("non-pec"));
    expect(env).toEqual({ kind: "none", signaturePresent: false });
  });

  it("falls back to the first nested message when daticert.xml is present", () => {
    const inner = makeMessage({ subject: "inner" });
    const msg = makeMessage({
      parts: [
        makePart({
          contentType: "application/xml",
          filename: "DATICERT.XML",
          body: "<postacert/>",
        }),
      ],
      nested: [
        {
          part: makePart({
            contentType: "message/rfc822",
            filename: "forwarded.eml",
          }),
          message: inner,
        },
      ],
    });
    const env = extractPecEnvelope(msg);
    expect(env.original?.subject).toBe("inner");
    expect(env.daticertXml).toBe("<postacert/>");
  });

  it("ignores a forwarded .eml in a non-PEC message", () => {
    const msg = makeMessage({
      nested: [
        {
          part: makePart({
            contentType: "message/rfc822",
            filename: "forwarded.eml",
          }),
          message: makeMessage({}),
        },
      ],
    });
    expect(extractPecEnvelope(msg).kind).toBe("none");
  });

  it("detects signatures by content type as well as by file name", () => {
    for (const contentType of [
      "application/pkcs7-signature",
      "application/x-pkcs7-signature",
    ]) {
      const msg = makeMessage({ parts: [makePart({ contentType })] });
      expect(extractPecEnvelope(msg).signaturePresent).toBe(true);
    }
  });
});
