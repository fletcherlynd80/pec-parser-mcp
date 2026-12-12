import { describe, expect, it } from "vitest";
import { classifyMessage } from "../src/filter.js";
import { daticertXml, makeMessage, makePart, parseFixture } from "./helpers.js";

describe("classifyMessage", () => {
  it.each([
    ["acceptance", "acceptance", "header"],
    ["delivery", "delivery", "header"],
    ["non-delivery", "non-delivery", "header"],
    ["transport-multi-attachments", "ordinary", "header"],
    ["anomaly-envelope", "non-pec", "header"],
    ["non-pec", "non-pec", "heuristic"],
  ] as const)(
    "classifies the %s fixture as %s",
    async (fixture, kind, confidence) => {
      const c = classifyMessage(await parseFixture(fixture));
      expect(c.kind).toBe(kind);
      expect(c.confidence).toBe(confidence);
      expect(c.reasons.length).toBeGreaterThan(0);
    },
  );

  it("flags the anomaly envelope", async () => {
    const c = classifyMessage(await parseFixture("anomaly-envelope"));
    expect(c.reasons).toEqual([
      "x-trasporto=errore",
      "anomaly:anomaly-envelope",
    ]);
  });

  it.each([
    ["presa-in-carico", "acceptance", undefined],
    ["mancata-consegna", "non-delivery", undefined],
    ["preavviso-errore-consegna", "non-delivery", "anomaly:delivery-warning"],
    ["rilevazione-virus", "non-delivery", "anomaly:virus-detected"],
    ["non-accettazione", "non-delivery", "anomaly:non-accettazione"],
    ["posta-certificata", "ordinary", undefined],
  ] as const)("maps X-Ricevuta %s to %s", (token, kind, anomaly) => {
    const c = classifyMessage(
      makeMessage({
        headers: { "x-ricevuta": " " + token.toUpperCase() + " " },
      }),
    );
    expect(c.kind).toBe(kind);
    expect(c.reasons[0]).toBe("x-ricevuta=" + token);
    expect(c.reasons[1]).toBe(anomaly);
  });

  it("falls back to daticert.xml when headers are missing", () => {
    const msg = makeMessage({
      parts: [
        makePart({
          contentType: "application/xml",
          filename: "daticert.xml",
          body: daticertXml({ tipo: "avvenuta-consegna", zona: "+0100" }),
        }),
      ],
    });
    expect(classifyMessage(msg)).toEqual({
      kind: "delivery",
      confidence: "daticert",
      reasons: ["daticert.tipo=avvenuta-consegna"],
    });
  });

  it("ignores an unknown X-Ricevuta token and continues with other evidence", () => {
    const msg = makeMessage({
      headers: { "x-ricevuta": "unknown-token" },
      subject: "ACCETTAZIONE: test",
    });
    expect(classifyMessage(msg)).toEqual({
      kind: "acceptance",
      confidence: "heuristic",
      reasons: ["subject=accettazione"],
    });
  });

  it.each([
    ["ACCETTAZIONE: x", "acceptance"],
    ["PRESA IN CARICO: x", "acceptance"],
    ["CONSEGNA: x", "delivery"],
    ["AVVISO DI MANCATA CONSEGNA: x", "non-delivery"],
    ["AVVISO DI NON ACCETTAZIONE: x", "non-delivery"],
    ["PROBLEMA DI SICUREZZA: x", "non-delivery"],
    ["POSTA CERTIFICATA: x", "ordinary"],
  ] as const)("uses the subject heuristic for %s", (subject, kind) => {
    const c = classifyMessage(makeMessage({ subject }));
    expect(c.kind).toBe(kind);
    expect(c.confidence).toBe("heuristic");
  });

  it("prefers the most specific subject rule", () => {
    const c = classifyMessage(
      makeMessage({
        subject: "AVVISO DI MANCATA CONSEGNA PER SUPERAMENTO TEMPI MASSIMI: x",
      }),
    );
    expect(c.reasons).toEqual([
      "subject=preavviso-errore-consegna",
      "anomaly:delivery-warning",
    ]);
  });

  it("returns non-pec when there is no evidence", () => {
    expect(
      classifyMessage(makeMessage({ subject: "Re: CONSEGNA: x" })).kind,
    ).toBe("non-pec");
    expect(classifyMessage(makeMessage({})).kind).toBe("non-pec");
  });
});
