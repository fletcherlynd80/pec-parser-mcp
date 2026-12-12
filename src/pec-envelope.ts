import type { MimePart, parseMime } from "./parser-mime.js";

type MimeMessage = Awaited<ReturnType<typeof parseMime>>;

export interface PecEnvelope {
  kind: "transport" | "none";
  original?: MimeMessage;
  daticertXml?: string;
  signaturePresent: boolean;
}

function nameOf(part: MimePart): string {
  return (part.filename ?? "").toLowerCase();
}

function isSignature(part: MimePart): boolean {
  return (
    nameOf(part) === "smime.p7s" ||
    part.contentType === "application/pkcs7-signature" ||
    part.contentType === "application/x-pkcs7-signature"
  );
}

function isDaticert(part: MimePart): boolean {
  return nameOf(part) === "daticert.xml";
}

export function extractPecEnvelope(message: MimeMessage): PecEnvelope {
  const hasPecHeaders =
    message.headers.has("x-trasporto") || message.headers.has("x-ricevuta");
  const daticertPart = message.parts.find(isDaticert);
  const signaturePresent = message.parts.some(isSignature);
  const postacert =
    message.nested.find((n) => nameOf(n.part) === "postacert.eml") ??
    (hasPecHeaders || daticertPart !== undefined
      ? message.nested[0]
      : undefined);

  if (!hasPecHeaders && daticertPart === undefined && postacert === undefined) {
    return { kind: "none", signaturePresent };
  }
  let daticertXml: string | undefined;
  if (daticertPart !== undefined) {
    daticertXml = new TextDecoder("utf-8").decode(daticertPart.body);
  }
  return {
    kind: "transport",
    ...(postacert !== undefined ? { original: postacert.message } : {}),
    ...(daticertXml !== undefined ? { daticertXml } : {}),
    signaturePresent,
  };
}
