import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseMime, type EmlInput, type MimePart } from "../src/parser-mime.js";

export type MimeMessage = Awaited<ReturnType<typeof parseMime>>;

/** Synthetic fixtures shipped in tests/fixtures (see tests/fixtures/README.md). */
export const FIXTURES = [
  "acceptance",
  "delivery",
  "non-delivery",
  "transport-multi-attachments",
  "anomaly-envelope",
  "non-pec",
] as const;
export type FixtureName = (typeof FIXTURES)[number];

export function fixtureText(name: FixtureName): string {
  return readFileSync(
    fileURLToPath(new URL("./fixtures/" + name + ".eml", import.meta.url)),
    "utf8",
  );
}

export function fixtureInput(
  name: FixtureName,
  encoding: EmlInput["encoding"] = "text",
): EmlInput {
  const text = fixtureText(name);
  return encoding === "text"
    ? { content: text, encoding }
    : { content: Buffer.from(text, "utf8").toString("base64"), encoding };
}

export function parseFixture(name: FixtureName): Promise<MimeMessage> {
  return parseMime(new TextEncoder().encode(fixtureText(name)));
}

export function sha256Hex(data: string | Uint8Array): string {
  return createHash("sha256").update(data).digest("hex");
}

export function makePart(o: {
  contentType: string;
  filename?: string;
  body?: string | Uint8Array;
}): MimePart {
  const body =
    typeof o.body === "string"
      ? new TextEncoder().encode(o.body)
      : (o.body ?? new Uint8Array());
  return {
    contentType: o.contentType,
    ...(o.filename !== undefined ? { filename: o.filename } : {}),
    headers: new Map([["content-type", o.contentType]]),
    body,
    children: [],
  };
}

export function makeMessage(o: {
  headers?: Record<string, string>;
  subject?: string;
  parts?: MimePart[];
  nested?: { part: MimePart; message: MimeMessage }[];
}): MimeMessage {
  return {
    headers: new Map(Object.entries(o.headers ?? {})),
    to: [],
    cc: [],
    ...(o.subject !== undefined ? { subject: o.subject } : {}),
    parts: o.parts ?? [],
    nested: o.nested ?? [],
  };
}

/** Builds a dummy daticert.xml (DM 2 November 2005 layout) with fake data only. */
export function daticertXml(
  o: {
    tipo?: string;
    errore?: string;
    giorno?: string;
    ora?: string;
    zona?: string;
    extraData?: string;
  } = {},
): string {
  const tipo = o.tipo !== undefined ? ' tipo="' + o.tipo + '"' : "";
  const errore = o.errore !== undefined ? ' errore="' + o.errore + '"' : "";
  const zona = o.zona !== undefined ? ' zona="' + o.zona + '"' : "";
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<postacert" + tipo + errore + ">",
    "<intestazione>",
    "<mittente>sender@pec.example.com</mittente>",
    '<destinatari tipo="certificato">recipient@pec.example.org</destinatari>',
    "</intestazione>",
    "<dati>",
    "<gestore-emittente>EXAMPLE PEC PROVIDER (FAKE)</gestore-emittente>",
    "<data" + zona + ">",
    "<giorno>" + (o.giorno ?? "12/12/2026") + "</giorno>",
    "<ora>" + (o.ora ?? "09:15:30") + "</ora>",
    "</data>",
    "<identificativo>opec000.test@pec.example.net</identificativo>",
    "<msgid>&lt;ORIGINAL-0001@mail.example.com&gt;</msgid>",
    o.extraData ?? "",
    "</dati>",
    "</postacert>",
  ].join("\n");
}
