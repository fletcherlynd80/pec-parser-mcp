# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.1.x   | Yes       |
| < 0.1   | No        |

## Reporting a vulnerability

**Do not open a public issue for security problems.**

Report vulnerabilities privately through GitHub's private vulnerability reporting: open the repository's
**Security** tab and choose **Report a vulnerability**. Include:

- a description of the issue and its impact;
- steps to reproduce, using **synthetic** input only (never a real PEC message or personal data);
- the affected version or commit.

## Response times (indicative)

- Acknowledgement: within 5 working days.
- First assessment: within 10 working days.
- Fix or mitigation: depends on severity; we aim for 30 days for high-severity issues.

We will keep you informed and credit you in the release notes unless you ask otherwise.

## Scope

In scope:

- the parser and the MCP server in this repository (`src/`): crashes or resource exhaustion on crafted `.eml` input,
  bypass of size limits, leaks of message content in error messages or logs, output that violates the schema;
- the published npm package `pec-parser-mcp`.

Out of scope:

- legal validity of PEC messages: the project never verifies signatures or certificates (`signatureVerified` is always
  `false`), by design;
- vulnerabilities in third-party dependencies that are already public (please report them upstream; we will update);
- the MCP client (for example Claude Desktop) and the environment that runs the server.
