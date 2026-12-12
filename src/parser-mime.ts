import PostalMime from "postal-mime";
import type { Address, Email, Header } from "postal-mime";
import { PecParserError } from "./parser-errors.js";

export type EmlInput = { content: string; encoding: "base64" | "text" };

export interface MimePart {
  contentType: string;
  filename?: string;
  headers: ReadonlyMap<string, string>;
  body: Uint8Array;
  children: readonly MimePart[];
}

/** Parsed message: decoded top-level headers, flat part list and nested message/rfc822 parts. */
interface MimeMessage {
  headers: ReadonlyMap<string, string>;
  from?: string;
  to: readonly string[];
  cc: readonly string[];
  subject?: string;
  messageId?: string;
  /** Raw RFC 5322 Date header (offset preserved). */
  date?: string;
  text?: string;
  parts: readonly MimePart[];
  nested: readonly { part: MimePart; message: MimeMessage }[];
}

const DEFAULT_MAX_BYTES = 25 * 1024 * 1024;
const MAX_RFC822_DEPTH = 4;
const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

export function decodeEmlInput(
  input: EmlInput,
  maxBytes: number = DEFAULT_MAX_BYTES,
): Uint8Array {
  if (!Number.isInteger(maxBytes) || maxBytes <= 0) {
    throw new PecParserError(
      "INVALID_INPUT",
      "maxBytes must be a positive integer",
    );
  }
  if (input.content.length === 0) {
    throw new PecParserError("INVALID_INPUT", "Input content is empty");
  }
  if (input.encoding === "text") {
    const bytes = new TextEncoder().encode(input.content);
    if (bytes.byteLength > maxBytes) {
      throw new PecParserError(
        "INPUT_TOO_LARGE",
        "Input exceeds the configured size limit",
      );
    }
    return bytes;
  }
  const compact = input.content.replace(/\s+/g, "");
  if (
    compact.length === 0 ||
    compact.length % 4 !== 0 ||
    !BASE64_RE.test(compact)
  ) {
    throw new PecParserError("INVALID_BASE64", "Input is not valid base64");
  }
  if (Math.floor((compact.length * 3) / 4) > maxBytes + 2) {
    throw new PecParserError(
      "INPUT_TOO_LARGE",
      "Input exceeds the configured size limit",
    );
  }
  const bytes = new Uint8Array(Buffer.from(compact, "base64"));
  if (bytes.byteLength > maxBytes) {
    throw new PecParserError(
      "INPUT_TOO_LARGE",
      "Input exceeds the configured size limit",
    );
  }
  return bytes;
}

function formatAddress(address: Address): string[] {
  if (address.group !== undefined) {
    return address.group.map((m) => m.address).filter((a) => a.length > 0);
  }
  return address.address.length > 0 ? [address.address] : [];
}

function formatAddresses(list: readonly Address[] | undefined): string[] {
  return (list ?? []).flatMap(formatAddress);
}

function toBytes(content: ArrayBuffer | Uint8Array | string): Uint8Array {
  if (typeof content === "string") {
    return new TextEncoder().encode(content);
  }
  return content instanceof Uint8Array ? content : new Uint8Array(content);
}

function headerMap(headers: readonly Header[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const h of headers) {
    const key = h.key.toLowerCase();
    // Keep the first occurrence (the outermost/most recent header in RFC 5322 order).
    if (!map.has(key)) {
      map.set(key, h.value);
    }
  }
  return map;
}

function isRfc822(contentType: string): boolean {
  return contentType.toLowerCase() === "message/rfc822";
}

async function parseLevel(
  raw: Uint8Array,
  depth: number,
): Promise<MimeMessage> {
  let email: Email;
  try {
    email = await PostalMime.parse(raw, {
      forceRfc822Attachments: true,
      attachmentEncoding: "arraybuffer",
    });
  } catch (cause: unknown) {
    throw new PecParserError(
      "MALFORMED_EML",
      "Unable to parse the MIME structure",
      { cause },
    );
  }
  if (email.headers.length === 0) {
    throw new PecParserError(
      "MALFORMED_EML",
      "Message has no RFC 5322 headers",
    );
  }
  const headers = headerMap(email.headers);
  const parts: MimePart[] = [];
  const nested: { part: MimePart; message: MimeMessage }[] = [];
  for (const att of email.attachments) {
    const body = toBytes(att.content);
    const contentType = att.mimeType.toLowerCase();
    let child: MimeMessage | undefined;
    if (isRfc822(contentType) && depth < MAX_RFC822_DEPTH) {
      child = await parseLevel(body, depth + 1);
    }
    const part: MimePart = {
      contentType,
      ...(att.filename !== null && att.filename.length > 0
        ? { filename: att.filename }
        : {}),
      headers: new Map<string, string>([
        ["content-type", att.mimeType],
        ...(att.disposition !== null
          ? ([["content-disposition", att.disposition]] as const)
          : []),
        ...(att.contentId !== undefined
          ? ([["content-id", att.contentId]] as const)
          : []),
      ]),
      body,
      children: child?.parts ?? [],
    };
    parts.push(part);
    if (child !== undefined) {
      nested.push({ part, message: child });
    }
  }
  const from =
    email.from !== undefined ? formatAddress(email.from)[0] : undefined;
  const date = headers.get("date");
  return {
    headers,
    ...(from !== undefined ? { from } : {}),
    to: formatAddresses(email.to),
    cc: formatAddresses(email.cc),
    ...(email.subject !== undefined ? { subject: email.subject } : {}),
    ...(email.messageId !== undefined ? { messageId: email.messageId } : {}),
    ...(date !== undefined ? { date } : {}),
    ...(email.text !== undefined ? { text: email.text } : {}),
    parts,
    nested,
  };
}

export function parseMime(raw: Uint8Array): Promise<MimeMessage> {
  return parseLevel(raw, 0);
}
