import type { parseMime } from "./parser-mime.js";

type MimeMessage = Awaited<ReturnType<typeof parseMime>>;

export type PecMessageKind =
  "ordinary" | "acceptance" | "delivery" | "non-delivery" | "non-pec";

export interface Classification {
  kind: PecMessageKind;
  confidence: "header" | "daticert" | "heuristic";
  reasons: readonly string[];
}

/** Reason prefix marking an anomaly; pec-core copies these into result.anomalies. */
const ANOMALY = "anomaly:";

/**
 * Receipt token (X-Ricevuta header or daticert "tipo") to L0 class.
 * The L0 classifier keeps exactly five classes. A "non-accettazione" receipt
 * (the sender's provider refused the message, so it never reached the
 * recipient) is mapped to the delivery-failure class "non-delivery" and flagged
 * with an anomaly reason, since there is no dedicated class for it.
 */
const RECEIPT_KIND: Readonly<
  Record<string, { kind: PecMessageKind; anomaly?: string }>
> = {
  accettazione: { kind: "acceptance" },
  "presa-in-carico": { kind: "acceptance" },
  "avvenuta-consegna": { kind: "delivery" },
  "errore-consegna": { kind: "non-delivery" },
  "mancata-consegna": { kind: "non-delivery" },
  "preavviso-errore-consegna": {
    kind: "non-delivery",
    anomaly: "delivery-warning",
  },
  "rilevazione-virus": { kind: "non-delivery", anomaly: "virus-detected" },
  "non-accettazione": { kind: "non-delivery", anomaly: "non-accettazione" },
  "posta-certificata": { kind: "ordinary" },
};

const SUBJECT_RULES: readonly { re: RegExp; token: string }[] = [
  { re: /^\s*AVVISO DI NON ACCETTAZIONE\b/i, token: "non-accettazione" },
  { re: /^\s*ACCETTAZIONE\s*:/i, token: "accettazione" },
  { re: /^\s*PRESA IN CARICO\s*:/i, token: "presa-in-carico" },
  { re: /^\s*CONSEGNA\s*:/i, token: "avvenuta-consegna" },
  { re: /^\s*AVVISO DI MANCATA CONSEGNA\b/i, token: "errore-consegna" },
  {
    re: /^\s*AVVISO DI MANCATA CONSEGNA PER SUPERAMENTO TEMPI MASSIMI\b/i,
    token: "preavviso-errore-consegna",
  },
  { re: /^\s*PROBLEMA DI SICUREZZA\s*:/i, token: "rilevazione-virus" },
  { re: /^\s*POSTA CERTIFICATA\s*:/i, token: "posta-certificata" },
];

const DATICERT_TIPO_RE =
  /<(?:\w+:)?postacert\b[^>]*\btipo\s*=\s*["']([^"']+)["']/i;

function fromToken(
  token: string,
  confidence: Classification["confidence"],
  source: string,
): Classification | undefined {
  const entry = RECEIPT_KIND[token.trim().toLowerCase()];
  if (entry === undefined) return undefined;
  const reasons = [source + "=" + token.trim().toLowerCase()];
  if (entry.anomaly !== undefined) reasons.push(ANOMALY + entry.anomaly);
  return { kind: entry.kind, confidence, reasons };
}

function daticertTipo(message: MimeMessage): string | undefined {
  const part = message.parts.find(
    (p) => (p.filename ?? "").toLowerCase() === "daticert.xml",
  );
  if (part === undefined) return undefined;
  const text = new TextDecoder("utf-8").decode(part.body);
  return DATICERT_TIPO_RE.exec(text)?.[1];
}

/** Deterministic L0 classification: headers first, then daticert.xml, then subject regex. */
export function classifyMessage(message: MimeMessage): Classification {
  const receipt = message.headers.get("x-ricevuta");
  if (receipt !== undefined) {
    const c = fromToken(receipt, "header", "x-ricevuta");
    if (c !== undefined) return c;
  }
  const transport = message.headers.get("x-trasporto")?.trim().toLowerCase();
  if (transport === "posta-certificata") {
    return {
      kind: "ordinary",
      confidence: "header",
      reasons: ["x-trasporto=posta-certificata"],
    };
  }
  if (transport === "errore") {
    // Anomaly envelope: the provider wrapped a message that is not valid PEC.
    return {
      kind: "non-pec",
      confidence: "header",
      reasons: ["x-trasporto=errore", ANOMALY + "anomaly-envelope"],
    };
  }
  const tipo = daticertTipo(message);
  if (tipo !== undefined) {
    const c = fromToken(tipo, "daticert", "daticert.tipo");
    if (c !== undefined) return c;
  }
  const subject = message.subject ?? "";
  for (const rule of [...SUBJECT_RULES].sort(
    (a, b) => b.re.source.length - a.re.source.length,
  )) {
    if (rule.re.test(subject)) {
      const c = fromToken(rule.token, "heuristic", "subject");
      if (c !== undefined) return c;
    }
  }
  return {
    kind: "non-pec",
    confidence: "heuristic",
    reasons: ["no PEC headers, daticert.xml or receipt subject"],
  };
}
