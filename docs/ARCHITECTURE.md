# pec-parser-mcp - Architecture

> Generated from `schemas/architecture-spec.json` by a deterministic template. Do not edit by hand.

**License:** MIT

## Modules

| Module | Responsibility | Public API |
| --- | --- | --- |
| `schema` | Single source of truth for the output contract: strict, versioned Zod schemas (schemaVersion), inferred TS types, enums for message kind and outcome, and JSON Schema export. No I/O. | `const SCHEMA_VERSION: string`<br>`const PecMessageKindSchema: z.ZodEnum<['ordinary','acceptance','delivery','non-delivery','non-pec']>`<br>`const PecParseResultSchema: z.ZodType<PecParseResult>`<br>`type PecParseResult = z.infer<typeof PecParseResultSchema>`<br>`function validatePecOutput(value: unknown): { valid: true; data: PecParseResult } \| { valid: false; issues: SchemaIssue[] }`<br>`function getJsonSchema(): Record<string, unknown>` |
| `parser-errors` | Typed error taxonomy shared by all modules (malformed EML, oversized input, invalid base64, malformed daticert) with stable error codes. Messages never embed message content or addresses. | `type PecErrorCode = 'INVALID_INPUT'\|'INVALID_BASE64'\|'INPUT_TOO_LARGE'\|'MALFORMED_EML'\|'MALFORMED_DATICERT'\|'INTERNAL'`<br>`class PecParserError extends Error { readonly code: PecErrorCode }`<br>`function toToolError(err: unknown): { code: PecErrorCode; message: string }` |
| `parser-mime` | Decodes the raw input (base64 or text) to bytes and parses RFC 5322/MIME into a typed internal tree with decoded part bytes, headers and nested message/rfc822 parts. Pure function on bytes, no network or filesystem, enforces a size limit. | `type EmlInput = { content: string; encoding: 'base64' \| 'text' }`<br>`interface MimePart { contentType: string; filename?: string; headers: ReadonlyMap<string, string>; body: Uint8Array; children: readonly MimePart[] }`<br>`function decodeEmlInput(input: EmlInput, maxBytes?: number): Uint8Array`<br>`function parseMime(raw: Uint8Array): Promise<MimeMessage>` |
| `pec-envelope` | Detects the PEC transport envelope from MIME structure and X-Ricevuta/X-Trasporto headers, and locates postacert.eml (original message), daticert.xml and the smime.p7s signature part. Returns the original message with its own headers (from, to, subject, message-id). | `interface PecEnvelope { kind: 'transport'\|'none'; original?: MimeMessage; daticertXml?: string; signaturePresent: boolean }`<br>`function extractPecEnvelope(message: MimeMessage): PecEnvelope` |
| `pec-daticert` | Parses daticert.xml with fast-xml-parser into a typed DaticertData: receipt type (accettazione, avvenuta-consegna, mancata-consegna, non-accettazione), sender, recipients, PEC system identifier, provider references, outcome and the certified timestamp. Tolerant to provider variants, strict on the output type. | `interface DaticertData { receiptType: string; sender: string; recipients: readonly { address: string; kind: 'certified'\|'ordinary' }[]; systemId?: string; messageId?: string; providerName?: string; outcome?: string; certifiedAt: CertifiedTimestamp }`<br>`function parseDaticert(xml: string): DaticertData` |
| `pec-dates` | Normalizes certified date/time (giorno, ora and zona offset in daticert.xml, RFC 5322 Date headers) into ISO 8601 with explicit offset plus UTC instant; rejects ambiguous dates instead of guessing the timezone. | `interface CertifiedTimestamp { iso: string; utc: string; zone: string }`<br>`function normalizeCertifiedDate(day: string, time: string, zone: string): CertifiedTimestamp`<br>`function normalizeHeaderDate(value: string): CertifiedTimestamp \| undefined` |
| `attachments` | Describes each attachment of the original message: file name, content-type, decoded size in bytes and SHA-256 computed on the decoded bytes. Excludes PEC infrastructure parts (daticert.xml, smime.p7s, postacert.eml) from the user-facing list. | `interface AttachmentInfo { filename: string; contentType: string; size: number; sha256: string }`<br>`function describeAttachments(parts: readonly MimePart[]): AttachmentInfo[]` |
| `filter` | Deterministic zero-token L0 pre-filter: classifies a message as ordinary, acceptance, delivery, non-delivery or non-PEC using headers and regex only, so downstream steps receive a minimal payload. Runs without any LLM or network. | `type PecMessageKind = 'ordinary'\|'acceptance'\|'delivery'\|'non-delivery'\|'non-pec'`<br>`interface Classification { kind: PecMessageKind; confidence: 'header'\|'daticert'\|'heuristic'; reasons: readonly string[] }`<br>`function classifyMessage(message: MimeMessage): Classification` |
| `pec-core` | Orchestrates the pipeline (decode, MIME parse, envelope, daticert, dates, attachments, classification) and assembles a PecParseResult validated against the schema before it is returned. No MCP knowledge. | `function parsePecEml(input: EmlInput, options?: { maxBytes?: number }): Promise<PecParseResult>`<br>`function classifyPecEml(input: EmlInput, options?: { maxBytes?: number }): Promise<Classification>` |
| `mcp` | MCP server over stdio built on @modelcontextprotocol/sdk: registers the three tools with Zod input and output schemas, maps PecParserError to structured tool errors, and never writes anything but protocol frames to stdout. | `function createServer(): McpServer`<br>`function startStdioServer(): Promise<void>`<br>`tool parse_pec_eml(input: { content: string; encoding: 'base64'\|'text' }): PecParseResult`<br>`tool classify_pec_eml(input: { content: string; encoding: 'base64'\|'text' }): Classification`<br>`tool validate_pec_output(input: { json: unknown }): { valid: boolean; issues: SchemaIssue[] }` |
| `cli` | Executable entrypoint declared in package.json bin so the server runs via npx: starts the stdio server, handles --version and --help, sends diagnostics to stderr only. | `function main(argv: readonly string[]): Promise<number>`<br>`bin pec-parser-mcp` |

## Dependencies

- `@modelcontextprotocol/sdk`
- `zod`
- `zod-to-json-schema`
- `fast-xml-parser`
- `postal-mime`
- `typescript`
- `tsx`
- `vitest`
- `@vitest/coverage-v8`
- `eslint`
- `@eslint/js`
- `typescript-eslint`
- `globals`
- `prettier`
- `@types/node`

## Risks

1. daticert.xml varies between PEC providers (element names, optional blocks, namespaces); a rigid parser would reject valid receipts. Mitigation: tolerant extraction with synthetic fixtures per variant and explicit MALFORMED_DATICERT errors.
2. Certified time zones: daticert carries local day/time plus a zone offset (including DST changes); wrong normalization silently shifts legally relevant timestamps. Mitigation: explicit offset plus UTC instant, reject ambiguous input.
3. Character encoding and transfer encodings (charset variants, RFC 2047 headers, quoted-printable, base64 line folding) can corrupt addresses, subjects and attachment names.
4. Malformed, truncated or hostile .eml input (deep MIME nesting, huge parts, invalid base64) can cause crashes or memory exhaustion; a configurable size limit and nesting depth cap are required and parsing must be bounded.
5. Large files: the whole message is held in memory and base64 inflates payloads over stdio; the SHA-256 is computed on decoded bytes, so memory use is a multiple of the input size.
6. The S/MIME signature (smime.p7s) and the provider certificate are NOT cryptographically verified; output must never be read as proof of legal validity. README and output flag signaturePresent only, with a legal-verification disclaimer.
7. Personal data (addresses, subjects, attachment names) must not leak into logs or error messages; the stdio server must log only to stderr and without message content; tests use synthetic fixtures only, never real PEC.
8. Heuristic classification of messages that are not PEC or that imitate PEC receipts (spoofed X-Ricevuta headers) may be wrong; classification reports its evidence and confidence.
9. Dependency compatibility: zod-to-json-schema may lag behind new zod major versions and the MCP SDK API may change; versions must be pinned and checked in CI.
10. Schema evolution: a breaking change to the output contract affects downstream consumers; schemaVersion must follow semver and be bumped on any change.
