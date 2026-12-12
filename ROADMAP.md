# Roadmap

This roadmap is indicative and may change. Items are not commitments.

## 0.1 - First release

- [x] Parse PEC `.eml` into strict JSON (envelope, `daticert.xml`, original message, attachments).
- [x] Deterministic L0 classification.
- [x] MCP tools `parse_pec_eml`, `classify_pec_eml`, `validate_pec_output`.
- [x] Synthetic fixtures, Vitest suites and CI.
- [ ] Publish to npm.

## Next

- More synthetic fixtures for provider variants (presa in carico, virus detection, non-acceptance, short and
  synthetic delivery receipts).
- Expose the JSON Schema as an MCP resource.
- Optional extraction of `errore-esteso` and `consegna` fields from `daticert.xml` (schema minor version).
- Fuzz tests on the MIME and XML parsers.

## Out of scope

- Cryptographic verification of S/MIME signatures and certificate chains.
- Any statement about the legal validity of a message.
- Sending or retrieving PEC messages (IMAP/SMTP).
