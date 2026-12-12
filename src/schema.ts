import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

/** Semantic version of the output contract. Bump on any change to PecParseResultSchema. */
export const SCHEMA_VERSION: string = "1.0.0";

/** L0 message classes (see filter module). */
export const PecMessageKindSchema = z.enum([
  "ordinary",
  "acceptance",
  "delivery",
  "non-delivery",
  "non-pec",
]);

/**
 * Receipt and envelope types carried by the "tipo" attribute of daticert.xml
 * (DPR 68/2005 and the technical rules of DM 2 November 2005).
 * "errore-consegna", "preavviso-errore-consegna" and "rilevazione-virus" are the
 * daticert forms of a "mancata consegna" (delivery failure); "non-accettazione"
 * is the refusal of the sender's provider to accept the message.
 */
const ReceiptTypeSchema = z.enum([
  "accettazione",
  "non-accettazione",
  "presa-in-carico",
  "avvenuta-consegna",
  "errore-consegna",
  "preavviso-errore-consegna",
  "rilevazione-virus",
  "posta-certificata",
]);

const CertifiedTimestampSchema = z
  .object({
    iso: z.string().min(1),
    utc: z.string().min(1),
    zone: z.string().regex(/^[+-]\d{2}:\d{2}$/),
  })
  .strict();

const ClassificationSchema = z
  .object({
    kind: PecMessageKindSchema,
    confidence: z.enum(["header", "daticert", "heuristic"]),
    reasons: z.array(z.string()),
  })
  .strict();

const MessageHeadersSchema = z
  .object({
    from: z.string().nullable(),
    to: z.array(z.string()),
    cc: z.array(z.string()),
    subject: z.string().nullable(),
    messageId: z.string().nullable(),
    date: CertifiedTimestampSchema.nullable(),
  })
  .strict();

const DaticertSchema = z
  .object({
    receiptType: ReceiptTypeSchema,
    sender: z.string(),
    recipients: z.array(
      z
        .object({
          address: z.string(),
          kind: z.enum(["certified", "ordinary"]),
        })
        .strict(),
    ),
    systemId: z.string().nullable(),
    messageId: z.string().nullable(),
    providerName: z.string().nullable(),
    outcome: z.string().nullable(),
    certifiedAt: CertifiedTimestampSchema,
  })
  .strict();

const AttachmentSchema = z
  .object({
    filename: z.string(),
    contentType: z.string(),
    size: z.number().int().nonnegative(),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
  })
  .strict();

const pecParseResultObject = z
  .object({
    schemaVersion: z.literal(SCHEMA_VERSION),
    kind: PecMessageKindSchema,
    isPec: z.boolean(),
    classification: ClassificationSchema,
    anomalies: z.array(z.string()),
    envelope: MessageHeadersSchema.extend({
      transport: z.string().nullable(),
      receipt: z.string().nullable(),
    }).strict(),
    original: MessageHeadersSchema.nullable(),
    daticert: DaticertSchema.nullable(),
    attachments: z.array(AttachmentSchema),
    /** The S/MIME signature is detected, never cryptographically verified. */
    signaturePresent: z.boolean(),
    signatureVerified: z.literal(false),
  })
  .strict();

export type PecParseResult = z.infer<typeof pecParseResultObject>;

export const PecParseResultSchema: z.ZodType<PecParseResult> =
  pecParseResultObject;

interface SchemaIssue {
  path: string;
  code: string;
  message: string;
}

export function validatePecOutput(
  value: unknown,
):
  | { valid: true; data: PecParseResult }
  | { valid: false; issues: SchemaIssue[] } {
  const parsed = pecParseResultObject.safeParse(value);
  if (parsed.success) {
    return { valid: true, data: parsed.data };
  }
  return {
    valid: false,
    issues: parsed.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      code: issue.code,
      message: issue.message,
    })),
  };
}

export function getJsonSchema(): Record<string, unknown> {
  const schema: unknown = zodToJsonSchema(pecParseResultObject, {
    name: "PecParseResult",
    $refStrategy: "none",
  });
  if (typeof schema !== "object" || schema === null) {
    throw new TypeError("JSON Schema generation returned a non-object value");
  }
  return {
    ...schema,
    title: "PecParseResult",
    "x-schema-version": SCHEMA_VERSION,
  };
}
