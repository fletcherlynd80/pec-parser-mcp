import { XMLParser } from "fast-xml-parser";
import { PecParserError } from "./parser-errors.js";
import {
  normalizeCertifiedDate,
  type CertifiedTimestamp,
} from "./pec-dates.js";

export interface DaticertData {
  receiptType: string;
  sender: string;
  recipients: readonly { address: string; kind: "certified" | "ordinary" }[];
  systemId?: string;
  messageId?: string;
  providerName?: string;
  outcome?: string;
  certifiedAt: CertifiedTimestamp;
}

/**
 * "tipo" values of the postacert root element (DPR 68/2005, DM 2 November 2005).
 * Delivery failures ("mancata consegna") appear as errore-consegna,
 * preavviso-errore-consegna or rilevazione-virus.
 */
const RECEIPT_TYPES: ReadonlySet<string> = new Set([
  "accettazione",
  "non-accettazione",
  "presa-in-carico",
  "avvenuta-consegna",
  "errore-consegna",
  "preavviso-errore-consegna",
  "rilevazione-virus",
  "posta-certificata",
]);

/** Provider variants seen in the wild, normalized to the canonical token. */
const RECEIPT_ALIASES: Readonly<Record<string, string>> = {
  "mancata-consegna": "errore-consegna",
  "preavviso-mancata-consegna": "preavviso-errore-consegna",
  consegna: "avvenuta-consegna",
};

type XmlNode = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: true,
  processEntities: true,
});

function malformed(message: string, cause?: unknown): PecParserError {
  return new PecParserError(
    "MALFORMED_DATICERT",
    message,
    cause === undefined ? undefined : { cause },
  );
}

function isNode(value: unknown): value is XmlNode {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Case-insensitive child lookup, tolerant to provider casing variants. */
function child(node: XmlNode, name: string): unknown {
  const key = Object.keys(node).find((k) => k.toLowerCase() === name);
  return key === undefined ? undefined : node[key];
}

function asArray(value: unknown): unknown[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? (value as unknown[]) : [value];
}

function textOf(value: unknown): string | undefined {
  if (typeof value === "string") {
    const t = value.trim();
    return t.length > 0 ? t : undefined;
  }
  if (isNode(value)) {
    return textOf(value["#text"]);
  }
  if (Array.isArray(value)) {
    return textOf((value as unknown[])[0]);
  }
  return undefined;
}

function attrOf(value: unknown, name: string): string | undefined {
  if (!isNode(value)) return undefined;
  return textOf(child(value, "@_" + name));
}

function normalizeReceiptType(raw: string | undefined): string {
  const token = (raw ?? "").trim().toLowerCase().replace(/\s+/g, "-");
  const canonical = RECEIPT_ALIASES[token] ?? token;
  if (!RECEIPT_TYPES.has(canonical)) {
    throw malformed("daticert.xml has a missing or unknown receipt type");
  }
  return canonical;
}

export function parseDaticert(xml: string): DaticertData {
  if (xml.trim().length === 0) {
    throw malformed("daticert.xml is empty");
  }
  let doc: unknown;
  try {
    // Structural checks below reject documents that lack the required blocks.
    doc = parser.parse(xml);
  } catch (cause: unknown) {
    throw malformed("daticert.xml could not be parsed", cause);
  }
  if (!isNode(doc)) {
    throw malformed("daticert.xml has no root element");
  }
  const root = child(doc, "postacert");
  if (!isNode(root)) {
    throw malformed("daticert.xml has no postacert root element");
  }
  const header = child(root, "intestazione");
  const data = child(root, "dati");
  if (!isNode(header) || !isNode(data)) {
    throw malformed("daticert.xml lacks intestazione or dati blocks");
  }
  const sender = textOf(child(header, "mittente"));
  if (sender === undefined) {
    throw malformed("daticert.xml has no sender");
  }
  const recipients = asArray(child(header, "destinatari")).flatMap((r) => {
    const address = textOf(r);
    if (address === undefined) return [];
    const kind: "certified" | "ordinary" =
      attrOf(r, "tipo")?.toLowerCase() === "esterno" ? "ordinary" : "certified";
    return [{ address, kind }];
  });
  const dateNode = child(data, "data");
  if (!isNode(dateNode)) {
    throw malformed("daticert.xml has no certified date");
  }
  const day = textOf(child(dateNode, "giorno"));
  const time = textOf(child(dateNode, "ora"));
  const zone = attrOf(dateNode, "zona");
  if (day === undefined || time === undefined || zone === undefined) {
    throw malformed("daticert.xml certified date is incomplete");
  }
  const certifiedAt = normalizeCertifiedDate(day, time, zone);
  const systemId = textOf(child(data, "identificativo"));
  const messageId = textOf(child(data, "msgid"));
  const providerName = textOf(child(data, "gestore-emittente"));
  const outcome = attrOf(root, "errore");
  return {
    receiptType: normalizeReceiptType(attrOf(root, "tipo")),
    sender,
    recipients,
    ...(systemId !== undefined ? { systemId } : {}),
    ...(messageId !== undefined ? { messageId } : {}),
    ...(providerName !== undefined ? { providerName } : {}),
    ...(outcome !== undefined ? { outcome } : {}),
    certifiedAt,
  };
}
