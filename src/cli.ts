#!/usr/bin/env node
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startStdioServer } from "./mcp.js";

const HELP = [
  "pec-parser-mcp - MCP server (stdio) that parses Italian PEC messages (.eml) into strict JSON.",
  "",
  "Usage: pec-parser-mcp [--help | --version]",
  "",
  "Without options the server speaks the Model Context Protocol on stdin/stdout.",
  "Tools: parse_pec_eml, classify_pec_eml, validate_pec_output.",
  "The S/MIME signature is detected but not verified: the output is not proof of legal validity.",
].join("\n");

function packageVersion(): string {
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

export async function main(argv: readonly string[]): Promise<number> {
  const [first, ...rest] = argv;
  if (first === "--help" || first === "-h") {
    process.stdout.write(HELP + "\n");
    return 0;
  }
  if (first === "--version" || first === "-v") {
    process.stdout.write(packageVersion() + "\n");
    return 0;
  }
  if (first !== undefined || rest.length > 0) {
    process.stderr.write(
      "pec-parser-mcp: unknown argument. Use --help for usage.\n",
    );
    return 2;
  }
  try {
    await startStdioServer();
    process.stderr.write("pec-parser-mcp: server running on stdio\n");
    return 0;
  } catch (err: unknown) {
    process.stderr.write(
      "pec-parser-mcp: failed to start (" +
        (err instanceof Error ? err.name : "unknown error") +
        ")\n",
    );
    return 1;
  }
}

function isEntrypoint(): boolean {
  const script = process.argv[1];
  if (script === undefined) return false;
  try {
    return (
      realpathSync(script) === realpathSync(fileURLToPath(import.meta.url))
    );
  } catch (err: unknown) {
    process.stderr.write(
      "pec-parser-mcp: unable to resolve entrypoint (" + String(err) + ")\n",
    );
    return false;
  }
}

if (isEntrypoint()) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err: unknown) => {
      process.stderr.write(
        "pec-parser-mcp: fatal error (" +
          (err instanceof Error ? err.name : "unknown") +
          ")\n",
      );
      process.exitCode = 1;
    },
  );
}
