# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- MCP server over stdio with tools `parse_pec_eml`, `classify_pec_eml` and `validate_pec_output`.
- Strict, versioned Zod output schema `PecParseResult` (`schemaVersion` 1.0.0) and JSON Schema export.
- RFC 5322/MIME parsing, PEC transport envelope and `daticert.xml` extraction, attachment SHA-256 hashes.
- Deterministic L0 classifier (ordinary, acceptance, delivery, non-delivery, non-pec).
- Vitest suites with synthetic fixtures, CI workflow (lint, typecheck, test, build on Node 22.x and 24.x).
- README, CONTRIBUTING, SECURITY, CODE_OF_CONDUCT and ROADMAP.

[Unreleased]: https://github.com/fletcherlynd80/pec-parser-mcp/commits/main
