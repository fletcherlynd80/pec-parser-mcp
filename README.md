# pec-parser-mcp

[![CI](https://github.com/fletcherlynd80/pec-parser-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/fletcherlynd80/pec-parser-mcp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A TypeScript [Model Context Protocol](https://modelcontextprotocol.io) server that parses Italian PEC messages
(Posta Elettronica Certificata, `.eml`) into strict, versioned JSON.

It reads the transport envelope, the `daticert.xml` certification data, the original message (`postacert.eml`) and the
attachments, and returns one JSON document that conforms to an exported Zod schema. A deterministic, zero-token
classifier (L0) tells acceptance, delivery and delivery-failure receipts apart from ordinary PEC and non-PEC mail.

- Works offline: no network calls, no external APIs, no LLM. The parser only reads the bytes or text you pass in.
- Strict output: every response is validated against `PecParseResult` (field `schemaVersion`).
- SHA-256, size, file name and content type for every attachment, computed on the decoded bytes.
- The S/MIME signature is **detected but not verified** (`signatureVerified` is always `false`).

> **Disclaimer.** This tool extracts and structures data. It does not verify signatures or certificates and does not
> assess the legal validity or evidentiary value of a PEC message. Its output does not replace legal verification by a
> qualified professional or the checks provided by the PEC provider.

## Requirements

- Node.js 22.12 or later (22.x and 24.x are tested in CI).

## Install

Run it with `npx` (no global install needed):

```bash
npx -y pec-parser-mcp --help
```

> The package is not published to npm yet. Until it is, run it from source:
>
> ```bash
> git clone https://github.com/fletcherlynd80/pec-parser-mcp.git
> cd pec-parser-mcp
> npm ci && npm run build
> node dist/cli.js --help
> ```

Without options the server speaks MCP over stdin/stdout. `--help` and `--version` print usage and version.

## Claude Desktop

Add the server to `claude_desktop_config.json` (macOS: `~/Library/Application Support/Claude/`, Windows:
`%APPDATA%\Claude\`):

```json
{
  "mcpServers": {
    "pec-parser": {
      "command": "npx",
      "args": ["-y", "pec-parser-mcp"]
    }
  }
}
```

When running from source, use `"command": "node"` and `"args": ["/absolute/path/to/pec-parser-mcp/dist/cli.js"]`.
Restart Claude Desktop after editing the file.

## MCP tools

| Tool                  | Purpose                                                             |
| --------------------- | ------------------------------------------------------------------- |
| `parse_pec_eml`       | Parse a `.eml` into the full `PecParseResult` JSON.                 |
| `classify_pec_eml`    | Deterministic L0 classification only (cheap, no full parse output). |
| `validate_pec_output` | Check that a JSON value conforms to the `PecParseResult` schema.    |

### `parse_pec_eml`

Input: the raw message as plain text or base64.

```json
{
  "content": "UmV0dXJuLVBhdGg6IDxwb3N0YS1jZXJ0aWZpY2F0YUBwZWMuZXhhbXBsZS5uZXQ+DQo...",
  "encoding": "base64"
}
```

Output (`structuredContent` for the synthetic fixture `tests/fixtures/delivery.eml`):

```json
{
  "schemaVersion": "1.0.0",
  "kind": "delivery",
  "isPec": true,
  "classification": {
    "kind": "delivery",
    "confidence": "header",
    "reasons": ["x-ricevuta=avvenuta-consegna"]
  },
  "anomalies": [],
  "envelope": {
    "from": "posta-certificata@pec.example.net",
    "to": ["sender@pec.example.com"],
    "cc": [],
    "subject": "CONSEGNA: Synthetic test message",
    "messageId": "<opec000.20261212091530.00001.01.1.1@pec.example.net>",
    "date": {
      "iso": "2026-12-12T09:15:30+01:00",
      "utc": "2026-12-12T08:15:30Z",
      "zone": "+01:00"
    },
    "transport": null,
    "receipt": "avvenuta-consegna"
  },
  "original": {
    "from": "sender@pec.example.com",
    "to": ["recipient@pec.example.org"],
    "cc": ["copy@pec.example.org"],
    "subject": "Synthetic test message",
    "messageId": "<ORIGINAL-0001@mail.example.com>",
    "date": {
      "iso": "2026-12-12T09:15:00+01:00",
      "utc": "2026-12-12T08:15:00Z",
      "zone": "+01:00"
    }
  },
  "daticert": {
    "receiptType": "avvenuta-consegna",
    "sender": "sender@pec.example.com",
    "recipients": [
      {
        "address": "recipient@pec.example.org",
        "kind": "certified"
      },
      {
        "address": "ordinary-copy@mail.example.org",
        "kind": "ordinary"
      }
    ],
    "systemId": "opec000.20261212091530.00001.01.1.1@pec.example.net",
    "messageId": "<ORIGINAL-0001@mail.example.com>",
    "providerName": "EXAMPLE PEC PROVIDER (FAKE)",
    "outcome": "nessuno",
    "certifiedAt": {
      "iso": "2026-12-12T09:16:05+01:00",
      "utc": "2026-12-12T08:16:05Z",
      "zone": "+01:00"
    }
  },
  "attachments": [
    {
      "filename": "notice.txt",
      "contentType": "text/plain",
      "size": 30,
      "sha256": "8bfe3e12540f7e84da361922ab7f0c36f9285e2cc31e1665aafae944d3b41018"
    }
  ],
  "signaturePresent": true,
  "signatureVerified": false
}
```

On error the tool returns `isError: true` and a text item with a stable code, for example
`{"code":"INVALID_BASE64","message":"Input is not valid base64"}`. Codes: `INVALID_INPUT`, `INVALID_BASE64`,
`INPUT_TOO_LARGE` (default limit 25 MiB), `MALFORMED_EML`, `MALFORMED_DATICERT`, `INTERNAL`. Error messages never
contain message content, addresses or file names.

### `classify_pec_eml`

Input: same as `parse_pec_eml`.

```json
{
  "content": "Return-Path: <posta-certificata@pec.example.net>\r\nX-Ricevuta: accettazione\r\n...",
  "encoding": "text"
}
```

Output:

```json
{
  "kind": "acceptance",
  "confidence": "header",
  "reasons": ["x-ricevuta=accettazione"]
}
```

`kind` is one of `ordinary`, `acceptance`, `delivery`, `non-delivery`, `non-pec`. `confidence` tells where the
evidence came from: `header` (`X-Ricevuta` / `X-Trasporto`), `daticert` (`tipo` attribute) or `heuristic` (subject).
Reasons starting with `anomaly:` flag special cases (for example `anomaly:non-accettazione`, `anomaly:virus-detected`).

### `validate_pec_output`

Input:

```json
{ "json": { "schemaVersion": "1.0.0" } }
```

Output (first issue shown; the full response lists one issue per invalid or missing field):

```json
{
  "valid": false,
  "issues": [{ "path": "kind", "code": "invalid_type", "message": "Required" }]
}
```

A conforming value returns `{ "valid": true, "issues": [] }`.

## Output schema (`PecParseResult`, version 1.0.0)

| Field               | Type           | Meaning                                                                                                                                                                  |
| ------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `schemaVersion`     | `"1.0.0"`      | Version of the output contract.                                                                                                                                          |
| `kind`              | enum           | L0 class: `ordinary`, `acceptance`, `delivery`, `non-delivery`, `non-pec`.                                                                                               |
| `isPec`             | boolean        | `true` when a PEC transport envelope or receipt was recognized.                                                                                                          |
| `classification`    | object         | `kind`, `confidence` and `reasons` of the L0 classifier.                                                                                                                 |
| `anomalies`         | string[]       | For example `anomaly-envelope`, `delivery-warning`, `daticert-error:no-dest`.                                                                                            |
| `envelope`          | object         | Outer headers: `from`, `to`, `cc`, `subject`, `messageId`, `date`, `transport` (`X-Trasporto`), `receipt` (`X-Ricevuta`).                                                |
| `original`          | object \| null | Headers of the original message (`postacert.eml`), when present.                                                                                                         |
| `daticert`          | object \| null | `receiptType`, `sender`, `recipients[]` (`certified`/`ordinary`), `systemId`, `messageId`, `providerName`, `outcome`, `certifiedAt`.                                     |
| `attachments`       | object[]       | `filename`, `contentType`, `size` (bytes), `sha256` (hex) of each user attachment. PEC infrastructure parts (`daticert.xml`, `postacert.eml`, `smime.p7s`) are excluded. |
| `signaturePresent`  | boolean        | An S/MIME signature part was found.                                                                                                                                      |
| `signatureVerified` | `false`        | Always `false`: the signature is never verified.                                                                                                                         |

Dates (`date`, `certifiedAt`) are objects `{ iso, utc, zone }`: local time with offset, the same instant in UTC, and the
offset. A `daticert.xml` date without an explicit zone is rejected rather than guessed. All objects are strict:
unknown keys are rejected. The JSON Schema is available from code with `getJsonSchema()` in `src/schema.ts`.

## Legal references

The data model follows the structure of PEC messages defined by:

- **DPR 11 February 2005, n. 68** (regulation on the use of certified electronic mail) and its technical rules
  (DM 2 November 2005), which define the transport envelope, the receipts and the `daticert.xml` certification data;
- **Legislative Decree 82/2005 (Codice dell'Amministrazione Digitale), art. 48**, on the transmission of electronic
  documents through PEC.

These references explain field names and receipt types only. The project makes **no claim** about the legal validity,
legal effect or evidentiary value of any message or output. See the disclaimer above.

## Development

```bash
npm ci
npm run lint        # ESLint (typescript-eslint strict, type-checked)
npm run typecheck   # tsc --noEmit
npm test            # Vitest
npm run test:coverage
npm run build       # emits dist/
```

Test fixtures are synthetic: see [tests/fixtures/README.md](tests/fixtures/README.md). Architecture notes are in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). `scripts/clean-clone.sh` checks that a fresh clone installs, tests and
builds in under 10 minutes.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [SECURITY.md](SECURITY.md).
Never attach real PEC messages to issues or pull requests.

## License

[MIT](LICENSE)
