import { createHash } from "node:crypto";
import type { MimePart } from "./parser-mime.js";

export interface AttachmentInfo {
  filename: string;
  contentType: string;
  size: number;
  sha256: string;
}

/** PEC infrastructure parts that are never reported as user attachments. */
const INFRASTRUCTURE_NAMES: ReadonlySet<string> = new Set([
  "daticert.xml",
  "smime.p7s",
  "postacert.eml",
]);
const SIGNATURE_TYPES: ReadonlySet<string> = new Set([
  "application/pkcs7-signature",
  "application/x-pkcs7-signature",
]);
const UNNAMED = "unnamed";

function isInfrastructure(part: MimePart): boolean {
  const name = (part.filename ?? "").toLowerCase();
  return (
    INFRASTRUCTURE_NAMES.has(name) ||
    SIGNATURE_TYPES.has(part.contentType.toLowerCase())
  );
}

/** SHA-256 and size are computed on the decoded (transfer-encoding removed) bytes. */
export function describeAttachments(
  parts: readonly MimePart[],
): AttachmentInfo[] {
  return parts
    .filter((part) => !isInfrastructure(part))
    .map((part) => ({
      filename: part.filename ?? UNNAMED,
      contentType: part.contentType,
      size: part.body.byteLength,
      sha256: createHash("sha256").update(part.body).digest("hex"),
    }));
}
