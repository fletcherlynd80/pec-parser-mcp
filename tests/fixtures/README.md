# Test fixtures

All files in this folder are **synthetic**. They were written by hand for automated tests and contain no real PEC
messages, no personal data and no real certificates.

- Addresses use reserved example domains (`example.com`, `example.org`, `example.net`, RFC 2606).
- Provider names are fake (`EXAMPLE PEC PROVIDER (FAKE)`).
- `daticert.xml` parts are dummy documents that follow the element layout of the technical rules (DM 2 November 2005).
- `smime.p7s` parts contain the base64 of the ASCII string `DUMMY-SIGNATURE-NOT-A-REAL-CERTIFICATE`. They are not
  PKCS#7 structures and cannot be verified.
- Dates are fixed to 12 December 2026 with an explicit `+0100` offset.

| File                              | Scenario                                                        | Key headers                      | Expected `kind` | Notes                                                                                                        |
| --------------------------------- | --------------------------------------------------------------- | -------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------ |
| `acceptance.eml`                  | Acceptance receipt (ricevuta di accettazione)                   | `X-Ricevuta: accettazione`       | `acceptance`    | `daticert.xml` with `tipo="accettazione"`, no original message, signature part present.                      |
| `delivery.eml`                    | Delivery receipt (ricevuta di avvenuta consegna, complete form) | `X-Ricevuta: avvenuta-consegna`  | `delivery`      | Carries `postacert.eml` with one attachment (`notice.txt`).                                                  |
| `non-delivery.eml`                | Delivery failure (avviso di mancata consegna)                   | `X-Ricevuta: errore-consegna`    | `non-delivery`  | `daticert.xml` with `errore="no-dest"`, reported as anomaly `daticert-error:no-dest`.                        |
| `transport-multi-attachments.eml` | Transport envelope (busta di trasporto)                         | `X-Trasporto: posta-certificata` | `ordinary`      | Original message with three attachments: text, CSV and binary (`blob.bin`, bytes `00 01 02 03 "BINARY" FF`). |
| `anomaly-envelope.eml`            | Anomaly envelope (busta di anomalia)                            | `X-Trasporto: errore`            | `non-pec`       | `isPec: true`, anomaly `anomaly-envelope`, no `daticert.xml`, no signature.                                  |
| `non-pec.eml`                     | Ordinary e-mail, no PEC envelope                                | none                             | `non-pec`       | `isPec: false`, two attachments (`first.txt`, `second.json`).                                                |

## Adding a fixture

1. Build it by hand or with a script. Never copy a real message, even "anonymized".
2. Use only reserved example domains and fake names.
3. Add a row to the table above and a test that uses it (`tests/helpers.ts` lists the fixture names).
