import { describe, expect, it } from "vitest";
import { parsePecEml } from "../src/pec-core.js";
import {
  PecMessageKindSchema,
  PecParseResultSchema,
  SCHEMA_VERSION,
  getJsonSchema,
  validatePecOutput,
} from "../src/schema.js";
import { fixtureInput } from "./helpers.js";

describe("schema", () => {
  it("exposes a semantic schema version", () => {
    expect(SCHEMA_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("lists exactly the five L0 message kinds", () => {
    expect(PecMessageKindSchema.options).toEqual([
      "ordinary",
      "acceptance",
      "delivery",
      "non-delivery",
      "non-pec",
    ]);
  });

  it("accepts a parser result and returns the typed data", async () => {
    const result = await parsePecEml(fixtureInput("delivery"));
    const validation = validatePecOutput(result);
    expect(validation).toEqual({ valid: true, data: result });
    expect(PecParseResultSchema.safeParse(result).success).toBe(true);
  });

  it("rejects unknown keys (strict objects)", async () => {
    const result = await parsePecEml(fixtureInput("acceptance"));
    const validation = validatePecOutput({ ...result, extra: 1 });
    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      expect(validation.issues[0]?.code).toBe("unrecognized_keys");
    }
  });

  it("reports the path of each invalid field", async () => {
    const result = await parsePecEml(fixtureInput("non-pec"));
    const broken = {
      ...result,
      schemaVersion: "0.0.0",
      signatureVerified: true,
      attachments: [{ ...result.attachments[0], sha256: "not-a-hash" }],
    };
    const validation = validatePecOutput(broken);
    expect(validation.valid).toBe(false);
    if (!validation.valid) {
      const paths = validation.issues.map((i) => i.path);
      expect(paths).toEqual(
        expect.arrayContaining([
          "schemaVersion",
          "signatureVerified",
          "attachments.0.sha256",
        ]),
      );
      for (const issue of validation.issues) {
        expect(issue.message.length).toBeGreaterThan(0);
      }
    }
  });

  it("rejects non-object values", () => {
    expect(validatePecOutput(null).valid).toBe(false);
    expect(validatePecOutput("text").valid).toBe(false);
  });

  it("exports a JSON Schema tagged with the schema version", () => {
    const schema = getJsonSchema();
    expect(schema.title).toBe("PecParseResult");
    expect(schema["x-schema-version"]).toBe(SCHEMA_VERSION);
    const text = JSON.stringify(schema);
    for (const key of ["schemaVersion", "daticert", "attachments", "sha256"]) {
      expect(text).toContain(key);
    }
  });
});
