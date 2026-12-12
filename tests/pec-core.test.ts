import { describe, expect, it } from "vitest";
import { classifyPecEml, parsePecEml } from "../src/pec-core.js";
import { SCHEMA_VERSION, validatePecOutput } from "../src/schema.js";
import { FIXTURES, fixtureInput, fixtureText, sha256Hex } from "./helpers.js";

describe("parsePecEml", () => {
  it.each(FIXTURES)("produces schema-valid output for %s", async (name) => {
    const result = await parsePecEml(fixtureInput(name));
    expect(result.schemaVersion).toBe(SCHEMA_VERSION);
    expect(result.signatureVerified).toBe(false);
    expect(validatePecOutput(result).valid).toBe(true);
  });

  it.each(FIXTURES)(
    "gives the same result for text and base64 input (%s)",
    async (name) => {
      expect(await parsePecEml(fixtureInput(name, "base64"))).toEqual(
        await parsePecEml(fixtureInput(name)),
      );
    },
  );

  it("parses an acceptance receipt", async () => {
    const r = await parsePecEml(fixtureInput("acceptance"));
    expect(r.kind).toBe("acceptance");
    expect(r.isPec).toBe(true);
    expect(r.envelope.receipt).toBe("accettazione");
    expect(r.envelope.transport).toBeNull();
    expect(r.original).toBeNull();
    expect(r.anomalies).toEqual([]);
    expect(r.attachments).toEqual([]);
    expect(r.signaturePresent).toBe(true);
    expect(r.daticert?.receiptType).toBe("accettazione");
    expect(r.daticert?.certifiedAt).toEqual({
      iso: "2026-12-12T09:15:30+01:00",
      utc: "2026-12-12T08:15:30Z",
      zone: "+01:00",
    });
    expect(r.daticert?.recipients).toEqual([
      { address: "recipient@pec.example.org", kind: "certified" },
      { address: "ordinary-copy@mail.example.org", kind: "ordinary" },
    ]);
  });

  it("parses a delivery receipt with the original message and its attachment", async () => {
    const r = await parsePecEml(fixtureInput("delivery"));
    expect(r.kind).toBe("delivery");
    expect(r.daticert?.receiptType).toBe("avvenuta-consegna");
    expect(r.daticert?.certifiedAt.iso).toBe("2026-12-12T09:16:05+01:00");
    expect(r.original).toEqual({
      from: "sender@pec.example.com",
      to: ["recipient@pec.example.org"],
      cc: ["copy@pec.example.org"],
      subject: "Synthetic test message",
      messageId: "<ORIGINAL-0001@mail.example.com>",
      date: {
        iso: "2026-12-12T09:15:00+01:00",
        utc: "2026-12-12T08:15:00Z",
        zone: "+01:00",
      },
    });
    expect(r.attachments).toEqual([
      {
        filename: "notice.txt",
        contentType: "text/plain",
        size: 30,
        sha256: sha256Hex("Synthetic attachment content.\n"),
      },
    ]);
  });

  it("parses a delivery-failure receipt and reports the daticert error", async () => {
    const r = await parsePecEml(fixtureInput("non-delivery"));
    expect(r.kind).toBe("non-delivery");
    expect(r.daticert?.receiptType).toBe("errore-consegna");
    expect(r.daticert?.outcome).toBe("no-dest");
    expect(r.anomalies).toEqual(["daticert-error:no-dest"]);
  });

  it("parses a transport envelope with multiple attachments", async () => {
    const r = await parsePecEml(fixtureInput("transport-multi-attachments"));
    expect(r.kind).toBe("ordinary");
    expect(r.envelope.transport).toBe("posta-certificata");
    expect(r.daticert?.receiptType).toBe("posta-certificata");
    expect(r.original?.subject).toBe("Synthetic message with attachments");
    expect(r.attachments).toEqual([
      {
        filename: "letter.txt",
        contentType: "text/plain",
        size: 23,
        sha256: sha256Hex("Synthetic letter body.\n"),
      },
      {
        filename: "table.csv",
        contentType: "text/csv",
        size: 24,
        sha256: sha256Hex("id,value\n1,alpha\n2,beta\n"),
      },
      {
        filename: "blob.bin",
        contentType: "application/octet-stream",
        size: 11,
        sha256: sha256Hex(
          new Uint8Array([
            0,
            1,
            2,
            3,
            ...new TextEncoder().encode("BINARY"),
            0xff,
          ]),
        ),
      },
    ]);
  });

  it("parses the anomaly envelope as non-pec with an anomaly", async () => {
    const r = await parsePecEml(fixtureInput("anomaly-envelope"));
    expect(r.kind).toBe("non-pec");
    expect(r.isPec).toBe(true);
    expect(r.anomalies).toEqual(["anomaly-envelope"]);
    expect(r.daticert).toBeNull();
  });

  it("parses an ordinary non-PEC e-mail", async () => {
    const r = await parsePecEml(fixtureInput("non-pec"));
    expect(r.kind).toBe("non-pec");
    expect(r.isPec).toBe(false);
    expect(r.original).toBeNull();
    expect(r.daticert).toBeNull();
    expect(r.signaturePresent).toBe(false);
    expect(r.envelope.from).toBe("alice@mail.example.com");
    expect(r.attachments.map((a) => a.filename)).toEqual([
      "first.txt",
      "second.json",
    ]);
  });

  it("returns a null date when the header date is unusable", async () => {
    const text = fixtureText("non-pec").replace(
      "Sat, 12 Dec 2026 10:00:00 +0100",
      "Sat, 12 Dec 2026 10:00:00 -0000",
    );
    const r = await parsePecEml({ content: text, encoding: "text" });
    expect(r.envelope.date).toBeNull();
  });

  it("enforces maxBytes", async () => {
    await expect(
      parsePecEml(fixtureInput("non-pec"), { maxBytes: 10 }),
    ).rejects.toMatchObject({ code: "INPUT_TOO_LARGE" });
  });

  it("rejects a malformed daticert.xml", async () => {
    const text = fixtureText("acceptance").replace(
      '<data zona="+0100">',
      "<data>",
    );
    await expect(
      parsePecEml({ content: text, encoding: "text" }),
    ).rejects.toMatchObject({ code: "MALFORMED_DATICERT" });
  });

  it("rejects invalid base64", async () => {
    await expect(
      parsePecEml({ content: "%%%%", encoding: "base64" }),
    ).rejects.toMatchObject({ code: "INVALID_BASE64" });
  });
});

describe("classifyPecEml", () => {
  it("classifies without building the full result", async () => {
    expect(await classifyPecEml(fixtureInput("delivery"))).toEqual({
      kind: "delivery",
      confidence: "header",
      reasons: ["x-ricevuta=avvenuta-consegna"],
    });
    expect((await classifyPecEml(fixtureInput("non-pec", "base64"))).kind).toBe(
      "non-pec",
    );
  });

  it("enforces maxBytes", async () => {
    await expect(
      classifyPecEml(fixtureInput("delivery"), { maxBytes: 1 }),
    ).rejects.toMatchObject({ code: "INPUT_TOO_LARGE" });
  });
});
