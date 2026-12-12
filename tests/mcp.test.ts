import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "../src/mcp.js";
import { fixtureInput } from "./helpers.js";

let client: Client;

beforeEach(async () => {
  const server = createServer();
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  client = new Client({ name: "vitest", version: "0.0.0" });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
});

afterEach(async () => {
  await client.close();
});

function textOf(result: object): string {
  if (!("content" in result)) return "";
  const content = result.content;
  if (!Array.isArray(content)) return "";
  const first: unknown = content[0];
  if (
    typeof first === "object" &&
    first !== null &&
    "text" in first &&
    typeof first.text === "string"
  ) {
    return first.text;
  }
  return "";
}

describe("MCP server", () => {
  it("lists the three tools with input and output schemas", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "classify_pec_eml",
      "parse_pec_eml",
      "validate_pec_output",
    ]);
    for (const tool of tools) {
      expect(tool.inputSchema.type).toBe("object");
      expect(tool.outputSchema?.type).toBe("object");
    }
  });

  it("reports server name and package version", () => {
    expect(client.getServerVersion()).toEqual({
      name: "pec-parser-mcp",
      version: "0.1.0",
    });
  });

  it("parse_pec_eml returns structured content", async () => {
    const result = await client.callTool({
      name: "parse_pec_eml",
      arguments: fixtureInput("delivery"),
    });
    expect(result.isError).toBeFalsy();
    expect(result.structuredContent).toMatchObject({
      kind: "delivery",
      isPec: true,
    });
    expect(JSON.parse(textOf(result)) as unknown).toEqual(
      result.structuredContent,
    );
  });

  it("parse_pec_eml accepts base64 input", async () => {
    const result = await client.callTool({
      name: "parse_pec_eml",
      arguments: fixtureInput("transport-multi-attachments", "base64"),
    });
    expect(result.structuredContent).toMatchObject({ kind: "ordinary" });
  });

  it("parse_pec_eml returns a tool error without leaking content", async () => {
    const result = await client.callTool({
      name: "parse_pec_eml",
      arguments: { content: "%%%%", encoding: "base64" },
    });
    expect(result.isError).toBe(true);
    expect(JSON.parse(textOf(result)) as unknown).toEqual({
      code: "INVALID_BASE64",
      message: "Input is not valid base64",
    });
  });

  it("classify_pec_eml returns the L0 classification", async () => {
    const result = await client.callTool({
      name: "classify_pec_eml",
      arguments: fixtureInput("acceptance"),
    });
    expect(result.structuredContent).toEqual({
      kind: "acceptance",
      confidence: "header",
      reasons: ["x-ricevuta=accettazione"],
    });
  });

  it("classify_pec_eml returns a tool error on bad input", async () => {
    const result = await client.callTool({
      name: "classify_pec_eml",
      arguments: { content: "\r\n\r\nno headers", encoding: "text" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("MALFORMED_EML");
  });

  it("validate_pec_output accepts parser output and rejects other values", async () => {
    const parsed = await client.callTool({
      name: "parse_pec_eml",
      arguments: fixtureInput("non-pec"),
    });
    const ok = await client.callTool({
      name: "validate_pec_output",
      arguments: { json: parsed.structuredContent },
    });
    expect(ok.structuredContent).toEqual({ valid: true, issues: [] });
    const bad = await client.callTool({
      name: "validate_pec_output",
      arguments: { json: { schemaVersion: "1.0.0" } },
    });
    expect(bad.structuredContent).toMatchObject({ valid: false });
    const issues = (bad.structuredContent as { issues: unknown[] }).issues;
    expect(issues.length).toBeGreaterThan(0);
  });
});
