import { describe, expect, it } from "vitest";
import { describeAttachments } from "../src/attachments.js";
import { makePart, parseFixture, sha256Hex } from "./helpers.js";

describe("describeAttachments", () => {
  it("reports name, type, decoded size and SHA-256 of each attachment", async () => {
    const msg = await parseFixture("non-pec");
    expect(describeAttachments(msg.parts)).toEqual([
      {
        filename: "first.txt",
        contentType: "text/plain",
        size: 28,
        sha256: sha256Hex("First synthetic attachment.\n"),
      },
      {
        filename: "second.json",
        contentType: "application/json",
        size: 19,
        sha256: sha256Hex('{"synthetic":true}\n'),
      },
    ]);
  });

  it("hashes binary content on the decoded bytes", () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 0xff]);
    const [info] = describeAttachments([
      makePart({
        contentType: "application/octet-stream",
        filename: "b.bin",
        body: bytes,
      }),
    ]);
    expect(info?.size).toBe(5);
    expect(info?.sha256).toBe(sha256Hex(bytes));
  });

  it("excludes PEC infrastructure parts", () => {
    const parts = [
      makePart({ contentType: "application/xml", filename: "DatiCert.xml" }),
      makePart({
        contentType: "application/octet-stream",
        filename: "smime.p7s",
      }),
      makePart({ contentType: "message/rfc822", filename: "postacert.eml" }),
      makePart({
        contentType: "Application/PKCS7-Signature",
        filename: "sig.bin",
      }),
      makePart({ contentType: "application/x-pkcs7-signature" }),
      makePart({
        contentType: "text/plain",
        filename: "kept.txt",
        body: "kept",
      }),
    ];
    expect(describeAttachments(parts).map((a) => a.filename)).toEqual([
      "kept.txt",
    ]);
  });

  it("names parts without filename 'unnamed' and hashes empty bodies", () => {
    expect(
      describeAttachments([makePart({ contentType: "text/plain" })]),
    ).toEqual([
      {
        filename: "unnamed",
        contentType: "text/plain",
        size: 0,
        sha256:
          "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      },
    ]);
  });

  it("returns an empty list when there are no parts", () => {
    expect(describeAttachments([])).toEqual([]);
  });
});
