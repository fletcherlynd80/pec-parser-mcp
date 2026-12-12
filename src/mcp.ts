import { readFileSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { toToolError } from "./parser-errors.js";
import { classifyPecEml, parsePecEml } from "./pec-core.js";
import {
  PecMessageKindSchema,
  PecParseResultSchema,
  validatePecOutput,
} from "./schema.js";

const SERVER_NAME = "pec-parser-mcp";

const emlInputShape = {
  content: z
    .string()
    .min(1)
    .describe("Raw .eml content, as base64 or plain text"),
  encoding: z
    .enum(["base64", "text"])
    .describe("Encoding of the content field"),
};

const classificationOutput = z
  .object({
    kind: PecMessageKindSchema,
    confidence: z.enum(["header", "daticert", "heuristic"]),
    reasons: z.array(z.string()),
  })
  .strict();

const validationOutput = z
  .object({
    valid: z.boolean(),
    issues: z.array(
      z
        .object({ path: z.string(), code: z.string(), message: z.string() })
        .strict(),
    ),
  })
  .strict();

type ToolResult = {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
};

function ok(data: Record<string, unknown>): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function fail(err: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(toToolError(err)) }],
    isError: true,
  };
}

function readVersion(): string {
  try {
    const raw: unknown = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    if (
      typeof raw === "object" &&
      raw !== null &&
      "version" in raw &&
      typeof raw.version === "string"
    ) {
      return raw.version;
    }
    return "0.0.0";
  } catch (err: unknown) {
    process.stderr.write(
      "pec-parser-mcp: unable to read package version (" + String(err) + ")\n",
    );
    return "0.0.0";
  }
}

export function createServer(): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: readVersion() });

  server.registerTool(
    "parse_pec_eml",
    {
      title: "Parse PEC message",
      description:
        "Parses a PEC (.eml) message into strict, versioned JSON: envelope, daticert.xml, original message and attachments with SHA-256. The S/MIME signature is detected, not verified.",
      inputSchema: emlInputShape,
      outputSchema: PecParseResultSchema,
    },
    async (args): Promise<ToolResult> => {
      try {
        return ok(await parsePecEml(args));
      } catch (err: unknown) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "classify_pec_eml",
    {
      title: "Classify PEC message (L0)",
      description:
        "Deterministic zero-token classification: ordinary, acceptance, delivery, non-delivery or non-pec, with evidence and confidence.",
      inputSchema: emlInputShape,
      outputSchema: classificationOutput,
    },
    async (args): Promise<ToolResult> => {
      try {
        const c = await classifyPecEml(args);
        return ok({
          kind: c.kind,
          confidence: c.confidence,
          reasons: [...c.reasons],
        });
      } catch (err: unknown) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "validate_pec_output",
    {
      title: "Validate PEC output",
      description:
        "Checks whether a JSON value conforms to the PecParseResult output schema.",
      inputSchema: { json: z.unknown().describe("JSON value to validate") },
      outputSchema: validationOutput,
    },
    (args): ToolResult => {
      const result = validatePecOutput(args.json);
      return ok(
        result.valid
          ? { valid: true, issues: [] }
          : { valid: false, issues: result.issues },
      );
    },
  );

  return server;
}

/** Serves over stdio. Only protocol frames go to stdout; diagnostics go to stderr. */
export async function startStdioServer(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
