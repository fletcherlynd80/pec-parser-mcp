import { describeAttachments } from "./attachments.js";
import { classifyMessage, type Classification } from "./filter.js";
import { PecParserError } from "./parser-errors.js";
import { decodeEmlInput, parseMime, type EmlInput } from "./parser-mime.js";
import { parseDaticert, type DaticertData } from "./pec-daticert.js";
import { normalizeHeaderDate } from "./pec-dates.js";
import { extractPecEnvelope } from "./pec-envelope.js";
import {
  PecParseResultSchema,
  SCHEMA_VERSION,
  type PecParseResult,
} from "./schema.js";

type MimeMessage = Awaited<ReturnType<typeof parseMime>>;
type MessageHeaders = PecParseResult["original"] & {};
type DaticertResult = PecParseResult["daticert"] & {};

const ANOMALY_PREFIX = "anomaly:";

function headersOf(message: MimeMessage): MessageHeaders {
  return {
    from: message.from ?? null,
    to: [...message.to],
    cc: [...message.cc],
    subject: message.subject ?? null,
    messageId: message.messageId ?? null,
    date:
      message.date !== undefined
        ? (normalizeHeaderDate(message.date) ?? null)
        : null,
  };
}

function toDaticertResult(data: DaticertData): DaticertResult {
  // receiptType is constrained to the schema enum by parseDaticert; the schema
  // validation at the end of parsePecEml enforces it again.
  return {
    receiptType: data.receiptType as DaticertResult["receiptType"],
    sender: data.sender,
    recipients: data.recipients.map((r) => ({
      address: r.address,
      kind: r.kind,
    })),
    systemId: data.systemId ?? null,
    messageId: data.messageId ?? null,
    providerName: data.providerName ?? null,
    outcome: data.outcome ?? null,
    certifiedAt: data.certifiedAt,
  };
}

function collectAnomalies(
  classification: Classification,
  daticert: DaticertData | undefined,
): string[] {
  const anomalies = classification.reasons
    .filter((r) => r.startsWith(ANOMALY_PREFIX))
    .map((r) => r.slice(ANOMALY_PREFIX.length));
  if (
    daticert?.outcome !== undefined &&
    daticert.outcome.toLowerCase() !== "nessuno"
  ) {
    anomalies.push("daticert-error:" + daticert.outcome);
  }
  return [...new Set(anomalies)];
}

async function load(
  input: EmlInput,
  maxBytes: number | undefined,
): Promise<MimeMessage> {
  return parseMime(decodeEmlInput(input, maxBytes));
}

export async function parsePecEml(
  input: EmlInput,
  options?: { maxBytes?: number },
): Promise<PecParseResult> {
  const message = await load(input, options?.maxBytes);
  const envelope = extractPecEnvelope(message);
  const classification = classifyMessage(message);
  const daticert =
    envelope.daticertXml !== undefined
      ? parseDaticert(envelope.daticertXml)
      : undefined;
  const original = envelope.original;
  const attachmentSource =
    original !== undefined ? original.parts : message.parts;
  const result: PecParseResult = {
    schemaVersion: SCHEMA_VERSION,
    kind: classification.kind,
    isPec: envelope.kind === "transport",
    classification: {
      kind: classification.kind,
      confidence: classification.confidence,
      reasons: [...classification.reasons],
    },
    anomalies: collectAnomalies(classification, daticert),
    envelope: {
      ...headersOf(message),
      transport: message.headers.get("x-trasporto")?.trim() ?? null,
      receipt: message.headers.get("x-ricevuta")?.trim() ?? null,
    },
    original: original !== undefined ? headersOf(original) : null,
    daticert: daticert !== undefined ? toDaticertResult(daticert) : null,
    attachments: describeAttachments(attachmentSource),
    signaturePresent: envelope.signaturePresent,
    signatureVerified: false,
  };
  const checked = PecParseResultSchema.safeParse(result);
  if (!checked.success) {
    throw new PecParserError(
      "INTERNAL",
      "Parser output does not match the output schema",
      {
        cause: checked.error,
      },
    );
  }
  return checked.data;
}

export async function classifyPecEml(
  input: EmlInput,
  options?: { maxBytes?: number },
): Promise<Classification> {
  const message = await load(input, options?.maxBytes);
  return classifyMessage(message);
}
