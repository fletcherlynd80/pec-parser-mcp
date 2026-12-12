import { describe, expect, it } from "vitest";
import { parseDaticert } from "../src/pec-daticert.js";
import { daticertXml } from "./helpers.js";

const ZONE = "+0100";

describe("parseDaticert", () => {
  it("parses an acceptance receipt", () => {
    const data = parseDaticert(
      daticertXml({ tipo: "accettazione", errore: "nessuno", zona: ZONE }),
    );
    expect(data).toEqual({
      receiptType: "accettazione",
      sender: "sender@pec.example.com",
      recipients: [{ address: "recipient@pec.example.org", kind: "certified" }],
      systemId: "opec000.test@pec.example.net",
      messageId: "<ORIGINAL-0001@mail.example.com>",
      providerName: "EXAMPLE PEC PROVIDER (FAKE)",
      outcome: "nessuno",
      certifiedAt: {
        iso: "2026-12-12T09:15:30+01:00",
        utc: "2026-12-12T08:15:30Z",
        zone: "+01:00",
      },
    });
  });

  it("parses delivery and delivery-failure receipts", () => {
    expect(
      parseDaticert(daticertXml({ tipo: "avvenuta-consegna", zona: ZONE }))
        .receiptType,
    ).toBe("avvenuta-consegna");
    const failure = parseDaticert(
      daticertXml({ tipo: "errore-consegna", errore: "no-dest", zona: ZONE }),
    );
    expect(failure.receiptType).toBe("errore-consegna");
    expect(failure.outcome).toBe("no-dest");
  });

  it("accepts every canonical receipt type", () => {
    for (const tipo of [
      "accettazione",
      "non-accettazione",
      "presa-in-carico",
      "avvenuta-consegna",
      "errore-consegna",
      "preavviso-errore-consegna",
      "rilevazione-virus",
      "posta-certificata",
    ]) {
      expect(parseDaticert(daticertXml({ tipo, zona: ZONE })).receiptType).toBe(
        tipo,
      );
    }
  });

  it("normalizes provider aliases, casing and spaces", () => {
    expect(
      parseDaticert(daticertXml({ tipo: "mancata-consegna", zona: ZONE }))
        .receiptType,
    ).toBe("errore-consegna");
    expect(
      parseDaticert(
        daticertXml({ tipo: "Preavviso Mancata Consegna", zona: ZONE }),
      ).receiptType,
    ).toBe("preavviso-errore-consegna");
    expect(
      parseDaticert(daticertXml({ tipo: "CONSEGNA", zona: ZONE })).receiptType,
    ).toBe("avvenuta-consegna");
  });

  it("maps esterno recipients to ordinary and tolerates namespaces and tag casing", () => {
    const xml = [
      '<p:Postacert xmlns:p="urn:example:fake" tipo="accettazione">',
      "<p:Intestazione><p:Mittente>sender@pec.example.com</p:Mittente>",
      '<p:Destinatari tipo="esterno">plain@mail.example.org</p:Destinatari>',
      '<p:Destinatari tipo="certificato">recipient@pec.example.org</p:Destinatari>',
      "<p:Destinatari></p:Destinatari></p:Intestazione>",
      '<p:Dati><p:Data zona="Z"><p:Giorno>2026-12-12</p:Giorno><p:Ora>08:00</p:Ora></p:Data></p:Dati>',
      "</p:Postacert>",
    ].join("");
    const data = parseDaticert(xml);
    expect(data.recipients).toEqual([
      { address: "plain@mail.example.org", kind: "ordinary" },
      { address: "recipient@pec.example.org", kind: "certified" },
    ]);
    expect(data.certifiedAt.utc).toBe("2026-12-12T08:00:00Z");
    expect(data.systemId).toBeUndefined();
    expect(data.messageId).toBeUndefined();
    expect(data.providerName).toBeUndefined();
    expect(data.outcome).toBeUndefined();
  });

  it.each([
    ["empty document", "   "],
    ["no root element", "not xml at all"],
    ["wrong root element", "<other/>"],
    [
      "missing dati",
      '<postacert tipo="accettazione"><intestazione><mittente>a@pec.example.com</mittente></intestazione></postacert>',
    ],
    [
      "missing sender",
      daticertXml({ tipo: "accettazione", zona: ZONE }).replace(
        "<mittente>sender@pec.example.com</mittente>",
        "",
      ),
    ],
    [
      "missing date",
      daticertXml({ tipo: "accettazione", zona: ZONE }).replace(
        /<data[\s\S]*<\/data>/,
        "",
      ),
    ],
    ["missing zone", daticertXml({ tipo: "accettazione" })],
    ["ambiguous zone", daticertXml({ tipo: "accettazione", zona: "CET" })],
    [
      "unknown receipt type",
      daticertXml({ tipo: "ricevuta-inventata", zona: ZONE }),
    ],
    ["missing receipt type", daticertXml({ zona: ZONE })],
  ])("rejects a daticert.xml with %s", (_label, xml) => {
    expect(() => parseDaticert(xml)).toThrow(
      expect.objectContaining({ code: "MALFORMED_DATICERT" }),
    );
  });
});
